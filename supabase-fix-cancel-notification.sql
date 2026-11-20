-- =============================================================
-- Fix: Telegram message when a CUSTOMER cancels an order.
-- Run once in the Supabase SQL Editor (safe to re-run). Needs the Telegram migration already run.
--
-- Why it was missing: the cancel alert was skipped whenever the logged-in user was an admin,
-- so cancelling a test order from your own (admin) account sent nothing. Now the alert is sent
-- whenever the customer cancels from "My Orders", and still skipped when the admin changes
-- the status from the admin panel.
-- =============================================================
DO $$ BEGIN
  IF to_regprocedure('public.send_notification(jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Run supabase-migration-telegram.sql first';
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.cancel_my_order(p_order UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_status TEXT;
BEGIN
  SELECT status INTO v_status FROM orders
  WHERE id = p_order AND user_id = auth.uid()
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'This order is already %, so it can''t be cancelled online. Please call the shop.', v_status;
  END IF;

  -- tell the Telegram trigger this is a customer cancelling their own order (even if that
  -- customer account is also an admin), as opposed to the admin changing status in the panel
  PERFORM set_config('app.customer_cancel', '1', true);
  UPDATE orders SET status = 'cancelled' WHERE id = p_order;
  PERFORM set_config('app.customer_cancel', '', true);
END $$;

REVOKE ALL ON FUNCTION public.cancel_my_order(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_my_order(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.notify_order_cancelled()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- announce customer cancellations; cancellations made from the admin panel are not announced
  IF COALESCE(current_setting('app.customer_cancel', true), '') = '1' OR NOT public.is_admin() THEN
    PERFORM public.send_notification(jsonb_build_object('type', 'cancelled', 'order', to_jsonb(NEW)));
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS orders_notify_cancel ON orders;
CREATE TRIGGER orders_notify_cancel AFTER UPDATE OF status ON orders
  FOR EACH ROW WHEN (OLD.status IS DISTINCT FROM 'cancelled' AND NEW.status = 'cancelled')
  EXECUTE FUNCTION public.notify_order_cancelled();

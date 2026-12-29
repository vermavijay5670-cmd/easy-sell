-- =============================================================
-- FreshSell: the admin can always change a cancelled order
-- Run in Supabase Dashboard -> SQL Editor. Safe to run again. Does not change or delete any data.
--
-- Problem: when a customer cancels an order, its stock goes back to the shop. Later the admin may need to
-- re-open that order (for example to confirm or deliver it after all). Re-opening takes the stock again, and
-- it was refused when the stock had been sold to someone else in the meantime ("Not enough stock for ..."),
-- or when the product had been deleted ("A product in your cart is no longer available"). The admin could
-- not even mark such an order Delivered.
--
-- Now: re-opening never fails. The units are taken from the stock, which stops at 0 instead of going
-- below it, and a product that no longer exists is skipped. Cancelling still gives the units back, and placing
-- an order still refuses to sell more than is in stock. Run after file 10 (supabase-migration-variants.sql).
-- =============================================================

-- Needs the order stock tracking from supabase-migration-order-safety.sql (the orders.stock_reserved column).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.orders'::regclass AND attname = 'stock_reserved' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'The orders table has no stock_reserved column, so supabase-migration-order-safety.sql has not been run on this database. Run that file first (it is safe to run again), then run this one.';
  END IF;
END $$;

-- Cancel gives the units back; re-opening a cancelled order takes them again (and can no longer be refused).
CREATE OR REPLACE FUNCTION public.adjust_stock_on_status()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r RECORD;
  v_sign INT;
BEGIN
  IF NEW.stock_reserved AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
      v_sign := 1;      -- cancelling gives the units back
    ELSIF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
      v_sign := -1;     -- re-opening takes them again
    END IF;
    IF v_sign IS NOT NULL THEN
      FOR r IN
        SELECT (e->>'id')::int AS pid,
               SUM((e->>'quantity')::int * GREATEST(1, COALESCE(NULLIF(e->>'bundle', '')::int, 1))) AS units
        FROM jsonb_array_elements(NEW.items) e GROUP BY 1 ORDER BY 1
      LOOP
        -- never fails: stock stops at 0 instead of blocking the admin, and a deleted product is skipped
        UPDATE products SET stock = GREATEST(stock + v_sign * r.units::int, 0), updated_at = now() WHERE id = r.pid;
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END $$;

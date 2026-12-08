-- =============================================================
-- Product options (variants): e.g. thickness or size, each with its own price and stock.
-- Run ONCE in Supabase Dashboard -> SQL Editor, AFTER all the other migrations
-- (including supabase-migration-hardening.sql). Safe to run again.
--
-- What it does:
--  * Adds products.variants: a list of { id, label, price, stock }.
--  * Orders for a product with options must name the option. The database takes the price
--    from that option (never from the browser) and checks / reduces that option's stock.
--    products.stock stays equal to the total of all options.
--  * Cancelling an order gives the stock back to the same option; re-opening takes it again.
--  * Products without options work exactly as before.
-- =============================================================

DO $$ BEGIN
  IF to_regprocedure('public.prepare_order()') IS NULL THEN
    RAISE EXCEPTION 'Run supabase-migration-order-safety.sql and supabase-migration-hardening.sql first';
  END IF;
END $$;

ALTER TABLE products ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_variants_valid' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE products ADD CONSTRAINT products_variants_valid
      CHECK (jsonb_typeof(variants) = 'array' AND jsonb_array_length(variants) <= 20);
  END IF;
END $$;

-- Takes (negative delta) or gives back (positive delta) stock for one product, or one option of it.
-- Taking more than is available raises a friendly error. Giving back to a product or option that
-- no longer exists does nothing. Internal helper: not callable from the browser.
CREATE OR REPLACE FUNCTION public.shift_stock(p_pid INT, p_vid TEXT, p_delta INT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_name TEXT;
  v_variants JSONB;
  v_new JSONB;
  v_stock INT;
  v_found BOOLEAN;
BEGIN
  SELECT name, variants INTO v_name, v_variants FROM products WHERE id = p_pid FOR UPDATE;
  IF NOT FOUND THEN
    IF p_delta < 0 THEN RAISE EXCEPTION 'A product in your cart is no longer available'; END IF;
    RETURN;
  END IF;

  IF p_vid IS NULL OR p_vid = '' THEN
    UPDATE products SET stock = stock + p_delta, updated_at = now()
    WHERE id = p_pid AND stock + p_delta >= 0;
    IF NOT FOUND THEN RAISE EXCEPTION 'Not enough stock for %', v_name; END IF;
    RETURN;
  END IF;

  SELECT COALESCE(bool_or(e->>'id' = p_vid), false) INTO v_found FROM jsonb_array_elements(v_variants) e;
  IF NOT v_found THEN
    IF p_delta < 0 THEN RAISE EXCEPTION 'An option of % is no longer available', v_name; END IF;
    RETURN;
  END IF;

  SELECT (e->>'stock')::int INTO v_stock FROM jsonb_array_elements(v_variants) e WHERE e->>'id' = p_vid;
  IF v_stock + p_delta < 0 THEN
    RAISE EXCEPTION 'Not enough stock for % (%)', v_name,
      (SELECT e->>'label' FROM jsonb_array_elements(v_variants) e WHERE e->>'id' = p_vid);
  END IF;

  SELECT jsonb_agg(
           CASE WHEN e->>'id' = p_vid
                THEN jsonb_set(e, '{stock}', to_jsonb((e->>'stock')::int + p_delta))
                ELSE e END
           ORDER BY ord)
    INTO v_new
    FROM jsonb_array_elements(v_variants) WITH ORDINALITY AS t(e, ord);

  UPDATE products
     SET variants = v_new,
         stock = (SELECT COALESCE(sum((e->>'stock')::int), 0) FROM jsonb_array_elements(v_new) e),
         updated_at = now()
   WHERE id = p_pid;
END $$;

REVOKE ALL ON FUNCTION public.shift_stock(INT, TEXT, INT) FROM PUBLIC, anon, authenticated;

-- Order placing: same rules as the hardening migration, plus options.
CREATE OR REPLACE FUNCTION public.prepare_order()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r RECORD;
  v_total NUMERIC := 0;
  v_items JSONB := '[]'::jsonb;
  v_phone TEXT := right(regexp_replace(COALESCE(NEW.phone, ''), '\D', '', 'g'), 10);
  v_variants JSONB;
  v_var JSONB;
  v_has BOOLEAN;
  v_price NUMERIC;
  v_item JSONB;
BEGIN
  IF jsonb_typeof(NEW.items) IS DISTINCT FROM 'array' OR jsonb_array_length(NEW.items) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty';
  END IF;
  IF jsonb_array_length(NEW.items) > 30 THEN
    RAISE EXCEPTION 'An order can have at most 30 different products. Please split it into two orders.';
  END IF;

  IF NEW.user_id IS NOT NULL THEN
    IF (SELECT count(*) FROM orders WHERE user_id = NEW.user_id AND status = 'pending') >= 5 THEN
      RAISE EXCEPTION 'You already have 5 orders waiting for the shop. Please wait for them to be confirmed, or cancel one.';
    END IF;
    IF (SELECT count(*) FROM orders WHERE user_id = NEW.user_id AND created_at > now() - interval '1 hour') >= 10 THEN
      RAISE EXCEPTION 'You have placed many orders in the last hour. Please try again later or call the shop.';
    END IF;
  END IF;

  IF length(v_phone) >= 7 AND (
       SELECT count(*) FROM orders
       WHERE status = 'pending' AND right(regexp_replace(phone, '\D', '', 'g'), 10) = v_phone
     ) >= 5 THEN
    RAISE EXCEPTION 'This phone number already has 5 orders waiting for the shop. Please wait for them to be confirmed, or call the shop.';
  END IF;

  -- one row per product + option (duplicates merged), locked in id order to avoid deadlocks
  FOR r IN
    SELECT x.pid, x.vid, x.qty, p.name, p.price, p.unit, p.image, p.active
    FROM (
      SELECT (e->>'id')::int AS pid,
             NULLIF(e->>'variant_id', '') AS vid,
             SUM((e->>'quantity')::int) AS qty
      FROM jsonb_array_elements(NEW.items) e
      GROUP BY 1, 2
    ) x
    LEFT JOIN products p ON p.id = x.pid
    ORDER BY x.pid, x.vid NULLS FIRST
  LOOP
    IF r.name IS NULL OR r.active IS NOT TRUE THEN
      RAISE EXCEPTION 'A product in your cart is no longer available';
    END IF;
    IF r.qty < 1 THEN
      RAISE EXCEPTION 'Invalid quantity for %', r.name;
    END IF;
    IF r.qty > 100 THEN
      RAISE EXCEPTION 'You can order at most 100 of % at a time. Please call the shop for bulk orders.', r.name;
    END IF;

    -- read the options now (an earlier line of this order may have changed their stock)
    SELECT variants INTO v_variants FROM products WHERE id = r.pid FOR UPDATE;
    v_has := jsonb_typeof(v_variants) = 'array' AND jsonb_array_length(v_variants) > 0;
    v_var := NULL;
    v_price := r.price;

    IF v_has THEN
      IF r.vid IS NULL THEN
        RAISE EXCEPTION 'Please choose an option for %', r.name;
      END IF;
      SELECT e INTO v_var FROM jsonb_array_elements(v_variants) e WHERE e->>'id' = r.vid;
      IF v_var IS NULL THEN
        RAISE EXCEPTION 'An option of % is no longer available', r.name;
      END IF;
      v_price := (v_var->>'price')::numeric;
    ELSIF r.vid IS NOT NULL THEN
      RAISE EXCEPTION 'An option of % is no longer available', r.name;
    END IF;

    PERFORM public.shift_stock(r.pid, r.vid, (-r.qty)::int);

    v_total := v_total + v_price * r.qty;
    v_item := jsonb_build_object(
      'id', r.pid, 'name', r.name, 'price', v_price,
      'unit', r.unit, 'image', r.image, 'quantity', r.qty);
    IF v_var IS NOT NULL THEN
      v_item := v_item || jsonb_build_object('variant_id', r.vid, 'variant', v_var->>'label');
    END IF;
    v_items := v_items || v_item;
  END LOOP;

  NEW.items := v_items;
  NEW.total := v_total;
  NEW.status := 'pending';
  NEW.payment_method := 'cod';
  NEW.stock_reserved := true;
  RETURN NEW;
END $$;

-- Cancel gives the stock back (to the same option); re-opening a cancelled order takes it again.
CREATE OR REPLACE FUNCTION public.adjust_stock_on_status()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r RECORD;
BEGIN
  IF NEW.stock_reserved AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
      FOR r IN
        SELECT (e->>'id')::int AS pid, NULLIF(e->>'variant_id', '') AS vid, SUM((e->>'quantity')::int) AS qty
        FROM jsonb_array_elements(NEW.items) e GROUP BY 1, 2 ORDER BY 1, 2 NULLS FIRST
      LOOP
        PERFORM public.shift_stock(r.pid, r.vid, r.qty::int);
      END LOOP;
    ELSIF OLD.status = 'cancelled' AND NEW.status <> 'cancelled' THEN
      FOR r IN
        SELECT (e->>'id')::int AS pid, NULLIF(e->>'variant_id', '') AS vid, SUM((e->>'quantity')::int) AS qty
        FROM jsonb_array_elements(NEW.items) e GROUP BY 1, 2 ORDER BY 1, 2 NULLS FIRST
      LOOP
        PERFORM public.shift_stock(r.pid, r.vid, (-r.qty)::int);
      END LOOP;
    END IF;
  END IF;
  RETURN NEW;
END $$;

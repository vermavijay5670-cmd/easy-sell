-- =============================================================
-- GreenBasket: original price ("MRP") for products
-- Run in Supabase Dashboard -> SQL Editor. Safe to run again. Does not change or delete any data.
--
-- Lets the admin enter an original price next to the selling price, so the shop shows
--     ₹1,994   ~~₹4,999~~   60% off
--  * Adds products.mrp (empty for every existing product, so nothing changes until the admin fills it in).
--  * The original price must be higher than the selling price.
--  * Display only: orders are always charged the selling price (the order functions never read mrp).
--  * Options (variants) keep their own optional original price inside products.variants, so they need no
--    change here.
-- Run after file 10 (supabase-migration-variants.sql).
-- =============================================================

ALTER TABLE products ADD COLUMN IF NOT EXISTS mrp NUMERIC(12,2);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_mrp_valid' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE products ADD CONSTRAINT products_mrp_valid CHECK (mrp IS NULL OR mrp > price);
  END IF;
END $$;

-- make the new column visible to the website straight away
NOTIFY pgrst, 'reload schema';

-- =============================================================
-- Easy-Sell — online shop for groceries, dairy, party plates and daily needs
-- Supabase SQL Schema (complete, run top to bottom)
-- Run in: Supabase Dashboard → SQL Editor → New Query
-- =============================================================

-- ─────────────────────────────────────────────────────────────
-- 1. ORDERS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS orders (
  id              UUID          DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at      TIMESTAMPTZ   DEFAULT now(),
  customer_name   TEXT          NOT NULL,
  email           TEXT,
  phone           TEXT          NOT NULL,
  address         TEXT          NOT NULL,
  city            TEXT          NOT NULL,
  pincode         TEXT          NOT NULL,
  landmark        TEXT,
  notes           TEXT,
  items           JSONB         NOT NULL,  -- [{ id, name, price, quantity, unit }]
  total           DECIMAL(12,2) NOT NULL,
  status          TEXT          DEFAULT 'pending'
                    CHECK (status IN ('pending','confirmed','dispatched','delivered','cancelled')),
  payment_method  TEXT          DEFAULT 'cod'
);

-- ─────────────────────────────────────────────────────────────
-- 2. PRODUCTS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS products (
  id              INTEGER       PRIMARY KEY,
  name            TEXT          NOT NULL,
  category        TEXT          NOT NULL,
  -- Category: the id of one of the shop's categories (section 5 below, editable in Admin -> Shop Settings),
  --   e.g. vegetables | fruits | dairy | bakery | dry-fruits | groceries | paper-plates | household
  price           DECIMAL(12,2) NOT NULL,
  unit            TEXT          NOT NULL,   -- e.g. '1 kg', '1 litre', 'Pack of 25'
  stock           INTEGER       DEFAULT 0,
  image           TEXT,                     -- URL or NULL (SVG placeholder used in UI)
  description     TEXT,
  badge           TEXT,                     -- e.g. 'Bestseller','Fresh'
  active          BOOLEAN       DEFAULT true,
  updated_at      TIMESTAMPTZ   DEFAULT now(),
  images          JSONB         NOT NULL DEFAULT '[]'::jsonb, -- up to 4 photo URLs, first = main photo
  media_url       TEXT,         -- optional video or photo link
  name_hi         TEXT,         -- optional Hindi name
  description_hi  TEXT          -- optional Hindi description
);

-- If the products table already existed from an older version of this project, add the newer columns.
ALTER TABLE products ADD COLUMN IF NOT EXISTS images         JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS media_url      TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS name_hi        TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS description_hi TEXT;

-- ─────────────────────────────────────────────────────────────
-- 3. SHOP SETTINGS TABLE
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS shop_settings (
  id              INTEGER       PRIMARY KEY DEFAULT 1,
  shop_name       TEXT          NOT NULL DEFAULT 'Easy-Sell',
  tagline         TEXT,
  hero_badge      TEXT,
  hero_title      TEXT,
  hero_subtitle   TEXT,
  phone           TEXT,
  email           TEXT,
  address         TEXT,
  whatsapp        TEXT,
  instagram       TEXT,
  facebook        TEXT,
  categories      JSONB         DEFAULT '[]'::jsonb,
  testimonials    JSONB         DEFAULT '[]'::jsonb,
  home_content    JSONB,
  updated_at      TIMESTAMPTZ   DEFAULT now(),
  CONSTRAINT single_row CHECK (id = 1)
);

-- for databases created before the editable home page texts existed
ALTER TABLE shop_settings ADD COLUMN IF NOT EXISTS home_content JSONB;

-- ─────────────────────────────────────────────────────────────
-- 4. ROW LEVEL SECURITY
-- ─────────────────────────────────────────────────────────────
ALTER TABLE orders       ENABLE ROW LEVEL SECURITY;
ALTER TABLE products     ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_settings ENABLE ROW LEVEL SECURITY;

-- Public: anyone can browse active products
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'products'
      AND policyname = 'Public can view active products'
  ) THEN
    CREATE POLICY "Public can view active products"
      ON products FOR SELECT USING (active = true);
  END IF;
END $$;

-- Public: anyone can read shop settings (name, contact, categories, etc.)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'shop_settings'
      AND policyname = 'Public can read shop settings'
  ) THEN
    CREATE POLICY "Public can read shop settings"
      ON shop_settings FOR SELECT USING (true);
  END IF;
END $$;

-- Orders: NO policy here on purpose. Orders stay locked (nobody can read or write them)
-- until supabase-migration-customer-auth.sql adds the real rules (own orders / admin only).

-- ─────────────────────────────────────────────────────────────
-- 5. SEED — Default shop settings row
-- ─────────────────────────────────────────────────────────────
INSERT INTO shop_settings (
  id, shop_name, tagline, hero_badge, hero_title, hero_subtitle, categories
) VALUES (
  1,
  'Easy-Sell',
  'Fresh vegetables, pure milk and daily needs, delivered to your door.',
  '🛒 Fresh every day · Pay on delivery',
  'Fresh Groceries & Daily Needs
Delivered to Your Door',
  'Vegetables, pure milk, mushrooms, paper plates for parties and more. Order online and pay when it arrives.',
  '[
    {"id":"vegetables",   "name":"Vegetables",      "icon":"🥦"},
    {"id":"fruits",       "name":"Fruits",          "icon":"🍎"},
    {"id":"dairy",        "name":"Dairy Products",  "icon":"🥛"},
    {"id":"bakery",       "name":"Cakes & Bakery",  "icon":"🍞"},
    {"id":"dry-fruits",   "name":"Dry Fruits",      "icon":"🥜"},
    {"id":"groceries",    "name":"Groceries",       "icon":"🛒"},
    {"id":"paper-plates", "name":"Paper Plates",    "icon":"🍽️"},
    {"id":"household",    "name":"Household",       "icon":"🏠"}
  ]'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- 6. SEED — 13 sample products (no photos; replace them with your own products in Admin -> Manage Products)
-- ─────────────────────────────────────────────────────────────
INSERT INTO products
  (id, name, category, price, unit, stock, image, description, badge, active)
VALUES
(1, 'Fresh Tomatoes', 'vegetables', 30, '1 kg', 100, NULL,
     'Firm, ripe tomatoes for everyday cooking. Sold per kg.',
     'Bestseller', true),

(2, 'Potato', 'vegetables', 25, '1 kg', 150, NULL,
     'Good for curries, fries and snacks. Sold per kg.',
     NULL, true),

(3, 'Onion', 'vegetables', 35, '1 kg', 120, NULL,
     'Fresh onions for every kitchen. Sold per kg.',
     NULL, true),

(4, 'Spinach (Palak)', 'vegetables', 20, '1 bunch', 60, NULL,
     'Fresh green leaves, picked for the day. One bunch.',
     NULL, true),

(5, 'Bananas', 'fruits', 50, '1 dozen', 80, NULL,
     'Sweet, ripe bananas. Sold per dozen.',
     NULL, true),

(6, 'Apples', 'fruits', 180, '1 kg', 40, NULL,
     'Crisp, juicy apples. Sold per kg.',
     NULL, true),

(7, 'Pure Milk', 'dairy', 60, '1 litre', 50, NULL,
     'Fresh milk, delivered cold. Sold per litre.',
     'Fresh', true),

(8, 'Fresh Paneer', 'dairy', 90, '200 g', 30, NULL,
     'Soft paneer for curries and snacks. 200 g pack.',
     NULL, true),

(9, 'Brown Bread', 'bakery', 45, '1 loaf', 40, NULL,
     'Soft brown bread, baked fresh. One loaf.',
     NULL, true),

(10, 'Almonds', 'dry-fruits', 220, '250 g', 35, NULL,
     'Crunchy almonds for snacking and sweets. 250 g pack.',
     NULL, true),

(11, 'Basmati Rice', 'groceries', 120, '1 kg', 90, NULL,
     'Long-grain rice that cooks fluffy. Sold per kg.',
     NULL, true),

(12, 'Paper Plates 7 inch', 'paper-plates', 45, 'Pack of 25', 200, NULL,
     'Sturdy disposable plates for parties and functions. Pack of 25. Ask us for bulk rates.',
     'Bulk available', true),

(13, 'Cow Dung Cakes', 'household', 80, 'Pack of 20', 60, NULL,
     'Dry cakes for puja, havan and fuel. Pack of 20.',
     NULL, true)

ON CONFLICT (id) DO NOTHING;

-- ─────────────────────────────────────────────────────────────
-- 7. HELPER: Updated-at trigger for products
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS products_updated_at ON products;
CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS settings_updated_at ON shop_settings;
CREATE TRIGGER settings_updated_at
  BEFORE UPDATE ON shop_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ─────────────────────────────────────────────────────────────
-- 8. USEFUL VIEWS
-- ─────────────────────────────────────────────────────────────

-- Active products only (what customers see)
CREATE OR REPLACE VIEW active_products AS
  SELECT * FROM products WHERE active = true ORDER BY category, id;

-- Orders summary for admin dashboard
CREATE OR REPLACE VIEW order_summary AS
  SELECT
    id,
    created_at,
    customer_name,
    phone,
    city,
    total,
    status,
    payment_method,
    jsonb_array_length(items) AS item_count
  FROM orders
  ORDER BY created_at DESC;

-- ─────────────────────────────────────────────────────────────
-- DONE — Run supabase-migration-*.sql files next for:
--   • Admin auth (admin login)
--   • Customer auth (order tracking / login)
--   • Hardening (hide inactive products from anon role)
--   • Telegram notifications (optional)
-- ─────────────────────────────────────────────────────────────

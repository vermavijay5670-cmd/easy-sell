-- =============================================================
-- Editable home page texts (Admin -> Shop Settings -> Home Page Text)
-- Run once in the Supabase SQL Editor. Safe to run again. Does not change any existing data.
-- NULL = the website shows its standard texts until the admin saves their own.
-- =============================================================
ALTER TABLE shop_settings ADD COLUMN IF NOT EXISTS home_content JSONB;

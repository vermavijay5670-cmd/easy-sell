-- =============================================================
-- Product photos (up to 4), an optional video/photo link, and optional Hindi name/description.
-- Run once in the Supabase SQL Editor. Safe to run again. Existing products keep their photo.
-- =============================================================
ALTER TABLE products ADD COLUMN IF NOT EXISTS images         JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE products ADD COLUMN IF NOT EXISTS media_url      TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS name_hi        TEXT;
ALTER TABLE products ADD COLUMN IF NOT EXISTS description_hi TEXT;

-- existing single photo becomes the first photo of the list
UPDATE products SET images = jsonb_build_array(image)
WHERE image IS NOT NULL AND image <> '' AND images = '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_images_max4' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE products ADD CONSTRAINT products_images_max4
      CHECK (jsonb_typeof(images) = 'array' AND jsonb_array_length(images) <= 4);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_media_url_len' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE products ADD CONSTRAINT products_media_url_len
      CHECK (media_url IS NULL OR (length(media_url) <= 500 AND media_url ~* '^https?://'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_hi_len' AND conrelid = 'public.products'::regclass) THEN
    ALTER TABLE products ADD CONSTRAINT products_hi_len
      CHECK (length(name_hi) <= 200 AND length(description_hi) <= 2000);
  END IF;
END $$;

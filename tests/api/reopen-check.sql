-- Developer check of supabase-migration-reopen.sql: the admin can always change a cancelled order.
-- Run against the throw-away test database that tests/api/run.sh builds (never a real project):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f tests/api/reopen-check.sql
\set QUIET on
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE FUNCTION pg_temp.ok(p_name text, p_cond boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% %', CASE WHEN p_cond IS TRUE THEN 'PASS' ELSE 'FAIL' END, p_name;
END $$;

INSERT INTO auth.users(id, email) VALUES
  ('bbbbbbbb-0000-0000-0000-00000000000c', 'reopen-customer@x.com'),
  ('bbbbbbbb-0000-0000-0000-0000000000ad', 'reopen-boss@x.com') ON CONFLICT DO NOTHING;
INSERT INTO admins VALUES ('bbbbbbbb-0000-0000-0000-0000000000ad') ON CONFLICT DO NOTHING;
INSERT INTO products (id, name, category, price, unit, stock, active) VALUES
  (9101, 'Reopen Test A', 'groceries', 60, '1 kg', 50, true),
  (9102, 'Reopen Test B', 'groceries', 90, '1 kg', 10, true),
  (9103, 'Reopen Test C', 'groceries', 20, '1 kg', 10, true);

-- a customer places three orders and cancels them all
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000c","role":"authenticated"}', false);
SET ROLE authenticated;
INSERT INTO orders (user_id, customer_name, phone, address, city, pincode, items, total)
VALUES ('bbbbbbbb-0000-0000-0000-00000000000c', 'RT one', '9876500001', 'Street 1', 'Patna', '800001', '[{"id":9101,"quantity":2}]'::jsonb, 120) RETURNING id AS o1 \gset
INSERT INTO orders (user_id, customer_name, phone, address, city, pincode, items, total)
VALUES ('bbbbbbbb-0000-0000-0000-00000000000c', 'RT two', '9876500002', 'Street 1', 'Patna', '800001', '[{"id":9102,"quantity":4}]'::jsonb, 360) RETURNING id AS o2 \gset
INSERT INTO orders (user_id, customer_name, phone, address, city, pincode, items, total)
VALUES ('bbbbbbbb-0000-0000-0000-00000000000c', 'RT three', '9876500003', 'Street 1', 'Patna', '800001', '[{"id":9103,"quantity":3}]'::jsonb, 60) RETURNING id AS o3 \gset
RESET ROLE;
SELECT pg_temp.ok('placing the orders took the stock', (SELECT stock FROM products WHERE id = 9101) = 48 AND (SELECT stock FROM products WHERE id = 9102) = 6 AND (SELECT stock FROM products WHERE id = 9103) = 7);
SET ROLE authenticated;
SELECT public.cancel_my_order(:'o1'::uuid) \gset
SELECT public.cancel_my_order(:'o2'::uuid) \gset
SELECT public.cancel_my_order(:'o3'::uuid) \gset
RESET ROLE;
SELECT pg_temp.ok('cancelling gave the stock back', (SELECT stock FROM products WHERE id = 9101) = 50 AND (SELECT stock FROM products WHERE id = 9102) = 10 AND (SELECT stock FROM products WHERE id = 9103) = 10);

-- meanwhile: the stock of B is sold to others, and product C is deleted
UPDATE products SET stock = 1 WHERE id = 9102;
DELETE FROM products WHERE id = 9103;

SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
UPDATE orders SET status = 'confirmed' WHERE id = :'o1'::uuid;
UPDATE orders SET status = 'confirmed' WHERE id = :'o2'::uuid;
UPDATE orders SET status = 'delivered' WHERE id = :'o3'::uuid;
RESET ROLE;
SELECT pg_temp.ok('the admin re-opens an order whose stock is still there', (SELECT status FROM orders WHERE id = :'o1'::uuid) = 'confirmed' AND (SELECT stock FROM products WHERE id = 9101) = 48);
SELECT pg_temp.ok('the admin re-opens an order even when the stock was sold meanwhile; stock stops at 0', (SELECT status FROM orders WHERE id = :'o2'::uuid) = 'confirmed' AND (SELECT stock FROM products WHERE id = 9102) = 0);
SELECT pg_temp.ok('the admin can change an order whose product was deleted', (SELECT status FROM orders WHERE id = :'o3'::uuid) = 'delivered');

-- cancelling again gives the units back, and an order can be cancelled and re-opened many times
SET ROLE authenticated;
UPDATE orders SET status = 'cancelled' WHERE id = :'o1'::uuid;
RESET ROLE;
SELECT pg_temp.ok('the admin can cancel it again and the stock returns', (SELECT stock FROM products WHERE id = 9101) = 50);
SET ROLE authenticated;
UPDATE orders SET status = 'pending' WHERE id = :'o1'::uuid;
UPDATE orders SET status = 'cancelled' WHERE id = :'o1'::uuid;
UPDATE orders SET status = 'dispatched' WHERE id = :'o1'::uuid;
RESET ROLE;
SELECT pg_temp.ok('cancel and re-open again and again keeps the stock right', (SELECT stock FROM products WHERE id = 9101) = 48 AND (SELECT status FROM orders WHERE id = :'o1'::uuid) = 'dispatched');

-- orders that are not cancelled never touch the stock when their status changes
SET ROLE authenticated;
UPDATE orders SET status = 'delivered' WHERE id = :'o1'::uuid;
RESET ROLE;
SELECT pg_temp.ok('moving forward (confirmed, dispatched, delivered) does not change the stock', (SELECT stock FROM products WHERE id = 9101) = 48);

-- a customer still cannot change an order's status
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000c","role":"authenticated"}', false);
SET ROLE authenticated;
UPDATE orders SET status = 'confirmed' WHERE id = :'o3'::uuid;
UPDATE orders SET status = 'pending' WHERE id = :'o2'::uuid;
RESET ROLE;
SELECT pg_temp.ok('a customer cannot change the status of an order', (SELECT status FROM orders WHERE id = :'o3'::uuid) = 'delivered' AND (SELECT status FROM orders WHERE id = :'o2'::uuid) = 'confirmed');

-- placing an order still refuses to sell more than is in stock
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-00000000000c","role":"authenticated"}', false);
SET ROLE authenticated;
CREATE FUNCTION pg_temp.try_oversell() RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO orders (user_id, customer_name, phone, address, city, pincode, items, total)
  VALUES ('bbbbbbbb-0000-0000-0000-00000000000c', 'RT four', '9876500004', 'Street 1', 'Patna', '800001', '[{"id":9101,"quantity":49}]'::jsonb, 1);
  RETURN false;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLERRM ILIKE '%Not enough stock%';
END $$;
SELECT pg_temp.ok('placing an order still refuses more than the stock', pg_temp.try_oversell());
RESET ROLE;

-- clean up
DELETE FROM orders WHERE customer_name LIKE 'RT %';
DELETE FROM products WHERE id IN (9101, 9102, 9103);
DELETE FROM admins WHERE user_id = 'bbbbbbbb-0000-0000-0000-0000000000ad';

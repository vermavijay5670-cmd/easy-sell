-- Optional developer check of supabase-migration-delivery.sql (permissions, login, assignment, counting).
-- Run against the throw-away test database that tests/api/run.sh builds (never a real project):
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f tests/api/delivery-check.sql
-- Every line prints PASS or FAIL; the script ends with the number of failures.
\set QUIET on
\set ON_ERROR_STOP on
SET client_min_messages = notice;

CREATE FUNCTION pg_temp.ok(p_name text, p_cond boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  RAISE NOTICE '% %', CASE WHEN p_cond IS TRUE THEN 'PASS' ELSE 'FAIL' END, p_name;
END $$;

-- runs p_sql as the current role and passes only when it fails with a message containing p_expect
CREATE FUNCTION pg_temp.fails(p_name text, p_sql text, p_expect text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE p_sql;
  RAISE NOTICE 'FAIL % (it was allowed)', p_name;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE '% % [%]', CASE WHEN SQLERRM ILIKE '%' || p_expect || '%' THEN 'PASS' ELSE 'FAIL' END, p_name, SQLERRM;
END $$;

-- test data (as the database owner)
INSERT INTO auth.users(id, email) VALUES
  ('aaaaaaaa-0000-0000-0000-00000000000a', 'cust@x.com'),
  ('aaaaaaaa-0000-0000-0000-0000000000ad', 'boss@x.com') ON CONFLICT DO NOTHING;
INSERT INTO admins VALUES ('aaaaaaaa-0000-0000-0000-0000000000ad') ON CONFLICT DO NOTHING;
INSERT INTO products (id, name, category, price, unit, stock) VALUES (9001, 'Test plate', 'mild-steel', 100, 'sheet', 500)
  ON CONFLICT (id) DO UPDATE SET stock = 500, active = true;
DELETE FROM orders WHERE customer_name LIKE 'DT %';
DELETE FROM delivery_agents WHERE login_id IN ('ravi.k', 'sunil', 'temp.agent');
DELETE FROM delivery_login_attempts;
DELETE FROM storage.objects WHERE bucket_id = 'delivery-kyc';

-- ── admin creates agents ─────────────────────────────────────
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT (public.admin_create_delivery_agent('Ravi.K', 'secret123')->>'id')::uuid AS ravi \gset
SELECT (public.admin_create_delivery_agent('sunil', 'secret456')->>'id')::uuid AS sunil \gset
SELECT pg_temp.fails('duplicate user id is refused', $q$SELECT public.admin_create_delivery_agent('RAVI.k', 'another1')$q$, 'already taken');
SELECT pg_temp.fails('bad user id is refused', $q$SELECT public.admin_create_delivery_agent('a b', 'secret123')$q$, 'User ID must be');
SELECT pg_temp.fails('short password is refused', $q$SELECT public.admin_create_delivery_agent('newguy', '123')$q$, 'at least 6');
SELECT pg_temp.ok('admin lists both agents', jsonb_array_length(public.admin_list_delivery_agents()) = 2);

-- ── a customer places orders; the admin confirms them ────────
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', false);
INSERT INTO orders (user_id, customer_name, phone, address, city, pincode, items, total, delivery_agent_id, delivered_at)
SELECT 'aaaaaaaa-0000-0000-0000-00000000000a', 'DT ' || n, '98765432' || (10 + n), 'Street ' || n, 'Patna', '800001',
       '[{"id":9001,"quantity":1}]'::jsonb, 1, :'ravi'::uuid, now()
FROM generate_series(1, 4) n;
SELECT pg_temp.ok('a customer cannot choose the delivery agent of a new order',
  (SELECT count(*) FROM public.orders WHERE customer_name LIKE 'DT %' AND delivery_agent_id IS NULL AND delivered_at IS NULL) = 4);
SELECT pg_temp.fails('a customer cannot call admin delivery functions', $q$SELECT public.admin_list_delivery_agents()$q$, 'Not allowed');
SELECT pg_temp.fails('a customer cannot assign orders', $q$SELECT public.admin_assign_orders(NULL, ARRAY[gen_random_uuid()])$q$, 'Not allowed');
SELECT pg_temp.fails('a customer cannot open Aadhaar details', $q$SELECT public.admin_get_delivery_kyc(gen_random_uuid())$q$, 'Not allowed');
SELECT pg_temp.fails('a customer cannot erase Aadhaar details', $q$SELECT public.admin_delete_delivery_kyc(gen_random_uuid())$q$, 'Not allowed');
SELECT pg_temp.fails('a customer cannot read the Aadhaar table', $q$SELECT * FROM public.delivery_agent_kyc$q$, 'permission denied');
SELECT pg_temp.fails('a customer cannot read agents directly', $q$SELECT * FROM public.delivery_agents$q$, 'permission denied');
RESET ROLE;
SELECT id AS o1 FROM orders WHERE customer_name = 'DT 1' \gset
SELECT id AS o2 FROM orders WHERE customer_name = 'DT 2' \gset
SELECT id AS o3 FROM orders WHERE customer_name = 'DT 3' \gset
SELECT id AS o4 FROM orders WHERE customer_name = 'DT 4' \gset

SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT pg_temp.fails('a pending order cannot be assigned', format($q$SELECT public.admin_assign_orders(%L, ARRAY[%L]::uuid[])$q$, :'ravi', :'o1'), 'Confirm the order first');
UPDATE orders SET status = 'confirmed' WHERE id IN (:'o1', :'o2', :'o3');
SELECT public.admin_assign_orders(:'ravi'::uuid, ARRAY[:'o1', :'o2']::uuid[]) AS n \gset
SELECT pg_temp.ok('two orders assigned to Ravi', :n = 2);
SELECT public.admin_assign_orders(:'sunil'::uuid, ARRAY[:'o3']::uuid[]) AS n \gset
RESET ROLE;

-- ── agent Ravi (not logged in: anon) ─────────────────────────
SELECT set_config('request.jwt.claims', '', false);
SET ROLE anon;
SELECT pg_temp.ok('wrong password is refused', public.delivery_login('ravi.k', 'nope-nope')->>'error' = 'Wrong User ID or password');
SELECT pg_temp.ok('unknown user id gives the same message', public.delivery_login('ghost', 'whatever1')->>'error' = 'Wrong User ID or password');
SELECT pg_temp.fails('anon cannot call admin functions', $q$SELECT public.admin_list_delivery_agents()$q$, 'permission denied');
SELECT pg_temp.fails('anon cannot read agents', $q$SELECT * FROM public.delivery_agents$q$, 'permission denied');
SELECT pg_temp.fails('anon cannot read the Aadhaar table', $q$SELECT * FROM public.delivery_agent_kyc$q$, 'permission denied');
SELECT pg_temp.fails('anon cannot open Aadhaar details', $q$SELECT public.admin_get_delivery_kyc(gen_random_uuid())$q$, 'permission denied');
SELECT pg_temp.fails('anon cannot read sessions', $q$SELECT * FROM public.delivery_sessions$q$, 'permission denied');
SELECT pg_temp.fails('a made-up token is refused', $q$SELECT public.delivery_my_orders('deadbeef')$q$, 'Session expired');
SELECT public.delivery_login('RAVI.K ', 'secret123') AS login \gset
SELECT (:'login'::jsonb)->>'token' AS tok_ravi \gset
SELECT pg_temp.ok('login works (user id is not case sensitive)', length(:'tok_ravi') = 64);
SELECT pg_temp.ok('profile starts incomplete', ((:'login'::jsonb)->'profile'->>'profile_done')::boolean IS FALSE);
SELECT pg_temp.fails('cannot deliver before the profile is filled', format($q$SELECT public.delivery_update_order(%L, %L, 'dispatched')$q$, :'tok_ravi', :'o1'), 'profile first');
SELECT 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBD' AS img \gset
SELECT pg_temp.fails('profile needs a valid phone', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '12345', 'Boring Road, Patna', 'Bike', NULL, NULL, NULL, NULL)$q$, :'tok_ravi'), '10-digit');
SELECT pg_temp.fails('profile needs a name', format($q$SELECT public.delivery_save_profile(%L, ' ', '9876543210', 'Boring Road, Patna', '', NULL, NULL, NULL, NULL)$q$, :'tok_ravi'), 'full name');

-- photos: the agent gets a one-time ticket, then uploads straight into the private bucket
-- (simulated here with INSERTs, which go through the very same row level security rules)
SELECT pg_temp.fails('a made-up token gets no upload ticket', $q$SELECT public.delivery_kyc_ticket('deadbeef')$q$, 'Session expired');
SELECT public.delivery_kyc_ticket(:'tok_ravi') AS tk \gset
SELECT (:'tk'::jsonb->>'ticket') AS ticket \gset
SELECT pg_temp.ok('the ticket is for Ravi and is 32 hex characters', (:'tk'::jsonb->>'agent_id') = :'ravi' AND :'ticket' ~ '^[0-9a-f]{32}$');
SELECT :'ravi' || '/' || :'ticket' || '-front.jpg' AS pf \gset
SELECT :'ravi' || '/' || :'ticket' || '-back.jpg' AS pb \gset
SELECT pg_temp.fails('no upload without a ticket', format($q$INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', %L)$q$, :'ravi' || '/' || repeat('a', 32) || '-front.jpg'), 'row-level security');
SELECT pg_temp.fails('a ticket does not open another agent''s folder', format($q$INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', %L)$q$, :'sunil' || '/' || :'ticket' || '-front.jpg'), 'row-level security');
SELECT pg_temp.fails('a ticket only allows front.jpg and back.jpg', format($q$INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', %L)$q$, :'ravi' || '/' || :'ticket' || '-passport.jpg'), 'row-level security');
SELECT pg_temp.fails('a ticket does not work in another bucket', format($q$INSERT INTO storage.objects(bucket_id, name) VALUES ('product-images', %L)$q$, :'pf'), 'row-level security');
SELECT pg_temp.fails('Aadhaar number is required the first time', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', NULL, %L, %L, true)$q$, :'tok_ravi', :'pf', :'pb'), '12-digit Aadhaar');
INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', :'pf'), ('delivery-kyc', :'pb');
SELECT pg_temp.ok('an agent cannot read or list the photos back', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'delivery-kyc') = 0);
DELETE FROM storage.objects WHERE bucket_id = 'delivery-kyc';
SELECT pg_temp.fails('the same file name cannot be uploaded twice', format($q$INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', %L)$q$, :'pf'), 'duplicate key');

SELECT pg_temp.fails('a number that is not 4 digits is refused', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '2345 6789 0124', %L, %L, true)$q$, :'tok_ravi', :'pf', :'pb'), 'could not be used');
SELECT pg_temp.fails('both Aadhaar photos are required', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '0124', %L, NULL, true)$q$, :'tok_ravi', :'pf'), 'both the front and the back');
SELECT pg_temp.fails('consent is required', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '0124', %L, %L, false)$q$, :'tok_ravi', :'pf', :'pb'), 'tick the box');
SELECT pg_temp.fails('a photo that was never uploaded is refused', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '0124', %L, %L, true)$q$, :'tok_ravi', :'ravi' || '/' || repeat('b', 32) || '-front.jpg', :'pb'), 'front photo could not be used');
SELECT pg_temp.fails('a database image or other text is refused instead of a file name', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '0124', %L, %L, true)$q$, :'tok_ravi', :'img', :'pb'), 'front photo could not be used');
SELECT pg_temp.fails('the front photo cannot be passed off as the back one', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '0124', %L, %L, true)$q$, :'tok_ravi', :'pb', :'pf'), 'front photo could not be used');
SELECT pg_temp.fails('another agent''s photo is refused', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'Bike', '0124', %L, %L, true)$q$, :'tok_ravi', :'sunil' || '/' || :'ticket' || '-front.jpg', :'pb'), 'front photo could not be used');
SELECT (public.delivery_save_profile(:'tok_ravi', 'Ravi Kumar', '+91 98765-43210', 'Boring Road, Patna', 'BR01 AB 1234', '0124', :'pf', :'pb', true)->>'phone') AS ph \gset
SELECT pg_temp.ok('phone is stored as 10 digits', :'ph' = '9876543210');
SELECT pg_temp.ok('the agent only gets the last 4 Aadhaar digits back', (public.delivery_me(:'tok_ravi')->>'aadhaar_last4') = '0124'
  AND NOT (public.delivery_me(:'tok_ravi')::text LIKE '%delivery-kyc%') AND NOT (public.delivery_me(:'tok_ravi')::text LIKE '%.jpg%') AND NOT (public.delivery_me(:'tok_ravi')::text LIKE '%base64%'));
SELECT pg_temp.ok('he can edit his details without sending the photos again',
  (public.delivery_save_profile(:'tok_ravi', 'Ravi Kumar', '9876543210', 'New Colony, Patna', 'BR01 AB 1234', NULL, NULL, NULL, NULL)->>'aadhaar_last4') = '0124');
SELECT pg_temp.fails('changing the Aadhaar digits again needs consent', format($q$SELECT public.delivery_save_profile(%L, 'Ravi Kumar', '9876543210', 'New Colony, Patna', 'BR01 AB 1234', '2102', NULL, NULL, NULL)$q$, :'tok_ravi'), 'tick the box');
SELECT public.delivery_save_profile(:'tok_ravi', 'Ravi Kumar', '9876543210', 'Boring Road, Patna', 'BR01 AB 1234', NULL, NULL, NULL, NULL) AS r \gset
SELECT pg_temp.ok('Ravi sees only his 2 orders', jsonb_array_length(public.delivery_my_orders(:'tok_ravi')) = 2);
SELECT pg_temp.ok('Ravi does not get the customer e-mail', NOT (public.delivery_my_orders(:'tok_ravi')->0 ? 'email'));
SELECT pg_temp.fails('Ravi cannot touch Sunil''s order', format($q$SELECT public.delivery_update_order(%L, %L, 'delivered')$q$, :'tok_ravi', :'o3'), 'Order not found');
SELECT pg_temp.fails('Ravi cannot cancel an order', format($q$SELECT public.delivery_update_order(%L, %L, 'cancelled')$q$, :'tok_ravi', :'o1'), 'Not allowed');
SELECT public.delivery_update_order(:'tok_ravi', :'o1'::uuid, 'dispatched') AS r \gset
SELECT pg_temp.fails('starting twice is refused', format($q$SELECT public.delivery_update_order(%L, %L, 'dispatched')$q$, :'tok_ravi', :'o1'), 'already started');
SELECT public.delivery_update_order(:'tok_ravi', :'o1'::uuid, 'delivered') AS r \gset
SELECT public.delivery_update_order(:'tok_ravi', :'o2'::uuid, 'delivered') AS r \gset
SELECT pg_temp.fails('delivering twice is refused', format($q$SELECT public.delivery_update_order(%L, %L, 'delivered')$q$, :'tok_ravi', :'o2'), 'already marked delivered');
SELECT pg_temp.ok('Ravi has 2 deliveries on record', (public.delivery_me(:'tok_ravi')->>'delivered_count')::int = 2);
RESET ROLE;
SELECT pg_temp.ok('delivery time is recorded', (SELECT delivered_at IS NOT NULL FROM orders WHERE id = :'o1'));
SELECT pg_temp.ok('status history logged the change', (SELECT count(*) FROM order_status_history WHERE order_id = :'o1' AND status = 'delivered') = 1);

-- ── admin sees the record; assignment rules ──────────────────
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT pg_temp.ok('admin sees Ravi''s details and 2 deliveries',
  (SELECT (e->>'name' = 'Ravi Kumar') AND (e->>'delivered_count')::int = 2 AND (e->>'phone') = '9876543210' AND (e->>'vehicle') = 'BR01 AB 1234'
   FROM jsonb_array_elements(public.admin_list_delivery_agents()) e WHERE e->>'login_id' = 'ravi.k'));
SELECT pg_temp.ok('admin list shows that Ravi has Aadhaar on file (last 4 only)',
  (SELECT e->>'aadhaar_last4' = '0124' AND NOT (e::text LIKE '%234567890124%') AND NOT (e::text LIKE '%base64%')
   FROM jsonb_array_elements(public.admin_list_delivery_agents()) e WHERE e->>'login_id' = 'ravi.k'));
SELECT pg_temp.ok('admin opens the Aadhaar details: last 4 digits and the photo file names, no full number',
  (public.admin_get_delivery_kyc(:'ravi'::uuid)->>'aadhaar_last4') = '0124'
  AND (public.admin_get_delivery_kyc(:'ravi'::uuid)->>'front_path') = :'pf'
  AND (public.admin_get_delivery_kyc(:'ravi'::uuid)->>'back_path') = :'pb'
  AND (public.admin_get_delivery_kyc(:'ravi'::uuid)->>'front_image') IS NULL
  AND (public.admin_get_delivery_kyc(:'ravi'::uuid)->>'back_image') IS NULL
  AND jsonb_array_length(public.admin_get_delivery_kyc(:'ravi'::uuid)->'extra_files') = 0
  AND NOT (public.admin_get_delivery_kyc(:'ravi'::uuid)::text LIKE '%234567890124%'));
SELECT pg_temp.ok('admin can see (and so create short-lived links for) both photos in storage',
  (SELECT count(*) FROM storage.objects WHERE bucket_id = 'delivery-kyc' AND name LIKE :'ravi' || '/%') = 2);
INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', :'ravi' || '/' || repeat('c', 32) || '-back.jpg');
SELECT pg_temp.ok('a leftover file in the agent''s folder is reported so the page can remove it',
  (public.admin_get_delivery_kyc(:'ravi'::uuid)->'extra_files') = to_jsonb(ARRAY[:'ravi' || '/' || repeat('c', 32) || '-back.jpg']));
DELETE FROM storage.objects WHERE bucket_id = 'delivery-kyc' AND name = :'ravi' || '/' || repeat('c', 32) || '-back.jpg';
SELECT pg_temp.ok('the leftover can be deleted by the admin', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'delivery-kyc' AND name LIKE :'ravi' || '/%') = 2);
SELECT pg_temp.ok('an agent without Aadhaar gives null', public.admin_get_delivery_kyc(:'sunil'::uuid) IS NULL);
SELECT pg_temp.fails('a delivered order cannot be re-assigned', format($q$SELECT public.admin_assign_orders(%L, ARRAY[%L]::uuid[])$q$, :'sunil', :'o1'), 'Only confirmed');
SELECT pg_temp.fails('an agent with orders cannot be deleted', format($q$SELECT public.admin_delete_delivery_agent(%L)$q$, :'ravi'), 'orders on record');
SELECT public.admin_assign_orders(NULL, ARRAY[:'o3']::uuid[]) AS n \gset
SELECT pg_temp.ok('an order can be taken back', (SELECT delivery_agent_id IS NULL AND assigned_at IS NULL FROM orders WHERE id = :'o3'));
RESET ROLE;

-- ── sessions, lock-out, switching off, password reset ────────
SET ROLE anon;
SELECT public.delivery_login('sunil', 'secret456')->>'token' AS tok_sunil \gset
SELECT public.delivery_login('sunil', 'bad-guess') FROM generate_series(1, 8);
SELECT pg_temp.fails('8 wrong tries lock the user id', $q$SELECT public.delivery_login('sunil', 'secret456')$q$, 'Too many wrong attempts');
RESET ROLE;

SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT public.admin_set_delivery_password(:'sunil'::uuid, 'brandnew1') AS r \gset
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails('password reset logs the old session out', format($q$SELECT public.delivery_me(%L)$q$, :'tok_sunil'), 'Session expired');
SELECT pg_temp.ok('password reset lifts the lock-out', length(public.delivery_login('sunil', 'brandnew1')->>'token') = 64);
SELECT pg_temp.ok('the old password no longer works', public.delivery_login('sunil', 'secret456')->>'error' = 'Wrong User ID or password');
RESET ROLE;

SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT public.admin_set_delivery_active(:'ravi'::uuid, false) AS r \gset
SELECT pg_temp.fails('cannot assign to a switched-off agent', format($q$SELECT public.admin_assign_orders(%L, ARRAY[%L]::uuid[])$q$, :'ravi', :'o3'), 'switched off');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails('a switched-off agent''s session stops working', format($q$SELECT public.delivery_me(%L)$q$, :'tok_ravi'), 'Session expired');
SELECT pg_temp.fails('a switched-off agent cannot log in', $q$SELECT public.delivery_login('ravi.k', 'secret123')$q$, 'switched off');
SELECT public.delivery_logout(:'tok_sunil') AS r \gset
RESET ROLE;

-- a customer (not an admin) cannot see or delete the photos
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-00000000000a","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT pg_temp.ok('a customer cannot see the photos', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'delivery-kyc') = 0);
DELETE FROM storage.objects WHERE bucket_id = 'delivery-kyc';
SELECT pg_temp.fails('a customer cannot add a photo', $q$INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', 'x/y-front.jpg')$q$, 'row-level security');
RESET ROLE;
SELECT pg_temp.ok('the photos are still there after the customer tried to delete them', (SELECT count(*) FROM storage.objects WHERE bucket_id = 'delivery-kyc') = 2);

-- erasing Aadhaar details
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT public.admin_delete_delivery_kyc(:'ravi'::uuid) AS r \gset
SELECT pg_temp.ok('erasing removes the Aadhaar details and asks the agent for them again',
  public.admin_get_delivery_kyc(:'ravi'::uuid) IS NULL
  AND (SELECT NOT (e->>'profile_done')::boolean AND e->>'aadhaar_last4' IS NULL FROM jsonb_array_elements(public.admin_list_delivery_agents()) e WHERE e->>'login_id' = 'ravi.k'));
RESET ROLE;

-- photos saved by the older version (still in the database) are moved to storage by the admin
INSERT INTO delivery_agent_kyc (agent_id, aadhaar_last4, front_image, back_image) VALUES (:'sunil'::uuid, '4321', :'img', :'img');
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT pg_temp.ok('older photos are still readable by the admin until moved',
  (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'front_image') = :'img' AND (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'front_path') IS NULL);
SELECT :'sunil' || '/' || repeat('d', 32) || '-front.jpg' AS sf \gset
SELECT :'sunil' || '/' || repeat('d', 32) || '-back.jpg' AS sb \gset
SELECT pg_temp.fails('moving photos that are not in storage is refused', format($q$SELECT public.admin_set_delivery_kyc_paths(%L, %L, %L)$q$, :'sunil', :'sf', :'sb'), 'not in storage');
INSERT INTO storage.objects(bucket_id, name) VALUES ('delivery-kyc', :'sf'), ('delivery-kyc', :'sb');
SELECT pg_temp.fails('a file name from another agent is refused', format($q$SELECT public.admin_set_delivery_kyc_paths(%L, %L, %L)$q$, :'sunil', :'pf', :'sb'), 'front photo is not in storage');
SELECT public.admin_set_delivery_kyc_paths(:'sunil'::uuid, :'sf', :'sb') AS r \gset
SELECT pg_temp.ok('after the move the database holds only file names and the last 4 digits',
  (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'front_path') = :'sf' AND (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'back_path') = :'sb'
  AND (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'front_image') IS NULL AND (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'back_image') IS NULL
  AND (public.admin_get_delivery_kyc(:'sunil'::uuid)->>'aadhaar_last4') = '4321');
RESET ROLE;
SET ROLE anon;
SELECT pg_temp.fails('anon cannot record file names', format($q$SELECT public.admin_set_delivery_kyc_paths(%L, NULL, NULL)$q$, :'sunil'), 'permission denied');
RESET ROLE;
SELECT pg_temp.ok('the table has no column for the full number', NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'delivery_agent_kyc' AND column_name = 'aadhaar_number'));
SELECT pg_temp.ok('new data keeps no photo text in the database', (SELECT count(*) FROM delivery_agent_kyc WHERE front_image IS NOT NULL OR back_image IS NOT NULL) = 0);
SELECT pg_temp.ok('the photo bucket is private, JPEG only and size limited',
  (SELECT NOT public AND allowed_mime_types = ARRAY['image/jpeg'] AND file_size_limit <= 1048576 FROM storage.buckets WHERE id = 'delivery-kyc'));

-- unused agent can be deleted
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-0000000000ad","role":"authenticated"}', false);
SET ROLE authenticated;
SELECT (public.admin_create_delivery_agent('temp.agent', 'secret789')->>'id') AS tmp \gset
SELECT public.admin_delete_delivery_agent(:'tmp'::uuid) AS r \gset
SELECT pg_temp.ok('an agent with no orders can be deleted', NOT EXISTS (SELECT 1 FROM (SELECT e FROM jsonb_array_elements(public.admin_list_delivery_agents()) e) x WHERE x.e->>'login_id' = 'temp.agent'));
RESET ROLE;

-- clean up
DELETE FROM orders WHERE customer_name LIKE 'DT %';
DELETE FROM delivery_agents WHERE login_id IN ('ravi.k', 'sunil', 'temp.agent');
DELETE FROM delivery_login_attempts;
DELETE FROM storage.objects WHERE bucket_id = 'delivery-kyc';

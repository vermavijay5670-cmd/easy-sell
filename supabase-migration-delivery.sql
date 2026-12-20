-- =============================================================
-- Easy-Sell: delivery agents (login, profile, assigned orders, delivery record)
-- Run ONCE in Supabase Dashboard -> SQL Editor, AFTER the customer-auth migration
-- (it uses public.is_admin()). Safe to re-run.
--
-- How it works
--  * The admin creates a delivery agent by choosing a User ID + password and gives both to the
--    person. The agent logs in on /delivery (link at the bottom of the website), fills in a profile
--    (name, mobile number, address, vehicle, Aadhaar number + photos of both sides) and then sees only
--    the orders assigned to him.
--  * Agents are NOT Supabase Auth users and never get any table access. Passwords are stored as
--    bcrypt hashes; every action goes through the functions below, which check a random session
--    token (stored only as a SHA-256 hash, valid 30 days). 8 wrong passwords for one User ID
--    lock that ID for 15 minutes (the admin can lift it by setting a new password).
--  * Aadhaar data is kept to a minimum. The FULL NUMBER IS NEVER SENT TO OR STORED BY THE SERVER: the
--    phone checks it and sends only the last 4 digits. The two card photos are NOT in the database
--    either: they sit in the private storage bucket 'delivery-kyc' (no public links; a photo is
--    opened through a link that stops working after about a minute). Only the admin can open them,
--    one agent at a time. An agent uploads with a single-use, 15-minute ticket and can never read
--    anything back (he only sees the last 4 digits).
--  * Upgrading an existing shop: running this file keeps only the last 4 digits of numbers saved
--    earlier (the full numbers are erased for good). Photos saved earlier stay in the database until
--    the admin presses "Move photos to private storage" on the agent card (or erases them).
--  * "Deliveries done" is counted from the orders themselves (assigned to the agent + status
--    'delivered'), so it can never drift out of sync with the Orders page.
-- =============================================================

DO $$ BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Run supabase-migration-customer-auth.sql first';
  END IF;
END $$;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- upgrading from the first version of this file: that function is replaced by one that also takes the Aadhaar details
DROP FUNCTION IF EXISTS public.delivery_save_profile(TEXT, TEXT, TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.delivery_save_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN);
-- the server no longer sees the full Aadhaar number, so it no longer checks it (the phone does)
DROP FUNCTION IF EXISTS public._valid_aadhaar(TEXT);

-- ─────────────────────────────────────────────────────────────
-- 1. Tables (no policies and no grants: only the functions below can touch them)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS delivery_agents (
  id            UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  login_id      TEXT        NOT NULL UNIQUE CHECK (login_id ~ '^[a-z0-9._-]{3,30}$'),
  password_hash TEXT        NOT NULL,
  active        BOOLEAN     NOT NULL DEFAULT true,
  name          TEXT        CHECK (length(name) BETWEEN 2 AND 100),
  phone         TEXT        CHECK (phone ~ '^[0-9]{10}$'),
  address       TEXT        CHECK (length(address) BETWEEN 5 AND 300),
  vehicle       TEXT        CHECK (length(vehicle) <= 60),
  profile_done  BOOLEAN     NOT NULL DEFAULT false,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS delivery_sessions (
  token_hash TEXT        PRIMARY KEY,
  agent_id   UUID        NOT NULL REFERENCES delivery_agents(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS delivery_sessions_agent_idx ON delivery_sessions (agent_id);

CREATE TABLE IF NOT EXISTS delivery_login_attempts (
  id       BIGSERIAL   PRIMARY KEY,
  login_id TEXT        NOT NULL,
  at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS delivery_login_attempts_idx ON delivery_login_attempts (login_id, at);

-- Aadhaar details: only the LAST 4 DIGITS of the number are kept, and the two card photos live in the
-- private storage bucket 'delivery-kyc' (section 3b); this table holds just their file names.
-- front_image / back_image are LEGACY columns: photos saved by an older version of this file stay
-- here (as JPEG base64 text) until the admin moves them to storage; they are empty for new data.
CREATE TABLE IF NOT EXISTS delivery_agent_kyc (
  agent_id      UUID        PRIMARY KEY REFERENCES delivery_agents(id) ON DELETE CASCADE,
  aadhaar_last4 TEXT        NOT NULL CHECK (aadhaar_last4 ~ '^[0-9]{4}$'),
  front_path    TEXT        CHECK (front_path ~ '^[0-9a-f-]{36}/[0-9a-f]{32}-front\.jpg$'),
  back_path     TEXT        CHECK (back_path  ~ '^[0-9a-f-]{36}/[0-9a-f]{32}-back\.jpg$'),
  front_image   TEXT        CHECK (front_image ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' AND length(front_image) <= 700000),
  back_image    TEXT        CHECK (back_image  ~ '^data:image/jpeg;base64,[A-Za-z0-9+/=]+$' AND length(back_image)  <= 700000),
  consent_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- upgrading from the version that stored the full number: keep the last 4 digits, erase the number
ALTER TABLE delivery_agent_kyc ADD COLUMN IF NOT EXISTS aadhaar_last4 TEXT CHECK (aadhaar_last4 ~ '^[0-9]{4}$');
ALTER TABLE delivery_agent_kyc ADD COLUMN IF NOT EXISTS front_path    TEXT CHECK (front_path ~ '^[0-9a-f-]{36}/[0-9a-f]{32}-front\.jpg$');
ALTER TABLE delivery_agent_kyc ADD COLUMN IF NOT EXISTS back_path     TEXT CHECK (back_path  ~ '^[0-9a-f-]{36}/[0-9a-f]{32}-back\.jpg$');
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'delivery_agent_kyc' AND column_name = 'aadhaar_number') THEN
    UPDATE delivery_agent_kyc SET aadhaar_last4 = right(aadhaar_number, 4) WHERE aadhaar_last4 IS NULL;
    ALTER TABLE delivery_agent_kyc DROP COLUMN aadhaar_number;
  END IF;
  ALTER TABLE delivery_agent_kyc ALTER COLUMN aadhaar_last4 SET NOT NULL;
  ALTER TABLE delivery_agent_kyc ALTER COLUMN front_image DROP NOT NULL;
  ALTER TABLE delivery_agent_kyc ALTER COLUMN back_image  DROP NOT NULL;
END $$;

-- one-time upload tickets: the only way an agent (who is not a Supabase user) may put a photo into storage
CREATE TABLE IF NOT EXISTS delivery_kyc_tickets (
  ticket     TEXT        PRIMARY KEY CHECK (ticket ~ '^[0-9a-f]{32}$'),
  agent_id   UUID        NOT NULL REFERENCES delivery_agents(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS delivery_kyc_tickets_agent_idx ON delivery_kyc_tickets (agent_id, created_at);

ALTER TABLE delivery_agents         ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_sessions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_login_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_agent_kyc      ENABLE ROW LEVEL SECURITY;
ALTER TABLE delivery_kyc_tickets    ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON delivery_agents, delivery_sessions, delivery_login_attempts, delivery_agent_kyc, delivery_kyc_tickets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE delivery_login_attempts_id_seq FROM PUBLIC, anon, authenticated;

-- agents who filled in the profile before Aadhaar details existed are asked to complete it
UPDATE delivery_agents SET profile_done = false
WHERE profile_done AND NOT EXISTS (SELECT 1 FROM delivery_agent_kyc k WHERE k.agent_id = delivery_agents.id);

-- ─────────────────────────────────────────────────────────────
-- 2. Orders: who delivers it, and when it was handed over / delivered
-- ─────────────────────────────────────────────────────────────
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_agent_id UUID REFERENCES delivery_agents(id) ON DELETE RESTRICT;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS assigned_at       TIMESTAMPTZ;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivered_at      TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS orders_delivery_agent_idx ON orders (delivery_agent_id, status) WHERE delivery_agent_id IS NOT NULL;

-- a customer placing an order cannot pick a delivery agent for it
CREATE OR REPLACE FUNCTION public.clear_delivery_on_new_order()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  NEW.delivery_agent_id := NULL;
  NEW.assigned_at := NULL;
  NEW.delivered_at := NULL;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orders_clear_delivery ON orders;
CREATE TRIGGER orders_clear_delivery BEFORE INSERT ON orders
  FOR EACH ROW EXECUTE FUNCTION public.clear_delivery_on_new_order();

-- remember when an order became delivered (cleared again if the admin re-opens it)
CREATE OR REPLACE FUNCTION public.set_delivered_at()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status = 'delivered' AND OLD.status IS DISTINCT FROM 'delivered' THEN
    NEW.delivered_at := now();
  ELSIF NEW.status <> 'delivered' THEN
    NEW.delivered_at := NULL;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS orders_delivered_at ON orders;
CREATE TRIGGER orders_delivered_at BEFORE UPDATE OF status ON orders
  FOR EACH ROW EXECUTE FUNCTION public.set_delivered_at();

-- ─────────────────────────────────────────────────────────────
-- 3. Internal helpers (not callable from the website)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public._delivery_agent(p_token TEXT)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public, extensions AS $$
DECLARE v UUID;
BEGIN
  SELECT s.agent_id INTO v
  FROM delivery_sessions s JOIN delivery_agents a ON a.id = s.agent_id
  WHERE s.token_hash = encode(digest(COALESCE(p_token, ''), 'sha256'), 'hex')
    AND s.expires_at > now() AND a.active;
  IF v IS NULL THEN
    RAISE EXCEPTION 'Session expired. Please log in again.';
  END IF;
  RETURN v;
END $$;

CREATE OR REPLACE FUNCTION public._delivery_profile(p_agent UUID)
RETURNS JSONB LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT jsonb_build_object(
    'id', a.id, 'login_id', a.login_id, 'name', a.name, 'phone', a.phone,
    'address', a.address, 'vehicle', a.vehicle, 'profile_done', a.profile_done,
    'aadhaar_last4', (SELECT k.aadhaar_last4 FROM delivery_agent_kyc k WHERE k.agent_id = a.id),
    'delivered_count', (SELECT count(*) FROM orders o WHERE o.delivery_agent_id = a.id AND o.status = 'delivered'),
    'active_count',    (SELECT count(*) FROM orders o WHERE o.delivery_agent_id = a.id AND o.status IN ('confirmed', 'dispatched'))
  )
  FROM delivery_agents a WHERE a.id = p_agent;
$$;

CREATE OR REPLACE FUNCTION public._check_agent_password(p_password TEXT)
RETURNS VOID LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF p_password IS NULL OR length(p_password) < 6 THEN
    RAISE EXCEPTION 'Password must be at least 6 characters';
  END IF;
  IF octet_length(p_password) > 72 THEN
    RAISE EXCEPTION 'Password is too long (72 characters at most)';
  END IF;
END $$;

-- A file name in the photo bucket is "<agent id>/<32 hex characters>-front.jpg" (or -back.jpg).
-- True when p_path has that shape for this agent and the file really exists in storage.
CREATE OR REPLACE FUNCTION public._kyc_file_ok(p_agent UUID, p_path TEXT, p_side TEXT)
RETURNS BOOLEAN LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT p_path ~ ('^' || p_agent::text || '/[0-9a-f]{32}-' || p_side || '\.jpg$')
     AND EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'delivery-kyc' AND o.name = p_path);
$$;

REVOKE ALL ON FUNCTION public._delivery_agent(TEXT), public._delivery_profile(UUID), public._check_agent_password(TEXT), public._kyc_file_ok(UUID, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;


-- ─────────────────────────────────────────────────────────────
-- 3b. Private storage for the Aadhaar photos
--  * the bucket is private: there are no public links, and the website cannot list or read it
--  * JPEG only, 1 MB at most per file
--  * an agent may only ADD a file, and only while holding a valid ticket (delivery_kyc_ticket) whose
--    id is part of the file name; he can never read, replace or delete anything
--  * the admin can read (through links that last about a minute), add and delete
-- ─────────────────────────────────────────────────────────────
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('delivery-kyc', 'delivery-kyc', false, 1048576, ARRAY['image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 1048576, allowed_mime_types = ARRAY['image/jpeg'];

-- the storage rule for agents: is this file name covered by a valid ticket of this agent?
CREATE OR REPLACE FUNCTION public._kyc_upload_ok(p_name TEXT)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE m TEXT[];
BEGIN
  m := regexp_match(COALESCE(p_name, ''), '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/([0-9a-f]{32})-(front|back)\.jpg$');
  IF m IS NULL THEN RETURN false; END IF;
  RETURN EXISTS (SELECT 1 FROM delivery_kyc_tickets t
                 WHERE t.ticket = m[2] AND t.agent_id = m[1]::uuid AND t.expires_at > now());
END $$;
REVOKE ALL ON FUNCTION public._kyc_upload_ok(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._kyc_upload_ok(TEXT) TO anon, authenticated;

DROP POLICY IF EXISTS "Agent adds Aadhaar photo" ON storage.objects;
CREATE POLICY "Agent adds Aadhaar photo" ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'delivery-kyc' AND public._kyc_upload_ok(name));
DROP POLICY IF EXISTS "Admin reads Aadhaar photos" ON storage.objects;
CREATE POLICY "Admin reads Aadhaar photos" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'delivery-kyc' AND public.is_admin());
DROP POLICY IF EXISTS "Admin adds Aadhaar photos" ON storage.objects;
CREATE POLICY "Admin adds Aadhaar photos" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'delivery-kyc' AND public.is_admin());
DROP POLICY IF EXISTS "Admin deletes Aadhaar photos" ON storage.objects;
CREATE POLICY "Admin deletes Aadhaar photos" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'delivery-kyc' AND public.is_admin());
-- ─────────────────────────────────────────────────────────────
-- 4. Admin functions (each one checks public.is_admin())
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.admin_create_delivery_agent(p_login_id TEXT, p_password TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  v_login TEXT := lower(trim(COALESCE(p_login_id, '')));
  v_id UUID;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF v_login !~ '^[a-z0-9._-]{3,30}$' THEN
    RAISE EXCEPTION 'User ID must be 3 to 30 characters: letters, numbers, dot, dash or underscore';
  END IF;
  PERFORM public._check_agent_password(p_password);
  BEGIN
    INSERT INTO delivery_agents (login_id, password_hash)
    VALUES (v_login, crypt(p_password, gen_salt('bf', 10)))
    RETURNING id INTO v_id;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'This User ID is already taken. Please choose another one.';
  END;
  RETURN jsonb_build_object('id', v_id, 'login_id', v_login);
END $$;

CREATE OR REPLACE FUNCTION public.admin_list_delivery_agents()
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC)
    FROM (
      SELECT a.id, a.login_id, a.name, a.phone, a.address, a.vehicle, a.active, a.profile_done,
             a.created_at, a.last_login_at,
             (SELECT k.aadhaar_last4 FROM delivery_agent_kyc k WHERE k.agent_id = a.id) AS aadhaar_last4,
             (SELECT count(*) FROM orders o WHERE o.delivery_agent_id = a.id AND o.status = 'delivered') AS delivered_count,
             (SELECT count(*) FROM orders o WHERE o.delivery_agent_id = a.id AND o.status IN ('confirmed', 'dispatched')) AS active_count
      FROM delivery_agents a
    ) t
  ), '[]'::jsonb);
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_delivery_password(p_agent UUID, p_password TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_login TEXT;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  PERFORM public._check_agent_password(p_password);
  UPDATE delivery_agents SET password_hash = crypt(p_password, gen_salt('bf', 10))
  WHERE id = p_agent RETURNING login_id INTO v_login;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery agent not found'; END IF;
  DELETE FROM delivery_sessions WHERE agent_id = p_agent;          -- logs the old password out everywhere
  DELETE FROM delivery_login_attempts WHERE login_id = v_login;    -- and lifts a lock-out
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_delivery_active(p_agent UUID, p_active BOOLEAN)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  UPDATE delivery_agents SET active = COALESCE(p_active, false) WHERE id = p_agent;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery agent not found'; END IF;
  IF NOT COALESCE(p_active, false) THEN
    DELETE FROM delivery_sessions WHERE agent_id = p_agent;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_delete_delivery_agent(p_agent UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF EXISTS (SELECT 1 FROM orders WHERE delivery_agent_id = p_agent) THEN
    RAISE EXCEPTION 'This agent has orders on record, so he can''t be deleted. Switch the account off instead.';
  END IF;
  DELETE FROM delivery_agents WHERE id = p_agent;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery agent not found'; END IF;
END $$;

-- Opens one agent's Aadhaar details (only the admin; one agent at a time). There is no full number to show:
-- the last 4 digits plus the file names of the photos (the website turns those into short-lived links).
-- front_image / back_image are only filled for photos saved by an older version (not yet moved to storage).
-- extra_files lists leftovers in the agent's folder (an older photo that was replaced); the page removes them.
CREATE OR REPLACE FUNCTION public.admin_get_delivery_kyc(p_agent UUID)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE v JSONB;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  SELECT jsonb_build_object(
           'aadhaar_last4', k.aadhaar_last4, 'front_path', k.front_path, 'back_path', k.back_path,
           'front_image', k.front_image, 'back_image', k.back_image, 'updated_at', k.updated_at,
           'extra_files', COALESCE((SELECT jsonb_agg(o.name ORDER BY o.name) FROM storage.objects o
                                    WHERE o.bucket_id = 'delivery-kyc' AND o.name LIKE p_agent::text || '/%'
                                      AND o.name IS DISTINCT FROM k.front_path AND o.name IS DISTINCT FROM k.back_path), '[]'::jsonb))
  INTO v FROM delivery_agent_kyc k WHERE k.agent_id = p_agent;
  RETURN v; -- null when the agent has not added them
END $$;

-- Moves photos saved by an older version out of the database: the admin's browser has uploaded them to the
-- private bucket, and this records the new file names and empties the old columns.
CREATE OR REPLACE FUNCTION public.admin_set_delivery_kyc_paths(p_agent UUID, p_front TEXT, p_back TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF NOT EXISTS (SELECT 1 FROM delivery_agent_kyc WHERE agent_id = p_agent) THEN RAISE EXCEPTION 'No Aadhaar details on file'; END IF;
  IF p_front IS NOT NULL AND NOT public._kyc_file_ok(p_agent, p_front, 'front') THEN RAISE EXCEPTION 'The front photo is not in storage'; END IF;
  IF p_back  IS NOT NULL AND NOT public._kyc_file_ok(p_agent, p_back,  'back')  THEN RAISE EXCEPTION 'The back photo is not in storage'; END IF;
  UPDATE delivery_agent_kyc
  SET front_path  = COALESCE(p_front, front_path),
      back_path   = COALESCE(p_back, back_path),
      front_image = CASE WHEN p_front IS NOT NULL THEN NULL ELSE front_image END,
      back_image  = CASE WHEN p_back  IS NOT NULL THEN NULL ELSE back_image END
  WHERE agent_id = p_agent;
END $$;

-- Erases the Aadhaar record (for example when an agent leaves). He is asked for them again if switched back on.
-- The photo files are removed from the bucket by the admin page first (storage files can only be deleted through
-- the storage API, not from SQL).
CREATE OR REPLACE FUNCTION public.admin_delete_delivery_kyc(p_agent UUID)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  DELETE FROM delivery_agent_kyc WHERE agent_id = p_agent;
  UPDATE delivery_agents SET profile_done = false WHERE id = p_agent;
END $$;

-- Assign orders to an agent (or pass NULL as the agent to take them back). Only orders that are
-- confirmed or out for delivery can be assigned; delivered orders stay with the agent who delivered them.
CREATE OR REPLACE FUNCTION public.admin_assign_orders(p_agent UUID, p_orders UUID[])
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_count INTEGER;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF p_orders IS NULL OR cardinality(p_orders) = 0 THEN RAISE EXCEPTION 'Select at least one order'; END IF;
  IF cardinality(p_orders) > 50 THEN RAISE EXCEPTION 'Select at most 50 orders at a time'; END IF;
  IF p_agent IS NOT NULL AND NOT EXISTS (SELECT 1 FROM delivery_agents WHERE id = p_agent AND active) THEN
    RAISE EXCEPTION 'This delivery agent is switched off or does not exist';
  END IF;

  UPDATE orders
  SET delivery_agent_id = p_agent,
      assigned_at = CASE WHEN p_agent IS NULL THEN NULL ELSE now() END
  WHERE id = ANY (p_orders) AND status IN ('confirmed', 'dispatched');
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count = 0 THEN
    RAISE EXCEPTION 'Only confirmed or out-for-delivery orders can be assigned. Confirm the order first.';
  END IF;
  RETURN v_count;
END $$;

-- ─────────────────────────────────────────────────────────────
-- 5. Delivery agent functions (check the session token, not Supabase Auth)
-- ─────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.delivery_login(p_login_id TEXT, p_password TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  v_login TEXT := left(lower(trim(COALESCE(p_login_id, ''))), 40);
  v_pass  TEXT := left(COALESCE(p_password, ''), 72);
  v_agent delivery_agents%ROWTYPE;
  v_ok    BOOLEAN := false;
  v_token TEXT;
BEGIN
  IF random() < 0.05 THEN
    DELETE FROM delivery_login_attempts WHERE at < now() - interval '1 day';
    DELETE FROM delivery_sessions WHERE expires_at < now();
  END IF;

  IF (SELECT count(*) FROM delivery_login_attempts WHERE login_id = v_login AND at > now() - interval '15 minutes') >= 8 THEN
    RAISE EXCEPTION 'Too many wrong attempts. Wait 15 minutes, or ask the shop to reset your password.';
  END IF;

  SELECT * INTO v_agent FROM delivery_agents WHERE login_id = v_login;
  IF FOUND THEN
    v_ok := (v_agent.password_hash = crypt(v_pass, v_agent.password_hash));
  ELSE
    PERFORM crypt(v_pass, gen_salt('bf', 10));   -- same work for unknown IDs, so timing gives nothing away
  END IF;

  IF NOT v_ok THEN
    -- returned, not raised: an error would roll back this row and the lock-out would never count
    INSERT INTO delivery_login_attempts (login_id) VALUES (v_login);
    RETURN jsonb_build_object('error', 'Wrong User ID or password');
  END IF;
  IF NOT v_agent.active THEN
    RAISE EXCEPTION 'This delivery account is switched off. Please contact the shop.';
  END IF;

  DELETE FROM delivery_login_attempts WHERE login_id = v_login;
  v_token := encode(gen_random_bytes(32), 'hex');
  INSERT INTO delivery_sessions (token_hash, agent_id, expires_at)
  VALUES (encode(digest(v_token, 'sha256'), 'hex'), v_agent.id, now() + interval '30 days');
  -- keep only the 5 newest sessions of this agent
  DELETE FROM delivery_sessions
  WHERE agent_id = v_agent.id
    AND token_hash NOT IN (SELECT token_hash FROM delivery_sessions WHERE agent_id = v_agent.id ORDER BY created_at DESC LIMIT 5);
  UPDATE delivery_agents SET last_login_at = now() WHERE id = v_agent.id;

  RETURN jsonb_build_object('token', v_token, 'profile', public._delivery_profile(v_agent.id));
END $$;

CREATE OR REPLACE FUNCTION public.delivery_logout(p_token TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
  DELETE FROM delivery_sessions WHERE token_hash = encode(digest(COALESCE(p_token, ''), 'sha256'), 'hex');
END $$;

CREATE OR REPLACE FUNCTION public.delivery_me(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  RETURN public._delivery_profile(public._delivery_agent(p_token));
END $$;

-- Gives the agent a one-time ticket for uploading his two Aadhaar photos. The website then uploads
-- "<agent id>/<ticket>-front.jpg" and "<agent id>/<ticket>-back.jpg" straight to the private bucket.
-- At most 6 tickets per hour, each valid for 15 minutes.
CREATE OR REPLACE FUNCTION public.delivery_kyc_ticket(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE
  v_agent UUID := public._delivery_agent(p_token);
  v_ticket TEXT;
BEGIN
  DELETE FROM delivery_kyc_tickets WHERE created_at < now() - interval '1 day';
  IF (SELECT count(*) FROM delivery_kyc_tickets WHERE agent_id = v_agent AND created_at > now() - interval '1 hour') >= 6 THEN
    RAISE EXCEPTION 'Too many photo uploads. Please try again in an hour.';
  END IF;
  v_ticket := encode(gen_random_bytes(16), 'hex');
  INSERT INTO delivery_kyc_tickets (ticket, agent_id, expires_at) VALUES (v_ticket, v_agent, now() + interval '15 minutes');
  RETURN jsonb_build_object('agent_id', v_agent, 'ticket', v_ticket);
END $$;

-- Saves the profile. The last 4 Aadhaar digits and both photos are required the first time; afterwards leave them
-- empty (NULL) to keep what is on file, or send new ones to replace them. The photos are NOT sent here: the website
-- has already uploaded them (see delivery_kyc_ticket) and passes the file names.
CREATE OR REPLACE FUNCTION public.delivery_save_profile(
  p_token TEXT, p_name TEXT, p_phone TEXT, p_address TEXT, p_vehicle TEXT,
  p_aadhaar_last4 TEXT, p_front TEXT, p_back TEXT, p_consent BOOLEAN)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_agent UUID := public._delivery_agent(p_token);
  v_name TEXT := trim(COALESCE(p_name, ''));
  v_address TEXT := trim(COALESCE(p_address, ''));
  v_vehicle TEXT := NULLIF(trim(COALESCE(p_vehicle, '')), '');
  v_phone TEXT := regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g');
  v_last4 TEXT := NULLIF(trim(COALESCE(p_aadhaar_last4, '')), '');
  v_front TEXT := NULLIF(p_front, '');
  v_back TEXT := NULLIF(p_back, '');
  v_has_kyc BOOLEAN := EXISTS (SELECT 1 FROM delivery_agent_kyc WHERE agent_id = v_agent);
BEGIN
  IF length(v_phone) BETWEEN 11 AND 13 THEN v_phone := right(v_phone, 10); END IF;
  IF length(v_name) < 2 OR length(v_name) > 100 THEN RAISE EXCEPTION 'Please enter your full name'; END IF;
  IF v_phone !~ '^[0-9]{10}$' THEN RAISE EXCEPTION 'Please enter a valid 10-digit mobile number'; END IF;
  IF length(v_address) < 5 OR length(v_address) > 300 THEN RAISE EXCEPTION 'Please enter your full address (5 to 300 characters)'; END IF;
  IF length(v_vehicle) > 60 THEN RAISE EXCEPTION 'Vehicle details are too long'; END IF;

  -- Aadhaar details
  IF NOT v_has_kyc THEN
    IF v_last4 IS NULL THEN RAISE EXCEPTION 'Please enter your 12-digit Aadhaar number'; END IF;
    IF v_front IS NULL OR v_back IS NULL THEN RAISE EXCEPTION 'Please add photos of both the front and the back of your Aadhaar card'; END IF;
  END IF;
  IF v_last4 IS NOT NULL AND v_last4 !~ '^[0-9]{4}$' THEN
    RAISE EXCEPTION 'The Aadhaar number could not be used. Please check it and try again.';
  END IF;
  IF (v_last4 IS NOT NULL OR v_front IS NOT NULL OR v_back IS NOT NULL) AND p_consent IS NOT TRUE THEN
    RAISE EXCEPTION 'Please tick the box to allow the shop to keep your Aadhaar details';
  END IF;
  IF v_front IS NOT NULL AND NOT public._kyc_file_ok(v_agent, v_front, 'front') THEN
    RAISE EXCEPTION 'The front photo could not be used. Please take it again.';
  END IF;
  IF v_back IS NOT NULL AND NOT public._kyc_file_ok(v_agent, v_back, 'back') THEN
    RAISE EXCEPTION 'The back photo could not be used. Please take it again.';
  END IF;

  UPDATE delivery_agents
  SET name = v_name, phone = v_phone, address = v_address, vehicle = v_vehicle, profile_done = true
  WHERE id = v_agent;

  IF NOT v_has_kyc THEN
    INSERT INTO delivery_agent_kyc (agent_id, aadhaar_last4, front_path, back_path)
    VALUES (v_agent, v_last4, v_front, v_back);
  ELSIF v_last4 IS NOT NULL OR v_front IS NOT NULL OR v_back IS NOT NULL THEN
    UPDATE delivery_agent_kyc
    SET aadhaar_last4 = COALESCE(v_last4, aadhaar_last4),
        front_path = COALESCE(v_front, front_path),
        back_path = COALESCE(v_back, back_path),
        front_image = CASE WHEN v_front IS NOT NULL THEN NULL ELSE front_image END,
        back_image = CASE WHEN v_back IS NOT NULL THEN NULL ELSE back_image END,
        consent_at = now(), updated_at = now()
    WHERE agent_id = v_agent;
  END IF;
  RETURN public._delivery_profile(v_agent);
END $$;

-- the agent's own orders: the ones to deliver now, plus what he delivered in the last 7 days
CREATE OR REPLACE FUNCTION public.delivery_my_orders(p_token TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path = public AS $$
DECLARE v_agent UUID := public._delivery_agent(p_token);
BEGIN
  RETURN COALESCE((
    SELECT jsonb_agg(to_jsonb(t) ORDER BY (t.status = 'delivered'), t.assigned_at DESC NULLS LAST)
    FROM (
      SELECT o.id, o.status, o.customer_name, o.phone, o.address, o.city, o.pincode, o.landmark,
             o.notes, o.items, o.total, o.created_at, o.assigned_at, o.delivered_at
      FROM orders o
      WHERE o.delivery_agent_id = v_agent
        AND (o.status IN ('confirmed', 'dispatched')
             OR (o.status = 'delivered' AND o.delivered_at > now() - interval '7 days'))
    ) t
  ), '[]'::jsonb);
END $$;

-- start a delivery ('dispatched') or finish it ('delivered') for one of his own orders
CREATE OR REPLACE FUNCTION public.delivery_update_order(p_token TEXT, p_order UUID, p_status TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_agent UUID := public._delivery_agent(p_token);
  v_status TEXT;
BEGIN
  IF NOT (SELECT profile_done FROM delivery_agents WHERE id = v_agent) THEN
    RAISE EXCEPTION 'Please fill in your profile first';
  END IF;
  IF p_status NOT IN ('dispatched', 'delivered') THEN RAISE EXCEPTION 'Not allowed'; END IF;

  SELECT status INTO v_status FROM orders WHERE id = p_order AND delivery_agent_id = v_agent FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found'; END IF;

  IF v_status = 'delivered' THEN RAISE EXCEPTION 'This order is already marked delivered'; END IF;
  IF v_status NOT IN ('confirmed', 'dispatched') THEN
    RAISE EXCEPTION 'This order is % now, so it can''t be changed. Please call the shop.', v_status;
  END IF;
  IF p_status = 'dispatched' AND v_status = 'dispatched' THEN RAISE EXCEPTION 'This delivery is already started'; END IF;

  UPDATE orders SET status = p_status WHERE id = p_order;
  RETURN jsonb_build_object('id', p_order, 'status', p_status);
END $$;

-- ─────────────────────────────────────────────────────────────
-- 6. Who may call what
-- ─────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION
  public.admin_create_delivery_agent(TEXT, TEXT), public.admin_list_delivery_agents(),
  public.admin_set_delivery_password(UUID, TEXT), public.admin_set_delivery_active(UUID, BOOLEAN),
  public.admin_delete_delivery_agent(UUID), public.admin_assign_orders(UUID, UUID[]),
  public.admin_get_delivery_kyc(UUID), public.admin_delete_delivery_kyc(UUID), public.admin_set_delivery_kyc_paths(UUID, TEXT, TEXT),
  public.delivery_login(TEXT, TEXT), public.delivery_logout(TEXT), public.delivery_me(TEXT),
  public.delivery_kyc_ticket(TEXT),
  public.delivery_save_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN), public.delivery_my_orders(TEXT),
  public.delivery_update_order(TEXT, UUID, TEXT)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
  public.admin_create_delivery_agent(TEXT, TEXT), public.admin_list_delivery_agents(),
  public.admin_set_delivery_password(UUID, TEXT), public.admin_set_delivery_active(UUID, BOOLEAN),
  public.admin_delete_delivery_agent(UUID), public.admin_assign_orders(UUID, UUID[]),
  public.admin_get_delivery_kyc(UUID), public.admin_delete_delivery_kyc(UUID), public.admin_set_delivery_kyc_paths(UUID, TEXT, TEXT)
  TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.delivery_login(TEXT, TEXT), public.delivery_logout(TEXT), public.delivery_me(TEXT),
  public.delivery_kyc_ticket(TEXT),
  public.delivery_save_profile(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN), public.delivery_my_orders(TEXT),
  public.delivery_update_order(TEXT, UUID, TEXT)
  TO anon, authenticated;

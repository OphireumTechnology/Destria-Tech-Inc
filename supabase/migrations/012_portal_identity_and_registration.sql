-- DTI-001/002/003/004/007: canonical server-authenticated portal identity.
-- Atomic, no row deletion. Existing legacy owners must be reconciled explicitly;
-- validation intentionally aborts the entire migration if an owner is unmapped.
BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS portal_auth_email_unique_ci
  ON public.portal_auth_users (lower(email));

-- Keep public.client_profiles (corporate CRM) intact. Commerce uses public.profiles.
-- Repoint only the original commerce user_id foreign keys; preserve delete behavior.
DO $$
DECLARE c record; action text;
BEGIN
  FOR c IN
    SELECT con.conname, cl.relname, con.confdeltype
    FROM pg_constraint con
    JOIN pg_class cl ON cl.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = cl.relnamespace
    WHERE con.contype = 'f' AND ns.nspname = 'public'
      AND con.confrelid = 'auth.users'::regclass
      AND cl.relname = ANY(ARRAY['profiles','client_addresses','shopping_carts','orders',
        'payments','invoices','credit_wallets','credit_transactions','subscriptions',
        'subscription_transactions','projects','project_messages','project_attachments',
        'project_deliverables','revision_requests','support_tickets','support_messages',
        'notifications','client_activity_logs'])
      AND pg_get_constraintdef(con.oid) LIKE 'FOREIGN KEY (user_id)%'
  LOOP
    action := CASE c.confdeltype WHEN 'c' THEN 'CASCADE' ELSE 'RESTRICT' END;
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', c.relname, c.conname);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (user_id) REFERENCES public.portal_auth_users(id) ON DELETE %s',
      c.relname, c.conname, action);
  END LOOP;
END $$;

CREATE TABLE IF NOT EXISTS public.portal_registration_invitations (
  token_hash text PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  email text NOT NULL CHECK (email = lower(email)),
  expires_at timestamptz NOT NULL,
  issued_at timestamptz NOT NULL DEFAULT now(),
  issued_by text NOT NULL,
  consumed_at timestamptz,
  consumed_by uuid REFERENCES public.portal_auth_users(id),
  revoked_at timestamptz
);
ALTER TABLE public.portal_registration_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portal_registration_invitations FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.portal_registration_invitations TO service_role;

CREATE OR REPLACE FUNCTION public.dti_register_portal_client(
  p_email text, p_password_hash text, p_first_name text, p_last_name text,
  p_company text, p_phone text, p_verification_hash text, p_verification_expires timestamptz,
  p_invitation_hash text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE u public.portal_auth_users; p public.profiles; invitation public.portal_registration_invitations;
BEGIN
  SELECT * INTO invitation FROM public.portal_registration_invitations
    WHERE token_hash = p_invitation_hash AND email = lower(trim(p_email))
      AND consumed_at IS NULL AND revoked_at IS NULL AND expires_at > clock_timestamp()
    FOR UPDATE;
  IF NOT FOUND OR EXISTS (SELECT 1 FROM public.portal_auth_users WHERE lower(email) = lower(trim(p_email))) THEN
    RAISE EXCEPTION 'Registration not available' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.portal_auth_users(email,password_hash,role,email_verified,
    email_verification_token_hash,email_verification_expires_at)
    VALUES(lower(trim(p_email)),p_password_hash,'client',false,p_verification_hash,p_verification_expires)
    RETURNING * INTO u;
  INSERT INTO public.profiles(user_id,email,first_name,last_name,full_name,company_name,phone)
    VALUES(u.id,u.email,p_first_name,p_last_name,trim(p_first_name || ' ' || p_last_name),
      coalesce(p_company,''),coalesce(p_phone,'')) RETURNING * INTO p;
  INSERT INTO public.credit_wallets(user_id) VALUES(u.id);
  UPDATE public.portal_registration_invitations SET consumed_at=clock_timestamp(), consumed_by=u.id
    WHERE token_hash=p_invitation_hash;
  RETURN jsonb_build_object('user',to_jsonb(u),'profile',to_jsonb(p));
END $$;
REVOKE ALL ON FUNCTION public.dti_register_portal_client(text,text,text,text,text,text,text,timestamptz,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dti_register_portal_client(text,text,text,text,text,text,text,timestamptz,text) TO service_role;

-- Shared fixed window limiter. One row per key, serialized by the unique index.
CREATE TABLE IF NOT EXISTS public.portal_rate_limits (
  key_hash text PRIMARY KEY, window_start timestamptz NOT NULL, hits integer NOT NULL CHECK(hits > 0)
);
ALTER TABLE public.portal_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.portal_rate_limits FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.portal_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.dti_portal_rate_limit(p_key_hash text, p_window_seconds integer, p_max_hits integer)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE n integer; t timestamptz := clock_timestamp();
BEGIN
  IF p_window_seconds NOT BETWEEN 1 AND 86400 OR p_max_hits NOT BETWEEN 1 AND 10000 THEN
    RAISE EXCEPTION 'Invalid limiter configuration';
  END IF;
  INSERT INTO public.portal_rate_limits AS r(key_hash,window_start,hits) VALUES(p_key_hash,t,1)
  ON CONFLICT (key_hash) DO UPDATE SET
    hits=CASE WHEN r.window_start <= t - make_interval(secs=>p_window_seconds) THEN 1 ELSE least(r.hits+1,p_max_hits+1) END,
    window_start=CASE WHEN r.window_start <= t - make_interval(secs=>p_window_seconds) THEN t ELSE r.window_start END
  RETURNING hits INTO n;
  RETURN n <= p_max_hits;
END $$;
REVOKE ALL ON FUNCTION public.dti_portal_rate_limit(text,integer,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dti_portal_rate_limit(text,integer,integer) TO service_role;
COMMIT;

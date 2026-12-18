-- Disposable fixture only. Tests actual SQL, including rollback after a late write failure.
BEGIN;
SET LOCAL ROLE service_role;
INSERT INTO public.portal_registration_invitations(token_hash,email,expires_at,issued_by)
VALUES (repeat('a',64),'acceptance@example.invalid',now()+interval '1 hour','fixture'),
       (repeat('b',64),'rollback@example.invalid',now()+interval '1 hour','fixture'),
       (repeat('c',64),'expired@example.invalid',now()-interval '1 hour','fixture');
DO $$
DECLARE result jsonb; uid uuid;
BEGIN
  result := public.dti_register_portal_client('acceptance@example.invalid','fixture-hash','Test','Client','','',repeat('d',64),now()+interval '1 hour',repeat('a',64));
  uid := (result->'user'->>'id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE user_id=uid AND email='acceptance@example.invalid')
     OR NOT EXISTS(SELECT 1 FROM public.credit_wallets WHERE user_id=uid AND available_credits=0)
     OR NOT EXISTS(SELECT 1 FROM public.portal_registration_invitations WHERE consumed_by=uid) THEN
    RAISE EXCEPTION 'Atomic registration contract failed';
  END IF;
  BEGIN
    PERFORM public.dti_register_portal_client('acceptance@example.invalid','fixture-hash','Test','Client','','',repeat('d',64),now()+interval '1 hour',repeat('a',64));
    RAISE EXCEPTION 'Expected invitation rejection' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  BEGIN
    PERFORM public.dti_register_portal_client('expired@example.invalid','fixture-hash','Test','Client','','',repeat('d',64),now()+interval '1 hour',repeat('c',64));
    RAISE EXCEPTION 'Expected expiration rejection' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN NULL;
  END;
  IF NOT public.dti_portal_rate_limit('fixture',60,2)
     OR NOT public.dti_portal_rate_limit('fixture',60,2)
     OR public.dti_portal_rate_limit('fixture',60,2) THEN
    RAISE EXCEPTION 'Limiter failed';
  END IF;
END $$;
RESET ROLE;
CREATE FUNCTION public.fixture_wallet_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture wallet failure' USING ERRCODE='XX001'; END $$;
CREATE TRIGGER fixture_wallet_failure BEFORE INSERT ON public.credit_wallets FOR EACH ROW EXECUTE FUNCTION public.fixture_wallet_failure();
SET LOCAL ROLE service_role;
DO $$
BEGIN
  BEGIN
    PERFORM public.dti_register_portal_client('rollback@example.invalid','fixture-hash','Test','Client','','',repeat('d',64),now()+interval '1 hour',repeat('b',64));
    RAISE EXCEPTION 'Expected wallet failure' USING ERRCODE='XX000';
  EXCEPTION WHEN SQLSTATE 'XX001' THEN NULL;
  END;
  IF EXISTS(SELECT 1 FROM public.portal_auth_users WHERE email='rollback@example.invalid')
     OR EXISTS(SELECT 1 FROM public.profiles WHERE email='rollback@example.invalid')
     OR EXISTS(SELECT 1 FROM public.portal_registration_invitations WHERE token_hash=repeat('b',64) AND consumed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'Failed registration did not roll back';
  END IF;
END $$;
RESET ROLE;
DO $$ BEGIN
  IF has_function_privilege('anon','public.dti_register_portal_client(text,text,text,text,text,text,text,timestamptz,text)','EXECUTE')
     OR has_function_privilege('authenticated','public.dti_register_portal_client(text,text,text,text,text,text,text,timestamptz,text)','EXECUTE') THEN
    RAISE EXCEPTION 'Registration RPC exposed to browser role';
  END IF;
END $$;
ROLLBACK;

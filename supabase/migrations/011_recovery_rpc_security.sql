-- DTI-AUD-002: preserve data and restrict backend-only privileged RPCs.
BEGIN;
REVOKE ALL ON FUNCTION public.claim_retryable_notifications(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.register_solution_request_with_outbox(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.register_appointment_with_outbox(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.purge_expired_admin_revoked_sessions() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_retryable_notifications(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.register_solution_request_with_outbox(jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.register_appointment_with_outbox(jsonb, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_expired_admin_revoked_sessions() TO service_role;
ALTER FUNCTION public.claim_retryable_notifications(text, integer, integer) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.register_solution_request_with_outbox(jsonb, jsonb) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.register_appointment_with_outbox(jsonb, jsonb) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.purge_expired_admin_revoked_sessions() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.expire_stale_frontdesk_assignments() SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.claim_frontdesk_human_agent(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT) SET search_path = pg_catalog, public, pg_temp;
ALTER FUNCTION public.release_frontdesk_agent_assignment(UUID, TEXT) SET search_path = pg_catalog, public, pg_temp;
-- RLS helper intentionally remains executable by policy callers.
ALTER FUNCTION public.is_ophireum_admin() SET search_path = pg_catalog, public, pg_temp;
INSERT INTO public.schema_migration_metadata (migration_version, description)
VALUES ('011', 'Recovery: explicit backend RPC execution permissions and hardened search paths')
ON CONFLICT (migration_version) DO NOTHING;
COMMIT;

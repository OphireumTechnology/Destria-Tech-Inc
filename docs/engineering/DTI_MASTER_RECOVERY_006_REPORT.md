# Destria Tech Inc — Recovery 006 P1 operational checkpoint (2026-12-18)

**PRODUCTION HOLD.** Recovery 005 hosted CI and disposable PostgreSQL registration passed (run 50248774433). Recovery 006 has source changes, not a production deployment.

| ID | New work | Remaining acceptance |
|---|---|---|
| DTI-007 | DB-backed shared budgets for AI/inquiry/admin login and portal writes; account-specific login/recovery limits | Distributed load, expiry retention/cleanup, WebSocket rate limits |
| DTI-008 | Generic login/email-change responses; durable reset/verification/email change single-use RPC; password reset and session revocation transactional | Timing equalization/durable outbox, all provider-side failure behavior |
| DTI-009 | Correct storage path mapping, quarantine rescan API for administrators, digest check, archive limit/encrypted-archive alert flags | Actual ClamAV installation, signature updates, controlled scanner acceptance and flagged-file review |
| DTI-010 | DB-computed canonical UTC ranges, exclusion constraint replaces incorrect wall-clock uniqueness; timezone-aware availability and reserve-before-calendar reschedule | Existing overlap reconciliation and provider races, cancellation/retry/outbox and calendar live acceptance |
| DTI-011 | Approved proposal locked checkout creates order/payment/invoice/pending wallet credits atomically; verified paid/failed webhook binds original provider transaction; durable credit ledger; refund reserves balance before gateway and finalizes atomically. Super-admin only until independently verified approval exists. | Provider-specific signature/response certification, pending refund recovery, refund-event matching, subscription/project lifecycle and entitlement reversal. Generic refund events intentionally rejected. Do not use live payments yet. |
| DTI-012 | Genuine Chromium client/admin sign-in/navigation and role isolation smoke test against synthetic backend; hosted job configured | Local browser could not start; hosted job pending; actual Supabase-backed browsers and deeper workflows remain |
| DTI-013 | SQL fixture applies all migrations, exercises UTC overlaps, replay, refund reservations, auth tokens and permissions | Hosted run pending; actual existing database migration preflight and rollback |
| DTI-014 | No live microphone/provider call attempted | Staging real microphone consent/start/stop, audio playback, STT/TTS, barge-in and provider failure acceptance |
| DTI-015 | Calendar reschedule no longer mutates provider before DB reservation; unified booking no longer claims sync without event | Staging test mailbox/calendar actual create/update/cancel and correlated receipts |
| DTI-016 | Backup and restore into a second disposable PostgreSQL CI database, re-run acceptance and verify synthetic marker | Hosted job pending; separate real staging backup/restore and RPO/RTO verification |
| DTI-017 | Hosted gates plus this explicit release evidence checklist | Actual production infrastructure, credentials, rollback, readiness and review remain |

## Important limitations and operational safeguards
- Migration 013 replaces the local-time uniqueness index with a UTC overlap exclusion constraint. It normalizes existing records and aborts if invalid or overlapping; never force or remove existing appointments to make the migration succeed. Backup and inspect legacy scheduled slots first.
- Migration 014 uses service-role-only RPCs and requires stable settlement idempotency, a verified provider transaction matching payment currency/amount, and pre-reserved refunds. Unexpected/failed provider refund responses stay pending in durable mode for independent reconciliation; never automatically retry an uncertain refund. Payment gateway transport was not executed against external systems.
- Order, invoice, payment, project detail and subscription reads are now durable. Some non-financial portal operations still inherit local repository behavior (cart, project messaging, tickets, etc.); durable production behavior is not certified. Paid webhook creates a minimal project for a one-time service, not a full project workflow. Generic refund hooks cannot certify partial refund identity; no automatic entitlement clawback implemented.
- Existing flagged uploads cannot be cleared by admin override. Scanner verdict may only release a previously unscanned file if digest and current state match. Missing/failed scanner blocks release.
- Auth account eligibility messaging is uniform, but no claim of timing indistinguishability. Live email sends were not performed.
- Main remains unchanged. No production data or money was modified.

## Staging provider acceptance (human-controlled test targets only)
1. Provision separate staging Supabase/Railway and verified sandbox credentials; confirm project IDs do not match production. Apply migrations on a copy after inspection.
2. Test client/admin invitation login, browsing, denied cross-client requests, authorized quote/checkout, sandbox settlement, duplicate/reordered webhook rejection, refund with stable key and verified provider status. Confirm database ledger/invoice/order correlation. Do not send live funds.
3. Configure maintained ClamAV and fresh definitions; upload harmless known-clean fixture and approved antivirus test fixture, verify quarantine/download/rescan and hash mismatch rejection.
4. In a browser with real microphone permission, exercise voice connect/consent, speech recognition, transcription and audio response, interruption, provider fallback, stop/revocation. Record provider mode and session ID with no private transcript in evidence.
5. Use controlled mailbox and calendar only. Verify email provider acceptance/delivery distinction, idempotent outbox retry, calendar event creation/reschedule/cancellation and DB-to-provider reconciliation.
6. Restore a staged backup to a new isolated target, verify counts, constraints, role isolation, RPO/RTO and rollback steps. Never restore over production.
7. Require exact commit SHA with green hosted source/PostgreSQL/browser checks, no unresolved financial/security P0/P1, approved staging evidence, deployment manifest, secret presence check (never values), rollback target, and explicit production release approval.

Local validation: strict TypeScript, lint, production frontend/backend builds and 54 static routes passed; full Node suite 192/192. Local Chromium executable is unavailable. First hosted run applied migrations and passed SQL fixtures, then failed backup restoration because the runner client was newer than PostgreSQL 16. The browser job failed to launch Chromium. Follow-up pins backup tools to the service container and adds explicit browser debug port and launch diagnostics. Both acceptance gates must pass on the follow-up commit.

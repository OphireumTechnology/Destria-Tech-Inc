# DTI Master Recovery 004 — implementation checkpoint

**Classification:** SOURCE_CODE_REMEDIATION_IN_PROGRESS (not release approved).
**Base:** 35421b39ca230e3bc3556c620ff78652f4b46713.
**Branch:** repair/dti-master-recovery-004.
**Date:** 2026-12-18.

## Evidence
- Previous hosted CI: 41/42 unit tests, 186/187 full tests; expired fixture caused HTTP 400 instead of 201.
- Targeted isolated TypeScript verification: 26/26 passing, including the original voice/appointment failure, strict date and DST checks, and same-session/cross-session replay.
- Python service: 7/7 standard-library CPU-safe unit tests, syntax compilation passed.
- Strict TypeScript, source lint, route validation, frontend and backend builds, static Pages entries and release manifest passed. Main frontend chunk exceeds 500 kB; code splitting remains a performance improvement.
- Test-only egress guard blocks non-loopback fetch and TCP connections; live provider tests were not executed. Complete local suite was not run.
- No hosted database migration, financial transaction, provider credentials, production mail or deployment was used.

## Findings register
| ID | State | Change / remaining acceptance |
|---|---|---|
| 001 | VERIFIED | Future weekday helper and original failing regression passes. |
| 002 | FIXED, pending DB execution | Additive 011 revokes public/anon/authenticated privileged RPC access, grants service role, hardens search paths; confirm deployed grants on isolated PostgreSQL. |
| 003 | PARTIAL | Replay key binds session, confirmation token and appointment payload; store rejects cross-session collisions; isolated regression passes. Legacy session endpoints and token issuance still need comprehensive ownership verification. |
| 004 | VERIFIED | Strict date round-trip, UTC start comparison, invalid timezones, DST ambiguity/nonexistence and reversed intervals rejected. |
| 005 | PARTIAL | Public appointment reserves database record before external mutation, provider event ID deterministic, replay uses persisted status. Durable reconciliation, UTC conflict constraint, legacy booking and rescheduling still need work. |
| 006 | FIXED | Async rejection wrapper on application and portal registration, focused test passes; broader failure injection pending. |
| 007 | PARTIAL | Production protected portal routes require verified email. Invitation issuance/redemption, account enumeration, suspension/admin controls and UI remain. |
| 008 | FIXED | Supabase transactional fallbacks fail closed in production, malformed RPC results rejected; isolated DB failure injection pending. |
| 009 | PARTIAL | Xendit/PayPal pending refund not treated as completed, HTTP 202 for pending and unknown result fails. Provider-specific webhook verification, ledger reconciliation and sandbox acceptance remain. |
| 010 | OPEN | Distributed rate limiter and replica tests remain. |
| 011 | OPEN | Scanner integration and proof of safe release remain. Existing quarantine retained. |
| 012 | FIXED | npm lockfile and deterministic CI install; hosted clean install pending. |
| 013 | FIXED | strict compiler option enabled, local typecheck passes. |
| 014 | PARTIAL | CI migration source inventory now covers 011; isolated clean/upgrade SQL execution and role tests remain. |
| 015 | PARTIAL | Python syntax and unit CI job added; dependencies/model/container/API contract tests remain. |
| 016 | OPEN | Authenticated browser E2E and mobile/accessibility acceptance. |
| 017 | BLOCKED_EXTERNAL | Live staging calendar/email/voice/provider acceptance, backup restore, hardware and authorized credentials required. |
| 018 | PARTIAL | This checkpoint records current evidence; full acceptance package must be updated after all gates pass. |

## Additional discovery
The checked-in base schema defines client_profiles without the user_id and several profile fields expected by SupabasePortalRepository.createUser. Migration 002's credit_wallets references auth.users while migration 003 defines portal_auth_users. No verified migration reconciles those contracts in this checkpoint. Do not apply an assumed FK replacement to production. Establish isolated clean/upgrade schema acceptance and resolve identity/profile/wallet contracts before enabling invitation registration or releasing production commerce.

Seven older open PRs (#3, #4, #5, #8, #9, #10, #11) were inventoried; not merged blindly because overlapping changes and independent evidence remain to be reconciled.

## Rollback and release
Review/merge only after all required gates pass and owner approval. Reverting the reviewed source changes is possible through Git history; do not restore insecure RPC permissions or roll back a database by deleting records. Migration 011 changes grants and search paths only. Production migration execution is separately gated.

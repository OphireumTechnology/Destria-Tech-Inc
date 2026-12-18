# DTI Master Recovery 005 — checkpoint, 2026-12-18

Status: **SOURCE CHECKPOINT — HOLD PRODUCTION**. This extends the recovery 004 candidate and preserves the current main branding addition. Do not apply migration 012 to production before a backup, actual data owner reconciliation, and isolated PostgreSQL acceptance.

| ID | Status | Evidence / next gate |
|---|---|---|
| DTI-001 | Source repaired | Portal uses commerce `profiles` and `client_addresses`; CRM `client_profiles` preserved. Existing CRM records are not automatically copied. |
| DTI-002 | Source repaired, migration unverified | 012 retargets commerce user foreign keys to portal_auth_users transactionally; existing unmapped owners cause migration failure rather than deleting data. |
| DTI-003 | Source repaired | One service-only RPC creates auth/profile/wallet and consumes invitation; database rollback fixture added. Sessions/email follow separately. |
| DTI-004 | Source repaired for durable/production | Admin API POST /api/admin/portal/invitations issues email-bound 24-hour token once; registration requires it and UI accepts it. Local development fixtures retain open registration; no production override. |
| DTI-005 | Partial | Unified/voice session creation no longer mints tokens for arbitrary caller IDs. Production legacy dossier and chat/voice process routes require ownership proof. Legacy live WebSocket and confirmation routes still need review and live browser acceptance. |
| DTI-006 | Partial | Main reconciled locally; full test suite and isolated SQL workflow added to recovery CI. No main merge or deployment yet. |
| DTI-007 | Partial | PostgreSQL shared auth rate-limit RPC; other API limits, expiry cleanup, proxy and distributed load validation remain. |
| DTI-008 | Partial | Generic durable registration failures, uniform recovery responses and dummy password verification for unknown accounts. Email-change and timing/outbox side channels remain. |
| DTI-009 | Partial | Local ClamAV stdin scanning adapter, strict quarantine on incomplete scans, restricted manual clean verdict, and clean-file integrity check. Scanner deployment, signature freshness, rescan workflow and live acceptance remain open. |
| DTI-010 | Open | UTC interval overlap, provider concurrency and reconciliation acceptance. |
| DTI-011 | Open | Provider webhook/refund reconciliation, durable ledger and commerce methods. |
| DTI-012 | Partial | HTTP integration and full regression suites pass; real authenticated browser acceptance not executed. |
| DTI-013 | Partial | CI PostgreSQL service applies migrations and runs rollback/permission assertions; hosted result pending. |
| DTI-014 | Blocked / external | Microphone and AI provider staged live acceptance. |
| DTI-015 | Blocked / external | Staged email/calendar acceptance using controlled recipients/calendar. |
| DTI-016 | Open | Restore a verified backup into an isolated environment. No production restoration attempted. |
| DTI-017 | Open | Infrastructure certification requires hosted CI, applied migrations, provider/portal acceptance, and rollback evidence. |

## Additional release blocker
SupabasePortalRepository still inherits several commerce and financial methods from the local repository. Only the wallet read was made durable in this checkpoint. Do not certify payment, wallet mutation, order, billing, or project persistence until every inherited operation is replaced or deliberately failed closed. No production secrets or customer data were accessed or altered.

## Invitation operations
Authenticated admin may POST JSON {"email":"client@example.invalid"} to /api/admin/portal/invitations with existing admin auth and CSRF requirements. Deliver returned token privately to that client; token is returned once, stored only as SHA-256, expires in 24 hours, and consumption is part of registration. No live invitations were issued during this work.

## Local evidence
TypeScript and lint pass; full network-guarded Node tests 192/192. SQL acceptance must run in a disposable CI database. Real provider calls are not part of the offline suite.

Scanner configuration: install a trusted and maintained ClamAV scanner on the backend, update its signatures, set PORTAL_CLAMSCAN_PATH to its absolute executable path, and test in staging. Missing or failed scanner retains quarantine. Existing quarantined files need a separately controlled rescan workflow.

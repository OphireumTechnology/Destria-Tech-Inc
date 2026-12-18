# DESTRIA TECH INC — Development Portfolio & Architecture

**Repository:** [OphireumTechnology/Destria-Tech-Inc](https://github.com/OphireumTechnology/Destria-Tech-Inc)  
**Documentation date:** 2026-12-18  
**Scope:** Repository-observed implementation and pre-existing engineering reports. This is documentation, not a new verification run.

![Destria technology ecosystem](./assets/destria-enterprise-banner.svg)

## 1. Product boundaries

The repository implements a public corporate presence, enterprise service portfolio, client portal, administrative console, conversational AI front desk and associated backend support services. The implementation spans the application source, service integrations, database migration scripts, workflow definitions and test suites.

| Layer | Code locations | Responsibility |
| --- | --- | --- |
| Corporate public UI | `src/App.tsx`, `src/components/`, `src/data/` | Service catalog, marketing pages, portfolio, corporate profile and governance content |
| Client portal | `src/portal/`, `src/config/routes.ts` | Authenticated workspace and client service journeys |
| Executive portal | `src/admin/`, `src/server/auth.ts` | Administrative access, review and governance workflows |
| Front Desk UI | `src/components/frontdesk/`, `src/components/consultant/` | Text/voice experiences, consultation, intake and escalation |
| API and orchestration | `server.ts`, `src/server/app.ts`, `src/server/frontDeskUnifiedGateway.ts` | Express API, AI tools, validation, voice bridges, operational integration |
| Persistence | `src/server/db/`, `supabase/migrations/` | PostgreSQL-backed records and access policies |
| Operations | `.github/workflows/`, `scripts/`, `tests/` | Build verification, security checks, deployment support |

![System topology](./assets/destria-system-topology.svg)

### Logical request lifecycle

1. Public web routes offer corporate information and guided service discovery.
2. AI conversational routes process bounded inquiries and use explicit tool contracts.
3. Stateful requests cross an Express boundary before interacting with persistence and third-party providers.
4. Authorized client and administrative views expose their respective records and workflows.
5. Human review governs formal proposals and material client commitments.

## 2. AI Front Desk and enterprise discovery

The feature inventory tracks **26 capabilities** with concrete frontend and backend anchors: public receptionist, natural and multilingual dialogue, voice sessions, knowledge retrieval, requirement capture and versioning, preliminary architecture/masterplan creation, client confirmation, durable inquiry, appointment requests, human escalation and executive review.

See [complete feature inventory](./engineering/DTI_COMPLETE_FEATURE_INVENTORY.md) for exact route-to-test mapping.

![Governed discovery flow](./assets/destria-engagement-flow.svg)

**Safety and commercial controls documented in the codebase:** explicit client review before submission; single-use confirmation patterns; owner-scoped client data; administrative RBAC; no generated fixed-price quotations; separation between AI recommendations and executive approval.

## 3. Client and executive journeys

The route registry defines client flows for registration/login, dashboard, services, store, cart, proposals, inquiries, orders, projects, messages, subscriptions, invoices, payments, files, support and settings. Route registration alone does not prove that every external payment or notification integration is operational.

The executive area contains an admin login, dashboard, appointment management, AI front-desk review and audit-oriented screens. Deployment approval requires hosted authorization testing; see the [release gates](./engineering/DTI_FINAL_RELEASE_APPROVAL_PACKAGE.md).

## 4. Engineering & quality controls

Primary scripts are declared in [package.json](../package.json):

```bash
npm install
npm run typecheck
npm run lint
npm run test
npm run build
npm run build:server
npm run verify:routing
```

The existing November 2026 report records `184 / 184` tests passing in its documented verification environment, plus source/security/build checks. These are **historical reported results**, not freshly executed checks. The report classifies the work as **CI_VALIDATED**, with external provider and hosted acceptance gates still outstanding at the time of writing.

Useful source-backed references:

- [Walkthrough and verification evidence](../walkthrough.md)
- [Client journey verification](./engineering/CLIENT_JOURNEY_E2E_VERIFICATION.md)
- [Front Desk architecture](./engineering/FRONTDESK_ARCHITECTURE.md)
- [Front Desk API contract](./engineering/FRONTDESK_API_CONTRACT.md)
- [Database validation](./engineering/DATABASE_VALIDATION_REPORT.md)
- [Security acceptance](./engineering/DTI_SECURITY_ACCEPTANCE_REPORT.md)
- [Release approval package](./engineering/DTI_FINAL_RELEASE_APPROVAL_PACKAGE.md)

## 5. Deployment boundary and status

The intended infrastructure separates a statically built frontend from the API backend, with PostgreSQL persistence and provider integrations. Frontend assets may be deployed to GitHub Pages; the backend requires a capable Node hosting environment (e.g., Railway). The existing application supports a production server bundle.

Before declaring full production readiness, verify: GitHub CI on the target commit, live API/DNS/TLS, applied database migrations and RLS, provider configuration, actual voice/microphone testing, Resend delivery, calendar lifecycle, hosted end-to-end flows, backup recovery and signed executive approval. Treat [the release approval package](./engineering/DTI_FINAL_RELEASE_APPROVAL_PACKAGE.md) as the acceptance checklist, then update it with new evidence.

> **Legacy material:** Some older `DEPLOYMENT.md` descriptions refer to OPHIREUM NETWORK / older hosts. They should not be treated as authoritative for the Destria brand. Prefer the newer DTI-specific engineering documents and the route/corporate configuration source.

## 6. Visual design system

| Design token | Value | Meaning |
| --- | --- | --- |
| Midnight navy | `#0B1F3B` | Foundation and executive presentation |
| Graphite | `#111827` | Content surfaces and controlled contrast |
| Electric cyan | `#00C2C7` | Network activity, links and technical accents |
| Metallic gold | `#D4AF37` | Brand distinction, approvals and highlights |
| Silver | `#F3F4F6` | Accessible neutral content |

The interactive website already uses a network canvas and subtle hover transitions. Visuals added under `docs/assets/` are **portable self-contained SVGs** specifically for GitHub Markdown: one editorial banner, two architectural illustrations and one lightweight animated network. They are decorative/diagrammatic and do not represent runtime monitoring or live data.

**Accessibility:** Text labels remain available when images fail; illustrations use accessible alt text in Markdown; the animated SVG honors `prefers-reduced-motion`. Do not make motion essential to understanding workflow steps.

## 7. Recommended continued work

- Refresh legacy deployment references and reconcile current host-specific variables.
- Commission isolated hosted staging and complete the existing external release gates.
- Add real captured product screenshots after environment review, masking confidential client data.
- Automate documentation drift checks alongside CI, particularly the route inventory and migration index.
- Maintain explicit implementation/verified/hosted statuses per feature to avoid overstating service readiness.

---

**Corporate site:** https://destriatech.com/  
**Contact:** info@destriatech.com  
**Operating identity:** DESTRIA TECH INC / DESTRIA NETWORK

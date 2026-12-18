<div align="center">

<img src="./public/branding/destria-logo-master.png" alt="DESTRIA TECH INC corporate emblem" width="118" />

# DESTRIA TECH INC
### Engineering Intelligent Solutions. Empowering Enterprise Transformation.

**DESTRIA NETWORK · Enterprise Software · AI Automation · Cloud Systems · Security Engineering**

[**Corporate Website**](https://destriatech.com/) · [**Explore Portfolio**](https://destriatech.com/portfolio) · [**Corporate Profile**](https://destriatech.com/corporate-profile) · [**AI Front Desk**](https://destriatech.com/ai-frontdesk) · [**Engineering Documentation**](./docs/PORTFOLIO_AND_ARCHITECTURE.md)

<img src="./docs/assets/destria-intelligence-motion.gif" alt="Animated Destria Network intelligence core with rotating orbital paths and flowing data signals" width="100%" />

[View static enterprise banner](./docs/assets/destria-enterprise-banner.svg)

<sub>Source-backed technology portfolio • Documentation refresh: December 2026</sub>

</div>

---

## The enterprise technology platform

**DESTRIA TECH INC (DTI)** is the Wyoming-based corporate technology organization behind **DESTRIA NETWORK**. This repository contains the source for its public corporate experience and integrated enterprise platform: a service showcase, technical portfolio, AI front desk, consultation workflows, authenticated client experiences, and an administrative console.

The platform is designed around **customized enterprise engagements**. Solutions are scoped through consultation, requirements discovery, technical assessment, and authorized proposals rather than advertised fixed prices.

> **Development transparency:** The repository provides implemented application code, automated test coverage, and engineering evidence. **It is not a declaration of fully commissioned production services.** Hosted acceptance and live third-party integrations are separately gated in the [release documentation](./docs/engineering/DTI_FINAL_RELEASE_APPROVAL_PACKAGE.md).

## Experience gallery

<table>
<tr>
<td width="50%"><img src="./public/branding/corporate-profile-cover.webp" alt="Official Destria corporate profile cover" width="100%"/></td>
<td width="50%"><img src="./docs/assets/destria-system-topology.svg" alt="Diagram showing Destria public experience, API and integrations" width="100%"/></td>
</tr>
<tr>
<td align="center"><sub>Corporate identity & executive profile</sub></td>
<td align="center"><sub>Enterprise architecture & service orchestration</sub></td>
</tr>
</table>

## Platform capabilities

| Experience | Implemented repository area | Explore |
| --- | --- | --- |
| **Corporate website and portfolio** | Public sections, technology service catalog, branded experiences, governance and downloadable resources | [Web app](./src/App.tsx) · [Portfolio](./src/components/PortfolioSection.tsx) |
| **AI front desk and voice interfaces** | Conversational workflows, session management, tool validation, voice bridges, escalation and consultation flow | [Frontend](./src/components/frontdesk) · [Backend](./src/server/frontDeskUnifiedGateway.ts) |
| **Client workspace** | Portal routes for inquiries, proposals, projects, messages, files, invoices and account management | [Client portal](./src/portal) · [Route registry](./src/config/routes.ts) |
| **Executive administration** | Role-protected dashboard and front-desk review workflow | [Admin app](./src/admin) · [Authentication](./src/server/auth.ts) |
| **Backend & persistence** | Express gateway, API services, PostgreSQL/Supabase migrations, controlled email and calendar integration points | [API](./src/server/app.ts) · [Migrations](./supabase/migrations) |
| **Quality & release controls** | Unit, integration, security tests, routing checks, build jobs and release gates | [Tests](./tests) · [CI](./.github/workflows/ci.yml) |

## How the system fits together

<img src="./docs/assets/destria-system-topology.svg" alt="Technical architecture diagram for the Destria platform" width="100%" />

The browser application uses **React 19, React Router 7, TypeScript, Tailwind CSS 4 and Vite 8**. The server uses **Express, Node.js, WebSocket bridges and service modules**. Data and access workflows integrate with **Supabase/PostgreSQL**. The code includes integration points for **Google GenAI, Resend, and Google Calendar**, but those services require valid hosted configuration and independent acceptance before production claims are made.

[Read the full architecture and delivery notes](./docs/PORTFOLIO_AND_ARCHITECTURE.md).

## AI-powered client discovery

<img src="./docs/assets/destria-engagement-flow.svg" alt="AI discovery and executive review workflow" width="100%" />

1. A visitor selects a service or begins a text/voice consultation.
2. The front desk gathers and clarifies requirements, using governed knowledge and tools.
3. The client reviews information and explicitly authorizes an inquiry or booking.
4. Authorized records progress to executive review, technical assessment and a formal proposal.
5. Approved work moves through project delivery and human-supervised follow-through.

The workflow illustrates the **designed application journey**, not a claim that every connected external provider is live.

## Technology & engineering

`React` · `TypeScript` · `Vite` · `Tailwind CSS` · `Motion` · `Express` · `Node.js` · `WebSockets` · `Supabase` · `PostgreSQL` · `Google GenAI` · `Resend integration` · `GitHub Actions`

### Local setup

Requires a supported Node.js runtime, npm, and credentials for the services you intentionally enable. Never commit secret values.

```bash
npm install
cp .env.example .env
npm run dev
```

On Windows PowerShell, replace `cp` with `Copy-Item .env.example .env`. Populate only the environment variables required by your deployment mode; use the [configuration guide](./docs/engineering/DTI_EXTERNAL_CONFIGURATION_GUIDE.md).

### Engineering checks

```bash
npm run typecheck
npm run lint
npm run test
npm run build
npm run build:server
npm run verify:routing
```

**Historical evidence:** The [November 2026 completion report](./walkthrough.md) records 184/184 passing automated tests and a **CI_VALIDATED** classification in that verification environment. This README update **does not rerun those tests or certify current production readiness**.

## Documentation library

| Document | Focus |
| --- | --- |
| [Portfolio & system architecture](./docs/PORTFOLIO_AND_ARCHITECTURE.md) | Product modules, visual design, AI journey, data flows, engineering practices and release state |
| [Feature inventory](./docs/engineering/DTI_COMPLETE_FEATURE_INVENTORY.md) | 26 Front Desk capabilities, routes, implementations and provider dependencies |
| [API route inventory](./docs/engineering/API_ROUTE_INVENTORY.md) | Backend endpoint reference |
| [Release approval package](./docs/engineering/DTI_FINAL_RELEASE_APPROVAL_PACKAGE.md) | External commissioning gates and sign-off requirements |
| [Security verification walkthrough](./walkthrough.md) | Prior test evidence and security validation |
| [Deployment guidance](./docs/engineering/PRODUCTION_HOSTING_AND_DNS_REPAIR_GUIDE.md) | Hosting, DNS and operational preparation |
| [Corporate profile PDF](https://destriatech.com/documents/destria-tech-inc-corporate-profile.pdf) | Official corporate materials |

## Visual identity & motion

The corporate digital experience uses **midnight navy, graphite, electric cyan, and metallic gold** with animated network imagery and purposeful micro-interactions. The website already includes canvas-based blockchain/network motion and animated technology components. The hero above is a self-contained **60-frame animated GIF** with a six-second looping network visualization. It requires no scripts, external image service, or live data. A [static banner](./docs/assets/destria-enterprise-banner.svg) is available for viewers who prefer reduced motion. The supplementary SVG below illustrates network connectivity.

<img src="./docs/assets/destria-motion-network.svg" alt="Subtle animated Destria Network node connectivity" width="100%" />

## Leadership & contact

**Founder & CEO:** Desmond Hinds  
**Chief Technology Officer:** Leodenis Languisan  
**Headquarters:** 30 N Gould St #6082, Sheridan, Wyoming 82801, USA  
**Website:** https://destriatech.com/  
**Email:** info@destriatech.com  
**Telephone:** +1 (307) 419-4277

---

<div align="center">
<strong>DESTRIA TECH INC · DESTRIA NETWORK</strong><br/>
<sub>Built for secure, intelligent, human-supervised enterprise transformation.</sub>
</div>

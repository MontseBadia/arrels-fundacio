# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **People living on the street in Barcelona** — need practical, understandable, up-to-date information to meet immediate basic needs (sleeping, eating, hygiene/showers, luggage storage, resting, legal/social guidance, employment support, harm reduction, healthcare). Many lack a smartphone, mobile data plan, digital skills, or fluency in Catalan or Spanish.
2. **Professionals and volunteers from Arrels Fundació and other social organizations** — consult the guide to advise people living on the street in person (1,101 people guided by Arrels in 2025) and generate tailored printed resource sheets during support sessions.
3. **General public** — citizens who know or meet someone living on the street and want reliable guidance on direct-access resources.
4. **External resource organizations** — entities listed in the guide that update their own services, hours, and access conditions or propose new listings without needing an account.
5. **Arrels staff maintaining the guide** — collect updates (including live telephone verification calls), review diffs against published records, edit/structure schedules, validate and publish changes, and track review freshness over time.

## Product Purpose

*Guía de Calle Barcelona* (*Sobrevivir en la calle en Barcelona*) replaces Arrels Fundació's fragmented manual workflow (Jotform + Excel + Word + manual WordPress updates) with one validated single source of truth feeding three connected capabilities: internal/external resource management with human validation, an offline-first public digital street guide, and automatic black-and-white printable PDF generation.

- **Current stage**: Phase 1 Hackathon MVP and demo (*Hack the Map* by Arrels Fundació, Python Barcelona, and Capitole), designed to evolve toward a sustainable production handoff to Arrels.
- **Definition of success**: Arrels staff spend less time copying data between tools and more time supporting people; digital and printed guides stay synchronized from one validated dataset; and people living on the street receive accurate, actionable information without wasted journeys.

## Positioning

- **Direct-access only in public outputs**: Unlike general Barcelona social resource directories where most services require a social-worker referral, Arrels' public guide and generated PDFs exclusively surface `direct_access` services, while keeping `referral_required` services stored internally in the backoffice for staff reference.
- **Human-validated single source of truth across offline digital and tailored paper**: Automation eliminates manual re-entry across tools without ever replacing Arrels staff validation. One validated dataset drives both a zero-friction offline-first PWA and on-demand print-ready PDFs (full, filtered, or manually selected) with numbered maps and a static QR code bridging paper back to live digital updates.

## Operating Context

- **Street and field usage**: Consulted on basic mobile phones with limited or no internet connectivity; paper PDFs are printed and handed out during open-center and street-outreach sessions.
- **Web entry points**: Standalone public PWA at `/`, embeddable route at `/embed` for integration with `https://www.arrelsfundacio.org/es/guia-practica/`, authenticated staff workspace at `/backoffice`, and account-free external forms via revocable token links (`/actualizar/[token]`) and new-resource proposals (`/actualizar/nuevo`).
- **Verification and triage rituals**: Live phone updates (*Qui truca*) recorded in `/backoffice`; external submissions enter `pending_review` without altering published records and are triaged in a review inbox ordered first by largest weighted `diffScore` against the current published snapshot.

## Capabilities and Constraints

- **Non-negotiable business invariants**:
  1. Only `direct_access` and `active` services belonging to `active`, published centers appear in the public guide and PDF (`referral_required` stays internal).
  2. The Social Services block (`SIS`, `SAIER`, `CUESB`) remains always visible in both the public guide and every generated PDF regardless of active filters.
  3. Strict public vs. internal data boundary: internal caller/contact fields (`internal_*`), internal notes, edit tokens, drafts, and `pending_review` proposals must never leak into public endpoints, offline caches, external pre-filled forms, or PDFs.
  4. Mandatory human validation: neither internal drafts nor external form submissions auto-publish; every publication creates an immutable version snapshot.
  5. Soft-toggle activation/deactivation: deactivating a center or service preserves all records and publication history.
- **Privacy and security**: Zero registration, login, or personal data (PII) collection on the public guide and PDF download; authenticated access required for `/backoffice`.
- **Operational and technical constraints**:
  - Financial and technological sustainability for a non-profit: free/open-source/low-cost dependencies, simple day-to-day maintenance without permanent specialist profiles, and straightforward data export/migration.
  - Offline-first public catalog (`< 200 KB` JSON payload), client-side local *"Abierto ahora"* evaluation from structured schedules, interactive online map plus `< 1 MB` local 10-district Barcelona vector fallback, and bidirectional URL query-parameter persistence for filters.
  - Server-side black-and-white print-ready PDF generation (`pdfkit` + `qrcode`, avoiding heavy browser binaries) including generation date, numbered map paired 1-to-1 with center index, always-included Social Services block, and a static QR code (`NEXT_PUBLIC_GUIDE_URL`).
  - Languages in Phase 1: Catalan and Spanish (extensible i18n architecture).
  - External route naming and terminology: 10 Barcelona districts (auto-derived from coordinates and editable) and 10 service categories (`dormir`, `descansar`, `alimentacion`, `higiene`, `consigna`, `asesoramiento`, `insercion_laboral`, `drogodependencias`, `atencion_sanitaria`, `otros`), including multi-location itinerant services.
- **Deferred Phase 1 non-goals**: Automated periodic email/cron reminders to entities, backoffice coverage analytics/heatmaps, AI translation to additional languages (EN/FR/AR), multiple PDF layouts or dynamic filtered QR codes, and turn-by-turn in-app routing (delegated to external Google Maps links).
- **Explicitly undecided product facts**:
  - Post-hackathon production hosting target and long-term staff account management beyond the Phase 1 demo credentials.
  - Final production destination URL for `NEXT_PUBLIC_GUIDE_URL` (currently defaults to `https://www.arrelsfundacio.org/es/guia-practica/`).
  - Whether the official hashtag slogan localizes per active language (`#ningúdormintalcarrer` in Catalan vs. `#nadiedurmiendoenlacalle` in Spanish).
  - Formal WCAG conformance level target.

## Brand Commitments

- **Organization**: Arrels Fundació (supporting people living on the street in Barcelona since 1987; `www.arrelsfundacio.org`; Riereta 24, baixos, 08001 Barcelona; `+34 934 412 990`).
- **Slogans in official brief**: `#nadiedurmiendoenlacalle` (Spanish) and `#ningúdormintalcarrer` (Catalan).
- **Binding brief commitments**: Include the Arrels Fundació logo and slogan; align with Arrels corporate identity; ensure all published guide information remains fully legible when printed in black and white; prioritize informational usefulness over decorative elements; and use plain, respectful, factual language.

## Evidence on Hand

- Official challenge brief: [EN Hack-the-Map_Arrels-Challenge_Street-Guide_EN.pdf](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/docs/EN%20Hack-the-Map_Arrels-Challenge_Street-Guide_EN.pdf) (7 years publishing the practical guide, 40 public and private resources, 76 basic services in the latest edition, 1,101 people sleeping rough guided by Arrels in 2025).
- Source dataset: [BDD Recursos - Guia de carrer.xlsx](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/docs/local/BDD%20Recursos%20-%20Guia%20de%20carrer.xlsx) (222 Jotform rows, 172 columns).
- Architecture and domain documentation: [plan.md](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/work/arrels-street-guide-mvp/plan.md), [decisions-and-questions.md](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/work/arrels-street-guide-mvp/decisions-and-questions.md), [domain-model/index.md](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/topics/domain-model/index.md), [frontoffice/index.md](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/topics/frontoffice/index.md), and [backoffice/index.md](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/topics/backoffice/index.md).
- Existing Next.js application (`src/app/`, `src/backend/`, `src/components/`, `src/lib/`), SQLite database (`data/arrels.sqlite`), and PWA assets (`public/manifest.webmanifest`, `public/sw.js`).
- **Confirmed absences (do not fabricate)**: Official Arrels logo artwork file (current `src/components/shared/ArrelsLogo.tsx` uses a custom placeholder SVG), official Arrels visual identity manual PDF, and the printed street guide PDF (referenced on p. 12 of the challenge brief, not present in `docs/`), as well as user testimonials, press quotes, or production usage analytics.

## Product Principles

1. **Reliability over automation**: Verification by Arrels staff is mandatory; faster data collection must never compromise accuracy for people traveling across Barcelona on foot.
2. **Direct access, zero friction, zero surveillance**: Public guidance requires no account, collects no personal data, and surfaces only resources usable without a social-worker referral.
3. **One validated truth across digital and paper**: Every update published in the backoffice drives both the offline digital guide and printed sheets with zero manual duplication.
4. **Safety nets stay unhidden**: Mandatory Social Services (`SIS`, `SAIER`, `CUESB`) remain visible across every filter state and every generated printout.
5. **Built for NGO longevity**: Simple workflows, open technologies, and clean data portability so Arrels can operate and evolve the tool sustainably after the hackathon.

## Accessibility & Inclusion

- Intuitive navigation requiring no advanced technical knowledge for both guide users and backoffice editors.
- Responsive behavior across basic mobile phones, tablets, and desktops, with full offline consultation once cached.
- Plain language, readable sizing, strong visual contrast, and icons always paired with text labels so meaning never depends solely on color.
- Print-ready black-and-white PDF output for people without smartphones or mobile data, plus clear visual indicators for women-specific services and pet policies.
- Formal WCAG conformance target remains undecided.

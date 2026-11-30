# Guía de Calle Barcelona

Event: [Hack the Map](https://www.techbarcelona.com/en/event/hack-the-map-hackaton-solidario-para-arrels-fundacio/)

An offline-first street guide for Barcelona, built by our team to help people find practical, direct-access services. The guide is available in Catalan and Spanish, works on mobile devices, and can generate print-ready PDFs.

> **Project status:** Phase 1 MVP / hackathon demo. Production hosting and operational handoff are not yet defined.

## What it does

- Lets the public find services by category, district, and practical needs, with an interactive map and offline support.
- Keeps the public guide focused on active, direct-access services; referral-only information stays internal.
- Provides a staff backoffice for maintaining records, reviewing proposed updates, and publishing validated changes.
- Generates black-and-white PDFs for printing.
- Includes an embeddable guide at `/embed` and account-free update/proposal forms for listed organizations.

## Run locally

**Requirements:** Node.js 20 LTS and npm.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The SQLite database is created automatically at `data/arrels.sqlite` by default.

Set a unique `AUTH_SECRET` in `.env.local` for local backoffice use. Never use the example secret in a deployed environment. To load the legacy spreadsheet into your local database, run:

```bash
npm run import:excel
```

This imports `docs/local/BDD Recursos - Guia de carrer.xlsx` into the database selected by `DATABASE_PATH`. Back up any existing database before importing.

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `DATABASE_PATH` | SQLite database file path | `data/arrels.sqlite` |
| `AUTH_SECRET` | Secret used to sign backoffice sessions | Development placeholder in `.env.example` |
| `NEXT_PUBLIC_GUIDE_URL` | Public guide URL encoded in generated PDFs | `https://www.arrelsfundacio.org/es/guia-practica/` |

Optional integrations and runtime settings include `COOKIE_SECURE`, `GOOGLE_PLACES_API_KEY`, `GEOCODER_USER_AGENT`, `GEOCODER_NOMINATIM_URL`, `GEOCODER_OVERPASS_URLS`, `PDF_TILE_CACHE_DIR`, and `PDF_TILES_OFFLINE`.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run start` | Serve the production build |
| `npm run typecheck` | Check TypeScript types |
| `npm test` | Run the test suite |
| `npm run import:excel` | Import the legacy spreadsheet into SQLite |
| `npm run prefetch:pdf-tiles` | Prefetch map tiles used in PDF generation |

## Project layout

- `src/app/` — Next.js pages and API routes
- `src/backend/` — domain, application, and infrastructure code
- `src/components/` — frontoffice, backoffice, and shared UI
- `src/lib/` — guide, offline, and localization utilities
- `public/` — PWA assets, icons, and branding
- `docs/` — source materials for the guide
- `tests/` — Vitest tests

See [`PRODUCT.md`](PRODUCT.md) for product goals, constraints, and operating context.

## Data and privacy

The public guide is intended to show only active services at active, published centers. Referral-only services, internal notes, staff/contact details, drafts, and pending proposals must remain private. Treat the local SQLite database and source spreadsheets as operational data: do not publish or commit them without authorization and review. Public use requires no account.

## License

No license is currently specified in this repository. Contact Arrels Fundació before redistributing or reusing the project.

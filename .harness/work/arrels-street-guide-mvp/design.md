# Diseño Técnico — Guía de Calle Arrels Fundació (Fase 1 MVP)

**Change ID**: `arrels-street-guide-mvp`  
**Topics base**:
- [domain-model](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/topics/domain-model/index.md)
- [backoffice](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/topics/backoffice/index.md)
- [frontoffice](file:///Users/alejandrogarciaserna/Documents/github/arrels-fundacio/.harness/topics/frontoffice/index.md)

---

## 1. Arquitectura Backend: Hexagonal (Puertos y Adaptadores) + DDD

El backend en `src/backend/` aplica **Domain-Driven Design (DDD)** y **Arquitectura Hexagonal estricta**, garantizada además por un check determinista Tier 1 (`hexagonal-boundaries` en `.harness/checks.yaml`):

- **Regla de dependencia hacia adentro**:
  - `domain/` y `application/` son **TypeScript puro**. Tienen prohibido importar `better-sqlite3`, `next/*`, `pdfkit`, `xlsx` o `src/backend/infrastructure/**`.
  - La infraestructura (`src/backend/infrastructure/**` y `src/backend/auth/infrastructure/**`) implementa los **Outbound Ports** definidos en el dominio.
  - Los Route Handlers de Next.js (`src/app/api/**`) son **Inbound Adapters finos**: validan input HTTP, invocan el *Use Case* desde el container de su vertical y traducen `DomainError` a códigos HTTP (`401`/`404`/`400`/`422`).

```text
src/backend/
  shared/domain/                        # Shared Kernel puro
    errors/DomainError.ts               # DomainError, NotFoundError, UnauthorizedError, InvariantViolationError, ValidationError
    value-objects/Policies.ts           # ServiceCategory, AccessType, SocialServicesBlock, WomenPolicy, PetPolicy, AppointmentPolicy
    value-objects/District.ts           # BarcelonaDistrictId, polígonos 10 distritos, resolveDistrict(), ejes y metro
    value-objects/Schedule.ts           # Schedule VO, isServiceOpenAt(), formatSchedule(), parseFreeTextSchedule()

  catalog/                              # Bounded Context: Street Guide Catalog
    domain/
      types.ts                          # Tipos canónicos (Center, Service, PublicCenter, PublicCatalog, Revision, Snapshot)
      schemas.ts                        # Esquemas Zod de validación de dominio
      entities/CenterAggregate.ts       # Aggregate Root: invariantes de proyección pública, soft-toggle, token externo
      entities/RevisionEntity.ts        # Entity con guardas de transición de estado
      entities/SnapshotEntity.ts        # Snapshot histórico inmutable
      services/CenterDiffService.ts     # Domain Service: computeCenterDiff(), diffScore y sortPendingRevisions()
      ports/
        CenterRepository.ts
        RevisionRepository.ts
        SnapshotRepository.ts
        PdfGeneratorPort.ts
        SpreadsheetReaderPort.ts
    application/
      import/ImportLegacyExcelUseCase.ts
      backoffice/                       # Use Cases Backoffice + Formulario Externo (T2)
      frontoffice/                      # Use Cases Catálogo Público + PDF (T3)

  auth/                                 # Bounded Context: Backoffice Auth (T2)
    domain/                             # StaffUser + Ports (Repository, PasswordHasher, SessionToken)
    application/                        # LoginStaffUseCase, VerifySessionUseCase
    infrastructure/                     # SqliteStaffUserRepository, ScryptPasswordHasher, HmacSessionTokenService

  infrastructure/                       # Outbound Adapters & Composition Roots
    persistence/sqlite/                 # SqliteConnection, SqliteSchema, Sqlite*Repository
    excel/XlsxSpreadsheetReader.ts
    pdf/PdfKitGuideGenerator.ts
    backoffice-container.ts
    frontoffice-container.ts
```

---

## 2. Stack Técnico y Decisiones

- **Next.js 15 (App Router) + React 19 + TypeScript estricto**:
  - Un único despliegue sirve Frontoffice PWA (`/`, `/embed`), Backoffice (`/backoffice`, `/actualizar/[token]`) y APIs REST (`/api/**`).
- **SQLite (`better-sqlite3`) en modo WAL**:
  - Cero infraestructura externa, backup mediante un fichero (`DATABASE_PATH`, por defecto `data/arrels.sqlite`), `:memory:` en tests.
- **Tailwind CSS 3.4 con tokens corporativos oficiales de Arrels**:
  - Extraídos del CSS oficial de `arrelsfundacio.org`: Terracota Arrels `#8A2003` (hover `#581402`, profundo `#481102`, suave `#FAF3F0`, borde `#DEC1B8`, acento `#FA4413`), tinta `#1D1D1B`, éxito `#28A745` (`#155724`), aviso `#C65500`, info `#17A2B8` (`#117A8B`).
- **Generación de PDF en servidor con `pdfkit` + `qrcode`**:
  - Ligero, sin binarios de Chromium, dibuja mapa vectorial en B&N de los 10 distritos de Barcelona con marcadores numerados y QR estático.
- **Mapa dual (Estrategia Offline B)**:
  - Online: **Leaflet** sobre OpenStreetMap con marcadores accesibles.
  - Offline / Vista ligera: **Mapa vectorial GeoJSON/SVG local** (<50 KB) con los 10 distritos, ejes principales y paradas de metro de referencia.

---

## 3. Esquema de Base de Datos SQLite (`SqliteSchema.ts`)

```sql
CREATE TABLE IF NOT EXISTS staff_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'editor',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS centers (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'draft_only')),
  district TEXT NOT NULL,
  social_services_block TEXT NOT NULL DEFAULT 'none' CHECK (social_services_block IN ('SIS', 'SAIER', 'CUESB', 'none')),
  published_json TEXT,
  internal_json TEXT NOT NULL DEFAULT '{}',
  external_edit_token TEXT UNIQUE,
  last_reviewed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS revisions (
  id TEXT PRIMARY KEY,
  center_id TEXT REFERENCES centers(id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected')),
  source TEXT NOT NULL CHECK (source IN ('internal', 'external_form', 'excel_import')),
  payload_json TEXT NOT NULL,
  diff_json TEXT NOT NULL DEFAULT '[]',
  diff_score INTEGER NOT NULL DEFAULT 0,
  is_new_center INTEGER NOT NULL DEFAULT 0,
  review_note TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  reviewed_by TEXT,
  reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS snapshots (
  id TEXT PRIMARY KEY,
  center_id TEXT NOT NULL REFERENCES centers(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  published_json TEXT NOT NULL,
  source TEXT NOT NULL,
  diff_summary_json TEXT NOT NULL DEFAULT '[]',
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL
);
```

---

## 4. Contratos Clave de Dominio y APIs

### Invariantes de `CenterAggregate`
- `toPublicCenter()`:
  1. Solo si `center.status === 'active'`.
  2. Solo servicios con `accessType === 'direct_access'` y `status === 'active'`.
  3. Descarta cualquier propiedad interna (`internal_*`).
  4. Si `socialServicesBlock !== 'none'` y `status === 'active'`, permanece visible siempre en catálogo público y PDF.

### `CenterDiffService` y Ordenación de Pendientes
- Pesos deterministas: `+15` dirección/distrito/coordenadas/estado/SS, `+20` servicio añadido/eliminado, `+15` acceso/estado servicio, `+12` horario, `+8` nombre/contacto/transporte/mujeres/mascotas/cita. Altas nuevas: `100 + 15 * numServices`.
- `ListPendingRevisionsUseCase` devuelve orden `diffScore DESC, createdAt ASC`.

### Endpoints Backoffice y Externos (T2)
- `POST /api/backoffice/auth/login` | `POST /api/backoffice/auth/logout` | `GET /api/backoffice/auth/me`
- `GET /api/backoffice/centers` | `POST /api/backoffice/centers` | `GET /api/backoffice/centers/[id]` | `PATCH /api/backoffice/centers/[id]/status` | `POST /api/backoffice/centers/[id]/token` | `GET /api/backoffice/centers/[id]/history`
- `GET /api/backoffice/revisions` | `POST /api/backoffice/revisions` | `GET /api/backoffice/revisions/[id]` | `PATCH /api/backoffice/revisions/[id]` | `POST /api/backoffice/revisions/[id]/approve` | `POST /api/backoffice/revisions/[id]/reject`
- `GET /api/external/form/[token]` | `POST /api/external/form/[token]` | `POST /api/external/form/new`

### Endpoints Públicos y PDF (T3)
- `GET /api/public/catalog` (`< 200 KB` JSON)
- `GET /api/public/pdf` y `POST /api/public/pdf` (`mode=full|filtered|selected`, `lang=ca|es`, filtros, `ids`, B&N + mapa numerado + Servicios Sociales + QR estático).

---

## 5. Estrategia de Verificación

- **Tier 1 (`harness check`)**:
  - `typecheck`: `npm run typecheck`
  - `unit-tests`: `npm test`
  - `hexagonal-boundaries`: verifica que ni `domain/` ni `application/` importan frameworks/infraestructura (`better-sqlite3`, `next/`, `pdfkit`, `xlsx`, `infrastructure/`).
- **Tier 2 (BDD + E2E real)**:
  - Escenarios `.feature` en `specs/T1..T6.feature` + smoke test completo sobre `next start`.

# Sweety — Blood Glucose Tracker & Clinical Logbook

A full-stack, production-structured blood glucose tracking platform built with **Node.js, Express, PostgreSQL, React, Redis, BullMQ, and Docker** — designed around the tactile **Dial (`softui`)** alabaster/dark neumorphic hardware aesthetic with a real **draggable circular rotary glucose dial (`40–600 mg/dL`)**, strict SQL & API validation, Daily / MTD / Previous Month clinical reporting, asynchronous export & alert queues, and a read-only Doctor care console.

> **Live Demo URL:** https://sweety-glucose-tracker-eta.vercel.app  
> **Repository:** https://github.com/SOURABREDDY394/Sweety-glucose-tracker

---

## Features & Assignment Checklist

### Core Requirements
- **Authentication (`bcrypt` + JWT)**: Register, login, refresh token rotation, logout, HTTP-only cookies + Bearer tokens, **12-round `bcryptjs` password hashing**.
- **Full CRUD across 4 Daily Slots**:
  - `01` **Fasting** (`fasting`)
  - `02` **After Breakfast** (`breakfast`)
  - `03` **After Lunch** (`lunch`)
  - `04` **After Dinner** (`dinner`)
- **Strict Validation (Client + API + PostgreSQL Constraints)**:
  - **40–600 mg/dL range**: Zod integer validation + PostgreSQL `CHECK (value_mgdl BETWEEN 40 AND 600)`.
  - **No future dates/timestamps**: Enforced on both client date picker (`max=today`) and server (`reading_date` + `recorded_at <= NOW()`).
  - **One reading per slot per day**: Enforced atomically via PostgreSQL `UNIQUE (user_id, reading_date, slot)` returning a clear `409 Conflict` (`DUPLICATE_SLOT`) prompting inline edit.
- **Clinical Reports (`Daily` / `MTD` / `Previous Month`)**:
  - Core metrics: **Highest**, **Lowest**, **Average**, **Count**
  - Period-over-period deltas (e.g. MTD avg vs Previous Month avg)
  - Per-slot breakdown (Fasting, Breakfast, Lunch, Dinner)

### Bonus Features (All Implemented)
- **Server-Side Pagination & Filtering**: Page-based pagination (`page`, `limit`, `total`, `totalPages`, `hasNext`, `hasPrev`) with filtering by slot, date range, status (`low` / `in_range` / `high`), search (`meal_tag` / `notes`), and sorting.
- **Interactive Charts (Recharts)**:
  - Target-band glucose trend curve (avg / high / low with shaded `70–180 mg/dL` target band)
  - Slot-by-slot meal impact bar chart
  - Time-in-Range (`Low` / `In Range` / `High`) distribution bar
  - 60-day slot completion consistency heatmap
- **Docker & Docker Compose**: Multi-stage production `Dockerfile`s for API/Worker and Nginx-served React Web, orchestrated with **PostgreSQL 16** and **Redis 7** healthchecks in `docker-compose.yml`.
- **Automated Tests (`Vitest` + `Supertest` + `PGlite`)**: Unit tests for validation & report math plus full integration tests executed against a real PostgreSQL engine (zero mocked SQL!).
- **Redis Caching & Rate Limiting**:
  - Caches Daily/MTD/Previous Month report summaries & heatmaps (`X-Cache: HIT | MISS`).
  - Automatically invalidates user report cache keys on reading `POST` / `PUT` / `DELETE`.
  - Redis-backed sliding/fixed-window rate limiting with graceful in-memory fallback when Redis is offline.
- **BullMQ Background Queues & Dedicated Worker**:
  - `sweety-alerts`: Triggered on abnormal readings (`<70 mg/dL` hypo or `>250 mg/dL` hyper), persists clinical alerts.
  - `sweety-exports`: Generates async downloadable CSV & JSON clinical reports tracked in `export_jobs`.
  - `sweety-digests`: On-demand daily summary digest job queue.
  - Live queue depth & Redis hit/miss telemetry surfaced on `/api/health` and the Reports page.
- **Doctor Role (RBAC & Care Console)**:
  - Separate `doctor` role with strict route guards (`403 Forbidden` for patients on `/api/doctor/*`, `403` for doctors accessing unlinked patients or attempting to mutate patient readings).
  - Patient invite-code linking flow (`SWT-XXXX`), triage roster sorted by open alerts, patient drill-down with charts & paginated readings, persistent clinical care notes, alert acknowledgment, and audit logging.

### Additional Polish Features
- **Interactive Rotary `GlucoseDial`**: Drag the ring, tap `-`/`+`, or use arrow keys (`Shift` for ±10) to dial readings from `40` to `600 mg/dL` with live color-coded Low / In Range / Elevated status arcs and instant `mmol/L` conversion.
- **Meal Impact Intelligence (`/reports`)**: Ranks **Gentlest Meals** vs **Biggest Spike Triggers** from logged meal tags with counts, in-range %, and delta vs overall average.
- **Smart Clinical Pattern Insights (`/dashboard`)**: Real SQL pattern engine surfacing week-over-week drift, biggest spike slot vs fasting, fasting baseline health, low-event alerts, and consistency streaks.
- **Ambulatory Glucose Profile (AGP) Percentile Bands (`/reports`)**: Gold-standard `P10 / P25 / P50 / P75 / P90` percentile bands per daily slot.
- **Bulk CSV Importer (`/readings`)**: Upload or paste historical glucometer CSV rows with live validation (`40–600`, no future, skip duplicate slots).
- **Shareable Glucose Passport (`/care-team`)**: One-click **Copy Doctor Brief** (plain-text summary for WhatsApp/Email) and print-ready snapshot card.
- **Light & Dark Neumorphic Themes**: Sculpted alabaster (`#e7ebf2`) & anodized dark slate (`#1e222b`) live toggle in the topbar.
- **Estimated HbA1c / GMI** (`3.31 + 0.02392 × avg_mgdl`), Median, SD, and **CV%** glycemic variability.
- **Full Auth Lifecycle**: Show/hide password, strength meter, confirm password, forgot/reset password flow, change password, profile edit, and account deletion.
- **`mg/dL` ↔ `mmol/L` live unit toggle**, **Mobile Bottom Nav**, **Command Palette (`Ctrl+K`)**, **Keyboard Shortcuts (`?`)**, **`N` quick-log shortcut**, **React `ErrorBoundary`**, and **Printable Clinical PDF**.

## Deployment (Vercel + Render)

- **Frontend (`Vercel`):** Root `vercel.json` and `web/vercel.json` are pre-configured for SPA routing and Vite builds. Import `https://github.com/SOURABREDDY394/Sweety-glucose-tracker` on Vercel and set env var `VITE_API_URL=https://<your-api-host>/api`.
- **Backend (`Render`):** One-click Blueprint [`render.yaml`](render.yaml) provisions PostgreSQL, Redis, the Express API, and the dedicated BullMQ Worker.

---

## Architecture

```mermaid
flowchart LR
  Web["React + Vite + Recharts (web :5173 / :3000)"] -->|REST + JWT| API["Node.js + Express API (:4000)"]
  API -->|SQL + Constraints| PG[("PostgreSQL 16")]
  API -->|Report Cache + Rate Limit| Redis[("Redis 7")]
  API -->|Enqueue Jobs| BullMQ["BullMQ Queues"]
  BullMQ --> Worker["Dedicated Worker Process"]
  Worker -->|Alerts / Exports / Digests| PG
```

---

## Quick Start

### Option 1 — Docker Compose (Recommended: Postgres + Redis + API + Worker + Web)

```bash
cp .env.example .env
docker compose up --build -d

# Run idempotent schema seed (creates doctor + 3 patients + 68 days of readings)
docker compose exec api node dist/db/seed.js
```

Open:
- **Web App:** `http://localhost:3000`
- **API Health & Queue Telemetry:** `http://localhost:4000/api/health`

To run the seed script directly with TypeScript in dev:
```bash
npm run db:migrate
npm run db:seed
```

### Option 2 — Local Development (Without Docker)

```bash
npm run install:all
cp .env.example .env
# Update DATABASE_URL (and optionally REDIS_URL) in .env

npm run db:migrate
npm run db:seed

# Start in separate terminals:
npm run dev:api      # http://localhost:4000
npm run dev:worker   # BullMQ background worker (when Redis is running)
npm run dev:web      # http://localhost:5173
```

### Option 3 — Zero-Daemon Live Preview (Real Embedded PostgreSQL via PGlite)

```bash
npm run install:all
npm run preview:api  # http://127.0.0.1:4000 (auto-migrates schema.sql + seeds 781 readings)
npm run dev:web      # http://localhost:5173
```

---

## Demo Accounts (Seeded)

| Role | Email | Password | Invite Code | Notes |
| --- | --- | --- | --- | --- |
| **Patient** | `sourab@sweety.health` | `Password123!` | `SWT-SR26` | 68 days of readings; today's dinner slot left open |
| **Patient** | `maya@sweety.health` | `Password123!` | `SWT-MK19` | High Time-in-Range (>90%) profile |
| **Patient** | `arjun@sweety.health` | `Password123!` | `SWT-AP44` | Elevated profile with open hypo/hyper alerts |
| **Doctor** | `doctor@sweety.health` | `Password123!` | — | Linked to all 3 patients, Endocrinology console |

---

## Automated Tests

Tests run cleanly with zero external daemons required by executing the real PostgreSQL DDL (`schema.sql`) inside **PGlite**:

```bash
npm test
```

Coverage includes (**19/19 passing tests**):
- `api/tests/validation.test.ts` — exact `40`/`600` boundaries, non-integers, invalid slots, future dates/timestamps, invalid calendar dates.
- `api/tests/reports.math.test.ts` — empty periods, avg/high/low/count/median/SD/CV%/GMI/TIR math, year-boundary MTD & Previous Month ranges.
- `api/tests/api.integration.test.ts` — bcrypt hashing check, duplicate email `409`, JWT auth, 4-slot CRUD, `DUPLICATE_SLOT` `409`, abnormal alert generation, server-side pagination, report aggregation, Doctor RBAC (`403` enforcement), invite-code linking, care notes, password change, forgot/reset token flow, doctor CSV export, link revocation, bulk CSV import, Meal Impact intelligence, AGP insights, and idempotent seeding.

---

## Key API Endpoints

| Method | Endpoint | Access | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Postgres, Redis cache stats & BullMQ queue telemetry |
| `POST` | `/api/auth/register` | Public | Register `patient` or `doctor` (bcrypt hashed) |
| `POST` | `/api/auth/login` | Public | Login returning JWT access + refresh tokens & cookies |
| `POST` | `/api/auth/refresh` | Public | Rotate access token using refresh token |
| `GET` | `/api/auth/me` | Auth | Current user profile & linked doctors |
| `PATCH` | `/api/auth/me` | Auth | Update target range & unit preference |
| `POST` | `/api/auth/invite-code/regenerate` | Patient | Rotate doctor invite code |
| `GET` | `/api/readings` | Auth | Paginated, filtered, sorted readings |
| `GET` | `/api/readings/today` | Auth | Today's 4-slot completion map |
| `POST` | `/api/readings` | Patient | Create reading (validates 40–600, no future, 1/slot) |
| `PUT` | `/api/readings/:id` | Patient | Update reading & invalidate Redis cache |
| `DELETE` | `/api/readings/:id` | Patient | Delete reading & invalidate Redis cache |
| `GET` | `/api/reports/overview` | Auth | Daily, MTD & Previous Month summaries |
| `GET` | `/api/reports/summary?period=mtd` | Auth | Single period report (`X-Cache: HIT/MISS`) |
| `GET` | `/api/reports/heatmap?days=60` | Auth | 60-day completion heatmap |
| `GET` | `/api/reports/care-notes` | Auth | Doctor care notes for current patient |
| `GET` | `/api/alerts` | Auth | Patient abnormal glucose alerts |
| `PATCH` | `/api/alerts/:id/ack` | Patient / Doctor | Acknowledge an alert |
| `POST` | `/api/jobs/exports` | Auth | Queue async BullMQ CSV/JSON export |
| `GET` | `/api/jobs/exports` | Auth | List export jobs & row counts |
| `GET` | `/api/jobs/exports/:id/download` | Auth | Download completed export file |
| `POST` | `/api/jobs/digests` | Auth | Queue daily summary digest job |
| `GET` | `/api/jobs/queues/status` | Auth | Live BullMQ queue metrics |
| `GET` | `/api/doctor/patients` | Doctor | Linked patient roster sorted by open alerts |
| `POST` | `/api/doctor/patients/link` | Doctor | Link a patient via invite code (`SWT-XXXX`) |
| `GET` | `/api/doctor/patients/:id/overview` | Doctor | Read-only patient clinical overview & reports |
| `GET` | `/api/doctor/patients/:id/readings` | Doctor | Read-only paginated patient readings |
| `POST` | `/api/doctor/patients/:id/notes` | Doctor | Publish clinical care note |
| `GET` | `/api/doctor/alerts` | Doctor | Cross-patient alert triage inbox |
| `GET` | `/api/doctor/audit` | Doctor | Audit trail for doctor/patient access |

---

## Screenshots

### Landing Hero & Interactive Rotary Glucose Dial (`/`)
![Sweety Landing Hero](docs/screenshots/landing-hero.png)

### Secure Sign-In & Role Autofill (`/auth`)
![Sweety Auth Page](docs/screenshots/auth.png)

### Dial-In Reading Modal (40–600 mg/dL, 4 Daily Slots)
![Sweety Log Reading Modal](docs/screenshots/log-modal.png)

### Paginated Logbook (`/readings`)
![Sweety Paginated Logbook](docs/screenshots/logbook.png)

### Doctor Console (`/doctor`)
![Sweety Doctor Console](docs/screenshots/doctor-console.png)

---

## Environment Variables

See [`.env.example`](.env.example) for the complete annotated configuration covering PostgreSQL, Redis, JWT secrets, bcrypt rounds, rate limits, alert thresholds, and Vite API URL.

## License

MIT

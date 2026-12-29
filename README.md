# Sweety — Blood Glucose Tracker

**A full-stack glucose logbook for patients and their doctors.** Record up to four readings a day, see daily and monthly patterns at a glance, and share a clean clinical summary with your care team.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-sweety--glucose--tracker--eta.vercel.app-0ea5e9?style=for-the-badge)](https://sweety-glucose-tracker-eta.vercel.app)
[![Stack](https://img.shields.io/badge/Node%20%2B%20Express-PostgreSQL%20%2B%20React-16a34a?style=for-the-badge)](#tech-stack)
[![Tests](https://img.shields.io/badge/Tests-19%2F19%20passing-7c3aed?style=for-the-badge)](#testing)

**Live app:** https://sweety-glucose-tracker-eta.vercel.app  
**Repository:** https://github.com/SOURABREDDY394/Sweety-glucose-tracker

![Sweety landing page with interactive rotary glucose dial](docs/screenshots/landing-hero.png)

> The landing page introduces Sweety with a draggable rotary dial (40–600 mg/dL) — the same control used to log a reading, so the core interaction is visible before sign-up.

---

## Table of contents

- [What Sweety does](#what-sweety-does)
- [Feature tour](#feature-tour)
- [Assignment checklist](#assignment-checklist)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Demo accounts](#demo-accounts)
- [Validation rules](#validation-rules)
- [Reports explained](#reports-explained)
- [API overview](#api-overview)
- [Testing](#testing)
- [Notes, assumptions and future work](#notes-assumptions-and-future-work)

---

## What Sweety does

Diabetes care depends on patterns, not single numbers. A reading only becomes useful when you can answer: *Is fasting trending up? Which meals spike me? How much time am I spending in range this month compared with last month?*

Sweety is built around those questions:

1. **Log in seconds** — four fixed daily slots (fasting, after breakfast, after lunch, after dinner), one reading per slot, entered with a tactile dial or keyboard.
2. **Trust the data** — the same validation runs in the UI, the API and PostgreSQL constraints, so invalid readings cannot slip in through any layer.
3. **See the pattern** — daily, month-to-date and previous-month reports with highest / lowest / average / count, trend charts, time-in-range and meal-impact rankings.
4. **Share with a doctor** — patients link a doctor with an invite code; doctors get a read-only console with triage, charts, care notes and alerts. Doctors can never edit a patient's readings.

---

## Feature tour

### 1. Secure sign-in for patients and doctors

![Sweety sign-in page](docs/screenshots/auth.png)

Registration and login use bcrypt-hashed passwords (never plain text) with JWT access tokens, refresh-token rotation and HTTP-only cookies. Patient and doctor are separate roles with separate route guards: a patient cannot reach doctor endpoints, and a doctor can only view patients who linked them with an invite code. The full account lifecycle is included — show/hide password, strength meter, forgot/reset password, profile editing and account deletion.

### 2. Log a reading with the rotary dial

![Dial-in reading modal showing the 40–600 mg/dL dial and four daily slots](docs/screenshots/log-modal.png)

The reading modal is the heart of the app. Drag the ring, tap `−` / `+`, or use arrow keys (`Shift` for ±10) to set a value between **40 and 600 mg/dL**. The arc changes colour live — Low, In Range, Elevated — with instant mg/dL ↔ mmol/L conversion. Pick one of the four slots and a date (future dates are blocked); if that slot already has a reading for the day, Sweety tells you clearly and offers to edit it instead of creating a duplicate.

### 3. A logbook you can actually search

![Paginated readings logbook](docs/screenshots/logbook.png)

All readings live in a server-side paginated logbook with filtering by slot, date range and status (low / in-range / high), search over meal tags and notes, and sorting. Pagination, filtering and validation happen on the server, so the list stays fast and correct as history grows. Historical glucometer data can be brought in with the bulk CSV importer, which validates every row (40–600, no future dates, duplicate slots skipped) before saving.

### 4. Reports that explain themselves

The reports page turns raw readings into answers:

- **Daily, month-to-date and previous-month summaries** — highest, lowest, average (1 decimal) and count, with period-over-period deltas so improvement or drift is obvious.
- **Trend chart** — average / high / low curve against the shaded 70–180 mg/dL target band.
- **Time-in-range** — share of readings that were low, in range and high.
- **Meal impact** — ranks gentlest meals vs biggest spike triggers from meal tags, with counts and in-range percentage.
- **Consistency heatmap** — 60 days of slot completion, so missing-data habits are visible.
- **AGP percentile bands** (P10–P90 per slot), estimated HbA1c/GMI, median, standard deviation and CV% for variability.
- **Pattern insights** on the dashboard — week-over-week drift, biggest spike slot vs fasting, fasting baseline health and logging streaks, computed with real SQL.

Reports are cached in Redis and invalidated automatically whenever a reading is created, edited or deleted, so numbers are never stale.

### 5. Doctor console

![Doctor console with patient roster and triage](docs/screenshots/doctor-console.png)

Doctors link patients through a short invite code (`SWT-XXXX`) shared by the patient. The console shows a triage roster sorted by open alerts, per-patient drill-down with charts and paginated readings, persistent care notes, alert acknowledgement and an audit trail of access. Access is strictly read-only for readings — enforced on the API with `403` responses, not just hidden in the UI.

### 6. Alerts, exports and background jobs

Abnormal readings (below 70 or above 250 mg/dL) enqueue BullMQ jobs that persist clinical alerts. CSV/JSON report exports and daily digests also run as background jobs with a dedicated worker, so the API stays responsive. Queue depth and cache hit/miss telemetry are exposed on the health endpoint and the reports page. Patients can also copy a plain-text "Doctor Brief" for WhatsApp/email or print a clinical PDF snapshot.

### 7. Small details

Light and dark neumorphic themes, mobile bottom navigation, command palette (`Ctrl+K`), keyboard shortcuts (`?`, `N` for quick-log), unit toggle, printable reports and an error boundary so a single screen failure never takes down the app.

---

## Assignment checklist

| Requirement | Status | Where |
| --- | --- | --- |
| Register / login, bcrypt-hashed passwords | ✅ | Auth pages + API, 12-round hashing |
| Users only see their own readings | ✅ | JWT auth + per-user queries + role guards |
| Add / view / edit / delete readings | ✅ | Log modal + logbook |
| 4 slots: fasting, after breakfast, after lunch, after dinner | ✅ | Fixed slot model, one per day |
| Value required, whole number 40–600 mg/dL | ✅ | UI + API schema + PostgreSQL `CHECK` |
| One reading per slot per day, max 4/day | ✅ | PostgreSQL `UNIQUE (user_id, reading_date, slot)`, clear `409` error |
| No future dates | ✅ | Date picker cap + server check |
| Clear validation errors in UI | ✅ | Inline messages per rule |
| Daily / month-to-date / monthly reports | ✅ | Highest, lowest, average, count + empty states |
| Public GitHub repo, regular commits | ✅ | This repository |
| README with install / DB setup / run / tests | ✅ | [Getting started](#getting-started) |
| `.env.example`, seed script, screenshots | ✅ | Repo root, seed creates demo users + readings |
| **Bonus:** pagination on readings | ✅ | Server-side `page` / `limit` |
| **Bonus:** charts | ✅ | Recharts trend, meal impact, time-in-range, heatmap |
| **Bonus:** Docker Compose | ✅ | PostgreSQL + Redis + API + worker + web |
| **Bonus:** frontend / API tests | ✅ | Vitest + Supertest against real PostgreSQL (PGlite) |
| **Bonus:** Redis report caching | ✅ | Invalidated on every reading change |
| **Bonus:** BullMQ background jobs | ✅ | Alerts, exports, digests |
| **Bonus:** doctor role | ✅ | Invite-code linking, read-only console |

---

## Tech stack

| Layer | Technology | Why |
| --- | --- | --- |
| Frontend | React + Vite, Recharts | Fast SPA, rich clinical charts |
| API | Node.js + Express, Zod validation | Simple, typed request validation |
| Database | PostgreSQL 16 | Constraints enforce data rules at rest |
| Cache / queues | Redis 7, BullMQ | Report caching, rate limiting, background jobs |
| Auth | bcrypt, JWT + refresh rotation | Hashed passwords, revocable sessions |
| Tests | Vitest, Supertest, PGlite | Real PostgreSQL engine in tests, no mocked SQL |
| Deployment | Vercel (web), Render (API + worker + DB + Redis), Docker Compose | One-command local stack, managed cloud deploy |

---

## Architecture

```mermaid
flowchart LR
  Web["React + Vite + Recharts"] -->|REST + JWT| API["Node.js + Express API"]
  API -->|SQL + constraints| PG[("PostgreSQL 16")]
  API -->|Report cache + rate limit| Redis[("Redis 7")]
  API -->|Enqueue jobs| BullMQ["BullMQ queues"]
  BullMQ --> Worker["Dedicated worker"]
  Worker -->|Alerts / exports / digests| PG
```

Validation is deliberately layered: the UI gives instant feedback, the API schema rejects bad payloads, and PostgreSQL constraints (`CHECK` range, `UNIQUE` slot-per-day) make invalid data impossible even if a client is bypassed.

---

## Getting started

### Prerequisites

- Node.js 20+ and npm, **or** Docker with Docker Compose (recommended — no local database setup).

### Option 1 — Docker Compose (recommended)

1. Copy the example environment file to `.env` and adjust secrets if needed.
2. Start the full stack (PostgreSQL, Redis, API, worker, web) with Docker Compose in detached mode.
3. Run the seed inside the API container to create the demo doctor, three patients and ~68 days of readings.
4. Open the web app on port 3000; API health and queue telemetry are on port 4000 under `/api/health`.

### Option 2 — Local development

1. Install dependencies for all packages from the repo root.
2. Copy `.env.example` to `.env` and point `DATABASE_URL` (and optionally `REDIS_URL`) at your local services.
3. Run the migration, then the seed script.
4. Start the API, worker and web dev servers in separate terminals (ports 4000, —, and 5173).

### Option 3 — Zero-daemon preview

For a quick look without installing PostgreSQL or Redis, the preview mode runs the API against an embedded PostgreSQL engine (PGlite), auto-migrates and seeds sample readings; then start the web dev server as usual.

Exact commands for each option are defined as scripts in the root `package.json`; environment variables are documented in [`.env.example`](.env.example).

### Deployment

- **Frontend (Vercel):** import this repository and set `VITE_API_URL` to your deployed API base URL.
- **Backend (Render):** the included `render.yaml` blueprint provisions PostgreSQL, Redis, the API and the BullMQ worker.

---

## Demo accounts

Seeded accounts for reviewing the app (local/demo only):

| Role | Email | Password | Notes |
| --- | --- | --- | --- |
| Patient | `sourab@sweety.health` | `Password123!` | 68 days of readings, today's dinner slot open |
| Patient | `maya@sweety.health` | `Password123!` | High time-in-range profile |
| Patient | `arjun@sweety.health` | `Password123!` | Elevated profile with open alerts |
| Doctor | `doctor@sweety.health` | `Password123!` | Linked to all three patients |

---

## Validation rules

| Rule | Behaviour |
| --- | --- |
| Value is required | "Please enter a glucose value." |
| Whole number, 40–600 mg/dL | "Value must be between 40 and 600 mg/dL." |
| One reading per slot per day | "You already have an After lunch reading for this date." (`409 DUPLICATE_SLOT`, edit offered) |
| Maximum 4 readings per day | Follows from one-per-slot across four slots |
| Date cannot be in the future | Blocked in the date picker and re-checked on the server |

---

## Reports explained

For a selected date, three windows are reported. Example for **15 Oct 2026**:

| Report | Range | Shows |
| --- | --- | --- |
| Daily | 15 Oct 2026 | Highest, lowest, average, count + each reading with its slot |
| Month-to-date | 1–15 Oct 2026 | Same metrics, plus delta vs previous month |
| Monthly | 1–30 Sep 2026 (whole previous month) | Same metrics for a complete month |

Empty periods show a friendly empty state instead of zeroes. Averages are rounded to one decimal place.

---

## API overview

| Area | Endpoints |
| --- | --- |
| Health | `GET /api/health` — DB, cache and queue telemetry |
| Auth | Register, login, refresh, current user, profile update, invite-code regeneration |
| Readings | Paginated list, today's slot map, create / update / delete |
| Reports | Overview, per-period summary (cached), 60-day heatmap, care notes |
| Alerts | List patient alerts, acknowledge |
| Jobs | Queue CSV/JSON exports, download results, daily digests, queue status |
| Doctor | Linked patients, link by invite code, patient overview/readings, care notes, alerts, audit trail |

All non-public endpoints require authentication; doctor endpoints additionally require the doctor role and a linked patient.

---

## Testing

Run the test suite from the repo root with npm. Tests execute the real PostgreSQL schema inside PGlite, so no external database is needed and no SQL is mocked.

**19/19 tests passing**, covering:

- Validation boundaries (exact 40/600, non-integers, invalid slots, future dates, invalid calendar dates)
- Report maths (empty periods, average/high/low/count, median/SD/CV%/GMI/time-in-range, month-boundary ranges)
- Integration (bcrypt hashing, duplicate email, JWT auth, 4-slot CRUD, duplicate-slot conflict, alert generation, pagination, report aggregation, doctor RBAC, invite linking, care notes, password reset, exports, CSV import, idempotent seeding)

---

## Notes, assumptions and future work

**Assumptions**

- One reading per slot per day is a hard rule; correcting a value means editing that slot's reading.
- "Monthly" means the whole previous calendar month, per the assignment example.
- Target range defaults to 70–180 mg/dL and can be adjusted per patient profile.
- Demo credentials above are seed data for review only.

**With more time**

- Push/email delivery for alerts and daily digests (queues already exist).
- CGM device integrations and automatic imports.
- Multi-language UI and accessibility audit with screen-reader testing.
- Per-doctor patient panels with cohort-level reporting.

---

## License

MIT

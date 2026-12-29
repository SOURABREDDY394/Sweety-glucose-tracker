-- ─────────────────────────────────────────────────────────────
-- Sweety Glucose Tracker — PostgreSQL Schema
-- Normalized, constraint-enforced, audit-ready DDL.
-- ─────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE,
  password_hash   TEXT NOT NULL,
  full_name       TEXT NOT NULL,
  role            TEXT NOT NULL DEFAULT 'patient' CHECK (role IN ('patient', 'doctor')),
  invite_code     TEXT UNIQUE,
  unit_preference TEXT NOT NULL DEFAULT 'mg/dL' CHECK (unit_preference IN ('mg/dL', 'mmol/L')),
  target_low      INTEGER NOT NULL DEFAULT 70 CHECK (target_low BETWEEN 50 AND 120),
  target_high     INTEGER NOT NULL DEFAULT 180 CHECK (target_high BETWEEN 120 AND 300),
  specialty       TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT target_range_valid CHECK (target_low < target_high)
);

CREATE TABLE IF NOT EXISTS glucose_readings (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_date    DATE NOT NULL,
  slot            TEXT NOT NULL CHECK (slot IN ('fasting', 'breakfast', 'lunch', 'dinner')),
  value_mgdl      INTEGER NOT NULL CHECK (value_mgdl BETWEEN 40 AND 600),
  notes           TEXT,
  meal_tag        TEXT,
  recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT unique_user_date_slot UNIQUE (user_id, reading_date, slot)
);

CREATE INDEX IF NOT EXISTS idx_readings_user_date
  ON glucose_readings (user_id, reading_date DESC);

CREATE INDEX IF NOT EXISTS idx_readings_user_slot
  ON glucose_readings (user_id, slot, reading_date DESC);

CREATE INDEX IF NOT EXISTS idx_readings_value
  ON glucose_readings (user_id, value_mgdl);

-- Composite index for keyset pagination, AGP percentiles, and period aggregations
CREATE INDEX IF NOT EXISTS idx_readings_user_date_slot_val
  ON glucose_readings (user_id, reading_date DESC, slot, value_mgdl);

CREATE TABLE IF NOT EXISTS doctor_patients (
  id              UUID PRIMARY KEY,
  doctor_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  linked_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  CONSTRAINT unique_doctor_patient UNIQUE (doctor_id, patient_id),
  CONSTRAINT no_self_link CHECK (doctor_id <> patient_id)
);

CREATE INDEX IF NOT EXISTS idx_dp_doctor ON doctor_patients (doctor_id, status);
CREATE INDEX IF NOT EXISTS idx_dp_patient ON doctor_patients (patient_id, status);

CREATE TABLE IF NOT EXISTS care_notes (
  id              UUID PRIMARY KEY,
  doctor_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_id      UUID REFERENCES glucose_readings(id) ON DELETE SET NULL,
  body            TEXT NOT NULL,
  severity        TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'attention', 'urgent')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_care_notes_patient ON care_notes (patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS alerts (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reading_id      UUID REFERENCES glucose_readings(id) ON DELETE CASCADE,
  severity        TEXT NOT NULL CHECK (severity IN ('low', 'high', 'critical_low', 'critical_high')),
  value_mgdl      INTEGER NOT NULL CHECK (value_mgdl BETWEEN 40 AND 600),
  message         TEXT NOT NULL,
  acknowledged    BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_by UUID REFERENCES users(id) ON DELETE SET NULL,
  acknowledged_at TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_user_ack ON alerts (user_id, acknowledged, created_at DESC);

CREATE TABLE IF NOT EXISTS export_jobs (
  id              UUID PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  bull_job_id     TEXT,
  format          TEXT NOT NULL CHECK (format IN ('csv', 'json')),
  period          TEXT NOT NULL CHECK (period IN ('daily', 'mtd', 'prev_month', 'all')),
  status          TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  filename        TEXT,
  row_count       INTEGER NOT NULL DEFAULT 0,
  payload         TEXT,
  error_message   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at    TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_export_jobs_user ON export_jobs (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS audit_logs (
  id              UUID PRIMARY KEY,
  actor_id        UUID REFERENCES users(id) ON DELETE SET NULL,
  target_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  action          TEXT NOT NULL,
  metadata        JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_logs (target_user_id, created_at DESC);

import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query, runMigrations, closeDb, type DbClient } from '../config/db.js';
import { env } from '../config/env.js';

export type Slot = 'fasting' | 'breakfast' | 'lunch' | 'dinner';

const SLOTS: Slot[] = ['fasting', 'breakfast', 'lunch', 'dinner'];

function deterministicRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function slotTimestamp(dateStr: string, slot: Slot): string {
  const hourMap: Record<Slot, string> = {
    fasting: '07:15:00',
    breakfast: '09:45:00',
    lunch: '13:50:00',
    dinner: '20:30:00',
  };
  return `${dateStr}T${hourMap[slot]}Z`;
}

const MEAL_TAGS: Record<Slot, string[]> = {
  fasting: ['Overnight fast', 'Hydrated', 'Light walk', 'Pre-coffee'],
  breakfast: ['Oats & berries', 'Idli & sambar', 'Eggs & sourdough', 'Poha & tea', 'Greek yogurt'],
  lunch: ['Dal, rice & sabzi', 'Grilled chicken bowl', 'Quinoa salad', 'Roti & paneer', 'Soup & toast'],
  dinner: ['Khichdi', 'Salmon & greens', 'Stir-fry tofu', 'Whole wheat pasta', 'Soup & veggies'],
};

export interface SeedResult {
  doctorEmail: string;
  patientEmails: string[];
  password: string;
  readingsInserted: number;
}

export async function seedDatabase(client?: DbClient): Promise<SeedResult> {
  const dbQuery = client ? client.query.bind(client) : query;
  await runMigrations(client);

  const demoPassword = 'Password123!';
  const passwordHash = await bcrypt.hash(demoPassword, env.NODE_ENV === 'test' ? 4 : 10);

  const users = [
    {
      id: '11111111-1111-4111-8111-111111111101',
      email: 'doctor@sweety.health',
      full_name: 'Dr. Ananya Mehta',
      role: 'doctor',
      invite_code: null,
      specialty: 'Endocrinology & Metabolic Care',
      target_low: 70,
      target_high: 180,
    },
    {
      id: '22222222-2222-4222-8222-222222222201',
      email: 'sourab@sweety.health',
      full_name: 'Sourab Reddy',
      role: 'patient',
      invite_code: 'SWT-SR26',
      specialty: null,
      target_low: 70,
      target_high: 180,
    },
    {
      id: '22222222-2222-4222-8222-222222222202',
      email: 'maya@sweety.health',
      full_name: 'Maya Krishnan',
      role: 'patient',
      invite_code: 'SWT-MK19',
      specialty: null,
      target_low: 70,
      target_high: 170,
    },
    {
      id: '22222222-2222-4222-8222-222222222203',
      email: 'arjun@sweety.health',
      full_name: 'Arjun Patel',
      role: 'patient',
      invite_code: 'SWT-AP44',
      specialty: null,
      target_low: 75,
      target_high: 180,
    },
  ];

  for (const u of users) {
    await dbQuery(
      `INSERT INTO users (id, email, password_hash, full_name, role, invite_code, specialty, target_low, target_high)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (email) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         specialty = EXCLUDED.specialty`,
      [
        u.id,
        u.email,
        passwordHash,
        u.full_name,
        u.role,
        u.invite_code,
        u.specialty,
        u.target_low,
        u.target_high,
      ],
    );
  }

  // Link doctor to all 3 patients
  const patientIds = [
    '22222222-2222-4222-8222-222222222201',
    '22222222-2222-4222-8222-222222222202',
    '22222222-2222-4222-8222-222222222203',
  ];
  for (let i = 0; i < patientIds.length; i++) {
    await dbQuery(
      `INSERT INTO doctor_patients (id, doctor_id, patient_id, status)
       VALUES ($1, $2, $3, 'active')
       ON CONFLICT (doctor_id, patient_id) DO NOTHING`,
      [
        `33333333-3333-4333-8333-33333333330${i + 1}`,
        '11111111-1111-4111-8111-111111111101',
        patientIds[i],
      ],
    );
  }

  // Patient clinical profiles so each patient has distinct, realistic patterns
  const profiles = [
    {
      id: patientIds[0],
      seed: 202612,
      base: { fasting: 102, breakfast: 138, lunch: 146, dinner: 134 },
      spread: { fasting: 18, breakfast: 30, lunch: 34, dinner: 28 },
      outlierRate: 0.06,
      missRate: 0.05,
    },
    {
      id: patientIds[1],
      seed: 881922,
      base: { fasting: 94, breakfast: 124, lunch: 132, dinner: 120 },
      spread: { fasting: 12, breakfast: 20, lunch: 22, dinner: 18 },
      outlierRate: 0.02,
      missRate: 0.04,
    },
    {
      id: patientIds[2],
      seed: 441239,
      base: { fasting: 128, breakfast: 184, lunch: 196, dinner: 172 },
      spread: { fasting: 28, breakfast: 48, lunch: 52, dinner: 44 },
      outlierRate: 0.14,
      missRate: 0.08,
    },
  ];

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const nowHour = new Date().getHours();
  let readingsInserted = 0;

  for (const profile of profiles) {
    const rand = deterministicRng(profile.seed);

    for (let daysAgo = 68; daysAgo >= 0; daysAgo--) {
      const d = new Date(today);
      d.setDate(today.getDate() - daysAgo);
      const dateStr = isoDate(d);

      // Slight downward improvement trend over time for Sourab
      const trendShift = profile.id === patientIds[0] ? (daysAgo - 34) * 0.25 : 0;

      for (const slot of SLOTS) {
        // Leave 1 slot open today for the demo user so they can immediately test logging!
        if (daysAgo === 0 && profile.id === patientIds[0] && slot === 'dinner') {
          continue;
        }
        // Avoid future timestamps on today
        if (daysAgo === 0) {
          if (slot === 'dinner' && nowHour < 20) continue;
          if (slot === 'lunch' && nowHour < 13) continue;
          if (slot === 'breakfast' && nowHour < 9) continue;
        }
        if (daysAgo > 0 && rand() < profile.missRate) continue;

        let val = Math.round(
          profile.base[slot] + trendShift + (rand() - 0.5) * 2 * profile.spread[slot],
        );

        // Occasional clinically realistic low/high outliers
        if (rand() < profile.outlierRate) {
          val = rand() < 0.35 ? Math.round(54 + rand() * 14) : Math.round(252 + rand() * 68);
        }

        val = Math.min(600, Math.max(40, val));
        const tags = MEAL_TAGS[slot];
        const mealTag = tags[Math.floor(rand() * tags.length)];
        const note =
          val < 70
            ? 'Felt mildly shaky; had 15g fast-acting carbs.'
            : val > 250
              ? 'Higher spike after heavy meal — rechecked and hydrated.'
              : rand() < 0.25
                ? 'Steady energy, stayed hydrated.'
                : null;

        const readingId = crypto.randomUUID();
        const res = await dbQuery(
          `INSERT INTO glucose_readings (id, user_id, reading_date, slot, value_mgdl, notes, meal_tag, recorded_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (user_id, reading_date, slot) DO NOTHING
           RETURNING id`,
          [
            readingId,
            profile.id,
            dateStr,
            slot,
            val,
            note,
            mealTag,
            daysAgo === 0 ? new Date().toISOString() : slotTimestamp(dateStr, slot),
          ],
        );

        if (res.rowCount && res.rowCount > 0) {
          readingsInserted += 1;

          // Seed alerts for abnormal readings
          if (val < env.ALERT_LOW_THRESHOLD || val > env.ALERT_HIGH_THRESHOLD) {
            const severity =
              val < 54
                ? 'critical_low'
                : val < 70
                  ? 'low'
                  : val > 300
                    ? 'critical_high'
                    : 'high';
            const message =
              val < 70
                ? `Hypoglycemia alert: ${val} mg/dL recorded at ${slot} on ${dateStr}.`
                : `Hyperglycemia alert: ${val} mg/dL recorded at ${slot} on ${dateStr}.`;

            await dbQuery(
              `INSERT INTO alerts (id, user_id, reading_id, severity, value_mgdl, message, acknowledged, created_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
              [
                crypto.randomUUID(),
                profile.id,
                readingId,
                severity,
                val,
                message,
                daysAgo > 7,
                daysAgo === 0 ? new Date().toISOString() : slotTimestamp(dateStr, slot),
              ],
            );
          }
        }
      }
    }
  }

  // Seed care notes from Dr. Ananya Mehta
  const careNotes = [
    {
      id: '44444444-4444-4444-8444-444444444401',
      patient_id: patientIds[0],
      severity: 'info',
      body: 'Month-to-date average is trending down nicely compared to last month. Keep pairing breakfast carbs with protein.',
    },
    {
      id: '44444444-4444-4444-8444-444444444402',
      patient_id: patientIds[0],
      severity: 'attention',
      body: 'Two post-lunch spikes crossed 240 mg/dL this month. Try a 15-minute walk 20 minutes after lunch.',
    },
    {
      id: '44444444-4444-4444-8444-444444444403',
      patient_id: patientIds[2],
      severity: 'urgent',
      body: 'Multiple elevated fasting and post-meal readings. Let us review basal timing during Friday consult.',
    },
    {
      id: '44444444-4444-4444-8444-444444444404',
      patient_id: patientIds[1],
      severity: 'info',
      body: 'Excellent consistency — Time in Range remains above 90% across both MTD and previous month.',
    },
  ];

  for (const note of careNotes) {
    await dbQuery(
      `INSERT INTO care_notes (id, doctor_id, patient_id, body, severity)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (id) DO NOTHING`,
      [note.id, '11111111-1111-4111-8111-111111111101', note.patient_id, note.body, note.severity],
    );
  }

  // Seed one audit entry per link
  for (const pid of patientIds) {
    await dbQuery(
      `INSERT INTO audit_logs (id, actor_id, target_user_id, action, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        `55555555-5555-4555-8555-${pid.slice(-12)}`,
        '11111111-1111-4111-8111-111111111101',
        pid,
        'doctor.patient_linked',
        JSON.stringify({ source: 'seed' }),
      ],
    );
  }

  return {
    doctorEmail: 'doctor@sweety.health',
    patientEmails: ['sourab@sweety.health', 'maya@sweety.health', 'arjun@sweety.health'],
    password: demoPassword,
    readingsInserted,
  };
}

// Allow direct CLI execution
const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('db/seed.ts');

if (isDirectRun) {
  seedDatabase()
    .then(async (res) => {
      console.log('[seed] Done:', res);
      await closeDb();
    })
    .catch(async (err) => {
      console.error('[seed] Failed:', err);
      await closeDb();
      process.exit(1);
    });
}

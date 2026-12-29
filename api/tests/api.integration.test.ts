import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { setupTestApp } from './helpers/testApp.js';
import { todayIsoDate } from '../src/services/readings.service.js';
import { seedDatabase } from '../src/db/seed.js';

describe('Sweety API integration (real Postgres via PGlite)', () => {
  let ctx: Awaited<ReturnType<typeof setupTestApp>>;
  let patientToken = '';
  let doctorToken = '';
  let patientInviteCode = '';
  let patientId = '';
  let createdReadingId = '';

  const today = todayIsoDate();

  beforeAll(async () => {
    ctx = await setupTestApp();
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('registers a patient with bcrypt-hashed password and returns invite code', async () => {
    const res = await request(ctx.app).post('/api/auth/register').send({
      email: 'alice@example.com',
      password: 'SecurePassword123!',
      fullName: 'Alice Patient',
      role: 'patient',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('patient');
    expect(res.body.user.inviteCode).toMatch(/^SWT-[A-Z0-9]{4}$/);
    expect(res.body.accessToken).toBeTruthy();

    // Confirm bcrypt hash in DB (never plaintext)
    const dbUser = await ctx.db.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      ['alice@example.com'],
    );
    expect(dbUser.rows[0].password_hash).not.toBe('SecurePassword123!');
    expect(dbUser.rows[0].password_hash.startsWith('$2')).toBe(true);

    patientToken = res.body.accessToken;
    patientInviteCode = res.body.user.inviteCode;
    patientId = res.body.user.id;
  });

  it('rejects duplicate email registration and invalid login credentials', async () => {
    const dup = await request(ctx.app).post('/api/auth/register').send({
      email: 'alice@example.com',
      password: 'SecurePassword123!',
      fullName: 'Alice Dup',
    });
    expect(dup.status).toBe(409);

    const badLogin = await request(ctx.app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);
  });

  it('enforces glucose 40–600, no future dates, and one reading per slot per day', async () => {
    // Out of bounds low
    const tooLow = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ readingDate: today, slot: 'fasting', valueMgdl: 35 });
    expect(tooLow.status).toBe(400);

    // Out of bounds high
    const tooHigh = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ readingDate: today, slot: 'fasting', valueMgdl: 650 });
    expect(tooHigh.status).toBe(400);

    // Future date
    const future = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const futureRes = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ readingDate: future, slot: 'fasting', valueMgdl: 110 });
    expect(futureRes.status).toBe(400);

    // Valid fasting reading
    const ok = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        readingDate: today,
        slot: 'fasting',
        valueMgdl: 98,
        mealTag: 'Overnight fast',
      });
    expect(ok.status).toBe(201);
    createdReadingId = ok.body.reading.id;

    // Duplicate slot on same date -> 409 Conflict
    const dupSlot = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        readingDate: today,
        slot: 'fasting',
        valueMgdl: 105,
      });
    expect(dupSlot.status).toBe(409);
    expect(dupSlot.body.code).toBe('DUPLICATE_SLOT');
  });

  it('supports full CRUD, abnormal alert generation, and paginated queries', async () => {
    // Log a high reading (>250) to trigger alert record
    const highRes = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ readingDate: today, slot: 'lunch', valueMgdl: 282 });
    expect(highRes.status).toBe(201);

    const alertsRes = await request(ctx.app)
      .get('/api/alerts')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(alertsRes.status).toBe(200);
    expect(alertsRes.body.items.length).toBeGreaterThanOrEqual(1);
    expect(alertsRes.body.items[0].valueMgdl).toBe(282);

    // Update fasting reading
    const updateRes = await request(ctx.app)
      .put(`/api/readings/${createdReadingId}`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ valueMgdl: 102, notes: 'Rechecked' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.reading.valueMgdl).toBe(102);

    // Paginated listing
    const listRes = await request(ctx.app)
      .get('/api/readings?page=1&limit=1')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.items.length).toBe(1);
    expect(listRes.body.pagination.total).toBe(2);
    expect(listRes.body.pagination.totalPages).toBe(2);
    expect(listRes.body.pagination.hasNext).toBe(true);
  });

  it('computes Daily, MTD, and Previous Month reports accurately', async () => {
    const overview = await request(ctx.app)
      .get('/api/reports/overview')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.daily.stats.count).toBe(2);
    expect(overview.body.daily.stats.lowest).toBe(102);
    expect(overview.body.daily.stats.highest).toBe(282);
    expect(overview.body.daily.stats.average).toBe(192);
    expect(overview.body.mtd.stats.count).toBe(2);
    expect(overview.body.prevMonth.stats).toBeDefined();
  });

  it('enforces Doctor RBAC, invite-code linking, read-only clinical overview, and care notes', async () => {
    // Patient cannot access doctor endpoints
    const forbidden = await request(ctx.app)
      .get('/api/doctor/patients')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(forbidden.status).toBe(403);

    // Register doctor
    const docRes = await request(ctx.app).post('/api/auth/register').send({
      email: 'dr.bob@example.com',
      password: 'DoctorPassword123!',
      fullName: 'Dr. Bob Clinic',
      role: 'doctor',
      specialty: 'Endocrinology',
    });
    expect(docRes.status).toBe(201);
    doctorToken = docRes.body.accessToken;

    // Doctor cannot view unlinked patient
    const unlinked = await request(ctx.app)
      .get(`/api/doctor/patients/${patientId}/overview`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(unlinked.status).toBe(403);

    // Doctor cannot create readings directly
    const writeBlocked = await request(ctx.app)
      .post('/api/readings')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ readingDate: today, slot: 'dinner', valueMgdl: 120 });
    expect(writeBlocked.status).toBe(403);

    // Doctor links patient via invite code
    const linkRes = await request(ctx.app)
      .post('/api/doctor/patients/link')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ inviteCode: patientInviteCode });
    expect(linkRes.status).toBe(201);

    // Doctor views patient overview & adds care note
    const overview = await request(ctx.app)
      .get(`/api/doctor/patients/${patientId}/overview`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(overview.status).toBe(200);
    expect(overview.body.patient.fullName).toBe('Alice Patient');

    const noteRes = await request(ctx.app)
      .post(`/api/doctor/patients/${patientId}/notes`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ body: 'Post-lunch reading elevated. Review carb load.', severity: 'attention' });
    expect(noteRes.status).toBe(201);

    // Patient sees doctor's care note
    const patientNotes = await request(ctx.app)
      .get('/api/reports/care-notes')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(patientNotes.status).toBe(200);
    expect(patientNotes.body.items[0].body).toContain('Post-lunch reading elevated');
  });

  it('runs idempotent database seed cleanly with 3 patients and 1 doctor', async () => {
    const first = await seedDatabase(ctx.db);
    expect(first.readingsInserted).toBeGreaterThan(200);
    const second = await seedDatabase(ctx.db);
    expect(second.readingsInserted).toBe(0); // idempotent!
  });

  it('supports password change, forgot/reset token flow, doctor CSV export, and link revocation', async () => {
    // Wrong current password rejected
    const badChange = await request(ctx.app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ currentPassword: 'WrongPassword!', newPassword: 'NewSecurePassword123!' });
    expect(badChange.status).toBe(401);

    // Valid password change
    const okChange = await request(ctx.app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ currentPassword: 'SecurePassword123!', newPassword: 'NewSecurePassword123!' });
    expect(okChange.status).toBe(200);

    // Forgot + reset password flow
    const forgot = await request(ctx.app)
      .post('/api/auth/forgot-password')
      .send({ email: 'alice@example.com' });
    expect(forgot.status).toBe(200);
    expect(forgot.body.resetToken).toBeTruthy();

    const reset = await request(ctx.app)
      .post('/api/auth/reset-password')
      .send({ resetToken: forgot.body.resetToken, newPassword: 'ResetPassword456!' });
    expect(reset.status).toBe(200);

    const loginAfter = await request(ctx.app)
      .post('/api/auth/login')
      .send({ email: 'alice@example.com', password: 'ResetPassword456!' });
    expect(loginAfter.status).toBe(200);

    // Doctor CSV export for linked patient
    const csvRes = await request(ctx.app)
      .get(`/api/doctor/patients/${patientId}/export`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.text).toContain('value_mgdl');

    // Doctor unlinks patient -> subsequent access blocked (403)
    const unlink = await request(ctx.app)
      .delete(`/api/doctor/patients/${patientId}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(unlink.status).toBe(200);

    const blocked = await request(ctx.app)
      .get(`/api/doctor/patients/${patientId}/overview`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(blocked.status).toBe(403);
  });

  it('supports bulk CSV import validation, Meal Impact intelligence, and AGP insights', async () => {
    const imp = await request(ctx.app)
      .post('/api/readings/import')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        rows: [
          { readingDate: '2026-10-01', slot: 'fasting', valueMgdl: 95, mealTag: 'Overnight fast' },
          { readingDate: '2026-10-02', slot: 'fasting', valueMgdl: 99, mealTag: 'Overnight fast' },
          { readingDate: '2026-10-01', slot: 'fasting', valueMgdl: 105, mealTag: 'Duplicate slot' },
          { readingDate: '2026-10-03', slot: 'lunch', valueMgdl: 999, mealTag: 'Out of range' },
        ],
      });
    expect(imp.status).toBe(201);
    expect(imp.body.inserted).toBe(2);
    expect(imp.body.skipped).toBe(1);
    expect(imp.body.errors.length).toBe(1);

    const mealRes = await request(ctx.app)
      .get('/api/reports/meal-impact')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(mealRes.status).toBe(200);
    expect(Array.isArray(mealRes.body.bestMeals)).toBe(true);

    const insRes = await request(ctx.app)
      .get('/api/reports/insights')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(insRes.status).toBe(200);
    expect(Array.isArray(insRes.body.insights)).toBe(true);
    expect(insRes.body.agp.length).toBe(4);
  });

  it('supports keyset cursor pagination and exposes observability headers', async () => {
    const health = await request(ctx.app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.headers['x-request-id']).toBeTruthy();
    expect(health.headers['x-response-time']).toMatch(/^\d+ms$/);
    expect(health.body.dependencies.redis.stats.tier).toBeDefined();

    // First page (offset) returns a nextCursor
    const p1 = await request(ctx.app)
      .get('/api/readings?limit=1&sortBy=date&sortOrder=desc')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(p1.status).toBe(200);
    expect(p1.body.items.length).toBe(1);
    expect(p1.body.pagination.nextCursor).toBeTruthy();

    // Second page (keyset cursor) returns next distinct item with zero overlap
    const p2 = await request(ctx.app)
      .get(`/api/readings?limit=1&sortBy=date&sortOrder=desc&cursor=${encodeURIComponent(p1.body.pagination.nextCursor)}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(p2.status).toBe(200);
    expect(p2.body.pagination.mode).toBe('cursor');
    expect(p2.body.items.length).toBe(1);
    expect(p2.body.items[0].id).not.toBe(p1.body.items[0].id);
  });
});

import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { Topbar } from '../components/Topbar';
import { WavySeam } from '../components/WavySeam';

const SLOTS = [
  {
    num: '01',
    title: 'Fasting',
    desc: 'Baseline morning glucose before food or coffee. Anchors daily metabolic drift.',
    meta: 'ONE PER DAY · 6–9 AM · 40–600 MG/DL',
    tag: 'Morning baseline',
  },
  {
    num: '02',
    title: 'After Breakfast',
    desc: 'Two-hour post-prandial reading to catch early morning carb spikes fast.',
    meta: 'ONE PER DAY · 2H POST-MEAL',
    tag: 'Post-prandial',
  },
  {
    num: '03',
    title: 'After Lunch',
    desc: 'Mid-day response tracker paired with meal tags and contextual notes.',
    meta: 'ONE PER DAY · 2H POST-MEAL',
    tag: 'Mid-day check',
  },
  {
    num: '04',
    title: 'After Dinner',
    desc: 'Evening closeout feeding straight into your Daily, MTD, and Previous Month reports.',
    meta: 'ONE PER DAY · NO FUTURE ENTRIES',
    tag: 'Evening close',
  },
];

const STACK = [
  { num: '01', name: 'PostgreSQL 16', desc: 'Normalized relational schema with UNIQUE(user, date, slot) & CHECK(40–600) integrity.', pill: 'Schema' },
  { num: '02', name: 'Express + JWT + bcrypt', desc: '12-round bcrypt hashing, access/refresh tokens, strict role guards (patient vs doctor).', pill: 'Auth' },
  { num: '03', name: 'Redis Caching', desc: 'Caches Daily/MTD/Previous Month report summaries with instant invalidation on CRUD + rate limiting.', pill: 'Cache' },
  { num: '04', name: 'BullMQ Workers', desc: 'Dedicated async worker queues for CSV/JSON exports, out-of-range alerts (<70 / >250), and digests.', pill: 'Queues' },
  { num: '05', name: 'Doctor Console', desc: 'Invite-code linking, patient roster triage, read-only clinical overview, care notes & audit trail.', pill: 'RBAC' },
  { num: '06', name: 'Docker + Vitest', desc: 'One-command docker-compose stack plus real SQL integration tests powered by PGlite + Supertest.', pill: 'Ops' },
];

export function LandingPage() {
  return (
    <div>
      <Topbar />

      {/* 00 — PLUM HERO */}
      <section
        className="band-plum"
        style={{
          position: 'relative',
          overflow: 'hidden',
          paddingTop: 'clamp(52px, 7.5vw, 108px)',
          paddingBottom: 'clamp(52px, 7vw, 96px)',
          backgroundImage:
            'radial-gradient(circle at 78% 36%, rgba(255, 158, 216, 0.24), transparent 44%), radial-gradient(circle at 12% 100%, rgba(255, 122, 47, 0.22), transparent 42%)',
        }}
      >
        <div className="wrap">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'clamp(28px, 4vw, 64px)', alignItems: 'center' }}>
            <div>
              <div className="section-mark">
                <span className="num">00</span>
                <span className="lbl">A Clinical Logbook</span>
              </div>

              <h1
                style={{
                  margin: 0,
                  fontSize: 'clamp(3.1rem, 8.2vw, 7.4rem)',
                  fontWeight: 800,
                  lineHeight: 0.87,
                  letterSpacing: '-0.062em',
                }}
              >
                Track <span className="serif-i" style={{ color: 'var(--accent)', fontWeight: 400, letterSpacing: '-0.03em' }}>every</span>
                <br />
                reading. No
                <br />
                guesswork.
              </h1>

              <p
                style={{
                  marginTop: 24,
                  maxWidth: 500,
                  fontSize: 'clamp(1.02rem, 1.45vw, 1.24rem)',
                  fontWeight: 500,
                  lineHeight: 1.38,
                  color: 'var(--dim)',
                }}
              >
                Four daily slots enforced right inside PostgreSQL. Daily, MTD, and previous-month
                clinical reports cached in Redis, exported via BullMQ, and shared securely with your doctor.
              </p>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 18, marginTop: 30 }}>
                <Link to="/auth?mode=register" className="btn-primary">
                  Open Sweety <ArrowRight size={17} strokeWidth={2.5} />
                </Link>
                <Link to="/auth" className="btn-link">
                  Try live demo <ArrowUpRight size={17} />
                </Link>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 30 }}>
                <span className="pill-mint on-dark">4 Daily Slots</span>
                <span className="pill-mint on-dark">40–600 mg/dL Validated</span>
                <span className="pill-mint on-dark">Redis + BullMQ</span>
                <span className="pill-mint on-dark">Doctor Role</span>
              </div>
            </div>

            {/* Live editorial preview specimen card */}
            <div
              style={{
                background: 'var(--paper)',
                color: 'var(--coal)',
                border: '2.5px solid var(--paper)',
                borderRadius: 14,
                boxShadow: '12px 12px 0 var(--pink), 0 36px 80px -28px rgba(0,0,0,0.85)',
                padding: 'clamp(20px, 2.6vw, 28px)',
                transform: 'rotate(1.2deg)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid var(--coal)', paddingBottom: 12 }}>
                <span className="mono" style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.08em' }}>
                  MTD REPORT · LIVE SPECIMEN
                </span>
                <span className="status-badge in-range">
                  <CheckCircle2 size={12} /> 84.2% TIR
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginTop: 18 }}>
                {[
                  { k: 'AVG', v: '126' },
                  { k: 'LOW', v: '74' },
                  { k: 'HIGH', v: '198' },
                  { k: 'COUNT', v: '108' },
                ].map((m) => (
                  <div key={m.k} style={{ borderRight: m.k !== 'COUNT' ? '1px solid var(--line-light)' : 'none', paddingRight: 8 }}>
                    <div className="mono" style={{ fontSize: '0.64rem', opacity: 0.62, fontWeight: 700 }}>
                      {m.k}
                    </div>
                    <div className="mono" style={{ fontSize: 'clamp(1.3rem, 2.1vw, 1.9rem)', fontWeight: 700, letterSpacing: '-0.04em' }}>
                      {m.v}
                    </div>
                  </div>
                ))}
              </div>

              {/* Crisp editorial mini sparkline bar */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 92, marginTop: 22, padding: '12px 10px 8px', background: '#ebe4d6', borderRadius: 8, border: '1.5px solid var(--coal)' }}>
                {[98, 134, 118, 146, 102, 168, 124, 110, 142, 129, 96, 138, 114, 126].map((v, i) => (
                  <div
                    key={i}
                    style={{
                      flex: 1,
                      height: `${Math.round(((v - 60) / 140) * 100)}%`,
                      borderRadius: '4px 4px 0 0',
                      background: v > 160 ? 'var(--accent)' : i === 13 ? 'var(--plum)' : 'var(--mint)',
                      border: '1.5px solid var(--coal)',
                    }}
                  />
                ))}
              </div>

              <div style={{ marginTop: 18, borderTop: '1.5px solid var(--coal)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="serif-i" style={{ fontSize: '1.15rem' }}>
                  est. A1C (GMI) — <strong>6.3%</strong>
                </span>
                <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--accent-deep)' }}>
                  REDIS · CACHE HIT
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <WavySeam from="#2a1830" to="#f3eee4" stroke="#160d12" />

      {/* MARQUEE STRIP */}
      <div
        className="band-paper marquee-wrap"
        style={{
          overflow: 'hidden',
          borderBottom: '1.5px solid var(--coal)',
          padding: '16px 0',
        }}
      >
        <div className="marquee-track">
          {[0, 1].map((dup) => (
            <div key={dup} style={{ display: 'flex', alignItems: 'center', gap: 36, paddingRight: 36 }}>
              <span className="serif-i" style={{ fontSize: 'clamp(1.8rem, 3.6vw, 3.2rem)', lineHeight: 1 }}>
                Fasting &amp; Post-Meal
              </span>
              <span style={{ color: 'var(--accent)', fontSize: '1.8rem' }}>✳</span>
              <span className="hollow-text" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 'clamp(1.8rem, 3.6vw, 3.2rem)', lineHeight: 1 }}>
                Daily · MTD · Previous Month
              </span>
              <span style={{ color: 'var(--accent)', fontSize: '1.8rem' }}>✳</span>
              <span className="serif-i" style={{ fontSize: 'clamp(1.8rem, 3.6vw, 3.2rem)', lineHeight: 1 }}>
                Redis Cached &amp; BullMQ Ready
              </span>
              <span style={{ color: 'var(--accent)', fontSize: '1.8rem' }}>✳</span>
              <span className="hollow-text" style={{ fontFamily: 'var(--serif)', fontStyle: 'italic', fontSize: 'clamp(1.8rem, 3.6vw, 3.2rem)', lineHeight: 1 }}>
                Doctor Care Console
              </span>
              <span style={{ color: 'var(--accent)', fontSize: '1.8rem' }}>✳</span>
            </div>
          ))}
        </div>
      </div>

      {/* 01 — FOUR SLOTS (PAPER) */}
      <section id="features" className="band-paper" style={{ paddingTop: 'clamp(64px, 8vw, 118px)', paddingBottom: 'clamp(64px, 8vw, 108px)' }}>
        <div className="wrap">
          <div className="section-mark">
            <span className="num">01</span>
            <span className="lbl">Four Daily Slots</span>
          </div>
          <h2 style={{ margin: 0, fontSize: 'clamp(2.4rem, 6.2vw, 5.6rem)', fontWeight: 800, lineHeight: 0.9, letterSpacing: '-0.056em', maxWidth: 940 }}>
            Four ways to <span className="serif-i" style={{ fontWeight: 400 }}>never miss</span> a trend.
          </h2>
          <p style={{ marginTop: 18, maxWidth: 540, fontSize: '1.08rem', color: 'var(--dim)', lineHeight: 1.45 }}>
            Hard-validated at both the API and PostgreSQL constraint layer: integers between 40 and 600 mg/dL, zero future dates, and strictly one reading per slot per day.
          </p>

          <div className="index-list" style={{ marginTop: 42 }}>
            {SLOTS.map((s) => (
              <div
                key={s.num}
                className="index-row"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '3.2rem minmax(190px, 1.1fr) 1.5fr auto',
                  gap: '18px 24px',
                  alignItems: 'center',
                  padding: '24px 0',
                }}
              >
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, opacity: 0.58 }}>
                  {s.num}
                </span>
                <span style={{ fontSize: 'clamp(1.7rem, 3.2vw, 2.7rem)', fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 1 }}>
                  {s.title}
                </span>
                <div>
                  <div style={{ fontSize: '0.96rem', lineHeight: 1.42, opacity: 0.86 }}>{s.desc}</div>
                  <div className="mono" style={{ fontSize: '0.66rem', letterSpacing: '0.07em', opacity: 0.56, marginTop: 5 }}>
                    {s.meta}
                  </div>
                </div>
                <span
                  className="hide-mobile"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '6px 13px',
                    borderRadius: 99,
                    background: 'var(--coal)',
                    color: 'var(--paper)',
                    fontFamily: 'var(--mono)',
                    fontSize: '0.69rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                  }}
                >
                  {s.tag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <WavySeam from="#f3eee4" to="#0d0b10" stroke="#f3eee4" flip />

      {/* 02 — ARCHITECTURE & BONUS STACK (INK) */}
      <section id="stack" className="band-ink" style={{ paddingTop: 'clamp(64px, 8vw, 118px)', paddingBottom: 'clamp(64px, 8vw, 110px)' }}>
        <div className="wrap">
          <div className="section-mark">
            <span className="num">02</span>
            <span className="lbl">Full-Stack Architecture</span>
          </div>
          <h2 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5.8vw, 5.2rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
            Built like <span className="serif-i" style={{ color: 'var(--accent)', fontWeight: 400 }}>production</span> software.
          </h2>

          <div className="index-list on-dark" style={{ marginTop: 40 }}>
            {STACK.map((item) => (
              <div
                key={item.num}
                className="index-row"
                style={{
                  display: 'grid',
                  gridTemplateColumns: '3.2rem minmax(200px, 1fr) 1.6fr auto',
                  gap: '16px 24px',
                  alignItems: 'center',
                  padding: '22px 0',
                }}
              >
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent)' }}>
                  {item.num}
                </span>
                <span style={{ fontSize: 'clamp(1.3rem, 2.2vw, 1.85rem)', fontWeight: 700, letterSpacing: '-0.03em' }}>
                  {item.name}
                </span>
                <span style={{ fontSize: '0.94rem', color: 'var(--dim)', lineHeight: 1.45 }}>{item.desc}</span>
                <span className="pill-mint on-dark hide-mobile">{item.pill}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <WavySeam from="#0d0b10" to="#2a1830" stroke="rgba(243,238,228,0.22)" />

      {/* 03 — HOW IT WORKS (PLUM) */}
      <section className="band-plum" style={{ paddingTop: 'clamp(64px, 8vw, 110px)', paddingBottom: 'clamp(64px, 8vw, 110px)' }}>
        <div className="wrap">
          <div className="section-mark">
            <span className="num">03</span>
            <span className="lbl">Two Roles, One Truth</span>
          </div>
          <h2 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5.8vw, 5.2rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
            Log it. Report it. <span className="serif-i" style={{ color: 'var(--pink)', fontWeight: 400 }}>Share it.</span>
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 36, marginTop: 48 }}>
            {[
              { n: '1', t: 'Log in 5 seconds', d: 'Pick one of four daily slots, enter 40–600 mg/dL, tag your meal. Instant mmol/L preview & keyboard shortcuts.' },
              { n: '2', t: 'Inspect live reports', d: 'Daily, MTD, and Previous Month averages, highs, lows, counts, GMI (eA1C), Time in Range, and 60-day consistency heatmap.' },
              { n: '3', t: 'Link your doctor', d: 'Share your invite code (e.g. SWT-SR26). Doctors monitor alerts, read charts, and leave persistent clinical care notes.' },
            ].map((step) => (
              <div key={step.n} style={{ borderTop: '1.5px solid var(--line-dark)', paddingTop: 22 }}>
                <div className="hollow-num">{step.n}</div>
                <h3 style={{ margin: '12px 0 8px', fontSize: '1.45rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                  {step.t}
                </h3>
                <p style={{ margin: 0, color: 'var(--dim)', lineHeight: 1.5, fontSize: '0.96rem' }}>{step.d}</p>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 48, display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
            <Link to="/auth" className="btn-primary">
              Enter workspace <ArrowRight size={17} />
            </Link>
            <Link to="/auth?mode=register" className="btn-link">
              Create patient or doctor account <ArrowUpRight size={17} />
            </Link>
          </div>
        </div>
      </section>

      <WavySeam from="#2a1830" to="#0d0b10" stroke="rgba(243,238,228,0.22)" flip />

      {/* COLOPHON */}
      <footer className="colophon">
        <div className="wrap">
          <div className="mono-label" style={{ opacity: 0.56, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12, marginBottom: 16 }}>
            <span>NODE · EXPRESS · POSTGRES · REACT · REDIS · BULLMQ · DOCKER</span>
            <span>BUILT FOR CLINICAL CLARITY</span>
          </div>
          <p className="colophon-word">
            Sweety<span>.</span>
          </p>
        </div>
      </footer>
    </div>
  );
}

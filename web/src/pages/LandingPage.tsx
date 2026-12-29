import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { Topbar } from '../components/Topbar';
import { GlucoseDial } from '../components/GlucoseDial';
import { usePrefs } from '../context/PrefsContext';
import { formatGlucose } from '../lib/units';

const SLOTS = [
  { num: '01', name: 'Fasting', window: '6–9 AM', desc: 'Baseline reading before food or coffee.' },
  { num: '02', name: 'After Breakfast', window: '2h post-meal', desc: 'Early morning glycemic response check.' },
  { num: '03', name: 'After Lunch', window: '2h post-meal', desc: 'Mid-day meal tag & trend correlation.' },
  { num: '04', name: 'After Dinner', window: '2h post-meal', desc: 'Evening closeout feeding MTD & prev month.' },
];

const STACK = [
  { k: '01', name: 'PostgreSQL 16', desc: 'UNIQUE(user_id, reading_date, slot) & CHECK(40–600)' },
  { k: '02', name: 'Express + JWT + bcrypt', desc: '12-round password hashing & strict Patient / Doctor RBAC' },
  { k: '03', name: 'Redis 7 Cache', desc: 'Daily/MTD/Prev-Month caching (X-Cache HIT/MISS) + rate limits' },
  { k: '04', name: 'BullMQ Workers', desc: 'Async CSV/JSON exports, alerts (<70 / >250), daily digests' },
  { k: '05', name: 'Docker + Vitest', desc: 'Multi-container Compose stack + 17 PGlite SQL tests' },
];

export function LandingPage() {
  const { unit, toggleUnit, theme, toggleTheme } = usePrefs();
  const navigate = useNavigate();
  const [dialValue, setDialValue] = useState(118);
  const [alertAlertsOn, setAlertAlertsOn] = useState(true);

  return (
    <div>
      <Topbar />

      {/* ── HERO: EXACT #81 DIAL SPLIT WITH INTERACTIVE ROTARY DIAL ── */}
      <section style={{ paddingTop: 'clamp(28px, 5vw, 68px)', paddingBottom: 'clamp(44px, 6vw, 84px)' }}>
        <div className="wrap">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 'clamp(32px, 5vw, 72px)',
              alignItems: 'center',
            }}
          >
            {/* Left Copy + Sculpted Toggle Pills (exact Dial signature!) */}
            <div>
              <span className="kicker">Glucose Controller · 4 Daily Slots</span>
              <h1 className="t-hero" style={{ marginTop: 18 }}>
                Health,
                <br />
                <span className="muted">dialled in.</span>
              </h1>
              <p style={{ marginTop: 22, maxWidth: 430, fontSize: '1.05rem', color: 'var(--ink2)', lineHeight: 1.56 }}>
                One physical instrument for your daily readings, clinical reports, Redis-cached trends,
                and Doctor care notes. Go on — turn the dial.
              </p>

              {/* Dial's signature sculpted toggle switches */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, marginTop: 28 }}>
                <button type="button" className="nm-toggle" onClick={toggleUnit}>
                  <span className={`nm-toggle-track ${unit === 'mmol/L' ? 'on' : ''}`}>
                    <span className="nm-toggle-thumb" />
                  </span>
                  <span>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{unit} mode</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink2)' }}>
                      {unit === 'mg/dL' ? 'Switch to mmol/L' : 'Switch to mg/dL'}
                    </div>
                  </span>
                </button>

                <button type="button" className="nm-toggle" onClick={() => setAlertAlertsOn((v) => !v)}>
                  <span className={`nm-toggle-track ${alertAlertsOn ? 'on' : ''}`}>
                    <span className="nm-toggle-thumb" />
                  </span>
                  <span>
                    <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>Alert engine</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink2)' }}>
                      {alertAlertsOn ? 'BullMQ · <70 / >250' : 'Paused preview'}
                    </div>
                  </span>
                </button>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 34 }}>
                <button type="button" className="nm-btn primary" onClick={() => navigate('/auth?mode=register')}>
                  Start tracking <ArrowRight size={16} />
                </button>
                <Link to="/auth" className="nm-btn">
                  Open live demo
                </Link>
              </div>
            </div>

            {/* Right Signature Object: Draggable Rotary Glucose Dial */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <GlucoseDial
                value={dialValue}
                onChange={setDialValue}
                unit={unit}
                size={340}
                eyebrow={dialValue < 70 ? 'LOW ALERT' : dialValue > 180 ? 'ELEVATED' : 'IN TARGET'}
              />
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
                {[
                  { name: 'Hypo', val: 58 },
                  { name: 'Fasting', val: 92 },
                  { name: 'Post-Meal', val: 146 },
                  { name: 'Spike', val: 268 },
                ].map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => setDialValue(preset.val)}
                    className={`nm-btn xs ${dialValue === preset.val ? 'primary' : ''}`}
                  >
                    {preset.name} {formatGlucose(preset.val, unit)}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="nm-btn sm"
                onClick={() => navigate('/auth')}
              >
                Log {formatGlucose(dialValue, unit)} {unit} in Sweety <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── 01 FOUR DAILY SLOTS ── */}
      <section id="slots" style={{ padding: 'clamp(40px, 6vw, 76px) 0' }}>
        <div className="wrap">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18, marginBottom: 30 }}>
            <div>
              <span className="kicker">01 · Four Daily Slots</span>
              <h2 className="t-h2" style={{ marginTop: 12 }}>
                Every meal, <span className="muted">accounted for.</span>
              </h2>
            </div>
            <span className="chip neutral">UNIQUE(user, date, slot) · 40–600 mg/dL · No future</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
            {SLOTS.map((s) => (
              <div key={s.num} className="nm-card sm interactive">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="nm-icon-btn sm" style={{ fontSize: '0.72rem', fontWeight: 800, cursor: 'default' }}>
                    {s.num}
                  </span>
                  <span className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>{s.window}</span>
                </div>
                <h3 style={{ margin: '18px 0 6px', fontSize: '1.22rem', fontWeight: 800 }}>{s.name}</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink2)' }}>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── 02 REPORTS & METRICS ── */}
      <section id="reports" style={{ padding: 'clamp(40px, 6vw, 76px) 0' }}>
        <div className="wrap">
          <div className="nm-card">
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18, marginBottom: 26 }}>
              <div>
                <span className="kicker">02 · Clinical Reports</span>
                <h2 className="t-h2" style={{ marginTop: 12 }}>
                  Daily, MTD, <span className="muted">and last month.</span>
                </h2>
              </div>
              <Link to="/auth" className="nm-btn sm">Explore live charts <ArrowRight size={14} /></Link>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 18 }}>
              {[
                { label: 'MTD Average', value: '126.4', sub: 'mg/dL · cached in Redis' },
                { label: 'Est. A1C (GMI)', value: '6.3%', sub: '3.31 + 0.02392 × mean' },
                { label: 'Time in Range', value: '93.8%', sub: '70–180 mg/dL target band' },
                { label: 'Seeded Dataset', value: '781', sub: 'readings · 68 days · 3 patients' },
              ].map((m) => (
                <div key={m.label} className="nm-card inset sm">
                  <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>{m.label}</div>
                  <div className="t-num" style={{ fontSize: '2.35rem', fontWeight: 800, marginTop: 8 }}>{m.value}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--ink2)', marginTop: 6 }}>{m.sub}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── 03 ARCHITECTURE + DOCTOR CONSOLE ── */}
      <section id="stack" style={{ padding: 'clamp(40px, 6vw, 76px) 0' }}>
        <div className="wrap" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22 }}>
          <div className="nm-card">
            <span className="kicker">03 · Engineering Stack</span>
            <h3 style={{ margin: '12px 0 18px', fontSize: '1.6rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
              Production-ready underneath.
            </h3>
            <div className="rows">
              {STACK.map((item) => (
                <div key={item.k} className="row" style={{ display: 'grid', gridTemplateColumns: '2.4rem 1fr', gap: 10, alignItems: 'center', padding: '12px 0' }}>
                  <span className="mono" style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--acc)' }}>{item.k}</span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{item.name}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink2)' }}>{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div id="doctor" className="nm-card accent" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <div>
              <span className="kicker plain" style={{ color: 'rgba(248,245,249,0.78)' }}>04 · Doctor Role &amp; RBAC</span>
              <h3 style={{ margin: '12px 0 14px', fontSize: '1.85rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                Share with your clinician.
              </h3>
              <p style={{ margin: 0, color: 'var(--ink2)', lineHeight: 1.55, fontSize: '0.95rem' }}>
                Patients share a revocable invite code (<span className="mono">SWT-SR26</span>). Doctors view a
                read-only roster sorted by open alerts, inspect Daily/MTD/Prev-Month charts, and publish care notes.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 22, fontSize: '0.9rem' }}>
                {[
                  'Strict 403 enforcement across roles & links',
                  'Async CSV / JSON exports via BullMQ workers',
                  'Persistent audit log for every clinical view',
                ].map((line) => (
                  <div key={line} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'rgba(255,255,255,0.22)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span>{line}</span>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 28 }}>
              <Link to="/auth" className="nm-btn sm" style={{ background: '#ffffff', color: '#1f2433', boxShadow: '0 8px 18px rgba(0,0,0,0.18)' }}>
                Launch Doctor Demo <ArrowRight size={14} />
              </Link>
              <button type="button" onClick={toggleTheme} className="nm-btn sm" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', boxShadow: 'none' }}>
                Try {theme === 'light' ? 'Dark' : 'Light'} Mode
              </button>
            </div>
          </div>
        </div>
      </section>

      <footer className="nm-footer">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontWeight: 800 }}>
            <span className="brand-orb" aria-hidden="true" />
            <span>Sweety</span>
          </div>
          <span style={{ fontSize: '0.8rem', color: 'var(--ink2)' }}>
            Node · Express · PostgreSQL · React · Redis · BullMQ · Docker · Vitest
          </span>
        </div>
      </footer>
    </div>
  );
}

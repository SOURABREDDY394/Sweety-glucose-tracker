import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Edit3,
  Flame,
  Plus,
  RefreshCw,
  Stethoscope,
  Zap,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import {
  SLOT_INFO,
  SLOT_LIST,
  formatGlucose,
  formatTimeAgo,
  getGlucoseStatus,
  todayLocalIso,
  type Slot,
} from '../lib/units';
import type { AlertItem, CareNote, Reading, ReportSummary } from '../lib/types';
import {
  ConsistencyHeatmap,
  GlucoseTrendChart,
  SlotBarChart,
  TimeInRangeBar,
} from '../components/Charts';
import { WavySeam } from '../components/WavySeam';

interface PatientDashboardProps {
  refreshKey: number;
  onLogSlot: (slot: Slot, date?: string) => void;
  onEditReading: (reading: Reading) => void;
  onTodayLoaded?: (slots: Partial<Record<Slot, Reading | null>>) => void;
}

export function PatientDashboard({
  refreshKey,
  onLogSlot,
  onEditReading,
  onTodayLoaded,
}: PatientDashboardProps) {
  const { user } = useAuth();
  const { unit, toast } = usePrefs();
  const today = todayLocalIso();

  const [period, setPeriod] = useState<'daily' | 'mtd' | 'prev_month'>('mtd');
  const [todaySlots, setTodaySlots] = useState<Record<Slot, Reading | null>>({
    fasting: null,
    breakfast: null,
    lunch: null,
    dinner: null,
  });
  const [completedCount, setCompletedCount] = useState(0);
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [heatmap, setHeatmap] = useState<Array<{ date: string; count: number; average: number | null }>>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [careNotes, setCareNotes] = useState<CareNote[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [todayRes, repRes, heatRes, alertsRes, notesRes] = await Promise.all([
        apiRequest<{ completedCount: number; slots: Record<Slot, Reading | null> }>(
          `/readings/today?date=${today}`,
        ),
        apiRequest<ReportSummary>(`/reports/summary?period=${period}&date=${today}`),
        apiRequest<{ items: Array<{ date: string; count: number; average: number | null }> }>(
          '/reports/heatmap?days=60',
        ),
        apiRequest<{ items: AlertItem[] }>('/alerts'),
        apiRequest<{ items: CareNote[] }>('/reports/care-notes'),
      ]);
      setTodaySlots(todayRes.slots);
      setCompletedCount(todayRes.completedCount);
      onTodayLoaded?.(todayRes.slots);
      setSummary(repRes);
      setHeatmap(heatRes.items);
      setAlerts(alertsRes.items.filter((a) => !a.acknowledged).slice(0, 4));
      setCareNotes(notesRes.items.slice(0, 3));
    } catch {
      toast('Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [period, today, onTodayLoaded, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  const handleAckAlert = async (alertId: string) => {
    try {
      await apiRequest(`/alerts/${alertId}/ack`, { method: 'PATCH' });
      setAlerts((prev) => prev.filter((a) => a.id !== alertId));
      toast('Alert acknowledged.', 'ok');
    } catch {
      toast('Could not acknowledge alert.', 'error');
    }
  };

  const targetLow = user?.targetLow ?? 70;
  const targetHigh = user?.targetHigh ?? 180;
  const stats = summary?.stats;

  return (
    <div>
      {/* Editorial Paper Header */}
      <section className="band-paper" style={{ paddingTop: 38, paddingBottom: 42 }}>
        <div className="wrap">
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
            <div>
              <div className="section-mark">
                <span className="num">01</span>
                <span className="lbl">Today · {today}</span>
              </div>
              <h1 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5.2vw, 4.4rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
                Good day, <span className="serif-i" style={{ color: 'var(--accent-deep)', fontWeight: 400 }}>{user?.fullName.split(' ')[0]}.</span>
              </h1>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              {summary && (
                <span className="pill-mint" title="Redis report cache state">
                  <Zap size={12} /> {summary.cached ? 'Redis HIT' : 'Live SQL'}
                </span>
              )}
              <span
                className="status-badge"
                style={{ background: 'var(--plum)', color: 'var(--paper)', padding: '7px 12px' }}
              >
                <Flame size={12} /> {summary?.streakDays ?? 0}d streak
              </span>
              <button
                type="button"
                className="btn-outline"
                onClick={loadData}
                title="Refresh metrics"
                style={{ minHeight: 34, padding: '0 12px' }}
              >
                <RefreshCw size={13} />
              </button>
            </div>
          </div>

          {/* 4-Slot Completion Strip */}
          <div style={{ marginTop: 30 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span className="mono-label" style={{ opacity: 0.72 }}>
                Today&apos;s Four Daily Slots ({completedCount}/4 Completed)
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    style={{
                      width: 24,
                      height: 7,
                      borderRadius: 99,
                      border: '1.5px solid var(--coal)',
                      background: i < completedCount ? 'var(--mint)' : 'transparent',
                    }}
                  />
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              {SLOT_LIST.map((slot) => {
                const info = SLOT_INFO[slot];
                const entry = todaySlots[slot];
                const st = entry ? getGlucoseStatus(entry.valueMgdl, targetLow, targetHigh) : null;

                return (
                  <div
                    key={slot}
                    className="panel-frame"
                    style={{
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      background: entry ? '#faf6ee' : 'rgba(22,13,18,0.03)',
                      borderStyle: entry ? 'solid' : 'dashed',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 700, opacity: 0.65 }}>
                        {info.num} · {info.short}
                      </span>
                      {st ? (
                        <span className={`status-badge ${st.key}`}>{st.label}</span>
                      ) : (
                        <span className="mono" style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--accent-deep)' }}>
                          OPEN
                        </span>
                      )}
                    </div>

                    <div style={{ margin: '14px 0' }}>
                      <div style={{ fontWeight: 800, fontSize: '1.06rem' }}>{info.label}</div>
                      {entry ? (
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
                          <span className="mono" style={{ fontSize: '2.35rem', fontWeight: 700, letterSpacing: '-0.05em', lineHeight: 1 }}>
                            {formatGlucose(entry.valueMgdl, unit)}
                          </span>
                          <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.65 }}>
                            {unit}
                          </span>
                        </div>
                      ) : (
                        <div className="serif-i" style={{ fontSize: '1.45rem', opacity: 0.48, marginTop: 6 }}>
                          Not logged yet
                        </div>
                      )}
                      {entry?.mealTag && (
                        <div className="mono" style={{ fontSize: '0.68rem', opacity: 0.65, marginTop: 4 }}>
                          {entry.mealTag}
                        </div>
                      )}
                    </div>

                    {entry ? (
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => onEditReading(entry)}
                        style={{ width: '100%', minHeight: 34 }}
                      >
                        <Edit3 size={13} /> Edit entry
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-primary sm"
                        onClick={() => onLogSlot(slot, today)}
                        style={{ width: '100%' }}
                      >
                        <Plus size={14} strokeWidth={2.8} /> Log {info.short}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Active Out-of-range Alerts Banner */}
          {alerts.length > 0 && (
            <div style={{ marginTop: 28, border: '2px solid var(--coal)', borderRadius: 12, background: '#ffe4ea', padding: '16px 20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <AlertTriangle size={16} color="#8a0f32" />
                <span className="mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#8a0f32', letterSpacing: '0.07em' }}>
                  {alerts.length} UNACKNOWLEDGED GLUCOSE ALERT{alerts.length > 1 ? 'S' : ''} (BULLMQ ENGINE)
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {alerts.map((a) => (
                  <div
                    key={a.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      borderTop: '1px solid rgba(138, 15, 50, 0.2)',
                      paddingTop: 8,
                    }}
                  >
                    <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#5c0720' }}>
                      {a.message} <span className="mono" style={{ fontSize: '0.7rem', opacity: 0.72 }}>({formatTimeAgo(a.createdAt)})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleAckAlert(a.id)}
                      className="btn-outline"
                      style={{ minHeight: 28, padding: '0 10px', borderColor: '#8a0f32', color: '#8a0f32', fontSize: '0.66rem' }}
                    >
                      <Check size={12} /> Ack
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Period Switcher & Core Report KPIs */}
          <div style={{ marginTop: 44 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14, borderBottom: '2px solid var(--coal)', paddingBottom: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
                <span className="section-mark" style={{ marginBottom: 0, marginRight: 8 }}>
                  <span className="num">02</span>
                  <span className="lbl">Reports</span>
                </span>
                {([
                  ['daily', 'Daily'],
                  ['mtd', 'MTD'],
                  ['prev_month', 'Previous Month'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPeriod(key)}
                    className={`btn-outline ${period === key ? 'active' : ''}`}
                    style={{ minHeight: 34 }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <Link to="/reports" className="btn-link" style={{ fontSize: '0.84rem' }}>
                Full report &amp; exports <ArrowRight size={14} />
              </Link>
            </div>

            <div className="mono" style={{ fontSize: '0.72rem', opacity: 0.65, marginTop: 10 }}>
              {summary?.label} ({summary?.from} → {summary?.to}) · {summary?.comparison.label}
              {summary?.comparison.avgDelta !== null && summary?.comparison.avgDelta !== undefined && (
                <strong style={{ marginLeft: 10, color: summary.comparison.avgDelta <= 0 ? 'var(--mint-deep)' : 'var(--accent-deep)' }}>
                  {summary.comparison.avgDelta > 0 ? '+' : ''}
                  {formatGlucose(summary.comparison.avgDelta, unit)} {unit} avg
                </strong>
              )}
            </div>

            {/* 4 Required KPIs: Avg / Highest / Lowest / Count */}
            <div
              className="index-list"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
                marginTop: 18,
                borderBottom: '2px solid var(--coal)',
                opacity: loading ? 0.65 : 1,
                transition: 'opacity 140ms ease',
              }}
            >
              {[
                { label: 'Average', value: formatGlucose(stats?.average, unit), sub: unit, accent: true },
                { label: 'Highest', value: formatGlucose(stats?.highest, unit), sub: unit },
                { label: 'Lowest', value: formatGlucose(stats?.lowest, unit), sub: unit },
                { label: 'Count', value: String(stats?.count ?? 0), sub: 'readings' },
                { label: 'est. A1C (GMI)', value: stats?.estimatedA1c ? `${stats.estimatedA1c}%` : '—', sub: 'formula' },
                { label: 'Time in Range', value: stats?.count ? `${stats.timeInRange.inRangePct}%` : '—', sub: `${targetLow}–${targetHigh}` },
              ].map((k, idx) => (
                <div
                  key={k.label}
                  style={{
                    padding: '20px 18px 20px 0',
                    borderRight: idx < 5 ? '1px solid var(--line-light)' : 'none',
                    paddingLeft: idx > 0 ? 18 : 0,
                  }}
                >
                  <div className="mono-label" style={{ opacity: 0.65 }}>
                    {k.label}
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 'clamp(2rem, 3.6vw, 3rem)',
                      fontWeight: 700,
                      letterSpacing: '-0.05em',
                      lineHeight: 1.05,
                      marginTop: 6,
                      color: k.accent ? 'var(--accent-deep)' : 'var(--coal)',
                    }}
                  >
                    {k.value}
                  </div>
                  <div className="mono" style={{ fontSize: '0.68rem', opacity: 0.56, marginTop: 4 }}>
                    {k.sub}
                  </div>
                </div>
              ))}
            </div>

            {/* Time-in-Range Bar */}
            {stats && (
              <div style={{ marginTop: 24 }}>
                <TimeInRangeBar tir={stats.timeInRange} targetLow={targetLow} targetHigh={targetHigh} />
              </div>
            )}
          </div>

          {/* Charts Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, marginTop: 34 }}>
            <div className="panel-frame" style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <div className="mono-label" style={{ opacity: 0.62 }}>Trend + Target Band</div>
                  <h3 style={{ margin: '2px 0 0', fontSize: '1.35rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    Glucose curve
                  </h3>
                </div>
                <span className="mono" style={{ fontSize: '0.68rem', opacity: 0.65 }}>
                  Band {targetLow}–{targetHigh}
                </span>
              </div>
              <GlucoseTrendChart
                series={summary?.dailySeries ?? []}
                targetLow={targetLow}
                targetHigh={targetHigh}
                unit={unit}
              />
            </div>

            <div className="panel-frame" style={{ padding: 22 }}>
              <div style={{ marginBottom: 14 }}>
                <div className="mono-label" style={{ opacity: 0.62 }}>By Slot Average</div>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.35rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                  Meal impact
                </h3>
              </div>
              <SlotBarChart slots={summary?.slots ?? []} unit={unit} height={280} />
            </div>
          </div>

          {/* Heatmap + Care Notes */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, marginTop: 22 }}>
            <div className="panel-frame" style={{ padding: 22 }}>
              <div style={{ marginBottom: 14 }}>
                <div className="mono-label" style={{ opacity: 0.62 }}>60-Day Consistency</div>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.35rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                  Slot completion heatmap
                </h3>
              </div>
              <ConsistencyHeatmap items={heatmap} unit={unit} />
            </div>

            <div className="panel-frame" style={{ padding: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <div>
                  <div className="mono-label" style={{ opacity: 0.62 }}>From Your Doctor</div>
                  <h3 style={{ margin: '2px 0 0', fontSize: '1.35rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
                    Clinical care notes
                  </h3>
                </div>
                <Link to="/care-team" className="btn-link" style={{ fontSize: '0.8rem' }}>
                  Care team <ArrowRight size={13} />
                </Link>
              </div>
              {careNotes.length === 0 ? (
                <p className="serif-i" style={{ fontSize: '1.2rem', opacity: 0.56 }}>
                  No care notes yet. Share your invite code ({user?.inviteCode}) with a doctor.
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {careNotes.map((n) => (
                    <div
                      key={n.id}
                      style={{
                        borderLeft: `4px solid ${n.severity === 'urgent' ? 'var(--danger)' : n.severity === 'attention' ? 'var(--accent)' : 'var(--mint-deep)'}`,
                        paddingLeft: 12,
                      }}
                    >
                      <div style={{ fontSize: '0.9rem', lineHeight: 1.45, fontWeight: 500 }}>{n.body}</div>
                      <div className="mono" style={{ fontSize: '0.67rem', opacity: 0.62, marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                        <Stethoscope size={11} /> {n.doctorName} · {formatTimeAgo(n.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <WavySeam from="#f3eee4" to="#0d0b10" stroke="#f3eee4" flip />
      <footer className="colophon" style={{ paddingTop: 28, paddingBottom: 24 }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span className="serif-i" style={{ fontSize: '1.8rem' }}>
            Sweety<span style={{ color: 'var(--accent)' }}>.</span>
          </span>
          <span className="mono-label" style={{ opacity: 0.55 }}>
            Press Ctrl+K for commands · Press N to log a reading
          </span>
        </div>
      </footer>
    </div>
  );
}

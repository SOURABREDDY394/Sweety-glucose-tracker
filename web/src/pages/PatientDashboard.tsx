import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Check, Edit3, Flame, Plus, RefreshCw, Sparkles, Stethoscope, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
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
import { ConsistencyHeatmap, GlucoseTrendChart, SlotBarChart, TimeInRangeBar } from '../components/Charts';
import { GlucoseDial } from '../components/GlucoseDial';
import { PostMealTimer } from '../components/PostMealTimer';

function convertInlineMgdl(text: string, unit: 'mg/dL' | 'mmol/L'): string {
  if (unit === 'mg/dL') return text;
  return text.replace(/([+-]?)(\d+(?:\.\d+)?)\s*mg\/dL/gi, (_m, sign, numStr) => {
    const num = Number(numStr);
    if (!Number.isFinite(num)) return _m;
    return `${sign}${(num / 18.0182).toFixed(1)} mmol/L`;
  });
}

function convertInsightMetric(metric: string | undefined, kind: string, unit: 'mg/dL' | 'mmol/L'): string {
  if (!metric) return kind;
  if (unit === 'mg/dL') return metric;
  if (metric.startsWith('<')) {
    const n = Number(metric.slice(1));
    return Number.isFinite(n) ? `<${(n / 18.0182).toFixed(1)}` : metric;
  }
  if (metric.endsWith(' med')) {
    const n = Number(metric.replace(' med', ''));
    return Number.isFinite(n) ? `${(n / 18.0182).toFixed(1)} med` : metric;
  }
  return convertInlineMgdl(metric, unit);
}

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
  const [insights, setInsights] = useState<Array<{ id: string; kind: 'positive' | 'warning' | 'info'; title: string; body: string; metric?: string }>>([]);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [todayRes, repRes, heatRes, alertsRes, notesRes, insRes] = await Promise.all([
        apiRequest<{ completedCount: number; slots: Record<Slot, Reading | null> }>(`/readings/today?date=${today}`),
        apiRequest<ReportSummary>(`/reports/summary?period=${period}&date=${today}`),
        apiRequest<{ items: Array<{ date: string; count: number; average: number | null }> }>('/reports/heatmap?days=30'),
        apiRequest<{ items: AlertItem[] }>('/alerts'),
        apiRequest<{ items: CareNote[] }>('/reports/care-notes'),
        apiRequest<{ insights: typeof insights }>('/reports/insights').catch(() => ({ insights: [] })),
      ]);
      setTodaySlots(todayRes.slots);
      setCompletedCount(todayRes.completedCount);
      onTodayLoaded?.(todayRes.slots);
      setSummary(repRes);
      setHeatmap(heatRes.items);
      setAlerts(alertsRes.items.filter((a) => !a.acknowledged).slice(0, 4));
      setCareNotes(notesRes.items.slice(0, 3));
      setInsights(insRes.insights ?? []);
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

  const handleDeleteSlot = async (entry: Reading) => {
    if (!window.confirm(`Delete ${SLOT_INFO[entry.slot].label} reading (${entry.valueMgdl} mg/dL)?`)) return;
    try {
      await apiRequest(`/readings/${entry.id}`, { method: 'DELETE' });
      toast(`Deleted ${SLOT_INFO[entry.slot].label} reading.`, 'ok');
      void loadData();
    } catch {
      toast('Could not delete reading.', 'error');
    }
  };

  const targetLow = user?.targetLow ?? 70;
  const targetHigh = user?.targetHigh ?? 180;
  const stats = summary?.stats;
  const dialAvg = stats?.average ? Math.round(stats.average) : 118;

  return (
    <section style={{ paddingTop: 28, paddingBottom: 56 }}>
      <div className="wrap">
        {/* Header */}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18 }}>
          <div>
            <span className="kicker">Today · {today}</span>
            <h1 className="t-h2" style={{ marginTop: 10 }}>
              Good day, <span className="muted">{user?.fullName.split(' ')[0]}.</span>
            </h1>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {summary && (
              <span className={`chip ${summary.cached ? 'in-range' : 'neutral'}`}>
                {summary.cached ? 'Cache HIT' : 'Live Data'}
              </span>
            )}
            <span className="chip neutral">
              <Flame size={12} /> {summary ? `${summary.streakDays}d streak` : '— streak'}
            </span>
            <button type="button" className="nm-icon-btn sm" onClick={loadData} title="Refresh">
              <RefreshCw size={14} className={loading ? 'spin' : undefined} />
            </button>
          </div>
        </div>

        {/* Symmetrical Instrument Grid: Live Avg Dial | 2x2 Daily Slots */}
        <div className="dash-today-grid" style={{ marginTop: 26 }}>
          <div className="nm-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
            <GlucoseDial
              value={dialAvg}
              onChange={() => undefined}
              unit={unit}
              size={220}
              showControls={false}
              eyebrow={summary ? `${period.replace('_', ' ')} AVG` : 'LOADING'}
              subtitle={summary ? `${completedCount}/4 SLOTS TODAY` : 'SYNCING...'}
              targetLow={targetLow}
              targetHigh={targetHigh}
            />
            {(() => {
              const nextOpen = SLOT_LIST.find((s) => !todaySlots[s]);
              return (
                <button
                  type="button"
                  className="nm-btn primary sm"
                  onClick={() => onLogSlot(nextOpen ?? 'fasting', today)}
                >
                  <Plus size={14} /> {nextOpen ? `Log ${SLOT_INFO[nextOpen].label}` : 'All 4 slots done'}
                </button>
              );
            })()}
          </div>

          <div className="dash-slots-grid">
            {SLOT_LIST.map((slot) => {
              const info = SLOT_INFO[slot];
              const entry = todaySlots[slot];
              const st = entry ? getGlucoseStatus(entry.valueMgdl, targetLow, targetHigh) : null;

              return (
                <div
                  key={slot}
                  className={`nm-card sm interactive ${entry ? '' : 'inset'}`}
                  style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', minHeight: 168 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="kicker plain" style={{ fontSize: '0.66rem', color: 'var(--ink3)' }}>{info.num} · {info.short}</span>
                    {st ? <span className={`chip ${st.key}`}>{st.label}</span> : <span className="chip neutral">Open</span>}
                  </div>

                  <div style={{ margin: '10px 0' }}>
                    <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>{info.label}</div>
                    {entry ? (
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                        <span className="t-num" style={{ fontSize: '2.2rem', fontWeight: 800 }}>
                          {formatGlucose(entry.valueMgdl, unit)}
                        </span>
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ink2)' }}>{unit}</span>
                      </div>
                    ) : (
                      <div style={{ fontSize: '1rem', color: 'var(--ink3)', marginTop: 8 }}>Not logged yet</div>
                    )}
                    {entry?.mealTag && <div style={{ fontSize: '0.78rem', color: 'var(--ink2)', marginTop: 3 }}>{entry.mealTag}</div>}
                  </div>

                  {entry ? (
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="nm-btn xs" onClick={() => onEditReading(entry)} style={{ flex: 1 }}>
                        <Edit3 size={12} /> Edit entry
                      </button>
                      <button type="button" className="nm-icon-btn sm" title="Delete reading" aria-label="Delete reading" onClick={() => handleDeleteSlot(entry)} style={{ color: 'var(--high)', width: 30, height: 30 }}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="nm-btn primary xs" onClick={() => onLogSlot(slot, today)} style={{ width: '100%' }}>
                      <Plus size={13} /> Log {info.short}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 2-Hour Post-Meal Check-In Timer */}
        <PostMealTimer
          onLogSlot={(slot) => onLogSlot(slot, today)}
          onStartToast={(slot) => toast(`2-hour ${SLOT_INFO[slot].label.toLowerCase()} check-in timer started.`, 'info')}
        />

        {/* Automated Smart Glucose Pattern Insights */}
        {insights.length > 0 && (
          <div style={{ marginTop: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 10 }}>
              <Sparkles size={14} color="var(--acc)" />
              <span className="kicker plain" style={{ fontSize: '0.68rem', color: 'var(--ink2)' }}>Smart Pattern Insights</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 14 }}>
              {insights.map((ins) => {
                const isDown = ins.id === 'lows' || ins.id === 'wow-good';
                const isUp = ins.id === 'wow-up' || ins.id === 'peak-slot' || ins.id === 'fasting-high';
                return (
                  <div key={ins.id} className="nm-card sm interactive" style={{ padding: '15px 17px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span className={`chip ${ins.kind === 'positive' ? 'in-range' : ins.kind === 'warning' ? 'high' : 'neutral'}`} style={{ textTransform: 'none', letterSpacing: '0.02em' }}>
                        {isDown && <TrendingDown size={11} />}
                        {!isDown && isUp && <TrendingUp size={11} />}
                        {convertInsightMetric(ins.metric, ins.kind, unit)}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem', marginTop: 8 }}>{ins.title}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink2)', marginTop: 4, lineHeight: 1.44 }}>
                      {convertInlineMgdl(ins.body, unit)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Active BullMQ Alerts */}
        {alerts.length > 0 && (
          <div className="nm-card sm" style={{ marginTop: 22, background: 'var(--high-soft)', boxShadow: 'var(--nm-in-sm)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <AlertTriangle size={15} color="var(--high)" />
              <span className="kicker plain" style={{ color: 'var(--high)', fontSize: '0.7rem' }}>
                {alerts.length} Active Glucose Alert{alerts.length > 1 ? 's' : ''}
              </span>
            </div>
            <div className="rows" style={{ borderTopColor: 'rgba(209,72,98,0.2)' }}>
              {alerts.map((a) => (
                <div key={a.id} className="row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '8px 0', borderBottomColor: 'rgba(209,72,98,0.12)' }}>
                  <span style={{ fontSize: '0.88rem', fontWeight: 600 }}>
                    {a.message} <span style={{ color: 'var(--ink2)', fontWeight: 500 }}>({formatTimeAgo(a.createdAt)})</span>
                  </span>
                  <button type="button" onClick={() => handleAckAlert(a.id)} className="nm-btn xs">
                    <Check size={12} /> Ack
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reports Switcher + Sculpted KPI Strip */}
        <div className="nm-card" style={{ marginTop: 26, opacity: loading ? 0.65 : 1, transition: 'opacity 150ms ease' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
            <div className="seg" role="tablist">
              {([['daily', 'Daily'], ['mtd', 'MTD'], ['prev_month', 'Previous Month']] as const).map(([key, lbl]) => (
                <button key={key} type="button" role="tab" aria-selected={period === key} className={period === key ? 'active' : ''} onClick={() => setPeriod(key)}>
                  {lbl}
                </button>
              ))}
            </div>
            <Link to="/reports" className="nm-btn sm">
              Full reports &amp; exports <ArrowRight size={14} />
            </Link>
          </div>

          <div style={{ fontSize: '0.78rem', color: 'var(--ink2)', marginTop: 12 }}>
            {summary ? (
              <>
                {summary.label} ({summary.from} → {summary.to}) · {summary.comparison.label}
                {summary.comparison.avgDelta !== null && summary.comparison.avgDelta !== undefined && (
                  <strong style={{ marginLeft: 10, color: summary.comparison.avgDelta <= 0 ? 'var(--ok)' : 'var(--high)' }}>
                    {summary.comparison.avgDelta > 0 ? '+' : ''}
                    {formatGlucose(summary.comparison.avgDelta, unit)} {unit} avg
                  </strong>
                )}
              </>
            ) : (
              <span>Loading period summary...</span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 14, marginTop: 18 }}>
            {[
              { label: 'Average', value: formatGlucose(stats?.average, unit), sub: unit, hot: true },
              { label: 'Highest', value: formatGlucose(stats?.highest, unit), sub: unit },
              { label: 'Lowest', value: formatGlucose(stats?.lowest, unit), sub: unit },
              { label: 'Count', value: String(stats?.count ?? 0), sub: 'readings' },
              { label: 'Est. A1C', value: stats?.estimatedA1c ? `${stats.estimatedA1c}%` : '—', sub: 'GMI formula' },
              { label: 'In Range', value: stats?.count ? `${stats.timeInRange.inRangePct}%` : '—', sub: `${targetLow}–${targetHigh}` },
            ].map((k) => (
              <div key={k.label} className="nm-card inset sm" style={{ padding: '14px 16px' }}>
                <div className="kicker plain" style={{ fontSize: '0.62rem', color: 'var(--ink3)' }}>{k.label}</div>
                <div className="t-num" style={{ fontSize: '1.95rem', fontWeight: 800, color: k.hot ? 'var(--acc-strong)' : 'var(--ink)', marginTop: 6 }}>
                  {k.value}
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--ink2)', marginTop: 4 }}>{k.sub}</div>
              </div>
            ))}
          </div>

          {stats && (
            <div style={{ marginTop: 22 }}>
              <TimeInRangeBar tir={stats.timeInRange} targetLow={targetLow} targetHigh={targetHigh} />
            </div>
          )}
        </div>

        {/* Charts */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, marginTop: 22 }}>
          <div className="nm-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <div>
                <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Glucose Curve</div>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.22rem', fontWeight: 800 }}>Target-band trend</h3>
              </div>
              <span className="chip in-range">{targetLow}–{targetHigh} {unit}</span>
            </div>
            <GlucoseTrendChart series={summary?.dailySeries ?? []} targetLow={targetLow} targetHigh={targetHigh} unit={unit} />
          </div>

          <div className="nm-card">
            <div style={{ marginBottom: 12 }}>
              <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Meal Impact</div>
              <h3 style={{ margin: '2px 0 0', fontSize: '1.22rem', fontWeight: 800 }}>Average by slot</h3>
            </div>
            <SlotBarChart slots={summary?.slots ?? []} unit={unit} />
          </div>
        </div>

        {/* 30-Day Consistency + Doctor Notes */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, marginTop: 22 }}>
          <div className="nm-card">
            <div style={{ marginBottom: 14 }}>
              <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>30-Day Consistency</div>
              <h3 style={{ margin: '2px 0 0', fontSize: '1.22rem', fontWeight: 800 }}>Daily streak calendar</h3>
            </div>
            <ConsistencyHeatmap items={heatmap} unit={unit} />
          </div>

          <div className="nm-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Care Team</div>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.22rem', fontWeight: 800 }}>Doctor notes</h3>
              </div>
              <Link to="/care-team" className="nm-btn xs">Manage <ArrowRight size={12} /></Link>
            </div>

            {careNotes.length === 0 ? (
              <p style={{ color: 'var(--ink2)', fontSize: '0.9rem' }}>
                Share your invite code ({user?.inviteCode}) with a doctor to receive clinical guidance here.
              </p>
            ) : (
              <div className="rows">
                {careNotes.map((n) => (
                  <div key={n.id} className="row" style={{ padding: '12px 0' }}>
                    <div style={{ fontSize: '0.9rem', lineHeight: 1.48 }}>{n.body}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5, fontSize: '0.74rem', color: 'var(--ink2)' }}>
                      <Stethoscope size={12} />
                      <span>{n.doctorName}</span>
                      <span>·</span>
                      <span>{formatTimeAgo(n.createdAt)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

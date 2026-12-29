import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Printer, RefreshCw, Server, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { apiRequest, downloadExportFile } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { formatGlucose, formatTimeAgo, todayLocalIso } from '../lib/units';
import type { ExportJob, HealthInfo, ReportSummary } from '../lib/types';
import { GlucoseTrendChart, SlotBarChart, TimeInRangeBar } from '../components/Charts';

export function ReportsPage({ refreshKey }: { refreshKey: number }) {
  const { user } = useAuth();
  const { unit, toast } = usePrefs();
  const today = todayLocalIso();

  const [anchorDate, setAnchorDate] = useState(today);
  const [overview, setOverview] = useState<{ daily: ReportSummary; mtd: ReportSummary; prevMonth: ReportSummary } | null>(null);
  const [activePeriod, setActivePeriod] = useState<'daily' | 'mtd' | 'prev_month'>('mtd');
  const [exportsList, setExportsList] = useState<ExportJob[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [mealImpact, setMealImpact] = useState<{
    overallAverage: number | null;
    bestMeals: Array<{ mealTag: string; slotLabel: string; count: number; average: number; deltaFromOverall: number; inRangePct: number }>;
    spikeTriggers: Array<{ mealTag: string; slotLabel: string; count: number; average: number; deltaFromOverall: number; inRangePct: number }>;
  } | null>(null);
  const [agp, setAgp] = useState<Array<{ slot: string; label: string; shortLabel: string; count: number; p10: number | null; p25: number | null; p50: number | null; p75: number | null; p90: number | null }>>([]);
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');
  const [exportPeriod, setExportPeriod] = useState<'daily' | 'mtd' | 'prev_month' | 'all'>('mtd');
  const [queuing, setQueuing] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [ov, ex, hl, mi, ins] = await Promise.all([
        apiRequest<{ daily: ReportSummary; mtd: ReportSummary; prevMonth: ReportSummary }>(`/reports/overview?date=${anchorDate}`),
        apiRequest<{ items: ExportJob[] }>('/jobs/exports'),
        apiRequest<HealthInfo>('/health'),
        apiRequest<NonNullable<typeof mealImpact>>('/reports/meal-impact').catch(() => null),
        apiRequest<{ agp: typeof agp }>('/reports/insights').catch(() => ({ agp: [] })),
      ]);
      setOverview(ov);
      setExportsList(ex.items);
      setHealth(hl);
      setMealImpact(mi);
      setAgp(ins.agp ?? []);
    } catch {
      toast('Could not load reports.', 'error');
    }
  }, [anchorDate, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshKey]);

  const handleQueueExport = async () => {
    setQueuing(true);
    try {
      const res = await apiRequest<{ job: ExportJob; dispatch: { mode: string } }>('/jobs/exports', {
        method: 'POST',
        body: JSON.stringify({ format: exportFormat, period: exportPeriod }),
      });
      toast(`Queued ${exportFormat.toUpperCase()} export (${res.dispatch.mode})`, 'ok');
      setTimeout(() => void loadAll(), 900);
    } catch {
      toast('Failed to queue export job.', 'error');
    } finally {
      setQueuing(false);
    }
  };

  const handleQueueDigest = async () => {
    try {
      await apiRequest('/jobs/digests', { method: 'POST' });
      toast('Daily digest job queued on BullMQ.', 'info');
      void loadAll();
    } catch {
      toast('Could not queue digest job.', 'error');
    }
  };

  const selected =
    activePeriod === 'daily' ? overview?.daily : activePeriod === 'mtd' ? overview?.mtd : overview?.prevMonth;
  const targetLow = user?.targetLow ?? 70;
  const targetHigh = user?.targetHigh ?? 180;

  return (
    <section style={{ paddingTop: 30, paddingBottom: 56 }}>
      <div className="wrap">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18 }}>
          <div>
            <span className="kicker">Clinical Analytics</span>
            <h1 className="t-h2" style={{ marginTop: 10 }}>
              Daily, MTD &amp; <span className="muted">prev month.</span>
            </h1>
          </div>

          <div className="no-print" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            <input
              type="date"
              aria-label="Report anchor date"
              className="input mono"
              max={today}
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value || today)}
              style={{ width: 148, padding: '7px 12px', fontSize: '0.8rem', borderRadius: 999 }}
            />
            <button type="button" onClick={handleQueueDigest} className="nm-btn sm"><Sparkles size={14} /> Queue digest</button>
            <button type="button" onClick={() => window.print()} className="nm-btn dark sm"><Printer size={14} /> Print PDF</button>
          </div>
        </div>

        {/* 3-Period Cards */}
        {overview && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 20, marginTop: 28 }}>
            {([['daily', overview.daily], ['mtd', overview.mtd], ['prev_month', overview.prevMonth]] as const).map(([key, rep]) => {
              const isSelected = activePeriod === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivePeriod(key)}
                  className={`nm-card interactive ${isSelected ? 'accent' : ''}`}
                  style={{ textAlign: 'left', border: 0, cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--ink2)' }}>
                      {rep.label}
                    </span>
                    <span style={{ fontSize: '0.66rem', fontWeight: 700, opacity: 0.85 }}>
                      {rep.cached ? (health?.dependencies.redis.stats.tier === 'redis' ? 'REDIS HIT' : 'CACHE HIT') : 'LIVE'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
                    <span className="t-num" style={{ fontSize: '2.8rem', fontWeight: 800 }}>
                      {formatGlucose(rep.stats.average, unit)}
                    </span>
                    <span style={{ fontSize: '0.82rem', fontWeight: 600, opacity: 0.78, whiteSpace: 'nowrap' }}>
                      {unit} avg
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--line)', fontSize: '0.84rem' }}>
                    <div><div style={{ fontSize: '0.62rem', opacity: 0.72, fontWeight: 700 }}>HIGH</div><strong>{formatGlucose(rep.stats.highest, unit)}</strong></div>
                    <div><div style={{ fontSize: '0.62rem', opacity: 0.72, fontWeight: 700 }}>LOW</div><strong>{formatGlucose(rep.stats.lowest, unit)}</strong></div>
                    <div><div style={{ fontSize: '0.62rem', opacity: 0.72, fontWeight: 700 }}>COUNT</div><strong>{rep.stats.count}</strong></div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Period Deep Dive */}
        {selected && (
          <div className="nm-card" style={{ marginTop: 24 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 18 }}>
              <div>
                <span className="kicker plain" style={{ fontSize: '0.68rem', color: 'var(--ink3)' }}>{selected.from} → {selected.to}</span>
                <h2 style={{ margin: '2px 0 0', fontSize: '1.55rem', fontWeight: 800 }}>{selected.label} Breakdown</h2>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: '0.86rem' }} className="tabular">
                <span>Median: <strong>{formatGlucose(selected.stats.median, unit)}</strong></span>
                <span>SD: <strong>{selected.stats.stdDev !== null ? formatGlucose(selected.stats.stdDev, unit) : '—'}</strong></span>
                <span>CV: <strong>{selected.stats.cvPercent !== null ? `${selected.stats.cvPercent}%` : '—'}</strong></span>
                <span>GMI (eA1C): <strong style={{ color: 'var(--acc-strong)' }}>{selected.stats.estimatedA1c ? `${selected.stats.estimatedA1c}%` : '—'}</strong></span>
              </div>
            </div>

            <TimeInRangeBar tir={selected.stats.timeInRange} targetLow={targetLow} targetHigh={targetHigh} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 22, marginTop: 24 }}>
              <GlucoseTrendChart series={selected.dailySeries} targetLow={targetLow} targetHigh={targetHigh} unit={unit} height={250} />
              <SlotBarChart slots={selected.slots} unit={unit} height={250} />
            </div>

            <div style={{ overflowX: 'auto', marginTop: 22 }}>
              <div className="rows" style={{ minWidth: 460 }}>
                <div className="kicker plain" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.7fr 0.8fr 0.8fr 0.8fr', gap: 12, padding: '10px 0', color: 'var(--ink3)' }}>
                  <span>Slot</span><span>Count</span><span>Average</span><span>Highest</span><span>Lowest</span>
                </div>
                {selected.slots.map((s) => (
                  <div key={s.slot} className="row" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.7fr 0.8fr 0.8fr 0.8fr', gap: 12, padding: '12px 0', fontSize: '0.92rem' }}>
                    <strong>{s.label}</strong>
                    <span className="tabular">{s.count}</span>
                    <span className="tabular" style={{ fontWeight: 700, color: 'var(--acc-strong)' }}>{formatGlucose(s.average, unit)}</span>
                    <span className="tabular">{formatGlucose(s.highest, unit)}</span>
                    <span className="tabular">{formatGlucose(s.lowest, unit)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* AGP Percentile Bands (Gold-Standard Clinical View) */}
        {agp.length > 0 && (
          <div className="nm-card" style={{ marginTop: 24 }}>
            <div style={{ marginBottom: 14 }}>
              <span className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Ambulatory Glucose Profile (60 Days)</span>
              <h3 style={{ margin: '2px 0 0', fontSize: '1.35rem', fontWeight: 800 }}>Percentile bands by slot</h3>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 520, display: 'flex', flexDirection: 'column', gap: 14 }}>
                {agp.map((row) => {
                  const maxScale = 280;
                  const pct = (v: number | null) => v === null ? 0 : Math.max(0, Math.min(100, ((v - 40) / (maxScale - 40)) * 100));
                  return (
                    <div key={row.slot} style={{ display: 'grid', gridTemplateColumns: '120px 1fr 110px', gap: 14, alignItems: 'center' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{row.label}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--ink3)' }}>n={row.count}</div>
                      </div>
                      <div style={{ position: 'relative', height: 22, borderRadius: 999, background: 'var(--surface-soft)', boxShadow: 'var(--nm-in-sm)', overflow: 'hidden' }}>
                        {/* Shaded target range band */}
                        <div
                          title={`Target range: ${targetLow}–${targetHigh} mg/dL`}
                          style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: `${pct(targetLow)}%`,
                            width: `${Math.max(0, pct(targetHigh) - pct(targetLow))}%`,
                            background: 'var(--ok-soft)',
                          }}
                        />
                        {row.p10 !== null && row.p90 !== null && (
                          <div title={`P10–P90: ${formatGlucose(row.p10, unit)}–${formatGlucose(row.p90, unit)} ${unit}`} style={{ position: 'absolute', top: 6, height: 10, left: `${pct(row.p10)}%`, width: `${Math.max(2, pct(row.p90) - pct(row.p10))}%`, borderRadius: 999, background: 'var(--acc-soft)' }} />
                        )}
                        {row.p25 !== null && row.p75 !== null && (
                          <div title={`P25–P75: ${formatGlucose(row.p25, unit)}–${formatGlucose(row.p75, unit)} ${unit}`} style={{ position: 'absolute', top: 4, height: 14, left: `${pct(row.p25)}%`, width: `${Math.max(2, pct(row.p75) - pct(row.p25))}%`, borderRadius: 999, background: 'var(--acc)', opacity: 0.78 }} />
                        )}
                        {row.p50 !== null && (
                          <div title={`Median (P50): ${formatGlucose(row.p50, unit)} ${unit}`} style={{ position: 'absolute', top: 2, bottom: 2, width: 4, left: `calc(${pct(row.p50)}% - 2px)`, borderRadius: 999, background: 'var(--ink)' }} />
                        )}
                      </div>
                      <div className="mono" style={{ fontSize: '0.74rem', textAlign: 'right', color: 'var(--ink2)' }}>
                        P50: <strong style={{ color: 'var(--ink)' }}>{formatGlucose(row.p50, unit)}</strong>
                      </div>
                    </div>
                  );
                })}
                {/* Numeric X-axis ticks */}
                <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 110px', gap: 14 }}>
                  <span />
                  <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--ink3)' }}>
                    {[40, 100, 160, 220, 280].map((v) => (
                      <span key={v}>{formatGlucose(v, unit)}</span>
                    ))}
                  </div>
                  <span className="mono" style={{ fontSize: '0.66rem', textAlign: 'right', color: 'var(--ink3)' }}>{unit}</span>
                </div>
              </div>
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--ink3)', marginTop: 10 }}>
              Green shade = Target ({formatGlucose(targetLow, unit)}–{formatGlucose(targetHigh, unit)} {unit}) · Outer band = P10–P90 · Inner band = P25–P75 (IQR) · Tick = Median (P50)
            </div>
          </div>
        )}

        {/* Meal Impact Intelligence Engine */}
        {mealImpact && (mealImpact.bestMeals.length > 0 || mealImpact.spikeTriggers.length > 0) && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 22, marginTop: 24 }}>
            <div className="nm-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <TrendingDown size={16} color="var(--ok)" />
                <div>
                  <div className="kicker plain" style={{ fontSize: '0.62rem', color: 'var(--ink3)' }}>Meal Impact Intelligence</div>
                  <h3 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800 }}>Gentlest meals</h3>
                </div>
              </div>
              <div className="rows">
                {mealImpact.bestMeals.map((m) => (
                  <Link
                    key={`${m.slotLabel}-${m.mealTag}`}
                    to={`/readings?search=${encodeURIComponent(m.mealTag)}`}
                    className="row"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 4px', gap: 10, borderRadius: 10 }}
                    title={`View all "${m.mealTag}" readings`}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{m.mealTag}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink3)' }}>{m.slotLabel} · {m.count} logs · {m.inRangePct}% in range →</div>
                    </div>
                    <span className="chip in-range">{formatGlucose(m.average, unit)} {unit}</span>
                  </Link>
                ))}
              </div>
            </div>

            <div className="nm-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <TrendingUp size={16} color="var(--high)" />
                <div>
                  <div className="kicker plain" style={{ fontSize: '0.62rem', color: 'var(--ink3)' }}>Watch List</div>
                  <h3 style={{ margin: 0, fontSize: '1.22rem', fontWeight: 800 }}>Biggest spike triggers</h3>
                </div>
              </div>
              <div className="rows">
                {mealImpact.spikeTriggers.map((m) => (
                  <Link
                    key={`${m.slotLabel}-${m.mealTag}`}
                    to={`/readings?search=${encodeURIComponent(m.mealTag)}`}
                    className="row"
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 4px', gap: 10, borderRadius: 10 }}
                    title={`View all "${m.mealTag}" readings`}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{m.mealTag}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ink3)' }}>{m.slotLabel} · {m.count} logs · {m.deltaFromOverall >= 0 ? '+' : ''}{formatGlucose(m.deltaFromOverall, unit)} vs avg →</div>
                    </div>
                    <span className="chip high">{formatGlucose(m.average, unit)} {unit}</span>
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* BullMQ Async Exports + Infrastructure Telemetry */}
        <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, marginTop: 24 }}>
          <div className="nm-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>BullMQ Queues</div>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.3rem', fontWeight: 800 }}>Async CSV &amp; JSON Exports</h3>
              </div>
              <button type="button" className="nm-icon-btn sm" onClick={loadAll}><RefreshCw size={13} /></button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              <select className="select" value={exportPeriod} onChange={(e) => setExportPeriod(e.target.value as typeof exportPeriod)} style={{ flex: 1, minWidth: 130, borderRadius: 999 }}>
                <option value="daily">Daily</option>
                <option value="mtd">MTD</option>
                <option value="prev_month">Previous Month</option>
                <option value="all">All History</option>
              </select>
              <select className="select" value={exportFormat} onChange={(e) => setExportFormat(e.target.value as 'csv' | 'json')} style={{ width: 96, borderRadius: 999 }}>
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
              </select>
              <button type="button" onClick={handleQueueExport} disabled={queuing} className="nm-btn primary sm">
                {queuing ? 'Queuing...' : 'Generate'}
              </button>
            </div>

            <div className="rows">
              {exportsList.slice(0, 6).map((j) => (
                <div key={j.id} className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '11px 0' }}>
                  <div>
                    <div className="mono" style={{ fontSize: '0.76rem', fontWeight: 700 }}>{j.filename}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink2)' }}>
                      {j.status.toUpperCase()} · {j.rowCount} rows · {formatTimeAgo(j.createdAt)}
                    </div>
                  </div>
                  {j.status === 'completed' ? (
                    <button type="button" className="nm-btn xs" onClick={() => downloadExportFile(j.id, j.filename).catch(() => toast('Download failed', 'error'))}>
                      <Download size={12} /> Download
                    </button>
                  ) : (
                    <span className="chip high">{j.status}</span>
                  )}
                </div>
              ))}
              {exportsList.length === 0 && (
                <p style={{ fontSize: '0.84rem', color: 'var(--ink2)', paddingTop: 12 }}>No exports queued yet.</p>
              )}
            </div>
          </div>

          <div className="nm-card inset">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Server size={16} color="var(--acc)" />
              <span className="kicker plain" style={{ color: 'var(--ink2)', fontSize: '0.7rem' }}>Live Infrastructure Telemetry</span>
            </div>
            {health ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--line2)', paddingBottom: 10 }}>
                  <span>PostgreSQL</span>
                  <strong style={{ color: health.dependencies.postgres.ok ? 'var(--ok)' : 'var(--high)' }}>
                    {health.dependencies.postgres.ok
                      ? `CONNECTED · ${health.dependencies.postgres.latencyMs}ms${health.dependencies.postgres.pool ? ` (${health.dependencies.postgres.pool.idle}/${health.dependencies.postgres.pool.total} idle)` : ''}`
                      : 'OFFLINE'}
                  </strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--line2)', paddingBottom: 10 }}>
                  <span>Cache Tier</span>
                  <strong style={{ color: health.dependencies.redis.ok ? 'var(--ok)' : 'var(--acc-strong)' }}>
                    {health.dependencies.redis.ok
                      ? `REDIS · ${health.dependencies.redis.latencyMs}ms`
                      : (health.dependencies.redis.stats.tier ?? 'memory-lru').toUpperCase()}
                  </strong>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: '0.8rem' }}>
                  <div><div style={{ fontSize: '0.62rem', color: 'var(--ink3)', fontWeight: 700 }}>HITS</div><strong>{health.dependencies.redis.stats.hits}</strong></div>
                  <div><div style={{ fontSize: '0.62rem', color: 'var(--ink3)', fontWeight: 700 }}>MISSES</div><strong>{health.dependencies.redis.stats.misses}</strong></div>
                  <div><div style={{ fontSize: '0.62rem', color: 'var(--ink3)', fontWeight: 700 }}>INVALIDATIONS</div><strong>{health.dependencies.redis.stats.invalidations}</strong></div>
                </div>
                <div style={{ borderTop: '1px solid var(--line2)', paddingTop: 12 }}>
                  <div style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--ink3)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>
                    BullMQ ({health.dependencies.bullmq.backend})
                  </div>
                  {health.dependencies.bullmq.queues.map((q) => (
                    <div key={q.name} className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', padding: '4px 0' }}>
                      <span>{q.name}</span>
                      <span style={{ color: 'var(--ink2)' }}>W:{q.waiting} A:{q.active} C:{q.completed} F:{q.failed}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--ink3)', fontSize: '0.84rem' }}>Loading telemetry...</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

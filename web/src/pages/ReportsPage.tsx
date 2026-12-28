import { useCallback, useEffect, useState } from 'react';
import { Download, Printer, RefreshCw, Server, Sparkles } from 'lucide-react';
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

  const [overview, setOverview] = useState<{
    daily: ReportSummary;
    mtd: ReportSummary;
    prevMonth: ReportSummary;
  } | null>(null);
  const [activePeriod, setActivePeriod] = useState<'daily' | 'mtd' | 'prev_month'>('mtd');
  const [exportsList, setExportsList] = useState<ExportJob[]>([]);
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');
  const [exportPeriod, setExportPeriod] = useState<'daily' | 'mtd' | 'prev_month' | 'all'>('mtd');
  const [queuing, setQueuing] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [ov, ex, hl] = await Promise.all([
        apiRequest<{ daily: ReportSummary; mtd: ReportSummary; prevMonth: ReportSummary }>(
          `/reports/overview?date=${today}`,
        ),
        apiRequest<{ items: ExportJob[] }>('/jobs/exports'),
        apiRequest<HealthInfo>('/health'),
      ]);
      setOverview(ov);
      setExportsList(ex.items);
      setHealth(hl);
    } catch {
      toast('Could not load reports.', 'error');
    }
  }, [today, toast]);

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
      setTimeout(() => {
        void loadAll();
      }, 900);
    } catch {
      toast('Failed to queue export job.', 'error');
    } finally {
      setQueuing(false);
    }
  };

  const handleQueueDigest = async () => {
    try {
      await apiRequest('/jobs/digests', { method: 'POST' });
      toast('Daily summary digest job queued on BullMQ.', 'info');
      void loadAll();
    } catch {
      toast('Could not queue digest job.', 'error');
    }
  };

  const selected =
    activePeriod === 'daily'
      ? overview?.daily
      : activePeriod === 'mtd'
        ? overview?.mtd
        : overview?.prevMonth;

  const targetLow = user?.targetLow ?? 70;
  const targetHigh = user?.targetHigh ?? 180;

  return (
    <section className="band-paper" style={{ minHeight: '82vh', paddingTop: 40, paddingBottom: 72 }}>
      <div className="wrap">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 18 }}>
          <div>
            <div className="section-mark">
              <span className="num">RP</span>
              <span className="lbl">Clinical Analytics</span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5vw, 4.4rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
              Daily, MTD &amp; <span className="serif-i" style={{ color: 'var(--accent-deep)', fontWeight: 400 }}>prev month.</span>
            </h1>
          </div>

          <div className="no-print" style={{ display: 'flex', gap: 10 }}>
            <button type="button" onClick={handleQueueDigest} className="btn-outline">
              <Sparkles size={14} /> Queue Digest
            </button>
            <button type="button" onClick={() => window.print()} className="btn-dark">
              <Printer size={15} /> Print Clinical PDF
            </button>
          </div>
        </div>

        {/* 3-Period Comparison Matrix */}
        {overview && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, marginTop: 32 }}>
            {([
              ['daily', overview.daily],
              ['mtd', overview.mtd],
              ['prev_month', overview.prevMonth],
            ] as const).map(([key, rep]) => {
              const isSelected = activePeriod === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActivePeriod(key)}
                  className="panel-frame"
                  style={{
                    textAlign: 'left',
                    padding: 20,
                    cursor: 'pointer',
                    background: isSelected ? 'var(--plum)' : '#faf6ee',
                    color: isSelected ? 'var(--paper)' : 'var(--coal)',
                    boxShadow: isSelected ? '6px 6px 0 var(--pink)' : '3px 3px 0 rgba(22,13,18,0.08)',
                    transition: 'transform 130ms ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="mono-label" style={{ opacity: 0.78 }}>{rep.label}</span>
                    <span className="mono" style={{ fontSize: '0.64rem', color: isSelected ? 'var(--mint)' : 'var(--accent-deep)', fontWeight: 700 }}>
                      {rep.cached ? 'CACHE HIT' : 'SQL'}
                    </span>
                  </div>
                  <div className="mono" style={{ fontSize: '2.6rem', fontWeight: 700, letterSpacing: '-0.05em', marginTop: 8, lineHeight: 1 }}>
                    {formatGlucose(rep.stats.average, unit)}
                    <span style={{ fontSize: '0.82rem', fontWeight: 500, opacity: 0.7, marginLeft: 6 }}>avg {unit}</span>
                  </div>
                  <div
                    className="mono"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(3, 1fr)',
                      gap: 8,
                      marginTop: 14,
                      paddingTop: 12,
                      borderTop: `1px solid ${isSelected ? 'rgba(243,238,228,0.22)' : 'var(--line-light)'}`,
                      fontSize: '0.72rem',
                    }}
                  >
                    <div><div style={{ opacity: 0.6 }}>HIGH</div><strong>{formatGlucose(rep.stats.highest, unit)}</strong></div>
                    <div><div style={{ opacity: 0.6 }}>LOW</div><strong>{formatGlucose(rep.stats.lowest, unit)}</strong></div>
                    <div><div style={{ opacity: 0.6 }}>COUNT</div><strong>{rep.stats.count}</strong></div>
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Period Deep Dive */}
        {selected && (
          <div style={{ marginTop: 34 }}>
            <div className="panel-frame" style={{ padding: 24 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 18 }}>
                <div>
                  <span className="mono-label" style={{ opacity: 0.62 }}>{selected.from} → {selected.to}</span>
                  <h2 style={{ margin: '2px 0 0', fontSize: '1.8rem', fontWeight: 800, letterSpacing: '-0.04em' }}>
                    {selected.label} Breakdown
                  </h2>
                </div>
                <div className="mono" style={{ display: 'flex', flexWrap: 'wrap', gap: 16, fontSize: '0.78rem' }}>
                  <span>Median: <strong>{formatGlucose(selected.stats.median, unit)}</strong></span>
                  <span>SD: <strong>{selected.stats.stdDev ?? '—'}</strong></span>
                  <span>CV: <strong>{selected.stats.cvPercent !== null ? `${selected.stats.cvPercent}%` : '—'}</strong></span>
                  <span>GMI (eA1C): <strong style={{ color: 'var(--accent-deep)' }}>{selected.stats.estimatedA1c ? `${selected.stats.estimatedA1c}%` : '—'}</strong></span>
                </div>
              </div>

              <TimeInRangeBar tir={selected.stats.timeInRange} targetLow={targetLow} targetHigh={targetHigh} />

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24, marginTop: 26 }}>
                <GlucoseTrendChart series={selected.dailySeries} targetLow={targetLow} targetHigh={targetHigh} unit={unit} height={260} />
                <SlotBarChart slots={selected.slots} unit={unit} height={260} />
              </div>

              {/* Per-slot summary table */}
              <div className="index-list" style={{ marginTop: 24 }}>
                <div
                  className="mono-label"
                  style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.7fr 0.8fr 0.8fr 0.8fr', gap: 12, padding: '10px 0', opacity: 0.62 }}
                >
                  <span>Slot</span>
                  <span>Count</span>
                  <span>Average</span>
                  <span>Highest</span>
                  <span>Lowest</span>
                </div>
                {selected.slots.map((s) => (
                  <div
                    key={s.slot}
                    className="index-row"
                    style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.7fr 0.8fr 0.8fr 0.8fr', gap: 12, padding: '12px 0', fontSize: '0.94rem' }}
                  >
                    <strong>{s.label}</strong>
                    <span className="mono">{s.count}</span>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--accent-deep)' }}>{formatGlucose(s.average, unit)}</span>
                    <span className="mono">{formatGlucose(s.highest, unit)}</span>
                    <span className="mono">{formatGlucose(s.lowest, unit)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* BullMQ Async Exports & Redis Telemetry */}
        <div className="no-print" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 22, marginTop: 32 }}>
          <div className="panel-frame" style={{ padding: 24 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div>
                <div className="mono-label" style={{ opacity: 0.62 }}>BullMQ Background Jobs</div>
                <h3 style={{ margin: '2px 0 0', fontSize: '1.4rem', fontWeight: 800 }}>Async CSV &amp; JSON Exports</h3>
              </div>
              <button type="button" className="btn-outline" onClick={loadAll} style={{ minHeight: 32, padding: '0 10px' }}>
                <RefreshCw size={13} />
              </button>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 16 }}>
              <select className="select mono" value={exportPeriod} onChange={(e) => setExportPeriod(e.target.value as typeof exportPeriod)} style={{ flex: 1, minWidth: 130 }}>
                <option value="daily">Daily</option>
                <option value="mtd">MTD</option>
                <option value="prev_month">Previous Month</option>
                <option value="all">All History</option>
              </select>
              <select className="select mono" value={exportFormat} onChange={(e) => setExportFormat(e.target.value as 'csv' | 'json')} style={{ width: 110 }}>
                <option value="csv">CSV</option>
                <option value="json">JSON</option>
              </select>
              <button type="button" onClick={handleQueueExport} disabled={queuing} className="btn-primary sm">
                {queuing ? 'Queuing...' : 'Generate'}
              </button>
            </div>

            <div className="index-list">
              {exportsList.slice(0, 6).map((j) => (
                <div
                  key={j.id}
                  className="index-row"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '11px 0' }}
                >
                  <div>
                    <div className="mono" style={{ fontSize: '0.78rem', fontWeight: 700 }}>{j.filename}</div>
                    <div className="mono" style={{ fontSize: '0.66rem', opacity: 0.6 }}>
                      {j.status.toUpperCase()} · {j.rowCount} rows · {formatTimeAgo(j.createdAt)}
                    </div>
                  </div>
                  {j.status === 'completed' ? (
                    <button
                      type="button"
                      className="btn-outline"
                      onClick={() => downloadExportFile(j.id, j.filename).catch(() => toast('Download failed', 'error'))}
                      style={{ minHeight: 30, padding: '0 10px', fontSize: '0.66rem' }}
                    >
                      <Download size={12} /> Download
                    </button>
                  ) : (
                    <span className="status-badge high">{j.status}</span>
                  )}
                </div>
              ))}
              {exportsList.length === 0 && (
                <p className="mono" style={{ fontSize: '0.76rem', opacity: 0.56, paddingTop: 14 }}>
                  No exports queued yet. Click Generate to dispatch a job.
                </p>
              )}
            </div>
          </div>

          <div className="panel-frame dark band-ink" style={{ padding: 24, color: 'var(--paper)', background: 'var(--ink)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Server size={16} color="#ff7a2f" />
              <span className="mono-label" style={{ opacity: 0.78 }}>Live Infrastructure Telemetry</span>
            </div>

            {health ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--line-dark)', paddingBottom: 10 }}>
                  <span className="mono" style={{ fontSize: '0.78rem' }}>PostgreSQL</span>
                  <span className="mono" style={{ fontSize: '0.78rem', color: health.dependencies.postgres.ok ? 'var(--mint)' : 'var(--pink)', fontWeight: 700 }}>
                    {health.dependencies.postgres.ok ? `CONNECTED · ${health.dependencies.postgres.latencyMs}ms` : 'OFFLINE'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--line-dark)', paddingBottom: 10 }}>
                  <span className="mono" style={{ fontSize: '0.78rem' }}>Redis Cache</span>
                  <span className="mono" style={{ fontSize: '0.78rem', color: health.dependencies.redis.ok ? 'var(--mint)' : 'var(--accent)', fontWeight: 700 }}>
                    {health.dependencies.redis.ok ? `READY · ${health.dependencies.redis.latencyMs}ms` : health.dependencies.redis.status.toUpperCase()}
                  </span>
                </div>
                <div className="mono" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, fontSize: '0.72rem', opacity: 0.85 }}>
                  <div><div style={{ opacity: 0.55 }}>HITS</div><strong>{health.dependencies.redis.stats.hits}</strong></div>
                  <div><div style={{ opacity: 0.55 }}>MISSES</div><strong>{health.dependencies.redis.stats.misses}</strong></div>
                  <div><div style={{ opacity: 0.55 }}>INVALIDATIONS</div><strong>{health.dependencies.redis.stats.invalidations}</strong></div>
                </div>

                <div style={{ marginTop: 8, borderTop: '1px solid var(--line-dark)', paddingTop: 12 }}>
                  <div className="mono-label" style={{ opacity: 0.6, marginBottom: 8 }}>
                    BullMQ Queues ({health.dependencies.bullmq.backend})
                  </div>
                  {health.dependencies.bullmq.queues.map((q) => (
                    <div key={q.name} className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', padding: '4px 0' }}>
                      <span>{q.name}</span>
                      <span style={{ opacity: 0.78 }}>
                        W:{q.waiting} A:{q.active} C:{q.completed} F:{q.failed}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mono" style={{ opacity: 0.55, fontSize: '0.78rem' }}>Loading telemetry...</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

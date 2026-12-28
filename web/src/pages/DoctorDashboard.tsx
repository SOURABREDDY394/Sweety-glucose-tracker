import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  History,
  Link2,
  MessageSquarePlus,
  Users,
} from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { SLOT_INFO, formatGlucose, formatShortDate, formatTimeAgo, getGlucoseStatus } from '../lib/units';
import type { AlertItem, CareNote, Reading, ReportSummary } from '../lib/types';
import { ConsistencyHeatmap, GlucoseTrendChart, SlotBarChart, TimeInRangeBar } from '../components/Charts';
import { Pagination } from '../components/Pagination';

interface DoctorPatientRow {
  id: string;
  fullName: string;
  email: string;
  inviteCode: string | null;
  targetLow: number;
  targetHigh: number;
  totalReadings: number;
  avg30d: number | null;
  min30d: number | null;
  max30d: number | null;
  openAlerts: number;
  latestReading: { valueMgdl: number; date: string; slot: string } | null;
}

export function DoctorDashboard() {
  const { user } = useAuth();
  const { unit, toast } = usePrefs();

  const [patients, setPatients] = useState<DoctorPatientRow[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; actorName: string | null; targetName: string | null; createdAt: string }>>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [linking, setLinking] = useState(false);

  const [tab, setTab] = useState<'roster' | 'alerts' | 'audit'>('roster');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [detailPeriod, setDetailPeriod] = useState<'daily' | 'mtd' | 'prev_month'>('mtd');
  const [detail, setDetail] = useState<{
    patient: { id: string; fullName: string; email: string; targetLow: number; targetHigh: number };
    reports: { daily: ReportSummary; mtd: ReportSummary; prevMonth: ReportSummary };
    heatmap: { items: Array<{ date: string; count: number; average: number | null }> };
    notes: CareNote[];
  } | null>(null);
  const [detailReadings, setDetailReadings] = useState<{ items: Reading[]; pagination: { page: number; limit: number; total: number; totalPages: number } } | null>(null);
  const [readingsPage, setReadingsPage] = useState(1);

  const [noteBody, setNoteBody] = useState('');
  const [noteSeverity, setNoteSeverity] = useState<'info' | 'attention' | 'urgent'>('info');
  const [postingNote, setPostingNote] = useState(false);

  const loadConsole = useCallback(async () => {
    try {
      const [pRes, aRes, auRes] = await Promise.all([
        apiRequest<{ items: DoctorPatientRow[] }>('/doctor/patients'),
        apiRequest<{ items: AlertItem[] }>('/doctor/alerts'),
        apiRequest<{ items: typeof auditLogs }>('/doctor/audit'),
      ]);
      setPatients(pRes.items);
      setAlerts(aRes.items);
      setAuditLogs(auRes.items);
    } catch {
      toast('Could not load clinic console.', 'error');
    }
  }, [toast]);

  useEffect(() => {
    void loadConsole();
  }, [loadConsole]);

  const loadPatientDetail = useCallback(async (pid: string, pageNum = 1) => {
    try {
      const [ov, rd] = await Promise.all([
        apiRequest<NonNullable<typeof detail>>(`/doctor/patients/${pid}/overview`),
        apiRequest<NonNullable<typeof detailReadings>>(
          `/doctor/patients/${pid}/readings?page=${pageNum}&limit=8`,
        ),
      ]);
      setDetail(ov);
      setDetailReadings(rd);
    } catch {
      toast('Failed to load patient details.', 'error');
    }
  }, [toast]);

  useEffect(() => {
    if (selectedPatientId) {
      void loadPatientDetail(selectedPatientId, readingsPage);
    }
  }, [selectedPatientId, readingsPage, loadPatientDetail]);

  const handleLinkPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setLinking(true);
    try {
      const res = await apiRequest<{ patient: { fullName: string } }>('/doctor/patients/link', {
        method: 'POST',
        body: JSON.stringify({ inviteCode: inviteCode.trim() }),
      });
      toast(`Linked patient: ${res.patient.fullName}`, 'ok');
      setInviteCode('');
      void loadConsole();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Invalid invite code', 'error');
    } finally {
      setLinking(false);
    }
  };

  const handlePostNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId || !noteBody.trim()) return;
    setPostingNote(true);
    try {
      await apiRequest(`/doctor/patients/${selectedPatientId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ body: noteBody.trim(), severity: noteSeverity }),
      });
      setNoteBody('');
      toast('Care note published to patient record.', 'ok');
      void loadPatientDetail(selectedPatientId, readingsPage);
    } catch {
      toast('Could not add care note.', 'error');
    } finally {
      setPostingNote(false);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    try {
      await apiRequest(`/alerts/${alertId}/ack`, { method: 'PATCH' });
      toast('Alert acknowledged.', 'ok');
      void loadConsole();
    } catch {
      toast('Could not acknowledge alert.', 'error');
    }
  };

  const openAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  // Patient Drill-Down View
  if (selectedPatientId && detail) {
    const activeReport =
      detailPeriod === 'daily'
        ? detail.reports.daily
        : detailPeriod === 'mtd'
          ? detail.reports.mtd
          : detail.reports.prevMonth;

    return (
      <section className="band-paper" style={{ minHeight: '84vh', paddingTop: 36, paddingBottom: 72 }}>
        <div className="wrap">
          <button
            type="button"
            onClick={() => {
              setSelectedPatientId(null);
              setDetail(null);
              setReadingsPage(1);
            }}
            className="btn-link"
            style={{ fontSize: '0.84rem', marginBottom: 18 }}
          >
            <ArrowLeft size={14} /> Back to patient roster
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <div>
              <span className="section-mark">
                <span className="num">RX</span>
                <span className="lbl">Read-Only Clinical View</span>
              </span>
              <h1 style={{ margin: 0, fontSize: 'clamp(2.1rem, 4.4vw, 3.8rem)', fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 0.94 }}>
                {detail.patient.fullName}
              </h1>
              <div className="mono" style={{ fontSize: '0.76rem', opacity: 0.65, marginTop: 6 }}>
                {detail.patient.email} · Target {detail.patient.targetLow}–{detail.patient.targetHigh} mg/dL
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {([['daily', 'Daily'], ['mtd', 'MTD'], ['prev_month', 'Prev Month']] as const).map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => setDetailPeriod(k)} className={`btn-outline ${detailPeriod === k ? 'active' : ''}`} style={{ minHeight: 34 }}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="index-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', marginTop: 26, borderBottom: '2px solid var(--coal)' }}>
            {[
              { k: 'AVG', v: formatGlucose(activeReport.stats.average, unit) },
              { k: 'HIGH', v: formatGlucose(activeReport.stats.highest, unit) },
              { k: 'LOW', v: formatGlucose(activeReport.stats.lowest, unit) },
              { k: 'COUNT', v: String(activeReport.stats.count) },
              { k: 'EST. A1C', v: activeReport.stats.estimatedA1c ? `${activeReport.stats.estimatedA1c}%` : '—' },
              { k: 'TIR', v: `${activeReport.stats.timeInRange.inRangePct}%` },
            ].map((m) => (
              <div key={m.k} style={{ padding: '18px 12px' }}>
                <div className="mono-label" style={{ opacity: 0.6 }}>{m.k}</div>
                <div className="mono" style={{ fontSize: '2.1rem', fontWeight: 700, letterSpacing: '-0.04em' }}>{m.v}</div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 20 }}>
            <TimeInRangeBar tir={activeReport.stats.timeInRange} targetLow={detail.patient.targetLow} targetHigh={detail.patient.targetHigh} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 26 }}>
            <div className="panel-frame" style={{ padding: 20 }}>
              <GlucoseTrendChart series={activeReport.dailySeries} targetLow={detail.patient.targetLow} targetHigh={detail.patient.targetHigh} unit={unit} height={240} />
            </div>
            <div className="panel-frame" style={{ padding: 20 }}>
              <SlotBarChart slots={activeReport.slots} unit={unit} height={240} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 22 }}>
            {/* Care note composer */}
            <div className="panel-frame" style={{ padding: 22 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <MessageSquarePlus size={16} color="var(--accent-deep)" />
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Clinical Care Notes</h3>
              </div>
              <form onSubmit={handlePostNote} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 18 }}>
                <textarea
                  className="textarea"
                  rows={3}
                  placeholder="Write dietary guidance, medication notes, or follow-up advice..."
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  required
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <select className="select mono" value={noteSeverity} onChange={(e) => setNoteSeverity(e.target.value as typeof noteSeverity)} style={{ width: 150 }}>
                    <option value="info">Info</option>
                    <option value="attention">Attention</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <button type="submit" disabled={postingNote} className="btn-primary sm">
                    {postingNote ? 'Posting...' : 'Publish note'}
                  </button>
                </div>
              </form>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {detail.notes.map((n) => (
                  <div key={n.id} style={{ borderLeft: `4px solid ${n.severity === 'urgent' ? 'var(--danger)' : n.severity === 'attention' ? 'var(--accent)' : 'var(--mint-deep)'}`, paddingLeft: 12 }}>
                    <div style={{ fontSize: '0.9rem' }}>{n.body}</div>
                    <div className="mono" style={{ fontSize: '0.66rem', opacity: 0.6, marginTop: 3 }}>
                      {n.severity.toUpperCase()} · {formatTimeAgo(n.createdAt)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="panel-frame" style={{ padding: 22 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.25rem', fontWeight: 800 }}>60-Day Slot Consistency</h3>
              <ConsistencyHeatmap items={detail.heatmap.items} unit={unit} />
            </div>
          </div>

          {/* Paginated read-only readings */}
          {detailReadings && (
            <div style={{ marginTop: 30 }}>
              <h3 style={{ margin: '0 0 10px', fontSize: '1.35rem', fontWeight: 800 }}>Recent Readings (Read-Only)</h3>
              <div className="index-list">
                {detailReadings.items.map((r) => {
                  const st = getGlucoseStatus(r.valueMgdl, detail.patient.targetLow, detail.patient.targetHigh);
                  return (
                    <div key={r.id} className="index-row" style={{ display: 'grid', gridTemplateColumns: '6.5rem 8.5rem 6.5rem 6.5rem 1fr', gap: 12, alignItems: 'center', padding: '12px 0' }}>
                      <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700 }}>{formatShortDate(r.readingDate)}</span>
                      <span style={{ fontWeight: 700 }}>{SLOT_INFO[r.slot].label}</span>
                      <span className="mono" style={{ fontWeight: 700, fontSize: '1.1rem' }}>{formatGlucose(r.valueMgdl, unit)}</span>
                      <span className={`status-badge ${st.key}`}>{st.label}</span>
                      <span style={{ fontSize: '0.84rem', opacity: 0.78 }}>{r.mealTag ? `[${r.mealTag}] ` : ''}{r.notes || ''}</span>
                    </div>
                  );
                })}
              </div>
              <Pagination
                page={detailReadings.pagination.page}
                totalPages={detailReadings.pagination.totalPages}
                total={detailReadings.pagination.total}
                limit={detailReadings.pagination.limit}
                onChange={setReadingsPage}
              />
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="band-paper" style={{ minHeight: '84vh', paddingTop: 40, paddingBottom: 72 }}>
      <div className="wrap">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
          <div>
            <div className="section-mark">
              <span className="num">DR</span>
              <span className="lbl">{user?.specialty || 'Clinical Console'}</span>
            </div>
            <h1 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5vw, 4.4rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
              Doctor <span className="serif-i" style={{ color: 'var(--accent-deep)', fontWeight: 400 }}>panel.</span>
            </h1>
          </div>

          {/* Link patient by invite code */}
          <form onSubmit={handleLinkPatient} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              type="text"
              className="input mono"
              placeholder="SWT-XXXX"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              style={{ width: 150, padding: '10px 12px', fontSize: '0.86rem', letterSpacing: '0.06em' }}
            />
            <button type="submit" disabled={linking} className="btn-primary sm">
              <Link2 size={14} /> {linking ? 'Linking...' : 'Link patient'}
            </button>
          </form>
        </div>

        {/* Summary Metrics */}
        <div className="index-list" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', marginTop: 28, borderBottom: '2px solid var(--coal)' }}>
          <div style={{ padding: '18px 0' }}>
            <div className="mono-label" style={{ opacity: 0.6 }}>Linked Patients</div>
            <div className="mono" style={{ fontSize: '2.6rem', fontWeight: 700, letterSpacing: '-0.05em' }}>{patients.length}</div>
          </div>
          <div style={{ padding: '18px 0' }}>
            <div className="mono-label" style={{ opacity: 0.6 }}>Open Alerts</div>
            <div className="mono" style={{ fontSize: '2.6rem', fontWeight: 700, letterSpacing: '-0.05em', color: openAlertsCount > 0 ? 'var(--danger)' : 'var(--mint-deep)' }}>
              {openAlertsCount}
            </div>
          </div>
          <div style={{ padding: '18px 0' }}>
            <div className="mono-label" style={{ opacity: 0.6 }}>Audit Events</div>
            <div className="mono" style={{ fontSize: '2.6rem', fontWeight: 700, letterSpacing: '-0.05em' }}>{auditLogs.length}</div>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 10, marginTop: 28 }}>
          <button type="button" onClick={() => setTab('roster')} className={`btn-outline ${tab === 'roster' ? 'active' : ''}`}>
            <Users size={13} /> Patient Roster ({patients.length})
          </button>
          <button type="button" onClick={() => setTab('alerts')} className={`btn-outline ${tab === 'alerts' ? 'active' : ''}`}>
            <AlertTriangle size={13} /> Alert Triage ({openAlertsCount})
          </button>
          <button type="button" onClick={() => setTab('audit')} className={`btn-outline ${tab === 'audit' ? 'active' : ''}`}>
            <History size={13} /> Audit Log
          </button>
        </div>

        {tab === 'roster' && (
          <div className="index-list" style={{ marginTop: 20 }}>
            {patients.map((p) => (
              <div
                key={p.id}
                className="index-row"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                  gap: 14,
                  alignItems: 'center',
                  padding: '20px 0',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>{p.fullName}</div>
                  <div className="mono" style={{ fontSize: '0.7rem', opacity: 0.62 }}>
                    {p.email} · <span style={{ whiteSpace: 'nowrap' }}>{p.inviteCode}</span>
                  </div>
                </div>
                <div>
                  <div className="mono-label" style={{ opacity: 0.56 }}>30D AVG</div>
                  <div className="mono" style={{ fontSize: '1.4rem', fontWeight: 700 }}>{formatGlucose(p.avg30d, unit)}</div>
                </div>
                <div>
                  <div className="mono-label" style={{ opacity: 0.56 }}>MIN / MAX</div>
                  <div className="mono" style={{ fontSize: '0.9rem', fontWeight: 700 }}>
                    {formatGlucose(p.min30d, unit)} / {formatGlucose(p.max30d, unit)}
                  </div>
                </div>
                <div>
                  <div className="mono-label" style={{ opacity: 0.56 }}>LATEST</div>
                  <div className="mono" style={{ fontSize: '0.88rem', fontWeight: 700 }}>
                    {p.latestReading ? `${formatGlucose(p.latestReading.valueMgdl, unit)} (${p.latestReading.slot})` : '—'}
                  </div>
                </div>
                <div>
                  {p.openAlerts > 0 ? (
                    <span className="status-badge critical">{p.openAlerts} open alert{p.openAlerts > 1 ? 's' : ''}</span>
                  ) : (
                    <span className="status-badge in-range">Stable</span>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPatientId(p.id);
                      setReadingsPage(1);
                    }}
                    className="btn-primary sm"
                  >
                    Open chart
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="index-list" style={{ marginTop: 20 }}>
            {alerts.map((a) => (
              <div key={a.id} className="index-row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', padding: '16px 0', gap: 12 }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className={`status-badge ${a.severity.includes('critical') ? 'critical' : a.severity.includes('low') ? 'low' : 'high'}`}>
                      {a.severity.replace('_', ' ')}
                    </span>
                    <strong>{a.patientName}</strong>
                    <span className="mono" style={{ fontSize: '0.7rem', opacity: 0.6 }}>{formatTimeAgo(a.createdAt)}</span>
                  </div>
                  <div style={{ fontSize: '0.92rem', marginTop: 4 }}>{a.message}</div>
                </div>
                {!a.acknowledged ? (
                  <button type="button" onClick={() => handleAckAlert(a.id)} className="btn-outline" style={{ minHeight: 32 }}>
                    <Check size={13} /> Acknowledge
                  </button>
                ) : (
                  <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.55 }}>ACKNOWLEDGED</span>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'audit' && (
          <div className="index-list" style={{ marginTop: 20 }}>
            {auditLogs.map((l) => (
              <div key={l.id} className="index-row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', padding: '12px 0', gap: 10 }}>
                <div>
                  <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--accent-deep)' }}>{l.action}</span>
                  <span style={{ marginLeft: 10, fontSize: '0.88rem' }}>
                    {l.actorName || 'System'} → {l.targetName || '—'}
                  </span>
                </div>
                <span className="mono" style={{ fontSize: '0.7rem', opacity: 0.6 }}>{formatTimeAgo(l.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

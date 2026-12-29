import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, Check, Copy, Download, History, KeyRound, Link2, MessageSquarePlus, Search, UserMinus, Users } from 'lucide-react';
import { apiRequest, ApiError, getStoredToken } from '../lib/api';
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
  const [rosterSearch, setRosterSearch] = useState('');
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; actorName: string | null; targetName: string | null; createdAt: string }>>([]);
  const [inviteCode, setInviteCode] = useState('');
  const [linking, setLinking] = useState(false);

  const [tab, setTab] = useState<'roster' | 'alerts' | 'audit' | 'security'>('roster');
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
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
        apiRequest<NonNullable<typeof detailReadings>>(`/doctor/patients/${pid}/readings?page=${pageNum}&limit=8`),
      ]);
      setDetail(ov);
      setDetailReadings(rd);
    } catch {
      toast('Failed to load patient details.', 'error');
    }
  }, [toast]);

  useEffect(() => {
    if (selectedPatientId) void loadPatientDetail(selectedPatientId, readingsPage);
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
      toast(`Linked ${res.patient.fullName}`, 'ok');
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
      toast('Care note published.', 'ok');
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

  const handleUnlinkPatient = async (pid: string, name: string) => {
    if (!window.confirm(`Unlink ${name} from your clinic roster?`)) return;
    try {
      await apiRequest(`/doctor/patients/${pid}`, { method: 'DELETE' });
      toast(`Unlinked ${name}.`, 'ok');
      if (selectedPatientId === pid) {
        setSelectedPatientId(null);
        setDetail(null);
      }
      void loadConsole();
    } catch {
      toast('Could not unlink patient.', 'error');
    }
  };

  const handleExportPatientCsv = async (pid: string, name: string) => {
    try {
      const apiBase = import.meta.env.VITE_API_URL || '/api';
      const token = getStoredToken();
      const res = await fetch(`${apiBase}/doctor/patients/${pid}/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sweety-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast(`Exported CSV for ${name}.`, 'ok');
    } catch {
      toast('Failed to export patient CSV.', 'error');
    }
  };

  const handleCopyPatientBrief = async () => {
    if (!detail) return;
    const mtd = detail.reports.mtd.stats;
    const text = [
      `Clinical Summary — ${detail.patient.fullName} (${detail.patient.email})`,
      `Target Range: ${detail.patient.targetLow}–${detail.patient.targetHigh} mg/dL`,
      `MTD Avg: ${mtd.average ?? '—'} mg/dL | High: ${mtd.highest ?? '—'} | Low: ${mtd.lowest ?? '—'} | Count: ${mtd.count}`,
      `est. A1C (GMI): ${mtd.estimatedA1c ?? '—'}% | Time in Range: ${mtd.timeInRange.inRangePct}%`,
      `Reviewed by: ${user?.fullName ?? 'Clinician'}`,
    ].join('\n');
    await navigator.clipboard.writeText(text).catch(() => undefined);
    toast('Copied clinical brief to clipboard.', 'ok');
  };

  const handleDoctorChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPw, newPassword: newPw }),
      });
      setCurPw('');
      setNewPw('');
      toast('Doctor password updated.', 'ok');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update password.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const getRiskBadge = (p: DoctorPatientRow) => {
    if (p.openAlerts >= 2 || (p.avg30d !== null && p.avg30d > 170)) {
      return { key: 'critical', label: 'High Priority' };
    }
    if (p.openAlerts === 1 || (p.avg30d !== null && p.avg30d > 145)) {
      return { key: 'high', label: 'Monitor' };
    }
    return { key: 'in-range', label: 'Low Risk' };
  };

  const filteredPatients = patients.filter(
    (p) =>
      p.fullName.toLowerCase().includes(rosterSearch.trim().toLowerCase()) ||
      p.email.toLowerCase().includes(rosterSearch.trim().toLowerCase()) ||
      (p.inviteCode ?? '').toLowerCase().includes(rosterSearch.trim().toLowerCase()),
  );

  const openAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  if (selectedPatientId && detail) {
    const activeReport =
      detailPeriod === 'daily' ? detail.reports.daily : detailPeriod === 'mtd' ? detail.reports.mtd : detail.reports.prevMonth;

    return (
      <section style={{ paddingTop: 28, paddingBottom: 56 }}>
        <div className="wrap">
          <button type="button" onClick={() => { setSelectedPatientId(null); setDetail(null); setReadingsPage(1); }} className="nm-btn xs" style={{ marginBottom: 18 }}>
            <ArrowLeft size={13} /> Back to roster
          </button>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <div>
              <span className="kicker">Read-only clinical chart</span>
              <h1 className="t-h2" style={{ marginTop: 8 }}>{detail.patient.fullName}</h1>
              <div style={{ fontSize: '0.84rem', color: 'var(--ink2)', marginTop: 4 }}>
                {detail.patient.email} · Target {detail.patient.targetLow}–{detail.patient.targetHigh} mg/dL
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <button type="button" className="nm-btn xs" onClick={handleCopyPatientBrief}>
                <Copy size={12} /> Copy Brief
              </button>
              <button type="button" className="nm-btn xs" onClick={() => handleExportPatientCsv(detail.patient.id, detail.patient.fullName)}>
                <Download size={12} /> Export CSV
              </button>
              <button type="button" className="nm-btn xs" style={{ color: 'var(--high)' }} onClick={() => handleUnlinkPatient(detail.patient.id, detail.patient.fullName)}>
                <UserMinus size={12} /> Unlink
              </button>
              <div className="seg">
                {([['daily', 'Daily'], ['mtd', 'MTD'], ['prev_month', 'Prev Month']] as const).map(([k, lbl]) => (
                  <button key={k} type="button" onClick={() => setDetailPeriod(k)} className={detailPeriod === k ? 'active' : ''}>{lbl}</button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 14, marginTop: 22 }}>
            {[
              { k: 'Avg', v: formatGlucose(activeReport.stats.average, unit), hot: true },
              { k: 'High', v: formatGlucose(activeReport.stats.highest, unit) },
              { k: 'Low', v: formatGlucose(activeReport.stats.lowest, unit) },
              { k: 'Count', v: String(activeReport.stats.count) },
              { k: 'Est. A1C', v: activeReport.stats.estimatedA1c ? `${activeReport.stats.estimatedA1c}%` : '—' },
              { k: 'TIR', v: `${activeReport.stats.timeInRange.inRangePct}%` },
            ].map((m) => (
              <div key={m.k} className="nm-card inset sm" style={{ padding: '14px 16px' }}>
                <div className="kicker plain" style={{ fontSize: '0.62rem', color: 'var(--ink3)' }}>{m.k}</div>
                <div className="t-num" style={{ fontSize: '2rem', fontWeight: 800, color: m.hot ? 'var(--acc-strong)' : 'var(--ink)', marginTop: 6 }}>{m.v}</div>
              </div>
            ))}
          </div>

          <div className="nm-card sm" style={{ marginTop: 18 }}>
            <TimeInRangeBar tir={activeReport.stats.timeInRange} targetLow={detail.patient.targetLow} targetHigh={detail.patient.targetHigh} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 22 }}>
            <div className="nm-card"><GlucoseTrendChart series={activeReport.dailySeries} targetLow={detail.patient.targetLow} targetHigh={detail.patient.targetHigh} unit={unit} /></div>
            <div className="nm-card"><SlotBarChart slots={activeReport.slots} unit={unit} /></div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 22 }}>
            <div className="nm-card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                <MessageSquarePlus size={16} color="var(--acc)" />
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>Clinical Care Notes</h3>
              </div>
              <form onSubmit={handlePostNote} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
                <textarea className="textarea" rows={3} placeholder="Write dietary guidance or follow-up instructions..." value={noteBody} onChange={(e) => setNoteBody(e.target.value)} required />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <select className="select" value={noteSeverity} onChange={(e) => setNoteSeverity(e.target.value as typeof noteSeverity)} style={{ width: 150, borderRadius: 999 }}>
                    <option value="info">Info</option>
                    <option value="attention">Attention</option>
                    <option value="urgent">Urgent</option>
                  </select>
                  <button type="submit" disabled={postingNote} className="nm-btn primary sm">{postingNote ? 'Posting...' : 'Publish note'}</button>
                </div>
              </form>
              <div className="rows">
                {detail.notes.map((n) => (
                  <div key={n.id} className="row" style={{ padding: '10px 0' }}>
                    <div style={{ fontSize: '0.9rem' }}>{n.body}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ink2)', marginTop: 4 }}>{n.severity.toUpperCase()} · {formatTimeAgo(n.createdAt)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="nm-card">
              <h3 style={{ margin: '0 0 14px', fontSize: '1.2rem', fontWeight: 800 }}>30-Day Consistency</h3>
              <ConsistencyHeatmap items={detail.heatmap.items.slice(-30)} unit={unit} />
            </div>
          </div>

          {detailReadings && (
            <div className="nm-card" style={{ marginTop: 22 }}>
              <h3 style={{ margin: '0 0 12px', fontSize: '1.25rem', fontWeight: 800 }}>Recent Readings (Read-Only)</h3>
              <div style={{ overflowX: 'auto' }}>
                <div className="rows" style={{ minWidth: 580 }}>
                  {detailReadings.items.map((r) => {
                    const st = getGlucoseStatus(r.valueMgdl, detail.patient.targetLow, detail.patient.targetHigh);
                    return (
                      <div key={r.id} className="row" style={{ display: 'grid', gridTemplateColumns: '6.5rem 9rem 6rem 7rem 1fr', gap: 12, alignItems: 'center', padding: '12px 0' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>{formatShortDate(r.readingDate)}</span>
                        <span style={{ fontWeight: 600 }}>{SLOT_INFO[r.slot].label}</span>
                        <span className="t-num" style={{ fontSize: '1.15rem', fontWeight: 800 }}>{formatGlucose(r.valueMgdl, unit)}</span>
                        <span className={`chip ${st.key}`}>{st.label}</span>
                        <span style={{ fontSize: '0.82rem', color: 'var(--ink2)' }}>{r.mealTag ? `[${r.mealTag}] ` : ''}{r.notes || ''}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <Pagination page={detailReadings.pagination.page} totalPages={detailReadings.pagination.totalPages} total={detailReadings.pagination.total} limit={detailReadings.pagination.limit} onChange={setReadingsPage} />
            </div>
          )}
        </div>
      </section>
    );
  }

  return (
    <section style={{ paddingTop: 30, paddingBottom: 56 }}>
      <div className="wrap">
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 20 }}>
          <div>
            <span className="kicker">{user?.specialty || 'Clinical Console'}</span>
            <h1 className="t-h2" style={{ marginTop: 10 }}>
              Doctor <span className="muted">panel.</span>
            </h1>
          </div>

          <form onSubmit={handleLinkPatient} className="nm-search-pill" style={{ padding: '4px 4px 4px 16px' }}>
            <input type="text" className="mono" placeholder="SWT-XXXX" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} style={{ width: 124, letterSpacing: '0.06em' }} />
            <button type="submit" disabled={linking} className="nm-btn primary sm"><Link2 size={14} /> {linking ? 'Linking...' : 'Link patient'}</button>
          </form>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 18, marginTop: 26 }}>
          <div className="nm-card sm inset">
            <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Linked Patients</div>
            <div className="t-num" style={{ fontSize: '2.6rem', fontWeight: 800, marginTop: 8 }}>{patients.length}</div>
          </div>
          <div className="nm-card sm inset">
            <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Open Alerts</div>
            <div className="t-num" style={{ fontSize: '2.6rem', fontWeight: 800, color: openAlertsCount > 0 ? 'var(--high)' : 'var(--ok)', marginTop: 8 }}>{openAlertsCount}</div>
          </div>
          <div className="nm-card sm inset">
            <div className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Audit Events</div>
            <div className="t-num" style={{ fontSize: '2.6rem', fontWeight: 800, marginTop: 8 }}>{auditLogs.length}</div>
          </div>
        </div>

        <div style={{ marginTop: 24, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div className="seg">
            <button type="button" onClick={() => setTab('roster')} className={tab === 'roster' ? 'active' : ''}>
              <Users size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> Roster ({patients.length})
            </button>
            <button type="button" onClick={() => setTab('alerts')} className={tab === 'alerts' ? 'active' : ''}>
              <AlertTriangle size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> Alerts ({openAlertsCount})
            </button>
            <button type="button" onClick={() => setTab('audit')} className={tab === 'audit' ? 'active' : ''}>
              <History size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> Audit Log
            </button>
            <button type="button" onClick={() => setTab('security')} className={tab === 'security' ? 'active' : ''}>
              <KeyRound size={13} style={{ verticalAlign: -2, marginRight: 5 }} /> Security
            </button>
          </div>

          {tab === 'roster' && (
            <div className="nm-search-pill" style={{ minWidth: 230 }}>
              <Search size={14} color="var(--ink3)" />
              <input type="text" placeholder="Filter patients or code..." value={rosterSearch} onChange={(e) => setRosterSearch(e.target.value)} />
            </div>
          )}
        </div>

        <div className="nm-card" style={{ marginTop: 20 }}>
          {tab === 'roster' && (
            <div className="rows" style={{ borderTop: 0 }}>
              {filteredPatients.map((p) => (
                <div key={p.id} className="row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 14, alignItems: 'center', padding: '16px 0' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1.08rem' }}>{p.fullName}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ink2)' }}>
                      {p.email} · <span className="mono" style={{ whiteSpace: 'nowrap' }}>{p.inviteCode}</span>
                    </div>
                  </div>
                  <div>
                    <div className="kicker plain" style={{ fontSize: '0.6rem', color: 'var(--ink3)' }}>30D Avg</div>
                    <div className="t-num" style={{ fontSize: '1.4rem', fontWeight: 800 }}>{formatGlucose(p.avg30d, unit)}</div>
                  </div>
                  <div>
                    <div className="kicker plain" style={{ fontSize: '0.6rem', color: 'var(--ink3)' }}>Min / Max</div>
                    <div className="tabular" style={{ fontWeight: 700, fontSize: '0.9rem' }}>{formatGlucose(p.min30d, unit)} / {formatGlucose(p.max30d, unit)}</div>
                  </div>
                  <div>
                    <div className="kicker plain" style={{ fontSize: '0.6rem', color: 'var(--ink3)' }}>Latest</div>
                    <div className="tabular" style={{ fontWeight: 600, fontSize: '0.86rem' }}>{p.latestReading ? `${formatGlucose(p.latestReading.valueMgdl, unit)} (${p.latestReading.slot})` : '—'}</div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {(() => {
                      const risk = getRiskBadge(p);
                      return <span className={`chip ${risk.key}`}>{risk.label}</span>;
                    })()}
                    {p.openAlerts > 0 && <span className="chip neutral">{p.openAlerts} alert{p.openAlerts > 1 ? 's' : ''}</span>}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button type="button" onClick={() => { setSelectedPatientId(p.id); setReadingsPage(1); }} className="nm-btn primary xs">Open chart</button>
                  </div>
                </div>
              ))}
              {filteredPatients.length === 0 && (
                <p style={{ color: 'var(--ink2)', fontSize: '0.9rem', padding: '18px 0', margin: 0 }}>
                  {rosterSearch.trim() ? `No patients match "${rosterSearch}".` : 'No linked patients yet. Link one using their SWT-XXXX invite code.'}
                </p>
              )}
            </div>
          )}

          {tab === 'alerts' && (
            <div className="rows" style={{ borderTop: 0 }}>
              {alerts.map((a) => (
                <div key={a.id} className="row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span className={`chip ${a.severity.includes('critical') ? 'critical' : a.severity.includes('low') ? 'low' : 'high'}`}>{a.severity.replace('_', ' ')}</span>
                      <strong>{a.patientName}</strong>
                      <span style={{ fontSize: '0.74rem', color: 'var(--ink2)' }}>{formatTimeAgo(a.createdAt)}</span>
                    </div>
                    <div style={{ fontSize: '0.9rem', marginTop: 4 }}>{a.message}</div>
                  </div>
                  {!a.acknowledged ? (
                    <button type="button" onClick={() => handleAckAlert(a.id)} className="nm-btn xs"><Check size={12} /> Acknowledge</button>
                  ) : (
                    <span className="kicker plain" style={{ fontSize: '0.64rem', color: 'var(--ink3)' }}>Acknowledged</span>
                  )}
                </div>
              ))}
              {alerts.length === 0 && (
                <p style={{ color: 'var(--ink2)', fontSize: '0.9rem', padding: '18px 0', margin: 0 }}>
                  All clear — no alerts across your linked patients.
                </p>
              )}
            </div>
          )}

          {tab === 'audit' && (
            <div className="rows" style={{ borderTop: 0 }}>
              {auditLogs.map((l) => (
                <div key={l.id} className="row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', padding: '12px 0', gap: 10 }}>
                  <div>
                    <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--acc-strong)' }}>{l.action}</span>
                    <span style={{ marginLeft: 10, fontSize: '0.88rem' }}>{l.actorName || 'System'} → {l.targetName || '—'}</span>
                  </div>
                  <span style={{ fontSize: '0.76rem', color: 'var(--ink2)' }}>{formatTimeAgo(l.createdAt)}</span>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <p style={{ color: 'var(--ink2)', fontSize: '0.9rem', padding: '18px 0', margin: 0 }}>
                  No audit events recorded yet.
                </p>
              )}
            </div>
          )}

          {tab === 'security' && (
            <form onSubmit={handleDoctorChangePw} style={{ maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <span className="kicker plain" style={{ color: 'var(--ink2)' }}>Update Clinician Password</span>
              <div className="field">
                <label htmlFor="doc-cur-pw">Current Password</label>
                <input id="doc-cur-pw" type="password" className="input" value={curPw} onChange={(e) => setCurPw(e.target.value)} required />
              </div>
              <div className="field">
                <label htmlFor="doc-new-pw">New Password</label>
                <input id="doc-new-pw" type="password" className="input" minLength={8} placeholder="Minimum 8 characters" value={newPw} onChange={(e) => setNewPw(e.target.value)} required />
              </div>
              <button type="submit" disabled={pwSaving} className="nm-btn primary sm" style={{ alignSelf: 'flex-start' }}>
                <KeyRound size={14} /> {pwSaving ? 'Updating...' : 'Update password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

import { useEffect, useState } from 'react';
import { Copy, RefreshCw, Save, Stethoscope } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { formatTimeAgo } from '../lib/units';
import type { CareNote, User } from '../lib/types';

export function CareTeamPage() {
  const { user, doctors, setUser, refreshUser } = useAuth();
  const { toast, setUnit } = usePrefs();
  const [notes, setNotes] = useState<CareNote[]>([]);
  const [targetLow, setTargetLow] = useState(user?.targetLow ?? 70);
  const [targetHigh, setTargetHigh] = useState(user?.targetHigh ?? 180);
  const [prefUnit, setPrefUnit] = useState<'mg/dL' | 'mmol/L'>(user?.unitPreference ?? 'mg/dL');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiRequest<{ items: CareNote[] }>('/reports/care-notes')
      .then((res) => setNotes(res.items))
      .catch(() => undefined);
  }, []);

  const handleCopyCode = async () => {
    if (!user?.inviteCode) return;
    await navigator.clipboard.writeText(user.inviteCode).catch(() => undefined);
    toast(`Copied ${user.inviteCode}`, 'ok');
  };

  const handleRegenCode = async () => {
    try {
      const res = await apiRequest<{ inviteCode: string }>('/auth/invite-code/regenerate', { method: 'POST' });
      setUser((prev) => (prev ? { ...prev, inviteCode: res.inviteCode } : prev));
      toast(`New code: ${res.inviteCode}`, 'info');
    } catch {
      toast('Could not regenerate code.', 'error');
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ targetLow, targetHigh, unitPreference: prefUnit }),
      });
      setUser(res.user);
      setUnit(res.user.unitPreference);
      void refreshUser();
      toast('Targets saved.', 'ok');
    } catch {
      toast('Target low must be lower than target high.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section style={{ paddingTop: 30, paddingBottom: 56 }}>
      <div className="wrap">
        <span className="kicker">Care Team &amp; Targets</span>
        <h1 className="t-h2" style={{ marginTop: 10 }}>
          Share with <span className="muted">your doctor.</span>
        </h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 28 }}>
          <div className="nm-card accent">
            <span className="kicker plain" style={{ color: 'rgba(248,245,249,0.78)' }}>Your Invite Code</span>
            <div className="mono t-num" style={{ fontSize: 'clamp(2.2rem, 4vw, 3rem)', fontWeight: 700, letterSpacing: '0.06em', margin: '14px 0' }}>
              {user?.inviteCode ?? '—'}
            </div>
            <p style={{ margin: 0, color: 'var(--ink2)', fontSize: '0.92rem' }}>
              Linked doctors receive read-only access to your readings, reports, and alerts — never edit access.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 22 }}>
              <button type="button" onClick={handleCopyCode} className="nm-btn sm" style={{ background: '#fff', color: '#1f2433', boxShadow: '0 6px 16px rgba(0,0,0,0.16)' }}>
                <Copy size={13} /> Copy code
              </button>
              <button type="button" onClick={handleRegenCode} className="nm-btn sm" style={{ background: 'rgba(255,255,255,0.18)', color: '#fff', boxShadow: 'none' }}>
                <RefreshCw size={13} /> Regenerate
              </button>
            </div>
          </div>

          <form onSubmit={handleSavePrefs} className="nm-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span className="kicker plain" style={{ color: 'var(--ink2)' }}>Personal Clinical Targets</span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="field">
                <label htmlFor="t-low">Target Low (mg/dL)</label>
                <input id="t-low" type="number" className="input mono" min={50} max={120} value={targetLow} onChange={(e) => setTargetLow(Number(e.target.value))} />
              </div>
              <div className="field">
                <label htmlFor="t-high">Target High (mg/dL)</label>
                <input id="t-high" type="number" className="input mono" min={120} max={300} value={targetHigh} onChange={(e) => setTargetHigh(Number(e.target.value))} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="t-unit">Preferred Display Unit</label>
              <select id="t-unit" className="select" value={prefUnit} onChange={(e) => setPrefUnit(e.target.value as 'mg/dL' | 'mmol/L')}>
                <option value="mg/dL">mg/dL (US / India)</option>
                <option value="mmol/L">mmol/L (UK / EU / Canada)</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="nm-btn primary sm" style={{ marginTop: 4 }}>
              <Save size={14} /> {saving ? 'Saving...' : 'Save preferences'}
            </button>
          </form>
        </div>

        <div className="nm-card" style={{ marginTop: 24 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.35rem', fontWeight: 800 }}>Linked Doctors ({doctors.length})</h2>
          <div className="rows">
            {doctors.map((d) => (
              <div key={d.id} className="row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span className="nm-icon-btn" style={{ cursor: 'default' }}><Stethoscope size={17} /></span>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '1rem' }}>{d.fullName}</div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--ink2)' }}>{d.specialty || 'Physician'} · {d.email}</div>
                  </div>
                </div>
                <span className="chip in-range">Active · {formatTimeAgo(d.linkedAt)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="nm-card" style={{ marginTop: 22 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.35rem', fontWeight: 800 }}>Clinical Care Notes ({notes.length})</h2>
          <div className="rows">
            {notes.map((n) => (
              <div key={n.id} className="row" style={{ padding: '14px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span className={`chip ${n.severity === 'urgent' ? 'critical' : n.severity === 'attention' ? 'high' : 'in-range'}`}>{n.severity}</span>
                  <span style={{ fontSize: '0.78rem', color: 'var(--ink2)' }}>{n.doctorName} · {formatTimeAgo(n.createdAt)}</span>
                </div>
                <div style={{ fontSize: '0.94rem', lineHeight: 1.5 }}>{n.body}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

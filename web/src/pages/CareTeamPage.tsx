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
    toast(`Copied invite code ${user.inviteCode}`, 'ok');
  };

  const handleRegenCode = async () => {
    try {
      const res = await apiRequest<{ inviteCode: string }>('/auth/invite-code/regenerate', {
        method: 'POST',
      });
      setUser((prev) => (prev ? { ...prev, inviteCode: res.inviteCode } : prev));
      toast(`New invite code generated: ${res.inviteCode}`, 'info');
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
      toast('Target range and unit preferences saved.', 'ok');
    } catch {
      toast('Target low must be lower than target high.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="band-paper" style={{ minHeight: '82vh', paddingTop: 40, paddingBottom: 72 }}>
      <div className="wrap">
        <div className="section-mark">
          <span className="num">CT</span>
          <span className="lbl">Care Team &amp; Targets</span>
        </div>
        <h1 style={{ margin: 0, fontSize: 'clamp(2.3rem, 5vw, 4.4rem)', fontWeight: 800, lineHeight: 0.92, letterSpacing: '-0.055em' }}>
          Share with <span className="serif-i" style={{ color: 'var(--accent-deep)', fontWeight: 400 }}>your doctor.</span>
        </h1>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 34 }}>
          {/* Invite Code Card */}
          <div className="panel-frame" style={{ padding: 26, background: 'var(--plum)', color: 'var(--paper)', boxShadow: '8px 8px 0 var(--pink)' }}>
            <div className="mono-label" style={{ opacity: 0.75 }}>Your Doctor Link Code</div>
            <div className="mono" style={{ fontSize: 'clamp(2.2rem, 4vw, 3.2rem)', fontWeight: 700, letterSpacing: '0.08em', margin: '12px 0', color: 'var(--mint)' }}>
              {user?.inviteCode ?? '—'}
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--dim-dark)', lineHeight: 1.48 }}>
              Share this code with your doctor. Once linked, they receive read-only access to your readings, reports, and abnormal alerts — never edit access.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}>
              <button type="button" onClick={handleCopyCode} className="btn-primary sm">
                <Copy size={14} /> Copy code
              </button>
              <button type="button" onClick={handleRegenCode} className="btn-outline" style={{ borderColor: 'rgba(243,238,228,0.4)', color: 'var(--paper)', minHeight: 38 }}>
                <RefreshCw size={13} /> Regenerate
              </button>
            </div>
          </div>

          {/* Target Range Settings */}
          <form onSubmit={handleSavePrefs} className="panel-frame" style={{ padding: 26, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="mono-label" style={{ opacity: 0.65 }}>Personal Clinical Targets</div>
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
              <select id="t-unit" className="select mono" value={prefUnit} onChange={(e) => setPrefUnit(e.target.value as 'mg/dL' | 'mmol/L')}>
                <option value="mg/dL">mg/dL (US / India)</option>
                <option value="mmol/L">mmol/L (UK / EU / Canada)</option>
              </select>
            </div>
            <button type="submit" disabled={saving} className="btn-dark" style={{ marginTop: 4 }}>
              <Save size={15} /> {saving ? 'Saving...' : 'Save preferences'}
            </button>
          </form>
        </div>

        {/* Linked Doctors */}
        <div style={{ marginTop: 40 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.6rem', fontWeight: 800 }}>Linked Doctors ({doctors.length})</h2>
          <div className="index-list">
            {doctors.map((d) => (
              <div key={d.id} className="index-row" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', padding: '18px 0', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ width: 38, height: 38, borderRadius: 10, background: 'var(--plum)', color: 'var(--paper)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Stethoscope size={17} />
                  </span>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1.06rem' }}>{d.fullName}</div>
                    <div className="mono" style={{ fontSize: '0.72rem', opacity: 0.65 }}>{d.specialty || 'Physician'} · {d.email}</div>
                  </div>
                </div>
                <span className="pill-mint">Active access · Linked {formatTimeAgo(d.linkedAt)}</span>
              </div>
            ))}
            {doctors.length === 0 && (
              <p className="serif-i" style={{ fontSize: '1.3rem', opacity: 0.56, padding: '20px 0' }}>
                No doctors linked yet. Share {user?.inviteCode} to connect your clinician.
              </p>
            )}
          </div>
        </div>

        {/* Care Notes Feed */}
        <div style={{ marginTop: 40 }}>
          <h2 style={{ margin: '0 0 12px', fontSize: '1.6rem', fontWeight: 800 }}>Clinical Care Notes ({notes.length})</h2>
          <div className="index-list">
            {notes.map((n) => (
              <div key={n.id} className="index-row" style={{ padding: '18px 0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span className={`status-badge ${n.severity === 'urgent' ? 'critical' : n.severity === 'attention' ? 'high' : 'in-range'}`}>
                    {n.severity}
                  </span>
                  <span className="mono" style={{ fontSize: '0.72rem', opacity: 0.65 }}>
                    {n.doctorName} · {formatTimeAgo(n.createdAt)}
                  </span>
                </div>
                <div style={{ fontSize: '0.98rem', lineHeight: 1.5 }}>{n.body}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

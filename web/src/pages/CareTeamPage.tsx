import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Copy, KeyRound, Printer, RefreshCw, Save, Share2, Stethoscope, Trash2, UserMinus } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { formatTimeAgo } from '../lib/units';
import type { CareNote, User } from '../lib/types';

export function CareTeamPage() {
  const { user, doctors, setUser, refreshUser, logout } = useAuth();
  const { toast, setUnit } = usePrefs();
  const navigate = useNavigate();

  const [notes, setNotes] = useState<CareNote[]>([]);
  const [mtdStats, setMtdStats] = useState<{ average: number | null; estimatedA1c: number | null; inRangePct: number; count: number } | null>(null);
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [targetLow, setTargetLow] = useState(user?.targetLow ?? 70);
  const [targetHigh, setTargetHigh] = useState(user?.targetHigh ?? 180);
  const [prefUnit, setPrefUnit] = useState<'mg/dL' | 'mmol/L'>(user?.unitPreference ?? 'mg/dL');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void apiRequest<{ items: CareNote[] }>('/reports/care-notes')
      .then((res) => setNotes(res.items))
      .catch(() => undefined);
    void apiRequest<{ stats: { average: number | null; estimatedA1c: number | null; count: number; timeInRange: { inRangePct: number } } }>('/reports/summary?period=mtd')
      .then((r) => setMtdStats({ average: r.stats.average, estimatedA1c: r.stats.estimatedA1c, inRangePct: r.stats.timeInRange.inRangePct, count: r.stats.count }))
      .catch(() => undefined);
  }, []);

  const handleCopyBrief = async () => {
    const brief = [
      `Sweety Glucose Passport — ${user?.fullName ?? ''}`,
      `Target Range: ${user?.targetLow ?? 70}–${user?.targetHigh ?? 180} mg/dL`,
      mtdStats ? `MTD Avg: ${mtdStats.average ?? '—'} mg/dL | est. A1C (GMI): ${mtdStats.estimatedA1c ?? '—'}% | TIR: ${mtdStats.inRangePct}% | Readings: ${mtdStats.count}` : '',
      `Doctor Link Code: ${user?.inviteCode ?? '—'}`,
    ].filter(Boolean).join('\n');
    await navigator.clipboard.writeText(brief).catch(() => undefined);
    toast('Copied Glucose Passport summary to clipboard!', 'ok');
  };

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

  const handleUnlinkDoctor = async (doctorId: string, name: string) => {
    if (!window.confirm(`Revoke access for ${name}? They will no longer be able to view your readings.`)) return;
    try {
      await apiRequest(`/auth/doctors/${doctorId}`, { method: 'DELETE' });
      toast(`Revoked access for ${name}`, 'ok');
      void refreshUser();
    } catch {
      toast('Could not revoke doctor access.', 'error');
    }
  };

  const handleSavePrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest<{ user: User }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: fullName.trim(), targetLow, targetHigh, unitPreference: prefUnit }),
      });
      setUser(res.user);
      setUnit(res.user.unitPreference);
      void refreshUser();
      toast('Profile & clinical targets saved.', 'ok');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Target low must be lower than target high.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwSaving(true);
    try {
      await apiRequest('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      toast('Password updated successfully.', 'ok');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not update password.', 'error');
    } finally {
      setPwSaving(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!window.confirm('Permanently delete your account and all glucose readings? This cannot be undone.')) return;
    setDeleting(true);
    try {
      await apiRequest('/auth/me', {
        method: 'DELETE',
        body: JSON.stringify({ password: deletePassword }),
      });
      toast('Account deleted.', 'info');
      await logout();
      navigate('/');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Password is incorrect.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section style={{ paddingTop: 30, paddingBottom: 56 }}>
      <div className="wrap">
        <span className="kicker">Care Team &amp; Profile</span>
        <h1 className="t-h2" style={{ marginTop: 10 }}>
          Care &amp; <span className="muted">account settings.</span>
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
              <button type="button" onClick={handleCopyBrief} className="nm-btn sm" style={{ background: 'rgba(255,255,255,0.2)', color: '#fff', boxShadow: 'none' }}>
                <Share2 size={13} /> Copy Doctor Brief
              </button>
              <button type="button" onClick={() => window.print()} className="nm-btn sm no-print" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', boxShadow: 'none' }}>
                <Printer size={13} /> Print Passport
              </button>
              <button type="button" onClick={handleRegenCode} className="nm-btn sm" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', boxShadow: 'none' }}>
                <RefreshCw size={13} /> Regenerate
              </button>
            </div>
            {mtdStats && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 20, paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.22)', fontSize: '0.82rem' }}>
                <div><div style={{ fontSize: '0.6rem', opacity: 0.72, fontWeight: 700 }}>MTD AVG</div><strong>{mtdStats.average ?? '—'}</strong></div>
                <div><div style={{ fontSize: '0.6rem', opacity: 0.72, fontWeight: 700 }}>EST. A1C</div><strong>{mtdStats.estimatedA1c ? `${mtdStats.estimatedA1c}%` : '—'}</strong></div>
                <div><div style={{ fontSize: '0.6rem', opacity: 0.72, fontWeight: 700 }}>IN RANGE</div><strong>{mtdStats.inRangePct}%</strong></div>
              </div>
            )}
          </div>

          <form onSubmit={handleSavePrefs} className="nm-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <span className="kicker plain" style={{ color: 'var(--ink2)' }}>Profile &amp; Clinical Targets</span>
            <div className="field">
              <label htmlFor="p-name">Full Name</label>
              <input id="p-name" type="text" className="input" value={fullName} onChange={(e) => setFullName(e.target.value)} minLength={2} required />
            </div>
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
              <Save size={14} /> {saving ? 'Saving...' : 'Save profile & targets'}
            </button>
          </form>
        </div>

        {/* Linked Doctors */}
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
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span className="chip in-range">Active · {formatTimeAgo(d.linkedAt)}</span>
                  <button type="button" className="nm-btn xs" style={{ color: 'var(--high)' }} onClick={() => handleUnlinkDoctor(d.id, d.fullName)}>
                    <UserMinus size={12} /> Revoke
                  </button>
                </div>
              </div>
            ))}
            {doctors.length === 0 && (
              <p style={{ color: 'var(--ink2)', fontSize: '0.9rem', padding: '12px 0', margin: 0 }}>
                No doctors linked yet. Share your invite code ({user?.inviteCode}) to connect your clinician.
              </p>
            )}
          </div>
        </div>

        {/* Care Notes */}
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
            {notes.length === 0 && (
              <p style={{ color: 'var(--ink2)', fontSize: '0.9rem', padding: '12px 0', margin: 0 }}>
                No doctor care notes yet.
              </p>
            )}
          </div>
        </div>

        {/* Security & Account Danger Zone */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 22, marginTop: 22 }}>
          <form onSubmit={handleChangePassword} className="nm-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="kicker plain" style={{ color: 'var(--ink2)' }}>Security · Change Password</span>
            <div className="field">
              <label htmlFor="cur-pw">Current Password</label>
              <input id="cur-pw" type="password" className="input" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            </div>
            <div className="field">
              <label htmlFor="new-pw">New Password</label>
              <input id="new-pw" type="password" className="input" minLength={8} placeholder="Minimum 8 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
            </div>
            <button type="submit" disabled={pwSaving} className="nm-btn sm">
              <KeyRound size={14} /> {pwSaving ? 'Updating...' : 'Update password'}
            </button>
          </form>

          <form onSubmit={handleDeleteAccount} className="nm-card inset" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span className="kicker plain" style={{ color: 'var(--high)' }}>Danger Zone</span>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink2)' }}>
              Permanently delete your Sweety account and all associated glucose readings, alerts, and care notes.
            </p>
            <div className="field">
              <label htmlFor="del-pw">Confirm Password</label>
              <input id="del-pw" type="password" className="input" placeholder="Enter your password to confirm" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} required />
            </div>
            <button type="submit" disabled={deleting} className="nm-btn sm" style={{ color: 'var(--high)' }}>
              <Trash2 size={14} /> {deleting ? 'Deleting...' : 'Delete account permanently'}
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}

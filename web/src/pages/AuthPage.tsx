import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Eye, EyeOff, KeyRound, Moon, ShieldCheck, Stethoscope, Sun, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { apiRequest, ApiError } from '../lib/api';
import { GlucoseDial } from '../components/GlucoseDial';

function getPasswordStrength(pw: string) {
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  const labels = ['Too short', 'Weak', 'Fair', 'Strong', 'Very strong'];
  const colors = ['var(--line2)', 'var(--high)', 'var(--acc)', 'var(--ok)', 'var(--ok)'];
  return { score, label: pw ? labels[score] : '', color: colors[score] };
}

export function AuthPage() {
  const [params] = useSearchParams();
  const initialMode = params.get('mode') === 'register' ? 'register' : 'login';

  const { login, register } = useAuth();
  const { toast, theme, toggleTheme, unit } = usePrefs();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [role, setRole] = useState<'patient' | 'doctor'>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [specialty, setSpecialty] = useState('Endocrinology');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStage, setResetStage] = useState<'request' | 'confirm'>('request');
  const [demoVal, setDemoVal] = useState(112);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const strength = getPasswordStrength(mode === 'forgot' ? newPassword : password);

  const handleQuickFill = (targetRole: 'patient' | 'doctor') => {
    setMode('login');
    setError(null);
    setInfoMsg(null);
    if (targetRole === 'patient') {
      setEmail('sourab@sweety.health');
      setPassword('Password123!');
    } else {
      setEmail('doctor@sweety.health');
      setPassword('Password123!');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);

    if (mode === 'register') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(email, password)
          : await register({
              email,
              password,
              fullName,
              role,
              specialty: role === 'doctor' ? specialty : undefined,
            });
      if (!rememberMe) {
        sessionStorage.setItem('sweety_session_only', '1');
      } else {
        sessionStorage.removeItem('sweety_session_only');
      }
      const displayName = user.fullName.startsWith('Dr. ')
        ? `Dr. ${user.fullName.slice(4).split(' ')[0]}`
        : user.fullName.split(' ')[0];
      toast(`Welcome back, ${displayName}!`, 'ok');
      navigate(user.role === 'doctor' ? '/doctor' : '/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the Sweety API.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (resetStage === 'request') {
        const res = await apiRequest<{ message: string; resetToken?: string }>(
          '/auth/forgot-password',
          { method: 'POST', body: JSON.stringify({ email }) },
          false,
        );
        setInfoMsg(res.message + (res.resetToken ? ' Demo mode: token autofilled below.' : ''));
        if (res.resetToken) {
          setResetToken(res.resetToken);
          setResetStage('confirm');
        }
      } else {
        await apiRequest(
          '/auth/reset-password',
          { method: 'POST', body: JSON.stringify({ resetToken, newPassword }) },
          false,
        );
        toast('Password updated! Sign in with your new password.', 'ok');
        setPassword(newPassword);
        setNewPassword('');
        setResetToken('');
        setResetStage('request');
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reset request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header className="topbar">
        <Link to="/" className="topbar-brand">
          <span className="brand-orb" aria-hidden="true" />
          <span>Sweety</span>
        </Link>
        <button type="button" onClick={toggleTheme} className="nm-icon-btn" aria-label="Toggle theme">
          {theme === 'light' ? <Sun size={17} /> : <Moon size={17} />}
        </button>
      </header>

      <main
        className="wrap"
        style={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))',
          gap: 'clamp(28px, 5vw, 72px)',
          alignItems: 'center',
          paddingTop: 28,
          paddingBottom: 48,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 18 }}>
          <span className="kicker">Secure Access · bcrypt + JWT</span>
          <h1 className="t-h2">
            Your glucose ledger, <span className="muted">always live.</span>
          </h1>
          <GlucoseDial value={demoVal} onChange={setDemoVal} unit={unit} size={236} showControls={false} eyebrow="PREVIEW" />
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
            <button type="button" onClick={() => handleQuickFill('patient')} className="nm-btn sm">
              <User size={14} /> Patient · sourab
            </button>
            <button type="button" onClick={() => handleQuickFill('doctor')} className="nm-btn sm primary">
              <Stethoscope size={14} /> Doctor · ananya
            </button>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink2)' }}>
            One-click demo autofill · password <strong className="mono">Password123!</strong>
          </div>
        </div>

        <div className="nm-card" style={{ maxWidth: 468, width: '100%', justifySelf: 'center' }}>
          {mode !== 'forgot' ? (
            <>
              <div className="seg" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', marginBottom: 22 }}>
                <button
                  type="button"
                  className={mode === 'login' ? 'active' : ''}
                  onClick={() => { setMode('login'); setError(null); setInfoMsg(null); }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={mode === 'register' ? 'active' : ''}
                  onClick={() => { setMode('register'); setError(null); setInfoMsg(null); }}
                >
                  Create account
                </button>
              </div>

              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {mode === 'register' && (
                  <>
                    <div className="field">
                      <label>Account Role</label>
                      <div className="seg" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
                        {(['patient', 'doctor'] as const).map((r) => (
                          <button
                            key={r}
                            type="button"
                            onClick={() => setRole(r)}
                            className={role === r ? 'active' : ''}
                            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
                          >
                            {r === 'patient' ? <User size={14} /> : <Stethoscope size={14} />}
                            {r === 'patient' ? 'Patient' : 'Doctor'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="field">
                      <label htmlFor="fullName">Full Name</label>
                      <input id="fullName" type="text" className="input" placeholder={role === 'doctor' ? 'Dr. Ananya Mehta' : 'Sourab Reddy'} value={fullName} onChange={(e) => setFullName(e.target.value)} minLength={2} required />
                    </div>

                    {role === 'doctor' && (
                      <div className="field">
                        <label htmlFor="specialty">Clinical Specialty</label>
                        <input id="specialty" type="text" className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
                      </div>
                    )}
                  </>
                )}

                <div className="field">
                  <label htmlFor="email">Email Address</label>
                  <input id="email" type="email" autoComplete="email" className="input" placeholder="you@sweety.health" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>

                <div className="field">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label htmlFor="password">Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => { setMode('forgot'); setResetStage('request'); setError(null); setInfoMsg(null); }}
                        style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700, color: 'var(--acc-strong)', padding: 0 }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="input"
                      placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      minLength={mode === 'register' ? 8 : 1}
                      required
                      style={{ paddingRight: 44 }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 0, cursor: 'pointer', color: 'var(--ink2)', padding: 4, display: 'inline-flex' }}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {mode === 'register' && password.length > 0 && (
                    <div>
                      <div className="pw-meter">
                        {[1, 2, 3, 4].map((lvl) => (
                          <span key={lvl} style={{ background: strength.score >= lvl ? strength.color : 'var(--line2)' }} />
                        ))}
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--ink2)', marginTop: 4 }}>
                        <span>Strength: <strong style={{ color: strength.color }}>{strength.label}</strong></span>
                        <span>8+ chars · mixed · number</span>
                      </div>
                    </div>
                  )}
                </div>

                {mode === 'register' && (
                  <div className="field">
                    <label htmlFor="confirmPassword">Confirm Password</label>
                    <input
                      id="confirmPassword"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      className="input"
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                    {confirmPassword.length > 0 && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.72rem', fontWeight: 700, color: password === confirmPassword ? 'var(--ok)' : 'var(--high)' }}>
                        {password === confirmPassword ? <><Check size={12} /> Passwords match</> : 'Passwords do not match'}
                      </div>
                    )}
                  </div>
                )}

                {mode === 'login' && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--ink2)', cursor: 'pointer', userSelect: 'none' }}>
                    <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} style={{ accentColor: 'var(--acc)', width: 15, height: 15 }} />
                    Keep me signed in on this device
                  </label>
                )}

                {error && (
                  <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--high-soft)', color: 'var(--high)', fontSize: '0.84rem', fontWeight: 600 }}>
                    {error}
                  </div>
                )}

                <button type="submit" className="nm-btn primary" disabled={submitting} style={{ width: '100%', marginTop: 4 }}>
                  {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign in to Sweety' : `Create ${role} account`}
                  <ArrowRight size={16} />
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={handleForgotSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <button
                type="button"
                className="nm-btn xs"
                onClick={() => { setMode('login'); setError(null); setInfoMsg(null); }}
                style={{ alignSelf: 'flex-start' }}
              >
                <ArrowLeft size={13} /> Back to sign in
              </button>

              <div>
                <span className="kicker">Password Recovery</span>
                <h2 style={{ margin: '8px 0 0', fontSize: '1.45rem', fontWeight: 800 }}>
                  {resetStage === 'request' ? 'Reset your password.' : 'Set a new password.'}
                </h2>
              </div>

              {resetStage === 'request' ? (
                <div className="field">
                  <label htmlFor="resetEmail">Account Email</label>
                  <input id="resetEmail" type="email" className="input" placeholder="you@sweety.health" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="resetToken">Reset Token (15 min JWT)</label>
                    <input id="resetToken" type="text" className="input mono" value={resetToken} onChange={(e) => setResetToken(e.target.value)} required style={{ fontSize: '0.72rem' }} />
                  </div>
                  <div className="field">
                    <label htmlFor="newPassword">New Password</label>
                    <input id="newPassword" type="password" className="input" minLength={8} placeholder="Minimum 8 characters" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                  </div>
                </>
              )}

              {infoMsg && (
                <div style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--ok-soft)', color: 'var(--ok)', fontSize: '0.82rem', fontWeight: 600 }}>
                  {infoMsg}
                </div>
              )}

              {error && (
                <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--high-soft)', color: 'var(--high)', fontSize: '0.84rem', fontWeight: 600 }}>
                  {error}
                </div>
              )}

              <button type="submit" className="nm-btn primary" disabled={submitting} style={{ width: '100%' }}>
                <KeyRound size={15} />
                {submitting ? 'Working...' : resetStage === 'request' ? 'Generate reset token' : 'Update password'}
              </button>
            </form>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, fontSize: '0.75rem', color: 'var(--ink2)' }}>
            <ShieldCheck size={14} />
            <span>12-round bcrypt · JWT access + refresh · HTTP-only cookie</span>
          </div>
        </div>
      </main>
    </div>
  );
}

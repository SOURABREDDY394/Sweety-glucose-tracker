import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Stethoscope, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { ApiError } from '../lib/api';

export function AuthPage() {
  const [params] = useSearchParams();
  const initialMode = params.get('mode') === 'register' ? 'register' : 'login';

  const { login, register } = useAuth();
  const { toast } = usePrefs();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<'patient' | 'doctor'>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [specialty, setSpecialty] = useState('Endocrinology');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleQuickFill = (targetRole: 'patient' | 'doctor') => {
    setMode('login');
    setError(null);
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
      const displayName = user.fullName.startsWith('Dr. ')
        ? `Dr. ${user.fullName.slice(4).split(' ')[0]}`
        : user.fullName.split(' ')[0];
      toast(`Welcome back, ${displayName}!`, 'ok');
      navigate(user.role === 'doctor' ? '/doctor' : '/dashboard');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not reach the Sweety API. Ensure the backend server is running.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))' }}>
      {/* Left Plum Editorial Panel */}
      <div
        className="band-plum"
        style={{
          padding: 'clamp(28px, 4.5vw, 56px)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          backgroundImage:
            'radial-gradient(circle at 80% 25%, rgba(255,158,216,0.25), transparent 46%), radial-gradient(circle at 10% 95%, rgba(255,122,47,0.24), transparent 44%)',
        }}
      >
        <div>
          <Link to="/" className="topbar-brand" style={{ fontSize: '2.2rem' }}>
            Sweety<sup>04</sup>
          </Link>
          <div style={{ marginTop: 'clamp(36px, 8vw, 96px)' }}>
            <span className="section-mark">
              <span className="num">AU</span>
              <span className="lbl">Secured Access</span>
            </span>
            <h1 style={{ margin: 0, fontSize: 'clamp(2.5rem, 5.2vw, 4.6rem)', fontWeight: 800, lineHeight: 0.9, letterSpacing: '-0.055em' }}>
              Your glucose <span className="serif-i" style={{ color: 'var(--accent)', fontWeight: 400 }}>ledger,</span>
              <br />
              always live.
            </h1>
            <p style={{ marginTop: 18, maxWidth: 420, color: 'var(--dim)', lineHeight: 1.5 }}>
              Protected with 12-round bcrypt hashing, signed JWT access &amp; refresh tokens,
              Redis-backed rate limiting, and strict Patient / Doctor RBAC.
            </p>
          </div>
        </div>

        {/* One-click seeded demo accounts */}
        <div style={{ marginTop: 40, borderTop: '1.5px solid var(--line-dark)', paddingTop: 22 }}>
          <div className="mono-label" style={{ opacity: 0.72, marginBottom: 12 }}>
            Seeded Demo Accounts (click to autofill)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              onClick={() => handleQuickFill('patient')}
              className="btn-outline"
              style={{ borderColor: 'var(--mint)', color: 'var(--mint)' }}
            >
              <User size={14} /> Patient · sourab@sweety.health
            </button>
            <button
              type="button"
              onClick={() => handleQuickFill('doctor')}
              className="btn-outline"
              style={{ borderColor: 'var(--pink)', color: 'var(--pink)' }}
            >
              <Stethoscope size={14} /> Doctor · doctor@sweety.health
            </button>
          </div>
          <div className="mono" style={{ fontSize: '0.68rem', opacity: 0.56, marginTop: 10 }}>
            Password: Password123! · Run <code>npm run db:seed</code> to populate 68 days of readings.
          </div>
        </div>
      </div>

      {/* Right Warm Paper Form */}
      <div
        className="band-paper"
        style={{
          padding: 'clamp(28px, 4.5vw, 60px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div style={{ width: '100%', maxWidth: 440 }}>
          {/* Mode Tabs */}
          <div style={{ display: 'flex', gap: 24, borderBottom: '2px solid var(--coal)', paddingBottom: 12, marginBottom: 28 }}>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              style={{
                background: 'none',
                border: 0,
                cursor: 'pointer',
                fontSize: '1.15rem',
                fontWeight: mode === 'login' ? 800 : 500,
                color: mode === 'login' ? 'var(--coal)' : 'var(--dim-light)',
                padding: 0,
                borderBottom: mode === 'login' ? '3px solid var(--accent)' : '3px solid transparent',
                paddingBottom: 6,
                marginBottom: -14,
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              style={{
                background: 'none',
                border: 0,
                cursor: 'pointer',
                fontSize: '1.15rem',
                fontWeight: mode === 'register' ? 800 : 500,
                color: mode === 'register' ? 'var(--coal)' : 'var(--dim-light)',
                padding: 0,
                borderBottom: mode === 'register' ? '3px solid var(--accent)' : '3px solid transparent',
                paddingBottom: 6,
                marginBottom: -14,
              }}
            >
              Create account
            </button>
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {mode === 'register' && (
              <>
                <div className="field">
                  <label>Account Role</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                    {(['patient', 'doctor'] as const).map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setRole(r)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 8,
                          padding: '11px 12px',
                          borderRadius: 10,
                          border: role === r ? '2.5px solid var(--coal)' : '1.5px solid var(--line-light)',
                          background: role === r ? 'var(--accent)' : '#fbf8f1',
                          fontWeight: 700,
                          cursor: 'pointer',
                          color: 'var(--coal)',
                          boxShadow: role === r ? '3px 3px 0 var(--pink)' : 'none',
                        }}
                      >
                        {r === 'patient' ? <User size={15} /> : <Stethoscope size={15} />}
                        {r === 'patient' ? 'Patient' : 'Doctor'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <label htmlFor="fullName">Full Name</label>
                  <input
                    id="fullName"
                    type="text"
                    className="input"
                    placeholder={role === 'doctor' ? 'Dr. Ananya Mehta' : 'Sourab Reddy'}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                  />
                </div>

                {role === 'doctor' && (
                  <div className="field">
                    <label htmlFor="specialty">Clinical Specialty</label>
                    <input
                      id="specialty"
                      type="text"
                      className="input"
                      placeholder="Endocrinology"
                      value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}
                    />
                  </div>
                )}
              </>
            )}

            <div className="field">
              <label htmlFor="email">Email Address</label>
              <input
                id="email"
                type="email"
                className="input"
                placeholder="you@sweety.health"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                className="input"
                placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={mode === 'register' ? 8 : 1}
                required
              />
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  padding: '10px 14px',
                  borderRadius: 9,
                  border: '1.5px solid var(--danger)',
                  background: '#ffe5ea',
                  color: '#7a0c23',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary" disabled={submitting} style={{ marginTop: 6 }}>
              {submitting
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign in to Sweety'
                  : `Create ${role} account`}
              <ArrowRight size={17} />
            </button>
          </form>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              marginTop: 24,
              fontSize: '0.76rem',
              opacity: 0.68,
            }}
            className="mono"
          >
            <ShieldCheck size={15} />
            <span>bcrypt hashed · JWT access + refresh · HTTP-only cookie</span>
          </div>
        </div>
      </div>
    </div>
  );
}

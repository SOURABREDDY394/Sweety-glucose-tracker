import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Moon, ShieldCheck, Stethoscope, Sun, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { ApiError } from '../lib/api';
import { GlucoseDial } from '../components/GlucoseDial';

export function AuthPage() {
  const [params] = useSearchParams();
  const initialMode = params.get('mode') === 'register' ? 'register' : 'login';

  const { login, register } = useAuth();
  const { toast, theme, toggleTheme, unit } = usePrefs();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<'patient' | 'doctor'>('patient');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [specialty, setSpecialty] = useState('Endocrinology');
  const [demoVal, setDemoVal] = useState(112);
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
      setError(err instanceof ApiError ? err.message : 'Could not reach the Sweety API.');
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
          <GlucoseDial value={demoVal} onChange={setDemoVal} unit={unit} size={240} showControls={false} eyebrow="PREVIEW" />
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 10 }}>
            <button type="button" onClick={() => handleQuickFill('patient')} className="nm-btn sm">
              <User size={14} /> Patient · sourab
            </button>
            <button type="button" onClick={() => handleQuickFill('doctor')} className="nm-btn sm primary">
              <Stethoscope size={14} /> Doctor · ananya
            </button>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--ink2)' }}>
            Click either button to autofill · password <strong className="mono">Password123!</strong>
          </div>
        </div>

        <div className="nm-card" style={{ maxWidth: 460, width: '100%', justifySelf: 'center' }}>
          <div className="seg" style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', marginBottom: 22 }}>
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => {
                setMode('login');
                setError(null);
              }}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => {
                setMode('register');
                setError(null);
              }}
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
                  <input id="fullName" type="text" className="input" placeholder={role === 'doctor' ? 'Dr. Ananya Mehta' : 'Sourab Reddy'} value={fullName} onChange={(e) => setFullName(e.target.value)} required />
                </div>

                {role === 'doctor' && (
                  <div className="field">
                    <label htmlFor="specialty">Specialty</label>
                    <input id="specialty" type="text" className="input" value={specialty} onChange={(e) => setSpecialty(e.target.value)} />
                  </div>
                )}
              </>
            )}

            <div className="field">
              <label htmlFor="email">Email Address</label>
              <input id="email" type="email" className="input" placeholder="you@sweety.health" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>

            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" type="password" className="input" placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={mode === 'register' ? 8 : 1} required />
            </div>

            {error && (
              <div role="alert" style={{ padding: '10px 14px', borderRadius: 12, background: 'var(--high-soft)', color: 'var(--high)', fontSize: '0.84rem', fontWeight: 600 }}>
                {error}
              </div>
            )}

            <button type="submit" className="nm-btn primary" disabled={submitting} style={{ width: '100%', marginTop: 6 }}>
              {submitting ? 'Authenticating...' : mode === 'login' ? 'Sign in to Sweety' : `Create ${role} account`}
              <ArrowRight size={16} />
            </button>
          </form>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 18, fontSize: '0.76rem', color: 'var(--ink2)' }}>
            <ShieldCheck size={14} />
            <span>12-round bcrypt · JWT access + refresh · HTTP-only cookie</span>
          </div>
        </div>
      </main>
    </div>
  );
}

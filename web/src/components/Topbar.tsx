import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Command, LogOut, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';

interface TopbarProps {
  onNewReading?: () => void;
  onOpenPalette?: () => void;
}

export function Topbar({ onNewReading, onOpenPalette }: TopbarProps) {
  const { user, logout } = useAuth();
  const { unit, toggleUnit } = usePrefs();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="topbar">
      <Link to={user ? (user.role === 'doctor' ? '/doctor' : '/dashboard') : '/'} className="topbar-brand">
        Sweety<sup>04</sup>
      </Link>

      {user ? (
        <nav className="topbar-nav" aria-label="Main navigation">
          {user.role === 'patient' ? (
            <>
              <Link
                to="/dashboard"
                className={`topbar-link ${location.pathname === '/dashboard' ? 'active' : ''}`}
              >
                Overview
              </Link>
              <Link
                to="/readings"
                className={`topbar-link ${location.pathname === '/readings' ? 'active' : ''}`}
              >
                Logbook
              </Link>
              <Link
                to="/reports"
                className={`topbar-link ${location.pathname === '/reports' ? 'active' : ''}`}
              >
                Reports
              </Link>
              <Link
                to="/care-team"
                className={`topbar-link hide-mobile ${location.pathname === '/care-team' ? 'active' : ''}`}
              >
                Care
              </Link>
            </>
          ) : (
            <>
              <Link
                to="/doctor"
                className={`topbar-link ${location.pathname === '/doctor' ? 'active' : ''}`}
              >
                Clinic Console
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={toggleUnit}
            className="topbar-link hide-mobile"
            title="Toggle mg/dL and mmol/L"
            style={{ color: 'var(--mint)' }}
          >
            {unit}
          </button>

          {onOpenPalette && (
            <button
              type="button"
              onClick={onOpenPalette}
              className="topbar-link hide-mobile"
              title="Command palette (Ctrl+K)"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <Command size={13} /> K
            </button>
          )}

          {user.role === 'patient' && onNewReading && (
            <button type="button" onClick={onNewReading} className="btn-primary sm">
              <Plus size={15} strokeWidth={2.8} /> Log
            </button>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="topbar-link"
            title={`Sign out (${user.email})`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <LogOut size={13} />
            <span className="hide-mobile">Out</span>
          </button>
        </nav>
      ) : (
        <nav className="topbar-nav" aria-label="Public navigation">
          <a href="#features" className="topbar-link hide-mobile">
            Slots
          </a>
          <a href="#stack" className="topbar-link hide-mobile">
            Stack
          </a>
          <Link to="/auth" className="topbar-link">
            Sign in
          </Link>
          <Link to="/auth?mode=register" className="btn-primary sm">
            Start tracking
          </Link>
        </nav>
      )}
    </header>
  );
}

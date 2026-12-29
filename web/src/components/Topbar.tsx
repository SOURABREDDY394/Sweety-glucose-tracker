import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Command, LogOut, Moon, Plus, Sun } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';

interface TopbarProps {
  onNewReading?: () => void;
  onOpenPalette?: () => void;
}

export function Topbar({ onNewReading, onOpenPalette }: TopbarProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme, unit, toggleUnit } = usePrefs();
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <header className="topbar">
      <Link
        to={user ? (user.role === 'doctor' ? '/doctor' : '/dashboard') : '/'}
        className="topbar-brand"
      >
        <span className="brand-orb" aria-hidden="true" />
        <span>Sweety</span>
      </Link>

      {user ? (
        <>
          <nav className="nav-pill hide-mobile" aria-label="Main navigation">
            {user.role === 'patient' ? (
              <>
                <Link to="/dashboard" className={`nav-pill-link ${location.pathname === '/dashboard' ? 'active' : ''}`}>
                  Overview
                </Link>
                <Link to="/readings" className={`nav-pill-link ${location.pathname === '/readings' ? 'active' : ''}`}>
                  Logbook
                </Link>
                <Link to="/reports" className={`nav-pill-link ${location.pathname === '/reports' ? 'active' : ''}`}>
                  Reports
                </Link>
                <Link to="/care-team" className={`nav-pill-link ${location.pathname === '/care-team' ? 'active' : ''}`}>
                  Care
                </Link>
              </>
            ) : (
              <Link to="/doctor" className={`nav-pill-link ${location.pathname === '/doctor' ? 'active' : ''}`}>
                Clinic Console
              </Link>
            )}
          </nav>

          <div className="topbar-right">
            <button
              type="button"
              onClick={toggleUnit}
              className="nm-btn sm hide-mobile"
              title="Switch mg/dL and mmol/L"
            >
              {unit}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="nm-icon-btn"
              title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`}
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Sun size={17} /> : <Moon size={17} />}
            </button>

            {onOpenPalette && (
              <button
                type="button"
                onClick={onOpenPalette}
                className="nm-icon-btn hide-mobile"
                title="Command palette (Ctrl+K)"
                aria-label="Command palette"
              >
                <Command size={15} />
              </button>
            )}

            {user.role === 'patient' && onNewReading && (
              <button type="button" onClick={onNewReading} className="nm-btn primary sm">
                <Plus size={15} strokeWidth={2.6} /> Log
              </button>
            )}

            <button
              type="button"
              onClick={handleLogout}
              className="nm-icon-btn sm"
              title={`Sign out (${user.email})`}
              aria-label="Sign out"
            >
              <LogOut size={14} />
            </button>
          </div>
        </>
      ) : (
        <>
          <nav className="nav-pill hide-mobile" aria-label="Landing navigation">
            <a href="#slots" className="nav-pill-link">Slots</a>
            <a href="#reports" className="nav-pill-link">Reports</a>
            <a href="#stack" className="nav-pill-link">Stack</a>
            <a href="#doctor" className="nav-pill-link">Doctor</a>
          </nav>

          <div className="topbar-right">
            <button
              type="button"
              onClick={toggleTheme}
              className="nm-icon-btn"
              title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`}
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <Link to="/auth" className="nm-btn sm hide-mobile">
              Sign in
            </Link>
            <Link to="/auth?mode=register" className="nm-btn primary sm">
              Get started
            </Link>
          </div>
        </>
      )}
    </header>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, BarChart3, BookOpen, Moon, Plus, Repeat, Stethoscope, Sun, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNewReading?: () => void;
}

export function CommandPalette({ open, onClose, onNewReading }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unit, toggleUnit, theme, toggleTheme } = usePrefs();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open || !user) return null;

  const actions = [
    ...(user.role === 'patient'
      ? [
          { id: 'log', label: 'Dial in a new glucose reading', hint: 'N', icon: <Plus size={15} />, run: () => onNewReading?.() },
          { id: 'dash', label: 'Go to Overview Dashboard', hint: 'G D', icon: <Activity size={15} />, run: () => navigate('/dashboard') },
          { id: 'readings', label: 'Open Paginated Logbook', hint: 'G L', icon: <BookOpen size={15} />, run: () => navigate('/readings') },
          { id: 'reports', label: 'Open Clinical Reports & Exports', hint: 'G R', icon: <BarChart3 size={15} />, run: () => navigate('/reports') },
          { id: 'care', label: 'Open Care Team & Invite Code', hint: 'G C', icon: <Users size={15} />, run: () => navigate('/care-team') },
        ]
      : [{ id: 'doc', label: 'Go to Clinic Console', hint: 'G D', icon: <Stethoscope size={15} />, run: () => navigate('/doctor') }]),
    { id: 'unit', label: `Toggle unit (currently ${unit})`, hint: 'U', icon: <Repeat size={15} />, run: () => toggleUnit() },
    { id: 'theme', label: `Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`, hint: 'T', icon: theme === 'light' ? <Moon size={15} /> : <Sun size={15} />, run: () => toggleTheme() },
  ].filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 460, padding: 18 }}>
        <div className="nm-search-pill" style={{ width: '100%', padding: '10px 14px' }}>
          <input autoFocus type="text" placeholder="Jump to view or run action..." value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" onClick={onClose} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--ink2)' }} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                a.run();
                onClose();
              }}
              className="row"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                padding: '11px 12px',
                borderRadius: 12,
                border: 0,
                background: 'transparent',
                color: 'var(--ink)',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                {a.icon}
                {a.label}
              </span>
              <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--ink3)' }}>{a.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, BarChart3, BookOpen, Plus, Repeat, Stethoscope, Users, X } from 'lucide-react';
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
  const { unit, toggleUnit } = usePrefs();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open || !user) return null;

  const actions = [
    ...(user.role === 'patient'
      ? [
          {
            id: 'log',
            label: 'Log a new glucose reading',
            hint: 'N',
            icon: <Plus size={15} />,
            run: () => onNewReading?.(),
          },
          {
            id: 'dash',
            label: 'Go to Overview Dashboard',
            hint: 'G D',
            icon: <Activity size={15} />,
            run: () => navigate('/dashboard'),
          },
          {
            id: 'readings',
            label: 'Open Paginated Logbook',
            hint: 'G L',
            icon: <BookOpen size={15} />,
            run: () => navigate('/readings'),
          },
          {
            id: 'reports',
            label: 'Open Clinical Reports & Exports',
            hint: 'G R',
            icon: <BarChart3 size={15} />,
            run: () => navigate('/reports'),
          },
          {
            id: 'care',
            label: 'Open Care Team & Invite Code',
            hint: 'G C',
            icon: <Users size={15} />,
            run: () => navigate('/care-team'),
          },
        ]
      : [
          {
            id: 'doc',
            label: 'Go to Clinic Console',
            hint: 'G D',
            icon: <Stethoscope size={15} />,
            run: () => navigate('/doctor'),
          },
        ]),
    {
      id: 'unit',
      label: `Switch display unit (currently ${unit})`,
      hint: 'U',
      icon: <Repeat size={15} />,
      run: () => toggleUnit(),
    },
  ].filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 480, padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: '1.5px solid var(--coal)', paddingBottom: 12 }}>
          <input
            autoFocus
            type="text"
            placeholder="Jump to view or run action..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              flex: 1,
              background: 'transparent',
              border: 0,
              outline: 'none',
              fontSize: '1rem',
              fontWeight: 600,
              color: 'var(--coal)',
            }}
          />
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--coal)' }}
            aria-label="Close palette"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {actions.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                a.run();
                onClose();
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                padding: '11px 12px',
                borderRadius: 8,
                border: '1.5px solid transparent',
                background: 'transparent',
                color: 'var(--coal)',
                fontWeight: 600,
                fontSize: '0.92rem',
                cursor: 'pointer',
                textAlign: 'left',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--accent)';
                e.currentTarget.style.borderColor = 'var(--coal)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.borderColor = 'transparent';
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                {a.icon}
                {a.label}
              </span>
              <span className="mono" style={{ fontSize: '0.68rem', opacity: 0.72 }}>
                {a.hint}
              </span>
            </button>
          ))}
          {actions.length === 0 && (
            <div className="mono" style={{ padding: 14, opacity: 0.6, fontSize: '0.78rem' }}>
              No matching commands.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

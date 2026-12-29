import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity, BarChart3, BookOpen, Clock, Moon, Plus, Repeat, Stethoscope, Sun, Users, X, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePrefs } from '../context/PrefsContext';
import { apiRequest, ApiError } from '../lib/api';
import { SLOT_INFO, getGlucoseStatus, todayLocalIso, type Slot } from '../lib/units';
import { startPostMealTimer } from './PostMealTimer';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNewReading?: () => void;
  onQuickLogged?: () => void;
}

interface ParsedQuickLog {
  slot: Slot;
  valueMgdl: number;
  rawValue: number;
  unit: 'mg/dL' | 'mmol/L';
  mealTag: string | null;
  valid: boolean;
  reason?: string;
}

const SLOT_ALIASES: Record<string, Slot> = {
  f: 'fasting',
  fast: 'fasting',
  fasting: 'fasting',
  am: 'fasting',
  b: 'breakfast',
  bf: 'breakfast',
  bkft: 'breakfast',
  breakfast: 'breakfast',
  l: 'lunch',
  lnch: 'lunch',
  lunch: 'lunch',
  d: 'dinner',
  dnr: 'dinner',
  dinr: 'dinner',
  dinner: 'dinner',
};

function parseQuickLog(input: string, defaultUnit: 'mg/dL' | 'mmol/L'): ParsedQuickLog | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  // Matches e.g. "lunch 142 dal rice", "bf 7.6 mmol oats", "142 fasting"
  const parts = trimmed.split(/\s+/);
  if (parts.length < 2) return null;

  let slot: Slot | null = null;
  let numStr: string | null = null;
  let detectedUnit: 'mg/dL' | 'mmol/L' = defaultUnit;
  const tagTokens: string[] = [];

  for (const tok of parts) {
    const low = tok.toLowerCase();
    if (!slot && SLOT_ALIASES[low]) {
      slot = SLOT_ALIASES[low];
      continue;
    }
    if (!numStr && /^\d+(\.\d+)?$/.test(low)) {
      numStr = low;
      continue;
    }
    if (low === 'mg' || low === 'mg/dl' || low === 'mgdl') {
      detectedUnit = 'mg/dL';
      continue;
    }
    if (low === 'mmol' || low === 'mmol/l' || low === 'mmoll') {
      detectedUnit = 'mmol/L';
      continue;
    }
    tagTokens.push(tok);
  }

  if (!slot || !numStr) return null;
  const rawValue = Number(numStr);
  if (!Number.isFinite(rawValue)) return null;

  // Auto-detect decimal mmol/L if user types something like "lunch 7.2"
  const effectiveUnit: 'mg/dL' | 'mmol/L' =
    detectedUnit === 'mg/dL' && numStr.includes('.') && rawValue >= 2 && rawValue <= 34
      ? 'mmol/L'
      : detectedUnit;

  const valueMgdl = effectiveUnit === 'mmol/L' ? Math.round(rawValue * 18.0182) : Math.round(rawValue);
  const mealTag = tagTokens.join(' ').trim().slice(0, 60) || null;
  const valid = valueMgdl >= 40 && valueMgdl <= 600;

  return {
    slot,
    valueMgdl,
    rawValue,
    unit: effectiveUnit,
    mealTag,
    valid,
    reason: valid ? undefined : 'Must be between 40 and 600 mg/dL (2.2–33.3 mmol/L).',
  };
}

export function CommandPalette({ open, onClose, onNewReading, onQuickLogged }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unit, toggleUnit, theme, toggleTheme, toast } = usePrefs();
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const parsed = useMemo(() => {
    if (!user || user.role !== 'patient') return null;
    return parseQuickLog(query, unit);
  }, [query, unit, user]);

  if (!open || !user) return null;

  const handleQuickSave = async () => {
    if (!parsed || !parsed.valid || saving) return;
    setSaving(true);
    try {
      await apiRequest('/readings', {
        method: 'POST',
        body: JSON.stringify({
          readingDate: todayLocalIso(),
          slot: parsed.slot,
          valueMgdl: parsed.valueMgdl,
          mealTag: parsed.mealTag,
          recordedAt: new Date().toISOString(),
        }),
      });
      toast(`Quick-logged ${SLOT_INFO[parsed.slot].label}: ${parsed.valueMgdl} mg/dL`, 'ok');
      onQuickLogged?.();
      onClose();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not quick-log reading.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const actions = [
    ...(user.role === 'patient'
      ? [
          { id: 'log', label: 'Dial in a new glucose reading', hint: 'N', icon: <Plus size={15} />, run: () => onNewReading?.() },
          {
            id: 'timer',
            label: 'Start 2-hour post-meal check-in timer (Lunch)',
            hint: '2H',
            icon: <Clock size={15} />,
            run: () => {
              startPostMealTimer('lunch');
              toast('2-hour post-lunch timer started.', 'info');
            },
          },
          { id: 'dash', label: 'Go to Overview Dashboard', hint: 'G D', icon: <Activity size={15} />, run: () => navigate('/dashboard') },
          { id: 'readings', label: 'Open Paginated Logbook', hint: 'G L', icon: <BookOpen size={15} />, run: () => navigate('/readings') },
          { id: 'reports', label: 'Open Clinical Reports & Exports', hint: 'G R', icon: <BarChart3 size={15} />, run: () => navigate('/reports') },
          { id: 'care', label: 'Open Care Team & Invite Code', hint: 'G C', icon: <Users size={15} />, run: () => navigate('/care-team') },
        ]
      : [{ id: 'doc', label: 'Go to Clinic Console', hint: 'G D', icon: <Stethoscope size={15} />, run: () => navigate('/doctor') }]),
    { id: 'unit', label: `Toggle unit (currently ${unit})`, hint: 'U', icon: <Repeat size={15} />, run: () => toggleUnit() },
    { id: 'theme', label: `Switch to ${theme === 'light' ? 'Dark' : 'Light'} mode`, hint: 'T', icon: theme === 'light' ? <Moon size={15} /> : <Sun size={15} />, run: () => toggleTheme() },
  ].filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));

  const status = parsed?.valid ? getGlucoseStatus(parsed.valueMgdl, user.targetLow, user.targetHigh) : null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet" style={{ maxWidth: 480, padding: 18 }}>
        <div className="nm-search-pill" style={{ width: '100%', padding: '10px 14px' }}>
          <input
            autoFocus
            type="text"
            placeholder={user.role === 'patient' ? 'Try "lunch 142 dal rice" or jump to view...' : 'Jump to view or run action...'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && parsed?.valid) {
                e.preventDefault();
                void handleQuickSave();
              }
            }}
          />
          <button type="button" onClick={onClose} style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--ink2)' }} aria-label="Close">
            <X size={15} />
          </button>
        </div>

        {/* Natural-Language Quick Log Live Preview */}
        {parsed && (
          <div
            className="nm-card sm inset"
            style={{
              marginTop: 12,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: parsed.valid ? 'var(--acc-strong)' : 'var(--high)' }}>
                <Zap size={12} /> Quick Log · {SLOT_INFO[parsed.slot].label}
              </div>
              <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <strong className="t-num" style={{ fontSize: '1.25rem' }}>{parsed.valueMgdl} mg/dL</strong>
                {status && <span className={`chip ${status.key}`}>{status.label}</span>}
                {parsed.mealTag && <span className="chip neutral" style={{ textTransform: 'none', letterSpacing: 0 }}>{parsed.mealTag}</span>}
              </div>
              {parsed.reason && (
                <div style={{ fontSize: '0.74rem', color: 'var(--high)', marginTop: 4 }}>{parsed.reason}</div>
              )}
            </div>
            <button
              type="button"
              className="nm-btn primary xs"
              disabled={!parsed.valid || saving}
              onClick={() => void handleQuickSave()}
            >
              {saving ? 'Saving...' : 'Log ↵'}
            </button>
          </div>
        )}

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

        {user.role === 'patient' && !parsed && (
          <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: '0.72rem', color: 'var(--ink3)' }}>
            Tip: type <span className="mono" style={{ color: 'var(--ink2)' }}>fasting 94</span> or <span className="mono" style={{ color: 'var(--ink2)' }}>lunch 142 dal rice</span> and hit <span className="mono">Enter</span> to log instantly.
          </div>
        )}
      </div>
    </div>
  );
}

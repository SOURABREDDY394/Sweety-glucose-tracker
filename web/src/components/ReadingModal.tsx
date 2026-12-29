import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import { SLOT_INFO, SLOT_LIST, todayLocalIso, type Slot } from '../lib/units';
import type { Reading } from '../lib/types';
import { usePrefs } from '../context/PrefsContext';
import { GlucoseDial } from './GlucoseDial';

interface ReadingModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (reading: Reading) => void;
  initialDate?: string;
  initialSlot?: Slot;
  editing?: Reading | null;
  targetLow?: number;
  targetHigh?: number;
  existingSlotsForDate?: Partial<Record<Slot, Reading | null>>;
}

const MEAL_PRESETS: Record<Slot, string[]> = {
  fasting: ['Overnight fast', 'Hydrated', 'Morning walk', 'Pre-coffee'],
  breakfast: ['Oats & berries', 'Idli & sambar', 'Eggs & toast', 'Poha & tea'],
  lunch: ['Dal & rice', 'Grilled bowl', 'Roti & paneer', 'Salad & soup'],
  dinner: ['Khichdi', 'Stir-fry', 'Soup & greens', 'Grilled fish'],
};

export function ReadingModal({
  open,
  onClose,
  onSaved,
  initialDate,
  initialSlot = 'fasting',
  editing = null,
  targetLow = 70,
  targetHigh = 180,
  existingSlotsForDate,
}: ReadingModalProps) {
  const { toast, unit } = usePrefs();
  const today = todayLocalIso();

  const [readingDate, setReadingDate] = useState(editing?.readingDate ?? initialDate ?? today);
  const [slot, setSlot] = useState<Slot>(editing?.slot ?? initialSlot);
  const [valueInput, setValueInput] = useState(editing ? String(editing.valueMgdl) : '118');
  const [mealTag, setMealTag] = useState(editing?.mealTag ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setReadingDate(editing?.readingDate ?? initialDate ?? today);
    setSlot(editing?.slot ?? initialSlot);
    setValueInput(editing ? String(editing.valueMgdl) : '118');
    setMealTag(editing?.mealTag ?? '');
    setNotes(editing?.notes ?? '');
    setError(null);
  }, [open, editing, initialDate, initialSlot, today]);

  if (!open) return null;

  const numVal = Number(valueInput);
  const dialVal = Number.isFinite(numVal) ? Math.max(40, Math.min(600, Math.round(numVal))) : 118;
  const slotConflict = !editing && readingDate === (initialDate ?? today) && existingSlotsForDate?.[slot];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isInteger(numVal) || numVal < 40 || numVal > 600) {
      setError('Glucose value must be a whole number between 40 and 600 mg/dL.');
      return;
    }
    if (readingDate > today) {
      setError('Future dates are not allowed. Choose today or an earlier date.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        readingDate,
        slot,
        valueMgdl: numVal,
        mealTag: mealTag.trim() || null,
        notes: notes.trim() || null,
        recordedAt: new Date().toISOString(),
      };
      const res = editing
        ? await apiRequest<{ reading: Reading }>(`/readings/${editing.id}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ reading: Reading }>('/readings', {
            method: 'POST',
            body: JSON.stringify(payload),
          });

      toast(
        editing
          ? `Updated ${SLOT_INFO[slot].label} to ${numVal} mg/dL`
          : `Logged ${SLOT_INFO[slot].label}: ${numVal} mg/dL`,
        'ok',
      );
      if (numVal < 70 || numVal > 250) {
        toast('Out-of-range alert queued via BullMQ.', 'info');
      }
      onSaved(res.reading);
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save reading.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? 'Edit glucose reading' : 'Log glucose reading'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <span className="kicker">{editing ? 'Edit entry' : '4 daily slots'}</span>
            <h2 style={{ margin: '4px 0 0', fontSize: '1.55rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
              {editing ? 'Update reading.' : 'Dial in a reading.'}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="nm-icon-btn sm">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Compact Interactive Dial + Exact Numeric Inputs */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 18, alignItems: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <GlucoseDial
                value={dialVal}
                onChange={(v) => setValueInput(String(v))}
                unit={unit}
                size={196}
                showControls={false}
                eyebrow={SLOT_INFO[slot].short}
                targetLow={targetLow}
                targetHigh={targetHigh}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label htmlFor="glucose-val">Exact value (40–600 mg/dL)</label>
                <input
                  id="glucose-val"
                  type="number"
                  min={40}
                  max={600}
                  step={1}
                  className="input mono"
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  required
                  style={{ fontWeight: 700, fontSize: '1.2rem' }}
                />
              </div>

              <div className="field">
                <label htmlFor="reading-date">Reading date (no future)</label>
                <input
                  id="reading-date"
                  type="date"
                  className="input mono"
                  value={readingDate}
                  max={today}
                  onChange={(e) => setReadingDate(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          {/* 4-Slot Selector */}
          <div className="field">
            <label>Slot (one per slot per day)</label>
            <div className="seg" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {SLOT_LIST.map((s) => {
                const info = SLOT_INFO[s];
                const taken = !editing && readingDate === (initialDate ?? today) && Boolean(existingSlotsForDate?.[s]);
                return (
                  <button
                    key={s}
                    type="button"
                    className={slot === s ? 'active' : ''}
                    onClick={() => setSlot(s)}
                    style={{ fontSize: '0.74rem', padding: '8px 6px' }}
                  >
                    {info.short}{taken ? ' ✓' : ''}
                  </button>
                );
              })}
            </div>
            {slotConflict && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--high)', fontWeight: 600 }}>
                <AlertTriangle size={13} /> Already logged for this slot today — edit the existing entry instead.
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="meal-tag">Meal / context tag</label>
            <input id="meal-tag" type="text" className="input" placeholder="e.g. Oats & berries" value={mealTag} onChange={(e) => setMealTag(e.target.value)} maxLength={60} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {MEAL_PRESETS[slot].map((tag) => (
                <button key={tag} type="button" onClick={() => setMealTag(tag)} className="nm-btn xs">
                  {tag}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="reading-notes">Notes (optional)</label>
            <textarea id="reading-notes" className="textarea" rows={2} placeholder="Symptoms, walk, medication timing..." value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={400} />
          </div>

          {error && (
            <div role="alert" style={{ padding: '9px 14px', borderRadius: 12, background: 'var(--high-soft)', color: 'var(--high)', fontSize: '0.84rem', fontWeight: 600 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <button type="button" className="nm-btn sm" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="nm-btn primary sm" disabled={submitting}>
              {submitting ? 'Saving...' : editing ? 'Save changes' : 'Save reading'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

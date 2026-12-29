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
  onSwitchToEdit?: (reading: Reading) => void;
}

const MEAL_PRESETS: Record<Slot, string[]> = {
  fasting: ['Overnight fast', 'Hydrated', 'Morning walk', 'Pre-coffee'],
  breakfast: ['Oats & berries', 'Idli & sambar', 'Eggs & toast', 'Poha & tea'],
  lunch: ['Dal & rice', 'Grilled bowl', 'Roti & paneer', 'Salad & soup'],
  dinner: ['Khichdi', 'Stir-fry', 'Soup & greens', 'Grilled fish'],
};

function currentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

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
  onSwitchToEdit,
}: ReadingModalProps) {
  const { toast, unit } = usePrefs();
  const today = todayLocalIso();

  const [readingDate, setReadingDate] = useState(editing?.readingDate ?? initialDate ?? today);
  const [readingTime, setReadingTime] = useState(currentTimeHHMM());
  const [slot, setSlot] = useState<Slot>(editing?.slot ?? initialSlot);
  const [inputUnit, setInputUnit] = useState<'mg/dL' | 'mmol/L'>(unit);
  const [valueInput, setValueInput] = useState(editing ? String(editing.valueMgdl) : '118');
  const [mealTag, setMealTag] = useState(editing?.mealTag ?? '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setReadingDate(editing?.readingDate ?? initialDate ?? today);
    if (editing?.recordedAt) {
      const dt = new Date(editing.recordedAt);
      setReadingTime(`${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`);
    } else {
      setReadingTime(currentTimeHHMM());
    }
    setSlot(editing?.slot ?? initialSlot);
    setInputUnit(unit);
    const baseVal = editing ? editing.valueMgdl : 118;
    setValueInput(unit === 'mmol/L' ? (baseVal / 18.0182).toFixed(1) : String(baseVal));
    setMealTag(editing?.mealTag ?? '');
    setNotes(editing?.notes ?? '');
    setError(null);
  }, [open, editing, initialDate, initialSlot, today, unit]);

  if (!open) return null;

  const rawNum = Number(valueInput);
  const valueMgdl =
    inputUnit === 'mmol/L' && Number.isFinite(rawNum)
      ? Math.round(rawNum * 18.0182)
      : Math.round(rawNum);
  const dialVal = Number.isFinite(valueMgdl) ? Math.max(40, Math.min(600, valueMgdl)) : 118;
  const existingEntry =
    !editing && readingDate === (initialDate ?? today) ? existingSlotsForDate?.[slot] ?? null : null;

  const switchUnit = (nextUnit: 'mg/dL' | 'mmol/L') => {
    if (nextUnit === inputUnit) return;
    setInputUnit(nextUnit);
    if (Number.isFinite(valueMgdl) && valueMgdl > 0) {
      setValueInput(nextUnit === 'mmol/L' ? (valueMgdl / 18.0182).toFixed(1) : String(valueMgdl));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!Number.isFinite(valueMgdl) || valueMgdl < 40 || valueMgdl > 600) {
      setError('Glucose value must be between 40 and 600 mg/dL (2.2–33.3 mmol/L).');
      return;
    }
    if (readingDate > today) {
      setError('Future dates are not allowed. Choose today or an earlier date.');
      return;
    }

    const combined = new Date(`${readingDate}T${readingTime || '00:00'}:00`);
    if (combined.getTime() > Date.now() + 60_000) {
      setError('Future timestamps are not allowed. Choose the current time or earlier.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        readingDate,
        slot,
        valueMgdl,
        mealTag: mealTag.trim() || null,
        notes: notes.trim() || null,
        recordedAt: combined.toISOString(),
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
          ? `Updated ${SLOT_INFO[slot].label} to ${valueMgdl} mg/dL`
          : `Logged ${SLOT_INFO[slot].label}: ${valueMgdl} mg/dL`,
        'ok',
      );
      if (valueMgdl < 70 || valueMgdl > 250) {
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
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-sheet">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <span className="kicker">{editing ? 'Edit entry' : '4 daily slots'}</span>
            <h2 style={{ margin: '4px 0 0', fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.03em' }}>
              {editing ? 'Update reading.' : 'Dial in a reading.'}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="nm-icon-btn sm">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 18, alignItems: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <GlucoseDial
                value={dialVal}
                onChange={(v) => setValueInput(inputUnit === 'mmol/L' ? (v / 18.0182).toFixed(1) : String(v))}
                unit={inputUnit}
                size={190}
                showControls={false}
                eyebrow={SLOT_INFO[slot].short}
                targetLow={targetLow}
                targetHigh={targetHigh}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="field">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label htmlFor="glucose-val">Value ({inputUnit === 'mmol/L' ? '2.2–33.3' : '40–600'})</label>
                  <div className="seg" style={{ padding: 2 }}>
                    <button type="button" className={inputUnit === 'mg/dL' ? 'active' : ''} onClick={() => switchUnit('mg/dL')} style={{ padding: '3px 8px', fontSize: '0.64rem' }}>mg/dL</button>
                    <button type="button" className={inputUnit === 'mmol/L' ? 'active' : ''} onClick={() => switchUnit('mmol/L')} style={{ padding: '3px 8px', fontSize: '0.64rem' }}>mmol/L</button>
                  </div>
                </div>
                <input
                  id="glucose-val"
                  type="number"
                  min={inputUnit === 'mmol/L' ? 2.2 : 40}
                  max={inputUnit === 'mmol/L' ? 33.3 : 600}
                  step={inputUnit === 'mmol/L' ? 0.1 : 1}
                  className="input mono"
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  required
                  style={{ fontWeight: 700, fontSize: '1.15rem' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 8 }}>
                <div className="field">
                  <label htmlFor="reading-date">Date</label>
                  <input id="reading-date" type="date" className="input mono" value={readingDate} max={today} onChange={(e) => setReadingDate(e.target.value)} required style={{ padding: '9px 10px', fontSize: '0.82rem' }} />
                </div>
                <div className="field">
                  <label htmlFor="reading-time">Time</label>
                  <input id="reading-time" type="time" className="input mono" value={readingTime} onChange={(e) => setReadingTime(e.target.value)} required style={{ padding: '9px 10px', fontSize: '0.82rem' }} />
                </div>
              </div>
            </div>
          </div>

          <div className="field">
            <label>Slot (one per slot per day)</label>
            <div className="seg" style={{ width: '100%', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {SLOT_LIST.map((s) => {
                const info = SLOT_INFO[s];
                const taken = !editing && readingDate === (initialDate ?? today) && existingSlotsForDate?.[s];
                return (
                  <button
                    key={s}
                    type="button"
                    className={slot === s ? 'active' : ''}
                    onClick={() => setSlot(s)}
                    style={{ fontSize: '0.72rem', padding: '8px 4px' }}
                  >
                    {info.short}{taken ? ` (${taken.valueMgdl})` : ''}
                  </button>
                );
              })}
            </div>
            {existingEntry && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 12px', borderRadius: 12, background: 'var(--acc-soft)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--acc-strong)' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <AlertTriangle size={13} /> Already logged ({existingEntry.valueMgdl} mg/dL) for {SLOT_INFO[slot].label}.
                </span>
                {onSwitchToEdit && (
                  <button type="button" className="nm-btn xs" onClick={() => onSwitchToEdit(existingEntry)}>
                    Edit existing
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="field">
            <label htmlFor="meal-tag">Meal / context tag</label>
            <input id="meal-tag" type="text" className="input" placeholder="e.g. Oats & berries" value={mealTag} onChange={(e) => setMealTag(e.target.value)} maxLength={60} />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {MEAL_PRESETS[slot].map((tag) => (
                <button key={tag} type="button" onClick={() => setMealTag(tag)} className="nm-btn xs">{tag}</button>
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

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 2 }}>
            <button type="button" className="nm-btn sm" onClick={onClose}>Cancel</button>
            <button type="submit" className="nm-btn primary sm" disabled={submitting}>
              {submitting ? 'Saving...' : editing ? 'Save changes' : 'Save reading'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

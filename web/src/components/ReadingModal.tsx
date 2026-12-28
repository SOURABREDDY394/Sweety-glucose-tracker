import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { apiRequest, ApiError } from '../lib/api';
import {
  SLOT_INFO,
  SLOT_LIST,
  getGlucoseStatus,
  mgdlToMmol,
  todayLocalIso,
  type Slot,
} from '../lib/units';
import type { Reading } from '../lib/types';
import { usePrefs } from '../context/PrefsContext';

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
  const { toast } = usePrefs();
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
  const isNumValid = Number.isInteger(numVal) && numVal >= 40 && numVal <= 600;
  const status = isNumValid ? getGlucoseStatus(numVal, targetLow, targetHigh) : null;
  const meterPct = Number.isFinite(numVal)
    ? Math.max(0, Math.min(100, ((numVal - 40) / 560) * 100))
    : 0;

  const slotConflict =
    !editing && readingDate === (initialDate ?? today) && existingSlotsForDate?.[slot];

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
          ? `Updated ${SLOT_INFO[slot].label} reading to ${numVal} mg/dL`
          : `Logged ${SLOT_INFO[slot].label}: ${numVal} mg/dL`,
        'ok',
      );
      if (numVal < 70 || numVal > 250) {
        toast('Out-of-range alert queued via BullMQ for care review.', 'info');
      }
      onSaved(res.reading);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not save reading. Please try again.');
      }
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
          <div>
            <span className="section-mark" style={{ marginBottom: 4 }}>
              <span className="num">{editing ? 'ED' : '04'}</span>
              <span className="lbl">{editing ? 'Edit Entry' : 'Log Reading'}</span>
            </span>
            <h2 style={{ margin: 0, fontSize: '1.7rem', fontWeight: 800, letterSpacing: '-0.045em', lineHeight: 0.96 }}>
              Capture your <span className="serif-i" style={{ color: 'var(--accent-deep)' }}>reading.</span>
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="btn-outline"
            style={{ width: 38, height: 38, padding: 0, minHeight: 38 }}
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Date */}
          <div className="field">
            <label htmlFor="reading-date">Reading Date (no future dates)</label>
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

          {/* 4-Slot Selector */}
          <div className="field">
            <label>Daily Slot (one reading per slot per day)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {SLOT_LIST.map((s) => {
                const info = SLOT_INFO[s];
                const selected = slot === s;
                const taken =
                  !editing && readingDate === (initialDate ?? today) && Boolean(existingSlotsForDate?.[s]);
                return (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlot(s)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: selected ? '2.5px solid var(--coal)' : '1.5px solid var(--line-light)',
                      background: selected ? 'var(--accent)' : taken ? '#e8e0d2' : '#fbf8f1',
                      color: 'var(--coal)',
                      cursor: 'pointer',
                      boxShadow: selected ? '3px 3px 0 var(--pink)' : 'none',
                      transition: 'all 120ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="mono" style={{ fontSize: '0.68rem', fontWeight: 700, opacity: 0.72 }}>
                        {info.num} · {info.short}
                      </span>
                      {taken && (
                        <span className="mono" style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--mint-deep)' }}>
                          LOGGED
                        </span>
                      )}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.94rem', marginTop: 2 }}>{info.label}</div>
                    <div style={{ fontSize: '0.73rem', opacity: 0.7 }}>{info.window}</div>
                  </button>
                );
              })}
            </div>
            {slotConflict && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  marginTop: 4,
                  fontSize: '0.8rem',
                  color: 'var(--warn)',
                  fontWeight: 600,
                }}
              >
                <AlertTriangle size={14} /> Already logged for this slot today — saving will show a 409 conflict unless you edit the existing reading.
              </div>
            )}
          </div>

          {/* Glucose Value + Live Gauge */}
          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="glucose-val">Glucose (40–600 mg/dL)</label>
              <span className="mono" style={{ fontSize: '0.74rem', opacity: 0.72 }}>
                {Number.isFinite(numVal) && numVal > 0 ? `≈ ${mgdlToMmol(numVal).toFixed(1)} mmol/L` : ''}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                style={{ fontSize: '1.8rem', fontWeight: 700, letterSpacing: '-0.03em', padding: '10px 14px' }}
              />
              {status && (
                <span className={`status-badge ${status.key}`} style={{ padding: '7px 12px', fontSize: '0.72rem' }}>
                  {status.key === 'in-range' && <CheckCircle2 size={13} />}
                  {status.label}
                </span>
              )}
            </div>

            {/* Visual range bar 40–600 */}
            <div style={{ marginTop: 8 }}>
              <div
                style={{
                  position: 'relative',
                  height: 10,
                  borderRadius: 99,
                  background:
                    'linear-gradient(90deg, #e12d4b 0%, #ff9ed8 5%, #7be0b0 6%, #7be0b0 25%, #ff7a2f 27%, #e12d4b 100%)',
                  border: '1.5px solid var(--coal)',
                }}
              >
                {Number.isFinite(numVal) && (
                  <div
                    style={{
                      position: 'absolute',
                      top: -5,
                      left: `calc(${meterPct}% - 6px)`,
                      width: 12,
                      height: 18,
                      borderRadius: 4,
                      background: 'var(--coal)',
                      border: '2px solid var(--paper)',
                      transition: 'left 120ms ease',
                    }}
                  />
                )}
              </div>
              <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.64rem', opacity: 0.65, marginTop: 4 }}>
                <span>40</span>
                <span>Target {targetLow}–{targetHigh}</span>
                <span>600</span>
              </div>
            </div>
          </div>

          {/* Meal tag + presets */}
          <div className="field">
            <label htmlFor="meal-tag">Meal / Context Tag (optional)</label>
            <input
              id="meal-tag"
              type="text"
              className="input"
              placeholder="e.g. Oats & berries, post-walk"
              value={mealTag}
              onChange={(e) => setMealTag(e.target.value)}
              maxLength={60}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {MEAL_PRESETS[slot].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setMealTag(tag)}
                  className="btn-outline"
                  style={{ minHeight: 28, padding: '0 10px', fontSize: '0.66rem' }}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="field">
            <label htmlFor="reading-notes">Notes (optional)</label>
            <textarea
              id="reading-notes"
              className="textarea"
              rows={2}
              placeholder="Symptoms, exercise, medication timing..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={400}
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

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button type="button" className="btn-outline" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Saving...' : editing ? 'Save changes' : 'Save reading'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { BellRing, Clock, Play, Plus, X } from 'lucide-react';
import { SLOT_INFO, type Slot } from '../lib/units';

const TIMER_KEY = 'sweety_postmeal_timer_v1';
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export interface ActiveTimer {
  slot: Slot;
  targetAt: number; // epoch ms
  startedAt: number;
}

export function readStoredTimer(): ActiveTimer | null {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveTimer>;
    if (
      parsed.slot &&
      ['fasting', 'breakfast', 'lunch', 'dinner'].includes(parsed.slot) &&
      typeof parsed.targetAt === 'number' &&
      typeof parsed.startedAt === 'number'
    ) {
      return parsed as ActiveTimer;
    }
    return null;
  } catch {
    return null;
  }
}

export function startPostMealTimer(slot: Slot = 'lunch', durationMs = TWO_HOURS_MS): ActiveTimer {
  const timer: ActiveTimer = {
    slot,
    startedAt: Date.now(),
    targetAt: Date.now() + durationMs,
  };
  localStorage.setItem(TIMER_KEY, JSON.stringify(timer));
  window.dispatchEvent(new CustomEvent('sweety:timer-changed', { detail: timer }));
  return timer;
}

export function clearPostMealTimer() {
  localStorage.removeItem(TIMER_KEY);
  window.dispatchEvent(new CustomEvent('sweety:timer-changed', { detail: null }));
}

export function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function usePostMealTimer() {
  const [timer, setTimer] = useState<ActiveTimer | null>(() => readStoredTimer());
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<ActiveTimer | null>).detail;
      setTimer(detail ?? readStoredTimer());
      setNow(Date.now());
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === TIMER_KEY) setTimer(readStoredTimer());
    };
    window.addEventListener('sweety:timer-changed', onChange);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('sweety:timer-changed', onChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    if (!timer) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  const remainingMs = timer ? Math.max(0, timer.targetAt - now) : 0;
  const expired = Boolean(timer && remainingMs <= 0);
  const progress = timer
    ? Math.min(100, Math.max(0, ((now - timer.startedAt) / Math.max(1, timer.targetAt - timer.startedAt)) * 100))
    : 0;

  return { timer, remainingMs, expired, progress };
}

interface PostMealTimerProps {
  onLogSlot: (slot: Slot) => void;
  onStartToast?: (slot: Slot) => void;
}

export function PostMealTimer({ onLogSlot, onStartToast }: PostMealTimerProps) {
  const { timer, remainingMs, expired, progress } = usePostMealTimer();

  const handleStart = (slot: Slot) => {
    startPostMealTimer(slot);
    onStartToast?.(slot);
  };

  if (timer) {
    return (
      <div
        className="nm-card sm"
        style={{
          marginTop: 22,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          background: expired ? 'var(--ok-soft)' : undefined,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 220 }}>
          <span
            className="nm-icon-btn sm"
            style={{
              cursor: 'default',
              color: expired ? 'var(--ok)' : 'var(--acc-strong)',
            }}
          >
            {expired ? <BellRing size={15} /> : <Clock size={15} />}
          </span>
          <div>
            <div className="kicker plain" style={{ fontSize: '0.62rem', color: expired ? 'var(--ok)' : 'var(--ink3)' }}>
              {expired ? 'Check-in ready' : '2-hour post-meal timer'}
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 2 }}>
              <strong style={{ fontSize: '0.96rem' }}>{SLOT_INFO[timer.slot].label}</strong>
              <span className="mono t-num" style={{ fontSize: '1.1rem', fontWeight: 800, color: expired ? 'var(--ok)' : 'var(--acc-strong)' }}>
                {expired ? '00:00:00' : formatCountdown(remainingMs)}
              </span>
            </div>
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 120, maxWidth: 240 }}>
          <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-soft)', boxShadow: 'var(--nm-in-sm)', overflow: 'hidden' }}>
            <div
              style={{
                width: `${progress}%`,
                height: '100%',
                borderRadius: 999,
                background: expired ? 'var(--ok)' : 'var(--acc)',
                transition: 'width 400ms linear',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`nm-btn xs ${expired ? 'primary' : ''}`}
            onClick={() => {
              const s = timer.slot;
              clearPostMealTimer();
              onLogSlot(s);
            }}
          >
            <Plus size={12} /> Log {SLOT_INFO[timer.slot].short}
          </button>
          <button
            type="button"
            className="nm-icon-btn sm"
            title="Cancel timer"
            aria-label="Cancel timer"
            onClick={() => clearPostMealTimer()}
            style={{ width: 30, height: 30 }}
          >
            <X size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="nm-card sm inset"
      style={{
        marginTop: 22,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '13px 18px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <Clock size={15} color="var(--acc)" />
        <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>2-Hour Post-Meal Check-In Timer</span>
        <span className="hide-mobile" style={{ fontSize: '0.76rem', color: 'var(--ink2)' }}>
          Persists across reloads
        </span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
        {(['breakfast', 'lunch', 'dinner'] as const).map((slot) => (
          <button key={slot} type="button" className="nm-btn xs" onClick={() => handleStart(slot)}>
            <Play size={10} /> {SLOT_INFO[slot].short}
          </button>
        ))}
      </div>
    </div>
  );
}

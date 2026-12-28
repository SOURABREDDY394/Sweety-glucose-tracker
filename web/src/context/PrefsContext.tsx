import React, { createContext, useCallback, useContext, useState } from 'react';
import type { GlucoseUnit } from '../lib/units';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'ok' | 'error' | 'info';
}

interface PrefsContextValue {
  unit: GlucoseUnit;
  toggleUnit: () => void;
  setUnit: (u: GlucoseUnit) => void;
  toasts: ToastItem[];
  toast: (message: string, tone?: 'ok' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const PrefsContext = createContext<PrefsContextValue | null>(null);

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [unit, setUnitState] = useState<GlucoseUnit>(() => {
    const saved = localStorage.getItem('sweety_unit');
    return saved === 'mmol/L' ? 'mmol/L' : 'mg/dL';
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const setUnit = useCallback((u: GlucoseUnit) => {
    setUnitState(u);
    localStorage.setItem('sweety_unit', u);
  }, []);

  const toggleUnit = useCallback(() => {
    setUnitState((prev) => {
      const next = prev === 'mg/dL' ? 'mmol/L' : 'mg/dL';
      localStorage.setItem('sweety_unit', next);
      return next;
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback((message: string, tone: 'ok' | 'error' | 'info' = 'ok') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  return (
    <PrefsContext.Provider value={{ unit, toggleUnit, setUnit, toasts, toast, dismissToast }}>
      {children}
    </PrefsContext.Provider>
  );
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside PrefsProvider');
  return ctx;
}

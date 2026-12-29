import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { GlucoseUnit } from '../lib/units';

export type DialTheme = 'light' | 'dark';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'ok' | 'error' | 'info';
}

interface PrefsContextValue {
  theme: DialTheme;
  toggleTheme: () => void;
  setTheme: (t: DialTheme) => void;
  unit: GlucoseUnit;
  toggleUnit: () => void;
  setUnit: (u: GlucoseUnit) => void;
  toasts: ToastItem[];
  toast: (message: string, tone?: 'ok' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const PrefsContext = createContext<PrefsContextValue | null>(null);

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<DialTheme>(() => {
    const saved = localStorage.getItem('sweety_dial_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [unit, setUnitState] = useState<GlucoseUnit>(() => {
    const saved = localStorage.getItem('sweety_unit');
    return saved === 'mmol/L' ? 'mmol/L' : 'mg/dL';
  });

  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('sweety_dial_theme', theme);
  }, [theme]);

  const setTheme = useCallback((t: DialTheme) => setThemeState(t), []);
  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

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
    }, 3600);
  }, []);

  return (
    <PrefsContext.Provider
      value={{ theme, toggleTheme, setTheme, unit, toggleUnit, setUnit, toasts, toast, dismissToast }}
    >
      {children}
    </PrefsContext.Provider>
  );
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error('usePrefs must be used inside PrefsProvider');
  return ctx;
}

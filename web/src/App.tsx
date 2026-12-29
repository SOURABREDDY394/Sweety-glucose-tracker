import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PrefsProvider, usePrefs } from './context/PrefsContext';
import { Topbar } from './components/Topbar';
import { ReadingModal } from './components/ReadingModal';
import { CommandPalette } from './components/CommandPalette';
import { ToastStack } from './components/Toast';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ShortcutsModal } from './components/ShortcutsModal';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { PatientDashboard } from './pages/PatientDashboard';
import { ReadingsLogPage } from './pages/ReadingsLogPage';
import { ReportsPage } from './pages/ReportsPage';
import { CareTeamPage } from './pages/CareTeamPage';
import { DoctorDashboard } from './pages/DoctorDashboard';
import type { Reading } from './lib/types';
import { todayLocalIso, type Slot } from './lib/units';

function AppShell() {
  const { user, loading } = useAuth();
  const { toggleUnit, toggleTheme, toast } = usePrefs();
  const [refreshKey, setRefreshKey] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Reading | null>(null);
  const [modalSlot, setModalSlot] = useState<Slot>('fasting');
  const [modalDate, setModalDate] = useState<string>(todayLocalIso());
  const [todaySlots, setTodaySlots] = useState<Partial<Record<Slot, Reading | null>>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const openNewReading = (slot: Slot = 'fasting', date: string = todayLocalIso()) => {
    setEditing(null);
    setModalSlot(slot);
    setModalDate(date);
    setModalOpen(true);
  };

  const openEditReading = (reading: Reading) => {
    setEditing(reading);
    setModalSlot(reading.slot);
    setModalDate(reading.readingDate);
    setModalOpen(true);
  };

  // Global keyboard shortcuts: Ctrl+K (palette), N (new reading for patients)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!user) return;
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      const inInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
        return;
      }
      if (!inInput && user.role === 'patient' && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openNewReading();
      }
      if (!inInput && e.key.toLowerCase() === 'u') {
        e.preventDefault();
        toggleUnit();
        toast('Switched display unit.', 'info');
      }
      if (!inInput && e.key.toLowerCase() === 't') {
        e.preventDefault();
        toggleTheme();
      }
      if (!inInput && e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setPaletteOpen(false);
        setModalOpen(false);
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user, toggleUnit, toggleTheme, toast]);

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
          gap: 12,
          background: 'var(--bg)',
          color: 'var(--ink)',
        }}
      >
        <span className="brand-orb" aria-hidden="true" />
        <span style={{ fontWeight: 800, fontSize: '1.4rem', letterSpacing: '-0.03em' }}>Sweety</span>
        <span className="kicker plain" style={{ color: 'var(--ink2)' }}>Loading clinical workspace...</span>
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            user ? (
              <Navigate to={user.role === 'doctor' ? '/doctor' : '/dashboard'} replace />
            ) : (
              <LandingPage />
            )
          }
        />
        <Route
          path="/auth"
          element={
            user ? (
              <Navigate to={user.role === 'doctor' ? '/doctor' : '/dashboard'} replace />
            ) : (
              <AuthPage />
            )
          }
        />

        {/* Patient Routes */}
        <Route
          path="/dashboard"
          element={
            user?.role === 'patient' ? (
              <>
                <Topbar onNewReading={() => openNewReading()} onOpenPalette={() => setPaletteOpen(true)} />
                <PatientDashboard
                  refreshKey={refreshKey}
                  onLogSlot={(slot, date) => openNewReading(slot, date)}
                  onEditReading={openEditReading}
                  onTodayLoaded={setTodaySlots}
                />
              </>
            ) : (
              <Navigate to={user ? '/doctor' : '/auth'} replace />
            )
          }
        />
        <Route
          path="/readings"
          element={
            user?.role === 'patient' ? (
              <>
                <Topbar onNewReading={() => openNewReading()} onOpenPalette={() => setPaletteOpen(true)} />
                <ReadingsLogPage
                  refreshKey={refreshKey}
                  onNewReading={() => openNewReading()}
                  onEditReading={openEditReading}
                />
              </>
            ) : (
              <Navigate to={user ? '/doctor' : '/auth'} replace />
            )
          }
        />
        <Route
          path="/reports"
          element={
            user?.role === 'patient' ? (
              <>
                <Topbar onNewReading={() => openNewReading()} onOpenPalette={() => setPaletteOpen(true)} />
                <ReportsPage refreshKey={refreshKey} />
              </>
            ) : (
              <Navigate to={user ? '/doctor' : '/auth'} replace />
            )
          }
        />
        <Route
          path="/care-team"
          element={
            user?.role === 'patient' ? (
              <>
                <Topbar onNewReading={() => openNewReading()} onOpenPalette={() => setPaletteOpen(true)} />
                <CareTeamPage />
              </>
            ) : (
              <Navigate to={user ? '/doctor' : '/auth'} replace />
            )
          }
        />

        {/* Doctor Routes */}
        <Route
          path="/doctor"
          element={
            user?.role === 'doctor' ? (
              <>
                <Topbar onOpenPalette={() => setPaletteOpen(true)} />
                <DoctorDashboard />
              </>
            ) : (
              <Navigate to={user ? '/dashboard' : '/auth'} replace />
            )
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {user?.role === 'patient' && (
        <ReadingModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          onSaved={() => setRefreshKey((k) => k + 1)}
          initialSlot={modalSlot}
          initialDate={modalDate}
          editing={editing}
          targetLow={user.targetLow}
          targetHigh={user.targetHigh}
          existingSlotsForDate={todaySlots}
          onSwitchToEdit={(existing) => openEditReading(existing)}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNewReading={() => openNewReading()}
        onQuickLogged={() => setRefreshKey((k) => k + 1)}
      />
      <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ToastStack />
    </>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <PrefsProvider>
          <AuthProvider>
            <AppShell />
          </AuthProvider>
        </PrefsProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

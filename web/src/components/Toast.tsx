import { X } from 'lucide-react';
import { usePrefs } from '../context/PrefsContext';

export function ToastStack() {
  const { toasts, dismissToast } = usePrefs();
  if (toasts.length === 0) return null;

  return (
    <div
      className="toast-stack"
      style={{
        position: 'fixed',
        bottom: 20,
        right: 20,
        zIndex: 200,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        maxWidth: 360,
      }}
    >
      {toasts.map((t) => {
        const bg =
          t.tone === 'error' ? '#ffe0e6' : t.tone === 'info' ? '#ff7a2f' : '#7be0b0';
        return (
          <div
            key={t.id}
            role="status"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              padding: '12px 15px',
              borderRadius: 10,
              border: '2px solid #160d12',
              background: bg,
              color: '#160d12',
              boxShadow: '4px 4px 0 #160d12',
              fontSize: '0.86rem',
              fontWeight: 700,
            }}
          >
            <span>{t.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss"
              style={{ background: 'none', border: 0, cursor: 'pointer', color: '#160d12', padding: 2 }}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

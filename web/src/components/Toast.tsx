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
        top: 86,
        right: 22,
        zIndex: 200,
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        maxWidth: 360,
      }}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="nm-card sm"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '11px 16px',
            borderRadius: 999,
            background: t.tone === 'error' ? 'var(--high-soft)' : 'var(--surface)',
            color: t.tone === 'error' ? 'var(--high)' : 'var(--ink)',
            fontSize: '0.84rem',
            fontWeight: 700,
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: t.tone === 'error' ? 'var(--high)' : t.tone === 'info' ? 'var(--acc)' : 'var(--ok)',
                flexShrink: 0,
              }}
            />
            {t.message}
          </span>
          <button type="button" onClick={() => dismissToast(t.id)} aria-label="Dismiss" style={{ background: 'none', border: 0, cursor: 'pointer', color: 'var(--ink2)' }}>
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}

import { X } from 'lucide-react';

const SHORTCUTS = [
  { key: 'N', desc: 'Open Dial-In reading logger' },
  { key: 'Ctrl + K', desc: 'Command Palette & quick log ("lunch 142")' },
  { key: 'U', desc: 'Toggle display unit (mg/dL ↔ mmol/L)' },
  { key: 'T', desc: 'Toggle Light / Dark theme' },
  { key: '?', desc: 'Toggle Keyboard Shortcuts cheatsheet' },
  { key: '← / →', desc: 'Spin rotary glucose dial ±1 mg/dL' },
  { key: 'Shift + ← / →', desc: 'Spin rotary glucose dial ±10 mg/dL' },
  { key: 'Esc', desc: 'Close any open modal or palette' },
];

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-sheet" style={{ maxWidth: 440 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <span className="kicker">Power Controls</span>
            <h2 style={{ margin: '4px 0 0', fontSize: '1.35rem', fontWeight: 800 }}>Keyboard shortcuts.</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="nm-icon-btn sm">
            <X size={15} />
          </button>
        </div>

        <div className="rows">
          {SHORTCUTS.map((s) => (
            <div key={s.key} className="row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '11px 0', gap: 12 }}>
              <span style={{ fontSize: '0.88rem', color: 'var(--ink2)' }}>{s.desc}</span>
              <kbd className="chip neutral mono" style={{ fontSize: '0.7rem' }}>{s.key}</kbd>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

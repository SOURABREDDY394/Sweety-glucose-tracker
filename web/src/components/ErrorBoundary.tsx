import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          }}
        >
          <div className="nm-card" style={{ maxWidth: 460, textAlign: 'center' }}>
            <span className="kicker">Recovery</span>
            <h1 style={{ margin: '12px 0 8px', fontSize: '1.6rem', fontWeight: 800 }}>
              Something went sideways.
            </h1>
            <p style={{ color: 'var(--ink2)', fontSize: '0.9rem', marginBottom: 20 }}>
              {this.state.message}
            </p>
            <button
              type="button"
              className="nm-btn primary sm"
              onClick={() => window.location.assign('/')}
            >
              Return home
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import { Component } from 'react';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <main
          style={{
            minHeight: '100dvh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: 'var(--paper)',
          }}
        >
          <div
            style={{
              maxWidth: 440,
              padding: 24,
              background: 'var(--surface)',
              border: 'var(--border-strong)',
              boxShadow: 'var(--shadow-hard)',
            }}
          >
            <h1 style={{ fontFamily: 'var(--font-display)', marginTop: 0 }}>
              SOMETHING BROKE
            </h1>
            <p style={{ color: 'var(--muted)' }}>
              An unexpected UI error occurred. Reload the page to continue.
            </p>
            <button
              type="button"
              className="nb-btn nb-btn--acid"
              onClick={() => window.location.reload()}
            >
              RELOAD APP
            </button>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

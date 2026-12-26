import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="page-wrapper" style={{ maxWidth: '580px' }}>
          <div className="card" style={{ textAlign: 'center', borderColor: 'var(--accent-rose)' }}>
            <AlertTriangle size={30} color="var(--accent-rose)" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ marginBottom: '6px' }}>Something went wrong</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '16px' }}>
              {this.state.error?.message || 'An unexpected rendering error occurred.'}
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => this.setState({ hasError: false, error: null })}
            >
              <RotateCcw size={15} />
              <span>Retry View</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" style={{ maxWidth: 720, margin: '10vh auto', padding: '1.5rem', fontFamily: 'system-ui, sans-serif' }}>
        <h2>حصل خطأ في الصفحة / Something went wrong</h2>
        <p>ابعت النص ده للمطوّر / Send this text to the developer:</p>
        <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', padding: '1rem', background: '#f3e9e9', color: '#7a1f1f', borderRadius: 12 }}>
          {this.state.error.message}
        </pre>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: '.6rem 1.2rem', fontSize: '1rem' }}>
          إعادة التحميل / Reload
        </button>
      </div>
    );
  }
}
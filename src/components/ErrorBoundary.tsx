import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('NEXORA ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    let displayMsg = this.state.message;
    try {
      const parsed = JSON.parse(this.state.message);
      if (parsed?.error) displayMsg = `${parsed.error} (${parsed.operationType || 'op'} on ${parsed.path || 'database'})`;
    } catch {
      // plain string
    }

    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-[#0B0D14] p-6">
        <div className="max-w-md w-full rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-8 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-orange-500/10 text-orange-500 flex items-center justify-center mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold text-zinc-900 dark:text-white mb-2">
            Something interrupted NEXORA
          </h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400 mb-6 break-words">
            {displayMsg}
          </p>
          <button
            onClick={() => this.setState({ hasError: false, message: '' })}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl nexora-gradient text-white text-sm font-semibold hover:opacity-95 transition-opacity"
          >
            <RotateCcw className="w-4 h-4" />
            Try Again
          </button>
        </div>
      </div>
    );
  }
}

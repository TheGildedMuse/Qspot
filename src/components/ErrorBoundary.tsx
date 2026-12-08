import React from 'react';
import {AlertTriangle, RotateCcw} from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  {children: React.ReactNode},
  ErrorBoundaryState
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {hasError: true, message: error.message || 'An unexpected error occurred.'};
  }

  componentDidCatch(error: Error) {
    console.error('Qspot ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage = 'Something went wrong while loading Qspot.';
      try {
        const parsed = JSON.parse(this.state.message) as {error?: string; operationType?: string};
        if (parsed.error) {
          friendlyMessage = `Database request (${parsed.operationType || 'read'}) could not be completed: ${parsed.error}`;
        }
      } catch {
        if (this.state.message) {
          friendlyMessage = this.state.message;
        }
      }

      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3 text-amber-700">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Unable to load this view
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">{friendlyMessage}</p>
            <button
              type="button"
              onClick={() => {
                this.setState({hasError: false, message: ''});
                window.location.href = '/';
              }}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Return to Qspot</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

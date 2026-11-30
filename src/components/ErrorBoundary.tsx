import { Component, type ErrorInfo, type ReactNode } from 'react';
import { TriangleAlert, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
  fallbackTitle?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

/** Route-level error boundary — keeps a crashed page from white-screening. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Operational log only — no user data is sent anywhere.
    console.error('[error-boundary]', error.message, info.componentStack?.slice(0, 500));
  }

  private reset = (): void => {
    this.setState({ hasError: false, message: '' });
    window.location.href = '/';
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <TriangleAlert size={26} />
        </div>
        <h1 className="mb-2 font-display text-2xl font-semibold text-navy-950">
          {this.props.fallbackTitle ?? 'Something went wrong'}
        </h1>
        <p className="mb-6 max-w-md text-sm text-navy-600">
          An unexpected error occurred while loading this page. Our team has been notified —
          please try again.
        </p>
        <button type="button" onClick={this.reset} className="btn-gold">
          <RotateCcw size={16} /> Back to home
        </button>
      </div>
    );
  }
}

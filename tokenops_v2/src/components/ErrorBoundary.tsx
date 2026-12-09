import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import {
  ObservabilityProviderName,
  useGlobalTelemetry,
} from './GlobalTelemetryProvider';

interface ErrorBoundaryInnerProps {
  children: React.ReactNode;
  providerName: ObservabilityProviderName;
  onReportException: (error: Error, componentStack?: string) => string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
  traceId: string | null;
}

class ErrorBoundaryInner extends React.Component<
  ErrorBoundaryInnerProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryInnerProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
      traceId: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const traceId = this.props.onReportException(
      error,
      info.componentStack ?? undefined
    );
    this.setState({ traceId });
  }

  handleRecover = () => {
    this.setState({ hasError: false, errorMessage: '', traceId: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6 text-slate-900">
          <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <h1 className="text-base font-semibold text-slate-900">
                  Workspace Runtime Exception Caught
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  The TokenOps Atlas Error Boundary isolated a component exception and reported the diagnostic payload to{' '}
                  <span className="font-medium text-slate-900">
                    {this.props.providerName}
                  </span>
                  .
                </p>
              </div>
            </div>

            <div className="rounded-md bg-slate-50 p-3.5 font-mono text-xs text-slate-800 space-y-1.5">
              <div>Error: {this.state.errorMessage}</div>
              {this.state.traceId && (
                <div className="text-slate-500">
                  Telemetry Trace ID: {this.state.traceId}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={this.handleRecover}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Recover Workspace
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export const ErrorBoundary: React.FC<{
  children: React.ReactNode;
  onReset?: () => void;
}> = ({ children, onReset }) => {
  const { provider, reportException } = useGlobalTelemetry();

  return (
    <ErrorBoundaryInner
      providerName={provider}
      onReportException={reportException}
      onReset={onReset}
    >
      {children}
    </ErrorBoundaryInner>
  );
};

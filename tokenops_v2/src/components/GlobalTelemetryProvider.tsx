import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type ObservabilityProviderName =
  | 'OpenTelemetry OTLP'
  | 'Datadog RUM'
  | 'Sentry'
  | 'New Relic';

export interface TelemetryEventRecord {
  id: string;
  timestamp: string;
  provider: ObservabilityProviderName;
  category: 'exception' | 'bottleneck' | 'navigation';
  severity: 'error' | 'warning' | 'info';
  message: string;
  durationMs?: number;
  metadata?: string;
}

interface GlobalTelemetryContextValue {
  provider: ObservabilityProviderName;
  setProvider: (p: ObservabilityProviderName) => void;
  endpointUrl: string;
  setEndpointUrl: (url: string) => void;
  events: TelemetryEventRecord[];
  exceptionCount: number;
  bottleneckCount: number;
  reportException: (error: Error, componentStack?: string) => string;
  reportBottleneck: (label: string, durationMs: number, detail?: string) => void;
  trackNavigation: (section: string, durationMs: number) => void;
  clearEvents: () => void;
}

const DEFAULT_ENDPOINTS: Record<ObservabilityProviderName, string> = {
  'OpenTelemetry OTLP': 'https://otlp.tokenops.internal/v1/traces',
  'Datadog RUM': 'https://browser-intake-datadoghq.com/api/v2/rum',
  Sentry: 'https://o4501.ingest.sentry.io/api/450192/envelope/',
  'New Relic': 'https://bam.nr-data.net/events/1/tokenops-atlas',
};

const GlobalTelemetryContext = createContext<GlobalTelemetryContextValue | null>(
  null
);

function formatUtcNow(): string {
  const d = new Date();
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(
    d.getUTCMinutes()
  ).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} UTC`;
}

export const GlobalTelemetryProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [provider, setProviderState] = useState<ObservabilityProviderName>(
    'OpenTelemetry OTLP'
  );
  const [endpointUrl, setEndpointUrl] = useState<string>(
    DEFAULT_ENDPOINTS['OpenTelemetry OTLP']
  );
  const [events, setEvents] = useState<TelemetryEventRecord[]>([
    {
      id: 'tel-init-1',
      timestamp: formatUtcNow(),
      provider: 'OpenTelemetry OTLP',
      category: 'navigation',
      severity: 'info',
      message: 'Telemetry wrapper mounted · PerformanceObserver & window error hooks active',
      durationMs: 14,
      metadata: 'initial_boot',
    },
  ]);

  const setProvider = useCallback((next: ObservabilityProviderName) => {
    setProviderState(next);
    setEndpointUrl(DEFAULT_ENDPOINTS[next]);
  }, []);

  const pushEvent = useCallback(
    (event: Omit<TelemetryEventRecord, 'id' | 'timestamp' | 'provider'>) => {
      const traceId = `tel-${Math.random().toString(36).slice(2, 8)}`;
      const record: TelemetryEventRecord = {
        ...event,
        id: traceId,
        timestamp: formatUtcNow(),
        provider,
      };
      setEvents((prev) => [record, ...prev.slice(0, 39)]);
      return traceId;
    },
    [provider]
  );

  const reportException = useCallback(
    (error: Error, componentStack?: string) => {
      const traceId = pushEvent({
        category: 'exception',
        severity: 'error',
        message: error.message || 'Unhandled runtime exception',
        metadata: componentStack
          ? componentStack.trim().split('\n')[0]?.slice(0, 120)
          : error.name,
      });
      return traceId;
    },
    [pushEvent]
  );

  const reportBottleneck = useCallback(
    (label: string, durationMs: number, detail?: string) => {
      pushEvent({
        category: 'bottleneck',
        severity: durationMs >= 150 ? 'warning' : 'info',
        message: label,
        durationMs: Math.round(durationMs),
        metadata: detail ?? 'main_thread_longtask',
      });
    },
    [pushEvent]
  );

  const trackNavigation = useCallback(
    (section: string, durationMs: number) => {
      pushEvent({
        category: durationMs > 50 ? 'bottleneck' : 'navigation',
        severity: durationMs > 50 ? 'warning' : 'info',
        message:
          durationMs > 50
            ? `Slow view transition to /${section}`
            : `Rendered workspace view /${section}`,
        durationMs: Math.max(1, Math.round(durationMs)),
        metadata: `route:${section}`,
      });
    },
    [pushEvent]
  );

  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  // Attach global browser exception & PerformanceObserver longtask listeners
  useEffect(() => {
    const handleWindowError = (evt: ErrorEvent) => {
      const err = evt.error instanceof Error ? evt.error : new Error(evt.message);
      reportException(err, evt.filename ? `${evt.filename}:${evt.lineno}` : undefined);
    };

    const handleRejection = (evt: PromiseRejectionEvent) => {
      const err =
        evt.reason instanceof Error
          ? evt.reason
          : new Error(String(evt.reason ?? 'Unhandled Promise Rejection'));
      reportException(err, 'unhandledrejection');
    };

    window.addEventListener('error', handleWindowError);
    window.addEventListener('unhandledrejection', handleRejection);

    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver !== 'undefined') {
      try {
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.duration >= 75) {
              reportBottleneck(
                `Main-thread bottleneck detected (${entry.entryType})`,
                entry.duration,
                entry.name
              );
            }
          }
        });
        observer.observe({ entryTypes: ['longtask'] });
      } catch {
        // Browser does not support longtask observer; degrade silently
      }
    }

    return () => {
      window.removeEventListener('error', handleWindowError);
      window.removeEventListener('unhandledrejection', handleRejection);
      observer?.disconnect();
    };
  }, [reportException, reportBottleneck]);

  const exceptionCount = useMemo(
    () => events.filter((e) => e.category === 'exception').length,
    [events]
  );

  const bottleneckCount = useMemo(
    () => events.filter((e) => e.category === 'bottleneck').length,
    [events]
  );

  const value = useMemo<GlobalTelemetryContextValue>(
    () => ({
      provider,
      setProvider,
      endpointUrl,
      setEndpointUrl,
      events,
      exceptionCount,
      bottleneckCount,
      reportException,
      reportBottleneck,
      trackNavigation,
      clearEvents,
    }),
    [
      provider,
      setProvider,
      endpointUrl,
      events,
      exceptionCount,
      bottleneckCount,
      reportException,
      reportBottleneck,
      trackNavigation,
      clearEvents,
    ]
  );

  return (
    <GlobalTelemetryContext.Provider value={value}>
      {children}
    </GlobalTelemetryContext.Provider>
  );
};

export function useGlobalTelemetry(): GlobalTelemetryContextValue {
  const ctx = useContext(GlobalTelemetryContext);
  if (!ctx) {
    throw new Error('useGlobalTelemetry must be used within GlobalTelemetryProvider');
  }
  return ctx;
}

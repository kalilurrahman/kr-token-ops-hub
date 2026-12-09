import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

export type PiiCategory =
  | 'SSN / Gov ID'
  | 'PCI / Card PAN'
  | 'HIPAA PHI'
  | 'API Secret'
  | 'Contact PII';

export type ShieldMode = 'Mask & Pass' | 'Hard Block';

export interface PiiExposureEvent {
  id: string;
  timestamp: string;
  streamSource: string;
  modelTarget: string;
  categories: PiiCategory[];
  tokensMasked: number;
  action: 'Masked & Forwarded' | 'Blocked (403 Policy)' | 'Passed (Shield Off)';
  rawExcerpt: string;
  sanitizedExcerpt: string;
}

export interface ShieldInterceptionResult {
  sanitizedText: string;
  detectedCategories: PiiCategory[];
  tokensMasked: number;
  blocked: boolean;
}

interface GlobalPiiShieldContextValue {
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  mode: ShieldMode;
  setMode: (m: ShieldMode) => void;
  liveStreamMonitor: boolean;
  setLiveStreamMonitor: (v: boolean) => void;
  detectors: Record<PiiCategory, boolean>;
  toggleDetector: (cat: PiiCategory) => void;
  events: PiiExposureEvent[];
  totalTokensMasked: number;
  totalStreamsScanned: number;
  interceptAndMask: (
    rawText: string,
    streamSource: string,
    modelTarget?: string,
    recordEvent?: boolean
  ) => ShieldInterceptionResult;
  clearEvents: () => void;
}

const GlobalPiiShieldContext = createContext<GlobalPiiShieldContextValue | null>(
  null
);

function formatUtcTime(): string {
  const d = new Date();
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(
    d.getUTCMinutes()
  ).padStart(2, '0')}:${String(d.getUTCSeconds()).padStart(2, '0')} UTC`;
}

const STREAM_SAMPLES: {
  source: string;
  model: string;
  payload: string;
}[] = [
  {
    source: 'Helpdesk Draft Copilot',
    model: 'Claude 3.5 Haiku',
    payload:
      'Customer Jane Miller (jane.miller@acme-health.org, SSN 412-88-9041) requested claim copy for MRN-884210.',
  },
  {
    source: 'Billing Dispute Agent',
    model: 'Claude 3.7 Sonnet',
    payload:
      'Duplicate charge reported on card 4532-8910-4421-9002; webhook key sk-proj-99a8f12bc77e0192 leaked in trace.',
  },
  {
    source: 'Inbound Ticket Triage',
    model: 'Gemini 2.5 Flash',
    payload:
      'Call back +1-415-890-3321 regarding patient DOB 1984-07-19 ICD-10 E11.9 billing authorization.',
  },
  {
    source: 'Clause & Entity Extraction',
    model: 'GPT-4o Mini',
    payload:
      'Signatory contact legal.ops@northstar.io attached W-9 TIN 582-19-4410 for vendor onboarding.',
  },
];

export const GlobalPiiShieldProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [enabled, setEnabled] = useState(true);
  const [mode, setMode] = useState<ShieldMode>('Mask & Pass');
  const [liveStreamMonitor, setLiveStreamMonitor] = useState(true);
  const [detectors, setDetectors] = useState<Record<PiiCategory, boolean>>({
    'SSN / Gov ID': true,
    'PCI / Card PAN': true,
    'HIPAA PHI': true,
    'API Secret': true,
    'Contact PII': true,
  });

  const [totalStreamsScanned, setTotalStreamsScanned] = useState(14_820);
  const [events, setEvents] = useState<PiiExposureEvent[]>([
    {
      id: 'pii-9042',
      timestamp: formatUtcTime(),
      streamSource: 'Helpdesk Draft Copilot',
      modelTarget: 'Claude 3.5 Haiku',
      categories: ['HIPAA PHI', 'SSN / Gov ID', 'Contact PII'],
      tokensMasked: 9,
      action: 'Masked & Forwarded',
      rawExcerpt:
        'Patient record MRN-749102 (SSN 391-44-8210, elena.ross@clinic.org) requests prior auth.',
      sanitizedExcerpt:
        'Patient record [REDACTED_PHI] (SSN [REDACTED_SSN], [REDACTED_EMAIL]) requests prior auth.',
    },
    {
      id: 'pii-9041',
      timestamp: formatUtcTime(),
      streamSource: 'Billing Dispute Agent',
      modelTarget: 'Claude 3.7 Sonnet',
      categories: ['PCI / Card PAN', 'API Secret'],
      tokensMasked: 7,
      action: 'Masked & Forwarded',
      rawExcerpt:
        'Retry refund on card 4242-4242-4242-4242 using key sk-live-9012fa8c44be19.',
      sanitizedExcerpt:
        'Retry refund on card [REDACTED_PAN] using key [REDACTED_SECRET].',
    },
    {
      id: 'pii-9040',
      timestamp: formatUtcTime(),
      streamSource: 'Inbound Ticket Triage',
      modelTarget: 'Gemini 2.5 Flash',
      categories: ['Contact PII'],
      tokensMasked: 4,
      action: 'Masked & Forwarded',
      rawExcerpt:
        'Reach me at +1-650-555-0194 or cfo@brightleaf.com about invoice #8812.',
      sanitizedExcerpt:
        'Reach me at [REDACTED_PHONE] or [REDACTED_EMAIL] about invoice #8812.',
    },
  ]);

  const toggleDetector = useCallback((cat: PiiCategory) => {
    setDetectors((prev) => ({ ...prev, [cat]: !prev[cat] }));
  }, []);

  const interceptAndMask = useCallback(
    (
      rawText: string,
      streamSource: string,
      modelTarget = 'Gateway Stream',
      recordEvent = true
    ): ShieldInterceptionResult => {
      if (!enabled) {
        return {
          sanitizedText: rawText,
          detectedCategories: [],
          tokensMasked: 0,
          blocked: false,
        };
      }

      let sanitized = rawText;
      const found = new Set<PiiCategory>();
      let maskedTokens = 0;

      const applyPattern = (
        cat: PiiCategory,
        regex: RegExp,
        replacement: string,
        tokensPerMatch: number
      ) => {
        if (!detectors[cat]) return;
        const matches = sanitized.match(regex);
        if (matches && matches.length > 0) {
          found.add(cat);
          maskedTokens += matches.length * tokensPerMatch;
          sanitized = sanitized.replace(regex, replacement);
        }
      };

      applyPattern('API Secret', /\b(?:sk-[A-Za-z0-9_-]{10,}|ghp_[A-Za-z0-9]{12,})\b/g, '[REDACTED_SECRET]', 4);
      applyPattern('SSN / Gov ID', /\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]', 3);
      applyPattern('PCI / Card PAN', /\b(?:\d{4}[- ]?){3}\d{4}\b/g, '[REDACTED_PAN]', 4);
      applyPattern(
        'HIPAA PHI',
        /\b(?:MRN-\d{4,10}|ICD-10\s+[A-Z]\d{2}(?:\.\d+)?|DOB\s+\d{4}-\d{2}-\d{2})\b/gi,
        '[REDACTED_PHI]',
        3
      );
      applyPattern(
        'Contact PII',
        /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
        '[REDACTED_EMAIL]',
        3
      );
      applyPattern(
        'Contact PII',
        /(?:\+\d{1,2}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}\b/g,
        '[REDACTED_PHONE]',
        3
      );

      const detectedCategories = Array.from(found);
      const blocked = mode === 'Hard Block' && detectedCategories.length > 0;

      if (recordEvent && detectedCategories.length > 0) {
        setTotalStreamsScanned((c) => c + 1);
        const newEvent: PiiExposureEvent = {
          id: `pii-${Math.floor(Math.random() * 8999 + 1000)}`,
          timestamp: formatUtcTime(),
          streamSource,
          modelTarget,
          categories: detectedCategories,
          tokensMasked: maskedTokens,
          action: blocked ? 'Blocked (403 Policy)' : 'Masked & Forwarded',
          rawExcerpt: rawText.slice(0, 150),
          sanitizedExcerpt: blocked
            ? '[STREAM TERMINATED BY HARD-BLOCK SHIELD POLICY]'
            : sanitized.slice(0, 150),
        };
        setEvents((prev) => [newEvent, ...prev.slice(0, 29)]);
      }

      return {
        sanitizedText: blocked
          ? '[STREAM TERMINATED BY HARD-BLOCK SHIELD POLICY]'
          : sanitized,
        detectedCategories,
        tokensMasked: maskedTokens,
        blocked,
      };
    },
    [enabled, mode, detectors]
  );

  // Real-time stream interception loop
  useEffect(() => {
    if (!enabled || !liveStreamMonitor) return;
    const timer = window.setInterval(() => {
      setTotalStreamsScanned((c) => c + Math.floor(Math.random() * 14 + 6));
      const sample =
        STREAM_SAMPLES[Math.floor(Math.random() * STREAM_SAMPLES.length)];
      interceptAndMask(sample.payload, sample.source, sample.model, true);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [enabled, liveStreamMonitor, interceptAndMask]);

  const clearEvents = useCallback(() => setEvents([]), []);

  const totalTokensMasked = useMemo(
    () => events.reduce((sum, e) => sum + e.tokensMasked, 0) + 1_420,
    [events]
  );

  const value = useMemo<GlobalPiiShieldContextValue>(
    () => ({
      enabled,
      setEnabled,
      mode,
      setMode,
      liveStreamMonitor,
      setLiveStreamMonitor,
      detectors,
      toggleDetector,
      events,
      totalTokensMasked,
      totalStreamsScanned,
      interceptAndMask,
      clearEvents,
    }),
    [
      enabled,
      mode,
      liveStreamMonitor,
      detectors,
      toggleDetector,
      events,
      totalTokensMasked,
      totalStreamsScanned,
      interceptAndMask,
      clearEvents,
    ]
  );

  return (
    <GlobalPiiShieldContext.Provider value={value}>
      {children}
    </GlobalPiiShieldContext.Provider>
  );
};

export function useGlobalPiiShield(): GlobalPiiShieldContextValue {
  const ctx = useContext(GlobalPiiShieldContext);
  if (!ctx) {
    throw new Error('useGlobalPiiShield must be used inside GlobalPiiShieldProvider');
  }
  return ctx;
}

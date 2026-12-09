import React, { useMemo, useState } from 'react';
import {
  Download,
  Pause,
  Play,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  PiiCategory,
  useGlobalPiiShield,
} from './GlobalPiiShieldProvider';

interface GlobalPiiShieldDashboardProps {
  companyName: string;
}

const ALL_CATEGORIES: PiiCategory[] = [
  'SSN / Gov ID',
  'PCI / Card PAN',
  'HIPAA PHI',
  'API Secret',
  'Contact PII',
];

const SANDBOX_PRESETS = [
  {
    label: 'HIPAA Patient Claim',
    text: 'Patient Sarah Jenkins (DOB 1979-11-04, MRN-992140, SSN 412-88-9041) submitted ICD-10 E11.9 pre-authorization from sarah.jenkins@healthmail.org.',
  },
  {
    label: 'PCI Payment & Secret Leak',
    text: 'Stripe charge failed on Visa 4532-8910-4421-9002; engineer pasted debug key sk-proj-99a8f12bc77e0192 and callback +1-415-890-3321.',
  },
];

export const GlobalPiiShieldDashboard: React.FC<GlobalPiiShieldDashboardProps> = ({
  companyName,
}) => {
  const {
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
  } = useGlobalPiiShield();

  const [categoryFilter, setCategoryFilter] = useState<'All' | PiiCategory>('All');
  const [sandboxInput, setSandboxInput] = useState(SANDBOX_PRESETS[0].text);
  const [lastSandboxResult, setLastSandboxResult] = useState<{
    sanitizedText: string;
    detectedCategories: PiiCategory[];
    tokensMasked: number;
    blocked: boolean;
  } | null>(null);

  // Real-time preview without mutating log until user clicks Intercept & Log
  const livePreview = useMemo(
    () => interceptAndMask(sandboxInput, 'Interactive Sandbox', 'Preview', false),
    [sandboxInput, interceptAndMask]
  );

  const filteredEvents = useMemo(() => {
    if (categoryFilter === 'All') return events;
    return events.filter((e) => e.categories.includes(categoryFilter));
  }, [events, categoryFilter]);

  const blockedCount = useMemo(
    () => events.filter((e) => e.action === 'Blocked (403 Policy)').length,
    [events]
  );

  const handleDispatchSandbox = () => {
    const res = interceptAndMask(
      sandboxInput,
      'Live Shield Sandbox',
      'Global Root Interceptor',
      true
    );
    setLastSandboxResult(res);
  };

  const handleExportAuditCsv = () => {
    const headers = [
      'Event ID',
      'Timestamp',
      'Stream Source',
      'Target Model',
      'Detected Categories',
      'Tokens Masked',
      'Action',
      'Sanitized Excerpt',
    ];
    const rows = filteredEvents.map((ev) => [
      ev.id,
      `"${ev.timestamp}"`,
      `"${ev.streamSource}"`,
      `"${ev.modelTarget}"`,
      `"${ev.categories.join('; ')}"`,
      ev.tokensMasked,
      `"${ev.action}"`,
      `"${ev.sanitizedExcerpt.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tokenops-pii-shield-audit.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Global Root-Level Stream Redaction &amp; Privacy Firewall
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Global PII/PHI Shield
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Mounted at the application root to intercept, mask, or hard-block sensitive SSN, PCI PAN, HIPAA PHI, and API secret tokens across real-time model streams and fine-tuning exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLiveStreamMonitor(!liveStreamMonitor)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {liveStreamMonitor ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause Stream Scan
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Resume Stream Scan
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setEnabled(!enabled)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
              enabled
                ? 'bg-teal-700 text-white hover:bg-teal-800'
                : 'bg-red-700 text-white hover:bg-red-800'
            }`}
          >
            {enabled ? (
              <>
                <ShieldCheck className="h-3.5 w-3.5" />
                Global Shield: Active
              </>
            ) : (
              <>
                <ShieldAlert className="h-3.5 w-3.5" />
                Global Shield: Bypassed
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Root Enforcement Mode</p>
          <p
            className={`mt-2 text-xl font-semibold ${
              !enabled
                ? 'text-red-700'
                : mode === 'Hard Block'
                ? 'text-amber-700'
                : 'text-teal-700'
            }`}
          >
            {enabled ? mode : 'Bypassed'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {Object.values(detectors).filter(Boolean).length} of {ALL_CATEGORIES.length} entity detectors active
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Sensitive Tokens Masked</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalTokensMasked.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {events.length} logged exposure events <span aria-hidden="true">·</span> {blockedCount} hard-blocked
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Real-Time Streams Inspected</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {totalStreamsScanned.toLocaleString()}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            &lt;3ms edge regex + entity pass
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Upstream Egress Leak Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {enabled ? '0.00%' : 'Exposed'}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            HIPAA · PCI-DSS · SOC2 Type II guard
          </p>
        </div>
      </div>

      {/* Policy Controls + Real-Time Stream Interception Sandbox */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Detector Policy Controls */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Global Interception Policy
            </h2>
            <p className="text-xs text-slate-500">
              Applies immediately across streaming inference and fine-tuning dataset exports
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">Action on Detection</p>
            <div className="inline-flex w-full rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(['Mask & Pass', 'Hard Block'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === m
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-100 pt-4">
            <p className="text-xs font-medium text-slate-600">Active Token Recognizers</p>
            <div className="divide-y divide-slate-100">
              {ALL_CATEGORIES.map((cat) => (
                <div
                  key={cat}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <span className="font-medium text-slate-800">{cat}</span>
                  <button
                    type="button"
                    onClick={() => toggleDetector(cat)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                      detectors[cat]
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {detectors[cat] ? 'Enforced' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Stream Masking Sandbox */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Real-Time Stream Interception Sandbox
              </h2>
              <p className="text-xs text-slate-500">
                Type or paste sensitive prompt text to inspect live token redaction
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {SANDBOX_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setSandboxInput(preset.text)}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="pii-sandbox-input" className="block text-xs font-medium text-slate-700">
              Raw Outbound Stream Payload
            </label>
            <textarea
              id="pii-sandbox-input"
              rows={3}
              value={sandboxInput}
              onChange={(e) => setSandboxInput(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700">
                Shield Output Sent to Frontier Model
              </span>
              <span className="font-mono text-teal-700 tabular-nums">
                {livePreview.tokensMasked} sensitive tokens intercepted
                {livePreview.detectedCategories.length > 0
                  ? ` · ${livePreview.detectedCategories.join(', ')}`
                  : ' · Clean payload'}
              </span>
            </div>
            <div
              className={`rounded-md p-3 font-mono text-xs leading-relaxed ${
                livePreview.blocked
                  ? 'bg-red-50 text-red-800 border border-red-200'
                  : 'bg-slate-900 text-slate-100'
              }`}
            >
              {livePreview.sanitizedText}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-500">
              {lastSandboxResult
                ? `Logged interception event (${lastSandboxResult.tokensMasked} tokens masked).`
                : 'Click below to record this interception in the exposure audit ledger.'}
            </span>
            <button
              type="button"
              onClick={handleDispatchSandbox}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Intercept &amp; Log Event
            </button>
          </div>
        </div>
      </div>

      {/* Blocked & Masked Exposure Events Ledger */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Blocked &amp; Masked Exposure Events
            </h2>
            <p className="text-xs text-slate-500">
              Live audit feed of every sensitive token intercepted by the root PII/PHI Shield
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
              {(['All', ...ALL_CATEGORIES] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                    categoryFilter === cat
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportAuditCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </button>

            {events.length > 0 && (
              <button
                type="button"
                onClick={clearEvents}
                className="rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Event ID</th>
                <th className="px-3 py-2.5 font-medium">Time</th>
                <th className="px-3 py-2.5 font-medium">Stream / Model</th>
                <th className="px-3 py-2.5 font-medium">Entities Detected</th>
                <th className="px-3 py-2.5 font-medium">Sanitized Output Preview</th>
                <th className="px-3 py-2.5 text-right font-medium">Tokens</th>
                <th className="px-5 py-2.5 text-right font-medium">Enforcement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-500">
                    No exposure events match this filter. Test a payload in the sandbox above to verify redaction.
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev) => (
                  <tr key={ev.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono font-medium text-slate-900">
                      {ev.id}
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {ev.timestamp}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900">{ev.streamSource}</div>
                      <div className="text-slate-500">{ev.modelTarget}</div>
                    </td>
                    <td className="px-3 py-3 text-slate-700">
                      {ev.categories.join(' · ')}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-600 max-w-xs truncate">
                      {ev.sanitizedExcerpt}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {ev.tokensMasked}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <span
                        className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                          ev.action.includes('Blocked')
                            ? 'text-red-700'
                            : 'text-teal-700'
                        }`}
                      >
                        <Shield className="h-3 w-3" />
                        {ev.action}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

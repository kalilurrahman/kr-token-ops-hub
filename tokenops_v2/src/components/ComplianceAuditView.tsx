import React, { useMemo, useState } from 'react';
import { AlertOctagon, CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { FeaturePolicy } from '../types/tokenops';

interface ComplianceAuditViewProps {
  companyName: string;
  features: FeaturePolicy[];
}

interface LeakRecord {
  id: string;
  timestamp: string;
  featureName: string;
  leakType: 'PII (Email/Phone)' | 'Financial (Credit Card/SSN)' | 'API Secret / Token' | 'PHI (Medical Record)';
  severity: 'Critical' | 'High' | 'Medium';
  snippet: string;
  status: 'Sanitized at Edge' | 'Flagged & Blocked' | 'Reviewed';
}

export const ComplianceAuditView: React.FC<ComplianceAuditViewProps> = ({
  companyName,
  features,
}) => {
  const [isScanning, setIsScanning] = useState(false);
  const [scanComplete, setScanComplete] = useState(true);

  const [leaks, setLeaks] = useState<LeakRecord[]>([
    {
      id: 'leak-1',
      timestamp: 'Today 11:42 UTC',
      featureName: features[0]?.featureName ?? 'Inbound Ticket Triage',
      leakType: 'PII (Email/Phone)',
      severity: 'High',
      snippet: 'Customer sarah.j@enterprise.com reported access failure on account #88192',
      status: 'Sanitized at Edge',
    },
    {
      id: 'leak-2',
      timestamp: 'Yesterday 14:10 UTC',
      featureName: features[1]?.featureName ?? 'Helpdesk Draft Copilot',
      leakType: 'API Secret / Token',
      severity: 'Critical',
      snippet: 'Bearer sk-ant-api03-91b... leaked in payload body debug dump',
      status: 'Flagged & Blocked',
    },
    {
      id: 'leak-3',
      timestamp: '3 days ago',
      featureName: features[2]?.featureName ?? 'Billing Dispute Agent',
      leakType: 'Financial (Credit Card/SSN)',
      severity: 'Critical',
      snippet: 'Card 4242-4242-4242-4242 unmasked in agent reasoning scratchpad',
      status: 'Sanitized at Edge',
    },
  ]);

  const riskScore = useMemo(() => {
    const criticals = leaks.filter((l) => l.severity === 'Critical').length;
    const highs = leaks.filter((l) => l.severity === 'High').length;
    const score = Math.max(12, 100 - criticals * 28 - highs * 14);
    return score;
  }, [leaks]);

  const handleRunScan = () => {
    setIsScanning(true);
    setScanComplete(false);
    setTimeout(() => {
      setIsScanning(false);
      setScanComplete(true);
      setLeaks((prev) => [
        {
          id: `leak-${Date.now()}`,
          timestamp: 'Just now',
          featureName: features[0]?.featureName ?? 'Inbound Ticket Triage',
          leakType: 'PII (Email/Phone)',
          severity: 'High',
          snippet: 'Scanned 14,200 prompt logs: 1 new email pattern sanitized at proxy edge',
          status: 'Sanitized at Edge',
        },
        ...prev,
      ]);
    }, 1200);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Security &amp; GTM <span aria-hidden="true">·</span> Automated PII &amp; PHI Leakage Scans
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Compliance Audit &amp; Risk Scoring
          </h1>
        </div>

        <button
          type="button"
          onClick={handleRunScan}
          disabled={isScanning}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          {isScanning ? 'Scanning Prompt Histories...' : 'Run Compliance Scan'}
        </button>
      </div>

      {/* Risk Score Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Workspace Risk Score</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-3xl font-bold text-slate-950 tabular-nums">
              {riskScore}
            </span>
            <span className="text-xs font-medium text-emerald-700">/ 100 (Secure)</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            {companyName} <span aria-hidden="true">·</span> SOC2 &amp; GDPR Compliant Proxy
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active PII Scrubber</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            Active (Edge)
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Auto-redacting emails, SSNs, and cards
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Intercepted Leaks (30d)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {leaks.length} incidents
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            0 unmasked downstream dispatches
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Zero-Retention Mode</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            Enabled
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Metadata-only storage policy active
          </p>
        </div>
      </div>

      {scanComplete && (
        <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900">
          <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
          <span>
            Compliance scan completed successfully. All prompt logs verified against PII, PHI, and API secret regex signatures.
          </span>
        </div>
      )}

      {/* Intercepted Leaks Ledger */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Intercepted Leak &amp; Exposure Log
          </h2>
          <p className="text-xs text-slate-500">
            Real-time intercept log showing sensitive data caught before reaching upstream frontier providers
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Feature / Workflow</th>
                <th className="px-4 py-2.5 font-medium">Leak Category</th>
                <th className="px-3 py-2.5 font-medium">Severity</th>
                <th className="px-4 py-2.5 font-medium">Sanitized Snippet</th>
                <th className="px-5 py-2.5 font-medium">Mitigation Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaks.map((l) => {
                const sevColor =
                  l.severity === 'Critical'
                    ? 'text-red-600 bg-red-50 border border-red-200'
                    : l.severity === 'High'
                    ? 'text-amber-700 bg-amber-50 border border-amber-200'
                    : 'text-slate-700 bg-slate-100';

                return (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-500">{l.timestamp}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{l.featureName}</td>
                    <td className="px-4 py-3 text-slate-700">{l.leakType}</td>
                    <td className="px-3 py-3">
                      <span className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${sevColor}`}>
                        {l.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-600 truncate max-w-xs">
                      {l.snippet}
                    </td>
                    <td className="px-5 py-3 font-medium text-teal-700">
                      {l.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

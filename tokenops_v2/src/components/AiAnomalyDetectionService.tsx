import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Cpu,
  RefreshCw,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { NavSection } from '../types/tokenops';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface AiAnomalyDetectionServiceProps {
  companyName: string;
  onNavigate: (section: NavSection) => void;
}

interface DetectedAnomalyItem {
  id: string;
  timestamp: string;
  patternName: string;
  severity: 'High' | 'Medium' | 'Low';
  riskScore: number;
  sourceModule: string;
  summary: string;
  notifiedDestinations: string[];
  status: 'Open' | 'Mitigated' | 'False Positive';
}

const INITIAL_ANOMALIES: DetectedAnomalyItem[] = [
  {
    id: 'anom-1',
    timestamp: 'Today 04:18 UTC',
    patternName: 'Mass API Key Revocation',
    severity: 'High',
    riskScore: 94.2,
    sourceModule: 'Security Keys & Audit',
    summary: 'Detected 4 concurrent API key revocations from IP 198.51.100.42 outside normal business hours.',
    notifiedDestinations: ['#finops-prod-critical', 'PD: AI Production Escalation'],
    status: 'Open',
  },
  {
    id: 'anom-2',
    timestamp: 'Today 02:05 UTC',
    patternName: 'Rapid Configuration Changes',
    severity: 'Medium',
    riskScore: 78.6,
    sourceModule: 'Gateway & Router',
    summary: '6 routing policy modifications executed in a 45-second window by tokenops-admin-bot.',
    notifiedDestinations: ['#ai-dev-alerts'],
    status: 'Mitigated',
  },
  {
    id: 'anom-3',
    timestamp: 'Yesterday 18:40 UTC',
    patternName: 'Abnormal Traffic Burst & Prompt Bloat',
    severity: 'Medium',
    riskScore: 72.1,
    sourceModule: 'Token Waste Audit',
    summary: 'Token payload size exceeded baseline p99 expectation by +310% on Helpdesk Draft Copilot.',
    notifiedDestinations: ['#finops-prod-critical'],
    status: 'False Positive',
  },
];

export const AiAnomalyDetectionService: React.FC<AiAnomalyDetectionServiceProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [anomalies, setAnomalies] = useState<DetectedAnomalyItem[]>(INITIAL_ANOMALIES);
  const [isScanning, setIsScanning] = useState(false);
  const [sensitivitySigma, setSensitivitySigma] = useState(2.2);
  const [notice, setNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleRunAiScan = () => {
    setIsScanning(true);
    window.setTimeout(() => {
      setIsScanning(false);
      const now = new Date();
      const hh = String(now.getUTCHours()).padStart(2, '0');
      const mm = String(now.getUTCMinutes()).padStart(2, '0');
      const ts = `Today ${hh}:${mm} UTC`;

      const newAnomaly: DetectedAnomalyItem = {
        id: `anom-${Date.now()}`,
        timestamp: ts,
        patternName: 'Unauthorized Prompt Exfiltration Attempt',
        severity: 'High',
        riskScore: 91.8,
        sourceModule: 'Global PII/PHI Shield',
        summary: 'Detected recursive prompt template injection in staging environment bypassing regex filters.',
        notifiedDestinations: ['#finops-prod-critical', 'PD: AI Production Escalation'],
        status: 'Open',
      };

      setAnomalies((prev) => [newAnomaly, ...prev]);

      recordAuditEvent({
        category: 'System Alert',
        severity: 'Critical',
        actor: 'system/ai-anomaly-detector',
        sourceModule: 'AI Anomaly Detection',
        action: 'AI Security Scan Detected Behavioral Anomaly',
        resource: 'Unauthorized Prompt Exfiltration Attempt (Risk 91.8%)',
        details: `Dispatched alert via Alert Routing infrastructure to Slack and PagerDuty.`,
      });

      notify(
        `AI scan complete: 1 new behavioral anomaly detected and routed to alerting infrastructure.`
      );
    }, 950);
  };

  const handleDispatchAnomalyAlert = (item: DetectedAnomalyItem) => {
    recordAuditEvent({
      category: 'System Alert',
      severity: item.severity === 'High' ? 'Critical' : 'Warning',
      actor: 'system/ai-anomaly-detector',
      sourceModule: 'AI Anomaly Detection',
      action: 'Manually Dispatched Anomaly Alert',
      resource: `${item.patternName} (${item.riskScore}% risk)`,
      details: `Broadcasted anomaly payload to ${item.notifiedDestinations.join(
        ', '
      )}.`,
    });
    notify(
      `Dispatched anomaly notification for "${item.patternName}" to alerting destinations.`
    );
  };

  const handleUpdateStatus = (
    id: string,
    status: DetectedAnomalyItem['status']
  ) => {
    setAnomalies((prev) =>
      prev.map((a) => (a.id === id ? { ...a, status } : a))
    );
    notify(`Updated anomaly status to "${status}".`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Observability &amp; Behavioral AI Security
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            AI-Driven Anomaly Detection Service
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Continuously monitors the Global Audit Log for unusual behavioral patterns (mass API key revocations, rapid config changes, prompt exfiltration) and automatically notifies teams via Alert Routing infrastructure.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRunAiScan}
            disabled={isScanning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Bot className={`h-3.5 w-3.5 ${isScanning ? 'animate-bounce' : ''}`} />
            {isScanning ? 'Running AI Scan...' : 'Run Behavioral AI Scan'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('auditlog')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Global Audit Log
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {notice}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Anomalies</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-700 tabular-nums">
            {anomalies.filter((a) => a.status === 'Open').length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Requiring security triage</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">AI Sensitivity Level</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {sensitivitySigma.toFixed(1)}σ
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Behavioral deviation window</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Connected Alert Routes</p>
          <p className="mt-2 text-base font-semibold text-teal-700">Slack &amp; PagerDuty</p>
          <p className="mt-1.5 text-xs text-slate-500">Automatic webhook dispatch</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Audit Stream Status</p>
          <p className="mt-2 text-base font-semibold text-emerald-700">Real-Time ML Ingest</p>
          <p className="mt-1.5 text-xs text-slate-500">Sub-second inference</p>
        </div>
      </div>

      {/* Sensitivity Config Panel */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Cpu className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">
              AI Anomaly Model Sensitivity ({sensitivitySigma.toFixed(1)}σ Standard Deviation)
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Trained on 14-day token and configuration event distributions
          </span>
        </div>

        <div className="max-w-md space-y-2">
          <div className="flex justify-between text-xs">
            <label htmlFor="sigma-sens" className="font-medium text-slate-700">
              Anomaly Detection Threshold ($\sigma$)
            </label>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {sensitivitySigma.toFixed(1)}σ
            </span>
          </div>
          <input
            id="sigma-sens"
            type="range"
            min={1.2}
            max={3.5}
            step={0.1}
            value={sensitivitySigma}
            onChange={(e) => setSensitivitySigma(Number(e.target.value))}
            className="w-full accent-teal-700 cursor-pointer"
          />
        </div>
      </div>

      {/* Detected Anomalies Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Detected Behavioral Anomalies &amp; Alert Routing
          </h2>
          <p className="text-xs text-slate-500">
            Anomalous patterns flagged by ML anomaly detector and broadcasted to Alert Routing infrastructure
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Anomaly Pattern &amp; Source</th>
                <th className="px-3 py-2.5 text-right font-medium">Risk Score</th>
                <th className="px-3 py-2.5 font-medium">Summary &amp; Incident Details</th>
                <th className="px-3 py-2.5 font-medium">Notified Routes</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-5 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {anomalies.map((item) => {
                const isOpen = item.status === 'Open';
                return (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        <ShieldAlert className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        <span>{item.patternName}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {item.sourceModule} · {item.timestamp}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-bold text-red-700 tabular-nums">
                      {item.riskScore}%
                    </td>
                    <td className="px-3 py-3 text-slate-700 max-w-xs">
                      {item.summary}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                      {item.notifiedDestinations.join(', ')}
                    </td>
                    <td className="px-3 py-3 font-medium">
                      <span
                        className={
                          item.status === 'Open'
                            ? 'text-red-700'
                            : item.status === 'Mitigated'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDispatchAnomalyAlert(item)}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                        >
                          <Send className="h-3 w-3" />
                          Route Alert
                        </button>
                        {isOpen ? (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(item.id, 'Mitigated')}
                            className="rounded bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            Resolve
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(item.id, 'Open')}
                            className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            Re-open
                          </button>
                        )}
                      </div>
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

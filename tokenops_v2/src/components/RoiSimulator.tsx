import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  Send,
  Webhook,
} from 'lucide-react';
import { formatCurrency } from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface RoiSimulatorProps {
  companyName?: string;
  initialMonthlySpend?: number;
}

type SimulatorTab = 'interactive' | 'api_webhook';

interface UsageLogEntry {
  feature: string;
  model: string;
  requests: number;
  input_tokens: number;
  output_tokens: number;
  gross_spend_usd: number;
}

interface WebhookUsagePayload {
  period: string;
  workspace: string;
  finance_recipients: string[];
  target_savings_pct: number;
  usage_logs: UsageLogEntry[];
}

interface WebhookIngestLog {
  id: string;
  timestamp: string;
  httpStatus: string;
  period: string;
  recordsIngested: number;
  totalTokensM: number;
  grossSpendUsd: number;
  projectedSavingsUsd: number;
}

interface MonthlyFinanceReport {
  id: string;
  period: string;
  title: string;
  generatedAt: string;
  recipients: string[];
  grossSpendUsd: number;
  optimizedSpendUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  roiMultiple: number;
  status: 'Delivered' | 'Ready to Send';
  records: UsageLogEntry[];
}

const DEFAULT_WEBHOOK_PAYLOAD: WebhookUsagePayload = {
  period: '2026-12',
  workspace: 'Northstar Desk (Production)',
  finance_recipients: ['cfo@northstardesk.io', 'fpna-team@northstardesk.io'],
  target_savings_pct: 48,
  usage_logs: [
    {
      feature: 'Inbound Ticket Triage',
      model: 'gpt-4o',
      requests: 420000,
      input_tokens: 609000000,
      output_tokens: 67200000,
      gross_spend_usd: 2194.5,
    },
    {
      feature: 'Helpdesk Draft Copilot',
      model: 'claude-3-7-sonnet',
      requests: 185000,
      input_tokens: 666000000,
      output_tokens: 77700000,
      gross_spend_usd: 3163.5,
    },
    {
      feature: 'Account Health Digest',
      model: 'gpt-4o',
      requests: 64000,
      input_tokens: 332800000,
      output_tokens: 34560000,
      gross_spend_usd: 1177.6,
    },
    {
      feature: 'Billing Dispute Agent',
      model: 'claude-3-7-sonnet',
      requests: 38000,
      input_tokens: 243200000,
      output_tokens: 37240000,
      gross_spend_usd: 1288.2,
    },
  ],
};

const ENTERPRISE_SAMPLE_PAYLOAD: WebhookUsagePayload = {
  period: '2026-12',
  workspace: 'Enterprise Agent Fleet (Prod)',
  finance_recipients: ['vp-finance@company.com', 'controller@company.com'],
  target_savings_pct: 54,
  usage_logs: [
    {
      feature: 'Contract Clause Extraction',
      model: 'claude-3-7-sonnet',
      requests: 260000,
      input_tokens: 1092000000,
      output_tokens: 98800000,
      gross_spend_usd: 4758.0,
    },
    {
      feature: 'Autonomous Legal Redline',
      model: 'gpt-4o',
      requests: 112000,
      input_tokens: 940800000,
      output_tokens: 134400000,
      gross_spend_usd: 3696.0,
    },
    {
      feature: 'Matter Intake Classifier',
      model: 'gpt-4o',
      requests: 510000,
      input_tokens: 561000000,
      output_tokens: 45900000,
      gross_spend_usd: 1861.5,
    },
  ],
};

export const RoiSimulator: React.FC<RoiSimulatorProps> = ({
  companyName = 'Northstar Desk',
  initialMonthlySpend = 12000,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [activeTab, setActiveTab] = useState<SimulatorTab>('interactive');
  const [monthlySpend, setMonthlySpend] = useState<number>(initialMonthlySpend);
  const [avgCostPer1M, setAvgCostPer1M] = useState<number>(4.2);
  const [savingsPct, setSavingsPct] = useState<number>(45);
  const [copied, setCopied] = useState(false);
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);

  // API-First Webhook & Finance Report State
  const [payloadText, setPayloadText] = useState<string>(() =>
    JSON.stringify(DEFAULT_WEBHOOK_PAYLOAD, null, 2)
  );
  const [payloadError, setPayloadError] = useState<string | null>(null);
  const [financeRecipients, setFinanceRecipients] = useState<string>(
    'cfo@northstardesk.io, fpna-team@northstardesk.io'
  );
  const [autoMonthlySchedule, setAutoMonthlySchedule] = useState<boolean>(true);
  const [ingestLogs, setIngestLogs] = useState<WebhookIngestLog[]>([
    {
      id: 'ing-1',
      timestamp: 'Today 01:45 UTC',
      httpStatus: '202 Accepted',
      period: '2026-12',
      recordsIngested: 4,
      totalTokensM: 2067.7,
      grossSpendUsd: 7823.8,
      projectedSavingsUsd: 3755.42,
    },
  ]);

  const [financeReports, setFinanceReports] = useState<MonthlyFinanceReport[]>([
    {
      id: 'rep-2026-11',
      period: '2026-11',
      title: '2026-11 Automated Cost-Reduction Close',
      generatedAt: '2026-12-01 08:00 UTC',
      recipients: ['cfo@northstardesk.io', 'fpna-team@northstardesk.io'],
      grossSpendUsd: 11420.0,
      optimizedSpendUsd: 5938.4,
      monthlySavingsUsd: 5481.6,
      annualSavingsUsd: 65779.2,
      roiMultiple: 18.3,
      status: 'Delivered',
      records: DEFAULT_WEBHOOK_PAYLOAD.usage_logs,
    },
  ]);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const webhookUrl =
    'https://api.tokenops.kalilurrahman.com/v1/webhooks/roi-usage-ingest';

  const monthlySavings = monthlySpend * (savingsPct / 100);
  const annualSavings = monthlySavings * 12;
  const estimatedTokenVolumeM = (
    monthlySpend / Math.max(0.1, avgCostPer1M)
  ).toFixed(1);

  const monthlySubscription = 299;
  const netAnnualBenefit = annualSavings - monthlySubscription * 12;
  const roiMultiple = (annualSavings / (monthlySubscription * 12)).toFixed(1);

  const curlSnippet = useMemo(
    () => `curl -X POST ${webhookUrl} \\
  -H "Authorization: Bearer tok_whsec_roi_71b4" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(
    {
      period: '2026-12',
      workspace: companyName,
      finance_recipients: financeRecipients
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      usage_logs: [
        {
          feature: 'Inbound Ticket Triage',
          model: 'gpt-4o',
          requests: 420000,
          input_tokens: 609000000,
          output_tokens: 67200000,
          gross_spend_usd: 2194.5,
        },
      ],
    },
    null,
    2
  )}'`,
    [companyName, financeRecipients]
  );

  const notify = (msg: string) => {
    setActionNotice(msg);
    window.setTimeout(() => setActionNotice(null), 3200);
  };

  const handleCopySummary = () => {
    const summary = `TokenOps Atlas ROI Projection (${companyName}):
• Monthly AI Spend: ${formatCurrency(monthlySpend)}/mo
• Estimated Volume: ${estimatedTokenVolumeM}M tokens/mo
• Savings Rate: ${savingsPct}%
• Monthly Savings: ${formatCurrency(monthlySavings)}/mo
• Annual Savings: ${formatCurrency(annualSavings)}/yr
• Net Annual Benefit (${roiMultiple}x ROI): ${formatCurrency(netAnnualBenefit)}/yr`;

    navigator.clipboard?.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleCopyCurl = () => {
    navigator.clipboard?.writeText(curlSnippet);
    setCopiedEndpoint(true);
    setTimeout(() => setCopiedEndpoint(false), 1800);
  };

  const handleExecuteWebhookIngest = () => {
    try {
      const parsed = JSON.parse(payloadText) as Partial<WebhookUsagePayload>;
      if (!Array.isArray(parsed.usage_logs) || parsed.usage_logs.length === 0) {
        setPayloadError(
          'Payload must include a non-empty "usage_logs" array of production feature usage objects.'
        );
        return;
      }

      const validLogs: UsageLogEntry[] = parsed.usage_logs.map((entry, idx) => {
        if (
          typeof entry.gross_spend_usd !== 'number' ||
          typeof entry.input_tokens !== 'number' ||
          typeof entry.output_tokens !== 'number'
        ) {
          throw new Error(
            `usage_logs[${idx}] requires numeric gross_spend_usd, input_tokens, and output_tokens.`
          );
        }
        return {
          feature: String(entry.feature || `Feature ${idx + 1}`),
          model: String(entry.model || 'gpt-4o'),
          requests: Number(entry.requests || 0),
          input_tokens: entry.input_tokens,
          output_tokens: entry.output_tokens,
          gross_spend_usd: entry.gross_spend_usd,
        };
      });

      setPayloadError(null);

      const grossSpend = validLogs.reduce((s, r) => s + r.gross_spend_usd, 0);
      const totalTokens = validLogs.reduce(
        (s, r) => s + r.input_tokens + r.output_tokens,
        0
      );
      const totalTokensM = totalTokens / 1_000_000;
      const computedCostPer1M =
        totalTokensM > 0 ? grossSpend / totalTokensM : 4.2;
      const targetSavingsPct = Math.min(
        70,
        Math.max(20, Number(parsed.target_savings_pct || savingsPct))
      );

      const monthlySav = grossSpend * (targetSavingsPct / 100);
      const optimizedSpend = grossSpend - monthlySav;
      const annualSav = monthlySav * 12;
      const computedRoi = Number(
        (annualSav / (monthlySubscription * 12)).toFixed(1)
      );

      // Sync simulator model state from ingested production logs
      setMonthlySpend(Math.round(grossSpend));
      setAvgCostPer1M(Number(computedCostPer1M.toFixed(2)));
      setSavingsPct(targetSavingsPct);

      const now = new Date();
      const hh = String(now.getUTCHours()).padStart(2, '0');
      const mm = String(now.getUTCMinutes()).padStart(2, '0');
      const ts = `Today ${hh}:${mm} UTC`;
      const period = parsed.period || '2026-12';
      const recipients = (
        parsed.finance_recipients ??
        financeRecipients
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      );

      setIngestLogs((prev) => [
        {
          id: `ing-${Date.now()}`,
          timestamp: ts,
          httpStatus: '202 Accepted',
          period,
          recordsIngested: validLogs.length,
          totalTokensM: Number(totalTokensM.toFixed(1)),
          grossSpendUsd: Number(grossSpend.toFixed(2)),
          projectedSavingsUsd: Number(monthlySav.toFixed(2)),
        },
        ...prev,
      ]);

      const newReport: MonthlyFinanceReport = {
        id: `rep-${Date.now()}`,
        period,
        title: `${period} Automated Cost-Reduction Report`,
        generatedAt: ts,
        recipients,
        grossSpendUsd: Number(grossSpend.toFixed(2)),
        optimizedSpendUsd: Number(optimizedSpend.toFixed(2)),
        monthlySavingsUsd: Number(monthlySav.toFixed(2)),
        annualSavingsUsd: Number(annualSav.toFixed(2)),
        roiMultiple: computedRoi,
        status: autoMonthlySchedule ? 'Delivered' : 'Ready to Send',
        records: validLogs,
      };

      setFinanceReports((prev) => [newReport, ...prev]);

      recordAuditEvent({
        category: 'API Key Usage',
        severity: 'Info',
        sourceModule: 'ROI Simulator API',
        action: 'Ingested Production Usage Webhook & Generated Finance Report',
        resource: `${period} (${validLogs.length} features · ${formatCurrency(
          grossSpend
        )})`,
        details: `Automated monthly cost-reduction report generated for ${recipients.join(
          ', '
        )} (${computedRoi}x ROI).`,
      });

      notify(
        `202 Accepted: Ingested ${validLogs.length} production usage logs and generated ${period} finance report.`
      );
    } catch (err) {
      setPayloadError(
        err instanceof Error ? err.message : 'Invalid JSON webhook payload.'
      );
    }
  };

  const handleDownloadReportCsv = (report: MonthlyFinanceReport) => {
    const headers = [
      'ReportPeriod',
      'Workspace',
      'Feature',
      'BaselineModel',
      'Requests',
      'InputTokens',
      'OutputTokens',
      'GrossSpendUsd',
      'EstimatedSavingsUsd',
      'OptimizedSpendUsd',
    ];
    const ratio =
      report.grossSpendUsd > 0
        ? report.monthlySavingsUsd / report.grossSpendUsd
        : 0.45;
    const rows = report.records.map((r) => {
      const saved = r.gross_spend_usd * ratio;
      const net = r.gross_spend_usd - saved;
      return [
        report.period,
        `"${companyName}"`,
        `"${r.feature}"`,
        r.model,
        r.requests,
        r.input_tokens,
        r.output_tokens,
        r.gross_spend_usd.toFixed(2),
        saved.toFixed(2),
        net.toFixed(2),
      ];
    });
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokenops_finance_cost_reduction_${report.period}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDispatchReport = (reportId: string) => {
    const target = financeReports.find((r) => r.id === reportId);
    setFinanceReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: 'Delivered' } : r))
    );
    if (target) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Info',
        sourceModule: 'ROI Simulator API',
        action: 'Dispatched Monthly Finance Report',
        resource: `${target.title} → ${target.recipients.join(', ')}`,
        details: `Sent automated cost-reduction summary (${formatCurrency(
          target.monthlySavingsUsd
        )}/mo saved) to external finance stakeholders.`,
      });
      notify(
        `Dispatched ${target.period} finance report to ${target.recipients.join(
          ', '
        )}.`
      );
    }
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-teal-700" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Interactive ROI Simulator &amp; API-First Finance Reporting
            </h2>
            <p className="text-xs text-slate-500">
              Model unit-economic payback interactively or ingest production logs via public webhook for automated finance reports
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="ROI Simulator mode"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1"
          >
            <button
              type="button"
              onClick={() => setActiveTab('interactive')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === 'interactive'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Interactive Sliders
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('api_webhook')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === 'api_webhook'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Webhook className="h-3.5 w-3.5" />
              API-First Webhook &amp; Reports
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopySummary}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied ROI Summary' : 'Copy ROI Summary'}
          </button>
        </div>
      </div>

      {actionNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {actionNotice}
        </div>
      )}

      {activeTab === 'interactive' ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Sliders Input Column */}
          <div className="space-y-5 lg:col-span-6">
            <div>
              <div className="flex justify-between text-xs">
                <label
                  htmlFor="sim-spend"
                  className="font-medium text-slate-700"
                >
                  Current Monthly AI Spend
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(monthlySpend)}/mo
                </span>
              </div>
              <input
                id="sim-spend"
                type="range"
                min={1000}
                max={60000}
                step={500}
                value={monthlySpend}
                onChange={(e) => setMonthlySpend(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>$1,000/mo</span>
                <span>$30k/mo</span>
                <span>$60k/mo</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="sim-cost" className="font-medium text-slate-700">
                  Average Blend Cost per 1M Tokens
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  ${avgCostPer1M.toFixed(2)} / 1M tok
                </span>
              </div>
              <input
                id="sim-cost"
                type="range"
                min={1.0}
                max={12.0}
                step={0.1}
                value={avgCostPer1M}
                onChange={(e) => setAvgCostPer1M(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>$1.00 (Economy)</span>
                <span>$6.00 (Mixed)</span>
                <span>$12.00 (Frontier Heavy)</span>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label
                  htmlFor="sim-savings"
                  className="font-medium text-slate-700"
                >
                  Estimated TokenOps Savings Rate (Router + Cache + Batch)
                </label>
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  {savingsPct}% reduction
                </span>
              </div>
              <input
                id="sim-savings"
                type="range"
                min={20}
                max={70}
                step={1}
                value={savingsPct}
                onChange={(e) => setSavingsPct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>20% (Conservative)</span>
                <span>45% (Typical SMB)</span>
                <span>70% (Heavy Batch/Cache)</span>
              </div>
            </div>
          </div>

          {/* Results Card Column */}
          <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-5 lg:col-span-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
                Projected Financial Impact
              </p>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Monthly Volume</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    ~{estimatedTokenVolumeM}M tok
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Monthly Savings</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-teal-700 tabular-nums">
                    {formatCurrency(monthlySavings, 0)}/mo
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-teal-200/60 pt-4">
                <p className="text-xs text-slate-500">
                  Annualized Cost Reduction
                </p>
                <p className="mt-1 font-mono text-3xl font-bold text-slate-900 tabular-nums">
                  {formatCurrency(annualSavings, 0)} / yr
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-teal-200/60 pt-4 text-xs">
              <span className="font-medium text-slate-700">
                Growth Plan ($299/mo) Payback:
              </span>
              <span className="font-mono font-bold text-emerald-700 tabular-nums">
                {roiMultiple}x ROI ({formatCurrency(netAnnualBenefit, 0)}{' '}
                net/yr)
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Public Webhook Endpoint & Stakeholder Config */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                    <Code2 className="h-4 w-4 text-teal-700" />
                    Public Usage Log Webhook Endpoint
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyCurl}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copiedEndpoint ? (
                      <Check className="h-3 w-3 text-emerald-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                    {copiedEndpoint ? 'Copied cURL' : 'Copy cURL'}
                  </button>
                </div>

                <div className="rounded border border-slate-200 bg-white px-3 py-2 font-mono text-[11px] text-slate-800 break-all">
                  POST {webhookUrl}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div>
                    <label
                      htmlFor="fin-recipients"
                      className="block font-medium text-slate-600"
                    >
                      External Finance Recipients
                    </label>
                    <input
                      id="fin-recipients"
                      type="text"
                      value={financeRecipients}
                      onChange={(e) => setFinanceRecipients(e.target.value)}
                      className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-[11px] text-slate-800 focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end pb-1">
                    <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoMonthlySchedule}
                        onChange={(e) =>
                          setAutoMonthlySchedule(e.target.checked)
                        }
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                      />
                      <span>Auto-deliver on 1st of month (08:00 UTC)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Webhook Ingestion History */}
              <div className="rounded-md border border-slate-200">
                <div className="border-b border-slate-100 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700">
                  Recent Webhook Ingestion Receipts
                </div>
                <div className="divide-y divide-slate-100">
                  {ingestLogs.slice(0, 4).map((log) => (
                    <div
                      key={log.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-emerald-700">
                          {log.httpStatus}
                        </span>{' '}
                        <span className="text-slate-700">
                          · {log.recordsIngested} logs ({log.totalTokensM}M tok)
                        </span>
                      </div>
                      <div className="font-mono text-slate-600 tabular-nums">
                        Gross {formatCurrency(log.grossSpendUsd)} → Save{' '}
                        <strong className="text-teal-700">
                          {formatCurrency(log.projectedSavingsUsd)}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Programmatic JSON Log Payload Runner */}
            <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-3 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="webhook-payload"
                  className="text-xs font-semibold text-slate-900"
                >
                  Programmatic Production Usage Payload (JSON)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPayloadText(
                        JSON.stringify(DEFAULT_WEBHOOK_PAYLOAD, null, 2)
                      );
                      setPayloadError(null);
                    }}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    SaaS Preset
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPayloadText(
                        JSON.stringify(ENTERPRISE_SAMPLE_PAYLOAD, null, 2)
                      );
                      setPayloadError(null);
                    }}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Enterprise Fleet Preset
                  </button>
                </div>
              </div>

              <textarea
                id="webhook-payload"
                rows={9}
                value={payloadText}
                onChange={(e) => setPayloadText(e.target.value)}
                spellCheck={false}
                className="w-full rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100 focus:border-teal-600 focus:outline-none"
              />

              {payloadError && (
                <p className="text-xs font-medium text-red-700">
                  {payloadError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-[11px] text-slate-500">
                  Parses usage logs, updates ROI projections, and builds an exportable finance close report.
                </span>
                <button
                  type="button"
                  onClick={handleExecuteWebhookIngest}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                >
                  <Webhook className="h-3.5 w-3.5" />
                  POST Usage Webhook &amp; Generate Report
                </button>
              </div>
            </div>
          </div>

          {/* Automated Monthly Cost-Reduction Reports for External Finance Stakeholders */}
          <div className="rounded-md border border-slate-200">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-teal-700" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-800">
                  Automated Monthly Cost-Reduction Reports (External Finance Stakeholders)
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {financeReports.length} report(s)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="px-4 py-2.5 font-medium">Report &amp; Period</th>
                    <th className="px-3 py-2.5 font-medium">Finance Recipients</th>
                    <th className="px-3 py-2.5 text-right font-medium">Gross Spend</th>
                    <th className="px-3 py-2.5 text-right font-medium">Monthly Saved</th>
                    <th className="px-3 py-2.5 text-right font-medium">Annualized</th>
                    <th className="px-3 py-2.5 text-right font-medium">ROI</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {financeReports.map((rep) => (
                    <tr key={rep.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">
                          {rep.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {rep.generatedAt} ·{' '}
                          <span
                            className={
                              rep.status === 'Delivered'
                                ? 'text-emerald-700 font-medium'
                                : 'text-amber-700 font-medium'
                            }
                          >
                            {rep.status}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-[11px] text-slate-600">
                        {rep.recipients.join(', ')}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCurrency(rep.grossSpendUsd)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                        {formatCurrency(rep.monthlySavingsUsd)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(rep.annualSavingsUsd, 0)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {rep.roiMultiple}x
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDownloadReportCsv(rep)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Download className="h-3 w-3" />
                            CSV
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDispatchReport(rep.id)}
                            className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            <Send className="h-3 w-3" />
                            Send
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

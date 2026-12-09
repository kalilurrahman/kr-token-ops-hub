import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Mail,
  Send,
  Zap,
} from 'lucide-react';
import { CustomerMarginRow, FeaturePolicy } from '../types/tokenops';
import {
  computeFeatureCost,
  formatCompactNumber,
  formatCurrency,
  getModelById,
} from '../utils/costCalculator';
import { buildExecutiveFinOpsAuditPdf } from '../utils/pdfAuditGenerator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface WeeklyFinOpsSummaryGeneratorProps {
  companyName: string;
  features: FeaturePolicy[];
  customers?: CustomerMarginRow[];
  blockedLoopTotalUsd?: number;
  onApplyFeaturePatch?: (id: string, patch: Partial<FeaturePolicy>) => void;
  embedded?: boolean;
}

type DigestTone = 'executive' | 'engineering' | 'finance';

interface OptimizationOpportunity {
  id: string;
  featureId: string;
  featureName: string;
  leverLabel: string;
  weeklyGainUsd: number;
  annualGainUsd: number;
  patch: Partial<FeaturePolicy>;
}

export const WeeklyFinOpsSummaryGenerator: React.FC<
  WeeklyFinOpsSummaryGeneratorProps
> = ({
  companyName,
  features,
  customers = [],
  blockedLoopTotalUsd = 0,
  onApplyFeaturePatch,
  embedded = false,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [tone, setTone] = useState<DigestTone>('executive');
  const [recipients, setRecipients] = useState(
    'finops-leadership@company.com, vp-engineering@company.com'
  );
  const [includeCustomerRisk, setIncludeCustomerRisk] = useState(true);
  const [copied, setCopied] = useState(false);
  const [dispatchedAt, setDispatchedAt] = useState<string | null>(null);
  const [pdfExportedNotice, setPdfExportedNotice] = useState<string | null>(null);

  // Weekly multiplier = 7 / 30 (~0.2333) or 0.25 (quarter-month week)
  const weekMultiplier = 0.25;

  const weeklyMetrics = useMemo(() => {
    const evaluated = features.map((feature) => {
      const cost = computeFeatureCost(feature, weekMultiplier);
      const weeklyCalls = feature.monthlyCalls * weekMultiplier;
      const weeklyTokens =
        weeklyCalls * (feature.avgInputTokens + feature.avgOutputTokens);
      return {
        feature,
        cost,
        weeklyCalls,
        weeklyTokens,
      };
    });

    const sortedBySpend = [...evaluated].sort(
      (a, b) => b.cost.optimizedUsd - a.cost.optimizedUsd
    );

    const totals = evaluated.reduce(
      (acc, r) => {
        acc.baselineUsd += r.cost.baselineUsd;
        acc.optimizedUsd += r.cost.optimizedUsd;
        acc.savingsUsd += r.cost.totalSavingsUsd;
        acc.calls += r.weeklyCalls;
        acc.tokens += r.weeklyTokens;
        return acc;
      },
      {
        baselineUsd: 0,
        optimizedUsd: 0,
        savingsUsd: 0,
        calls: 0,
        tokens: 0,
      }
    );

    // Calculate uncaptured optimization wins from live system policies
    const opportunities: OptimizationOpportunity[] = [];
    features.forEach((f) => {
      const currentWeekly = computeFeatureCost(f, weekMultiplier).optimizedUsd;

      if (!f.smartRoutingEnabled) {
        const altTarget =
          f.targetModelId !== f.baselineModelId
            ? f.targetModelId
            : 'gemini-2.5-flash';
        const simWeekly = computeFeatureCost(
          { ...f, smartRoutingEnabled: true, targetModelId: altTarget },
          weekMultiplier
        ).optimizedUsd;
        const gain = Math.max(0, currentWeekly - simWeekly);
        if (gain > 1) {
          opportunities.push({
            id: `${f.id}-routing`,
            featureId: f.id,
            featureName: f.featureName,
            leverLabel: `Enable Smart Model Router -> ${getModelById(altTarget).name}`,
            weeklyGainUsd: gain,
            annualGainUsd: gain * 52,
            patch: { smartRoutingEnabled: true, targetModelId: altTarget },
          });
        }
      }

      if (!f.semanticCacheEnabled) {
        const simWeekly = computeFeatureCost(
          { ...f, semanticCacheEnabled: true, cacheThreshold: 0.9 },
          weekMultiplier
        ).optimizedUsd;
        const gain = Math.max(0, currentWeekly - simWeekly);
        if (gain > 1) {
          opportunities.push({
            id: `${f.id}-semcache`,
            featureId: f.id,
            featureName: f.featureName,
            leverLabel: 'Activate Semantic Cache (0.90 cosine threshold)',
            weeklyGainUsd: gain,
            annualGainUsd: gain * 52,
            patch: { semanticCacheEnabled: true, cacheThreshold: 0.9 },
          });
        }
      }

      if (!f.prefixCacheEnabled) {
        const simWeekly = computeFeatureCost(
          { ...f, prefixCacheEnabled: true },
          weekMultiplier
        ).optimizedUsd;
        const gain = Math.max(0, currentWeekly - simWeekly);
        if (gain > 1) {
          opportunities.push({
            id: `${f.id}-prefix`,
            featureId: f.id,
            featureName: f.featureName,
            leverLabel: 'Enable System Prompt Prefix Caching',
            weeklyGainUsd: gain,
            annualGainUsd: gain * 52,
            patch: { prefixCacheEnabled: true },
          });
        }
      }

      if (
        !f.batchOffloadEnabled &&
        (f.workflowType === 'Summarization' || f.workflowType === 'Extraction')
      ) {
        const simWeekly = computeFeatureCost(
          { ...f, batchOffloadEnabled: true },
          weekMultiplier
        ).optimizedUsd;
        const gain = Math.max(0, currentWeekly - simWeekly);
        if (gain > 1) {
          opportunities.push({
            id: `${f.id}-batch`,
            featureId: f.id,
            featureName: f.featureName,
            leverLabel: 'Offload Async Queue to Batch Pool (-45%)',
            weeklyGainUsd: gain,
            annualGainUsd: gain * 52,
            patch: { batchOffloadEnabled: true },
          });
        }
      }
    });

    opportunities.sort((a, b) => b.weeklyGainUsd - a.weeklyGainUsd);

    const totalPotentialWeeklyWinUsd = opportunities.reduce(
      (sum, o) => sum + o.weeklyGainUsd,
      0
    );

    return {
      sortedBySpend,
      totals,
      opportunities: opportunities.slice(0, 5),
      totalPotentialWeeklyWinUsd,
    };
  }, [features]);

  const underwaterCustomers = useMemo(
    () => customers.filter((c) => c.aiSpendUsd > c.mrrUsd * 0.65),
    [customers]
  );

  const emailSubject = useMemo(() => {
    const netSpend = formatCurrency(weeklyMetrics.totals.optimizedUsd);
    const potential = formatCurrency(
      weeklyMetrics.totalPotentialWeeklyWinUsd * 52
    );
    if (tone === 'engineering') {
      return `[TokenOps Action Digest] ${companyName} Weekly Telemetry: ${netSpend} Spend & ${potential}/yr Uncaptured Routing Wins`;
    }
    if (tone === 'finance') {
      return `[FinOps Ledger] ${companyName} Weekly AI COGS Summary (${netSpend} Net Spend · ${formatCurrency(weeklyMetrics.totals.savingsUsd)} Saved)`;
    }
    return `[Weekly FinOps Summary] ${companyName}: ${netSpend} Net AI Spend · ${formatCurrency(weeklyMetrics.totals.savingsUsd)} Realized Savings`;
  }, [companyName, tone, weeklyMetrics]);

  const emailBody = useMemo(() => {
    const { totals, sortedBySpend, opportunities, totalPotentialWeeklyWinUsd } =
      weeklyMetrics;
    const savingsRate =
      totals.baselineUsd > 0
        ? ((totals.savingsUsd / totals.baselineUsd) * 100).toFixed(1)
        : '0.0';
    const topThree = sortedBySpend.slice(0, 3);
    const weeklyBlockedLoops = blockedLoopTotalUsd * weekMultiplier;

    const greeting =
      tone === 'executive'
        ? 'Leadership & Product FinOps Team,'
        : tone === 'engineering'
        ? 'Platform & AI Engineering Leads,'
        : 'Finance & Cloud Cost Accounting Team,';

    const topFeaturesBlock = topThree
      .map(
        (item, idx) =>
          `  ${idx + 1}. ${item.feature.featureName} (${item.feature.environment})\n` +
          `     Weekly Spend: ${formatCurrency(item.cost.optimizedUsd)} (Baseline: ${formatCurrency(item.cost.baselineUsd)}) · Volume: ${formatCompactNumber(item.weeklyCalls)} calls / ${formatCompactNumber(item.weeklyTokens)} tokens\n` +
          `     Active Route: ${item.cost.effectiveModelName} · Quality Parity: ${item.feature.qualityParityPct.toFixed(1)}%`
      )
      .join('\n\n');

    const winsBlock =
      opportunities.length === 0
        ? '  All eligible Smart Routing, Semantic Cache, Prefix Cache, and Batch Offload policies are currently active across production workloads.'
        : opportunities
            .map(
              (op, idx) =>
                `  ${idx + 1}. ${op.featureName}: ${op.leverLabel}\n` +
                `     Estimated Impact: -${formatCurrency(op.weeklyGainUsd)}/week (-${formatCurrency(op.annualGainUsd)}/year annualized)`
            )
            .join('\n\n');

    const marginRiskBlock =
      includeCustomerRisk && underwaterCustomers.length > 0
        ? `\n4. TENANT MARGIN WATCHLIST\n` +
          underwaterCustomers
            .map(
              (c) =>
                `  - ${c.companyName} (${c.planName}): Monthly AI COGS at ${formatCurrency(c.aiSpendUsd)} against ${formatCurrency(c.mrrUsd)} MRR (${c.throttled ? 'Throttle Active' : 'Unthrottled - Action Needed'})`
            )
            .join('\n') +
          '\n'
        : '';

    return `${greeting}

Here is your automated TokenOps Atlas Weekly FinOps Summary for ${companyName} covering the trailing 7-day billing period.

1. WEEKLY EXECUTIVE LEDGER SNAPSHOT
  - Net AI Runtime Spend: ${formatCurrency(totals.optimizedUsd)} (vs. ${formatCurrency(totals.baselineUsd)} unoptimized frontier baseline)
  - Realized Policy Savings: ${formatCurrency(totals.savingsUsd)} (-${savingsRate}% cost reduction)
  - Runaway Agent Loops Blocked: ${formatCurrency(weeklyBlockedLoops)} protected
  - Weekly Throughput: ${formatCompactNumber(totals.calls)} completions (${formatCompactNumber(totals.tokens)} total tokens)

2. TOP-SPEND FEATURES THIS WEEK
${topFeaturesBlock}

3. RECOMMENDED COST-OPTIMIZATION WINS (${formatCurrency(totalPotentialWeeklyWinUsd)}/wk · ${formatCurrency(totalPotentialWeeklyWinUsd * 52)}/yr Potential)
${winsBlock}
${marginRiskBlock}
Generated automatically from live gateway telemetry by TokenOps Atlas.`;
  }, [
    companyName,
    tone,
    weeklyMetrics,
    blockedLoopTotalUsd,
    includeCustomerRisk,
    underwaterCustomers,
  ]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(
        `Subject: ${emailSubject}\nTo: ${recipients}\n\n${emailBody}`
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadEml = () => {
    const emlContent = [
      `To: ${recipients}`,
      `From: TokenOps Atlas FinOps Digest <noreply@tokenops.internal>`,
      `Subject: ${emailSubject}`,
      `Date: ${new Date().toUTCString()}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset=UTF-8`,
      ``,
      emailBody,
    ].join('\r\n');

    const blob = new Blob([emlContent], { type: 'message/rfc822;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokenops-weekly-finops-summary.eml`;
    link.click();
    URL.revokeObjectURL(url);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Weekly FinOps Summary',
      action: 'Exported Weekly FinOps Digest (.eml)',
      resource: companyName,
      details: `Downloaded weekly digest summarizing ${formatCurrency(weeklyMetrics.totals.optimizedUsd)} spend and ${weeklyMetrics.opportunities.length} optimization wins.`,
    });
  };

  const handleExportPdfAudit = () => {
    const { totals, sortedBySpend, opportunities, totalPotentialWeeklyWinUsd } =
      weeklyMetrics;
    const savingsRate =
      totals.baselineUsd > 0
        ? ((totals.savingsUsd / totals.baselineUsd) * 100).toFixed(1)
        : '0.0';
    const generatedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const audienceLabel =
      tone === 'executive'
        ? 'Executive Board & Leadership'
        : tone === 'engineering'
        ? 'Platform & AI Engineering'
        : 'Finance & Cloud COGS';

    const pdfBytes = buildExecutiveFinOpsAuditPdf({
      companyName,
      generatedIso,
      audienceLabel,
      weeklyNetSpend: formatCurrency(totals.optimizedUsd),
      weeklyBaselineSpend: formatCurrency(totals.baselineUsd),
      weeklySavings: formatCurrency(totals.savingsUsd),
      savingsPctLabel: `-${savingsRate}%`,
      weeklyThroughput: `${formatCompactNumber(totals.calls)} calls / ${formatCompactNumber(totals.tokens)} tok`,
      blockedLoopsWeekly: formatCurrency(blockedLoopTotalUsd * weekMultiplier),
      uncapturedAnnualPotential: formatCurrency(totalPotentialWeeklyWinUsd * 52),
      topFeatures: sortedBySpend.slice(0, 6).map((item) => ({
        featureName: item.feature.featureName,
        environment: item.feature.environment,
        route: item.cost.effectiveModelName,
        weeklyCalls: formatCompactNumber(item.weeklyCalls),
        baselineUsd: formatCurrency(item.cost.baselineUsd),
        optimizedUsd: formatCurrency(item.cost.optimizedUsd),
        parityPct: `${item.feature.qualityParityPct.toFixed(1)}%`,
      })),
      opportunities: opportunities.map((op) => ({
        featureName: op.featureName,
        leverLabel: op.leverLabel,
        weeklyGainUsd: formatCurrency(op.weeklyGainUsd),
        annualGainUsd: formatCurrency(op.annualGainUsd),
      })),
      marginRisks: includeCustomerRisk
        ? underwaterCustomers.map((c) => ({
            companyName: c.companyName,
            planName: c.planName,
            aiSpendUsd: formatCurrency(c.aiSpendUsd),
            mrrUsd: formatCurrency(c.mrrUsd),
            status: c.throttled ? 'Throttle Active' : 'Action Required',
          }))
        : [],
    });

    const slug = companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const dateSlug = new Date().toISOString().slice(0, 10);
    const filename = `tokenops-executive-finops-audit-${slug}-${dateSlug}.pdf`;

    const blob = new Blob([pdfBytes], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    const sizeKb = Math.max(1, Math.round(pdfBytes.byteLength / 1024));
    setPdfExportedNotice(
      `Exported ${filename} (${sizeKb} KB) with live 7-day ledger metrics, top-spend routes, and ${opportunities.length} prioritized cost-optimization wins.`
    );

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Weekly FinOps Summary',
      action: 'Exported Executive Cost Optimization Audit PDF',
      resource: filename,
      details: `Generated board-ready PDF audit (${sizeKb} KB) capturing ${formatCurrency(
        totals.optimizedUsd
      )} weekly net spend and ${formatCurrency(
        totalPotentialWeeklyWinUsd * 52
      )}/yr in uncaptured optimization wins.`,
    });
  };

  const handleDispatchDigest = () => {
    const stamp = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setDispatchedAt(stamp);

    recordAuditEvent({
      category: 'System Alert',
      severity: 'Info',
      sourceModule: 'Weekly FinOps Summary',
      action: 'Dispatched Weekly FinOps Summary Email',
      resource: recipients,
      details: `Sent ${tone} digest: ${formatCurrency(weeklyMetrics.totals.optimizedUsd)} weekly spend, ${formatCurrency(weeklyMetrics.totalPotentialWeeklyWinUsd * 52)}/yr uncaptured savings identified.`,
    });
  };

  return (
    <div className={embedded ? 'space-y-5' : 'space-y-6'}>
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Automated Telemetry Stakeholder Digest
          </p>
          <h1
            className={
              embedded
                ? 'mt-0.5 text-lg font-semibold text-slate-900'
                : 'mt-1 text-2xl font-semibold tracking-tight text-slate-900'
            }
          >
            Weekly FinOps Summary Email Generator
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyEmail}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-teal-700" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? 'Copied to Clipboard' : 'Copy Digest'}
          </button>

          <button
            type="button"
            onClick={handleDownloadEml}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Download .eml
          </button>

          <button
            type="button"
            onClick={handleExportPdfAudit}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            Export PDF Audit
          </button>

          <button
            type="button"
            onClick={handleDispatchDigest}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Send Weekly Summary
          </button>
        </div>
      </div>

      {pdfExportedNotice && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-800">
          <span>{pdfExportedNotice}</span>
          <button
            type="button"
            onClick={() => setPdfExportedNotice(null)}
            className="font-medium text-slate-700 underline hover:text-slate-950 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {dispatchedAt && (
        <div className="flex items-center justify-between rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
          <span>
            Weekly FinOps Summary dispatched to{' '}
            <strong className="font-mono">{recipients}</strong> at {dispatchedAt} and logged to SOC2 Global Audit Log.
          </span>
          <button
            type="button"
            onClick={() => setDispatchedAt(null)}
            className="font-medium text-teal-800 underline hover:text-teal-950 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Split Layout: Configuration & One-Click Wins vs Live Email Preview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Digest Controls & Detected Cost-Optimization Wins */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Digest Audience &amp; Delivery Settings
            </h2>

            <div className="space-y-1.5">
              <label
                htmlFor="digest-recipients"
                className="block text-xs font-medium text-slate-700"
              >
                Distribution Recipients
              </label>
              <input
                id="digest-recipients"
                type="text"
                value={recipients}
                onChange={(e) => setRecipients(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-700">
                Editorial Template
              </span>
              <div
                role="group"
                aria-label="Digest tone"
                className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1"
              >
                {(
                  [
                    { id: 'executive', label: 'Executive' },
                    { id: 'engineering', label: 'Engineering' },
                    { id: 'finance', label: 'Finance COGS' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTone(opt.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      tone === opt.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between pt-1 text-xs text-slate-700 cursor-pointer">
              <span>Include Tenant Margin Risk Watchlist</span>
              <input
                type="checkbox"
                checked={includeCustomerRisk}
                onChange={(e) => setIncludeCustomerRisk(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-teal-700"
              />
            </label>
          </div>

          {/* Detected Uncaptured Wins Card */}
          <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Detected Weekly Optimization Wins
                </h2>
                <p className="text-xs text-slate-500">
                  Live policies not yet activated on production features
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums">
                {formatCurrency(weeklyMetrics.totalPotentialWeeklyWinUsd * 52)}/yr
              </span>
            </div>

            {weeklyMetrics.opportunities.length === 0 ? (
              <p className="py-4 text-xs text-slate-500">
                All high-ROI routing, caching, and batch policies are active! The email summary reflects full optimization parity.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {weeklyMetrics.opportunities.map((op) => (
                  <div
                    key={op.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {op.featureName}
                      </p>
                      <p className="text-slate-500 truncate">{op.leverLabel}</p>
                      <p className="font-mono text-teal-700 tabular-nums">
                        -{formatCurrency(op.weeklyGainUsd)}/wk · -
                        {formatCurrency(op.annualGainUsd)}/yr
                      </p>
                    </div>

                    {onApplyFeaturePatch && (
                      <button
                        type="button"
                        onClick={() => {
                          onApplyFeaturePatch(op.featureId, op.patch);
                          recordAuditEvent({
                            category: 'Configuration Change',
                            severity: 'Info',
                            sourceModule: 'Weekly FinOps Summary',
                            action: 'Applied Weekly Optimization Win',
                            resource: op.featureName,
                            details: `${op.leverLabel} activated (-${formatCurrency(op.annualGainUsd)}/yr projected).`,
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Zap className="h-3 w-3 text-teal-700" />
                        Apply Win
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right: Live Compiled Email Preview */}
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              <span>Live Compiled Email Preview (Auto-synced with Ledger)</span>
            </div>
            <p className="text-sm font-semibold text-slate-900">
              {emailSubject}
            </p>
            <p className="text-xs text-slate-500">
              To: <span className="font-mono text-slate-700">{recipients}</span>
            </p>
          </div>

          <div className="p-5">
            <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-800 tabular-nums">
              {emailBody}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};

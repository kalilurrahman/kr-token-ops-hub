import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  Calculator,
  Check,
  Download,
  GitBranch,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CustomerMarginRow,
  EnvironmentFilter,
  FeaturePolicy,
  NavSection,
  TimeframeFilter,
} from '../types/tokenops';
import {
  computeFeatureCost,
  formatCompactNumber,
  formatCurrency,
  getModelById,
} from '../utils/costCalculator';
import { BudgetAlerts } from './BudgetAlerts';
import { ConsumptionTrendChart } from './ConsumptionTrendChart';
import { CostAnomalyRuleEngine } from './CostAnomalyRuleEngine';
import { CostForecastingEngine } from './CostForecastingEngine';
import { DailySpendAreaChart } from './DailySpendAreaChart';
import { EnterpriseRoiRealizer } from './EnterpriseRoiRealizer';
import { useFinOpsConnector } from './FinOpsConnectorProvider';
import { RoiSimulator } from './RoiSimulator';
import { SpendDistributionPieChart } from './SpendDistributionPieChart';
import { WeeklyFinOpsSummaryGenerator } from './WeeklyFinOpsSummaryGenerator';
import { WhatIfCostSimulator } from './WhatIfCostSimulator';

interface OverviewLedgerProps {
  companyName: string;
  segmentSummary: string;
  features: FeaturePolicy[];
  customers?: CustomerMarginRow[];
  envFilter: EnvironmentFilter;
  setEnvFilter: (env: EnvironmentFilter) => void;
  timeframe: TimeframeFilter;
  setTimeframe: (tf: TimeframeFilter) => void;
  blockedLoopTotalUsd: number;
  onNavigate: (section: NavSection) => void;
  onSelectFeatureForRouter: (featureId: string) => void;
  onUpdateFeature?: (id: string, patch: Partial<FeaturePolicy>) => void;
}

type SortKey = 'spend' | 'savings' | 'calls' | 'parity';

export const OverviewLedger: React.FC<OverviewLedgerProps> = ({
  companyName,
  segmentSummary,
  features,
  customers = [],
  envFilter,
  setEnvFilter,
  timeframe,
  setTimeframe,
  blockedLoopTotalUsd,
  onNavigate,
  onSelectFeatureForRouter,
  onUpdateFeature,
}) => {
  const { connectors, computeReconciliation, triggerSync } =
    useFinOpsConnector();
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('spend');
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [showRoiSimulator, setShowRoiSimulator] = useState(false);
  const [showWhatIfBranches, setShowWhatIfBranches] = useState(true);
  const [showWeeklyDigest, setShowWeeklyDigest] = useState(false);
  const [showActualComparison, setShowActualComparison] = useState(true);
  const [customDailyThresholdUsd, setCustomDailyThresholdUsd] = useState<number | null>(null);
  const [isEditingThreshold, setIsEditingThreshold] = useState(false);
  const [thresholdDraft, setThresholdDraft] = useState('');
  const [alertAcknowledged, setAlertAcknowledged] = useState(false);
  const [csvExported, setCsvExported] = useState(false);

  const multiplier = timeframe === '7d' ? 0.25 : timeframe === '90d' ? 3 : 1;

  const rows = useMemo(() => {
    return features
      .filter((f) => envFilter === 'all' || f.environment === envFilter)
      .filter((f) => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
          f.featureName.toLowerCase().includes(q) ||
          f.workflowType.toLowerCase().includes(q)
        );
      })
      .map((feature) => ({
        feature,
        cost: computeFeatureCost(feature, multiplier),
      }))
      .sort((a, b) => {
        if (sortBy === 'spend') return b.cost.optimizedUsd - a.cost.optimizedUsd;
        if (sortBy === 'savings')
          return b.cost.totalSavingsUsd - a.cost.totalSavingsUsd;
        if (sortBy === 'calls')
          return b.feature.monthlyCalls - a.feature.monthlyCalls;
        return b.feature.qualityParityPct - a.feature.qualityParityPct;
      });
  }, [features, envFilter, searchQuery, sortBy, multiplier]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.baseline += r.cost.baselineUsd;
        acc.optimized += r.cost.optimizedUsd;
        acc.savings += r.cost.totalSavingsUsd;
        acc.routing += r.cost.routingSavingsUsd;
        acc.semantic += r.cost.semanticCacheSavingsUsd;
        acc.prefix += r.cost.prefixCacheSavingsUsd;
        acc.batch += r.cost.batchSavingsUsd;
        acc.calls += r.feature.monthlyCalls * multiplier;
        acc.monthlyTokens +=
          r.feature.monthlyCalls *
          (r.feature.avgInputTokens + r.feature.avgOutputTokens);
        return acc;
      },
      {
        baseline: 0,
        optimized: 0,
        savings: 0,
        routing: 0,
        semantic: 0,
        prefix: 0,
        batch: 0,
        calls: 0,
        monthlyTokens: 0,
      }
    );
  }, [rows, multiplier]);

  const savingsPct =
    totals.baseline > 0 ? (totals.savings / totals.baseline) * 100 : 0;
  const subscriptionCost = 299 * multiplier;
  const roiMultiple =
    subscriptionCost > 0
      ? (totals.savings + blockedLoopTotalUsd * multiplier) / subscriptionCost
      : 0;

  const selectedRow = useMemo(
    () => rows.find((r) => r.feature.id === selectedFeatureId) ?? rows[0] ?? null,
    [rows, selectedFeatureId]
  );

  const reconciliation = useMemo(
    () =>
      computeReconciliation(
        rows.map((r) => r.feature),
        multiplier
      ),
    [computeReconciliation, rows, multiplier]
  );

  const isAnySyncing = connectors.stripe.isSyncing || connectors.aws.isSyncing;

  const waterfallItems = [
    { label: 'Unoptimized Baseline', amount: totals.baseline, type: 'baseline' },
    { label: 'Smart Model Router', amount: -totals.routing, type: 'saving' },
    { label: 'Semantic Cache', amount: -totals.semantic, type: 'saving' },
    { label: 'Prefix Caching', amount: -totals.prefix, type: 'saving' },
    { label: 'Batch Offload', amount: -totals.batch, type: 'saving' },
    { label: 'Net TokenOps Spend', amount: totals.optimized, type: 'net' },
  ];

  const maxBar = Math.max(1, totals.baseline);

  // Daily token spend & threshold breach detection
  const unfilteredDailySpendUsd = useMemo(() => {
    const monthly = features.reduce(
      (sum, f) => sum + computeFeatureCost(f, 1).optimizedUsd,
      0
    );
    return monthly / 30;
  }, [features]);

  const defaultDailyThresholdUsd = useMemo(() => {
    const target = unfilteredDailySpendUsd * 0.8;
    if (target < 50) return Math.max(10, Math.round(target / 5) * 5);
    return Math.max(50, Math.round(target / 50) * 50);
  }, [unfilteredDailySpendUsd]);

  useEffect(() => {
    setCustomDailyThresholdUsd(null);
    setAlertAcknowledged(false);
    setIsEditingThreshold(false);
  }, [companyName]);

  const dailyThresholdUsd = customDailyThresholdUsd ?? defaultDailyThresholdUsd;
  const dailySpendUsd = totals.optimized / multiplier / 30;
  const dailyBaselineUsd = totals.baseline / multiplier / 30;
  const dailyTokens = totals.monthlyTokens / 30;
  const isDailyThresholdExceeded = dailySpendUsd > dailyThresholdUsd && dailyThresholdUsd > 0;
  const dailyOverageUsd = Math.max(0, dailySpendUsd - dailyThresholdUsd);
  const dailyOveragePct =
    dailyThresholdUsd > 0 ? (dailyOverageUsd / dailyThresholdUsd) * 100 : 0;
  const thresholdUtilizationPct =
    dailyThresholdUsd > 0 ? (dailySpendUsd / dailyThresholdUsd) * 100 : 0;

  const topSpendDriver = useMemo(() => {
    if (rows.length === 0) return null;
    return rows.reduce((highest, current) =>
      current.cost.optimizedUsd > highest.cost.optimizedUsd ? current : highest
    );
  }, [rows]);

  const topDriverDailyUsd = topSpendDriver
    ? topSpendDriver.cost.optimizedUsd / multiplier / 30
    : 0;

  const openThresholdEditor = () => {
    setThresholdDraft(String(Math.round(dailyThresholdUsd)));
    setIsEditingThreshold(true);
  };

  const applyThresholdDraft = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(thresholdDraft);
    if (Number.isFinite(parsed) && parsed > 0) {
      setCustomDailyThresholdUsd(Math.round(parsed));
      setAlertAcknowledged(false);
      setIsEditingThreshold(false);
    }
  };

  const handleExportLedgerCsv = () => {
    const csvCell = (val: string | number | boolean) => {
      const str = String(val ?? '');
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };
    const rowLine = (cols: (string | number | boolean)[]) =>
      cols.map(csvCell).join(',');

    const lines: string[] = [];
    const nowIso = new Date().toISOString();

    // Report Metadata
    lines.push(rowLine(['TokenOps Atlas — Cost Ledger & Customer Margin Export']));
    lines.push(rowLine(['Company', companyName]));
    lines.push(rowLine(['Segment', segmentSummary]));
    lines.push(rowLine(['Environment Filter', envFilter]));
    lines.push(rowLine(['Timeframe', timeframe.toUpperCase()]));
    lines.push(rowLine(['Exported At (UTC)', nowIso]));
    lines.push(rowLine(['Daily Spend (USD)', dailySpendUsd.toFixed(2)]));
    lines.push(rowLine(['Daily Threshold Limit (USD)', dailyThresholdUsd.toFixed(2)]));
    lines.push('');

    // Section 1: Ledger KPI Summary
    lines.push(rowLine(['SECTION 1: COST LEDGER SUMMARY']));
    lines.push(rowLine(['Metric', 'Value']));
    lines.push(rowLine(['Unoptimized Baseline (USD)', totals.baseline.toFixed(2)]));
    lines.push(rowLine(['Net TokenOps Spend (USD)', totals.optimized.toFixed(2)]));
    lines.push(rowLine(['Total Savings (USD)', totals.savings.toFixed(2)]));
    lines.push(rowLine(['Savings Rate (%)', `${savingsPct.toFixed(1)}%`]));
    lines.push(
      rowLine([
        'Actual Billed Stripe + AWS (USD)',
        reconciliation.totals.anyConnected
          ? reconciliation.totals.actualUsd.toFixed(2)
          : 'Not Connected',
      ])
    );
    lines.push(
      rowLine([
        'Blocked Loop Spend Avoided (USD)',
        (blockedLoopTotalUsd * multiplier).toFixed(2),
      ])
    );
    lines.push('');

    // Section 2: Feature-Level Cost Ledger
    lines.push(rowLine(['SECTION 2: FEATURE-LEVEL COST LEDGER']));
    lines.push(
      rowLine([
        'Feature',
        'Workflow Type',
        'Environment',
        'Effective Provider',
        'Active Route',
        `Calls (${timeframe.toUpperCase()})`,
        'Avg Input Tokens',
        'Avg Output Tokens',
        'Baseline Spend (USD)',
        'Net TokenOps Spend (USD)',
        'Actual Billed (USD)',
        'Variance (%)',
        'Savings (USD)',
        'Savings (%)',
        'Quality Parity (%)',
        'Guardrail',
      ])
    );

    for (const { feature, cost } of rows) {
      const baselineModel = getModelById(feature.baselineModelId);
      const targetModel = getModelById(feature.targetModelId);
      const effectiveProvider = feature.smartRoutingEnabled
        ? targetModel.provider
        : baselineModel.provider;
      const savedPct =
        cost.baselineUsd > 0 ? (cost.totalSavingsUsd / cost.baselineUsd) * 100 : 0;
      const rec = reconciliation.byFeatureId[feature.id];

      lines.push(
        rowLine([
          feature.featureName,
          feature.workflowType,
          feature.environment,
          effectiveProvider,
          cost.effectiveModelName,
          Math.round(feature.monthlyCalls * multiplier),
          feature.avgInputTokens,
          feature.avgOutputTokens,
          cost.baselineUsd.toFixed(2),
          cost.optimizedUsd.toFixed(2),
          reconciliation.totals.anyConnected && rec ? rec.actualUsd.toFixed(2) : '',
          reconciliation.totals.anyConnected && rec
            ? `${rec.variancePct.toFixed(1)}%`
            : '',
          cost.totalSavingsUsd.toFixed(2),
          `${savedPct.toFixed(1)}%`,
          `${feature.qualityParityPct.toFixed(1)}%`,
          feature.schemaGuardrail ? 'JSON Schema + Escalation' : 'Pass-through',
        ])
      );
    }

    lines.push('');

    // Section 3: Customer Margin Table
    lines.push(rowLine(['SECTION 3: CUSTOMER MARGIN TABLE']));
    lines.push(
      rowLine([
        'Customer',
        'Plan Tier',
        'MRR (USD)',
        'Monthly Calls',
        'AI Token Spend (USD)',
        'Blocked Loop Spend Avoided (USD)',
        'Gross Margin (USD)',
        'Gross Margin (%)',
        'Top Feature',
        'Guardrail Status',
      ])
    );

    let totalMrr = 0;
    let totalAiSpend = 0;
    let totalBlocked = 0;
    let totalCustCalls = 0;

    for (const customer of customers) {
      const grossMarginUsd = customer.mrrUsd - customer.aiSpendUsd;
      const grossMarginPct =
        customer.mrrUsd > 0 ? (grossMarginUsd / customer.mrrUsd) * 100 : 0;
      totalMrr += customer.mrrUsd;
      totalAiSpend += customer.aiSpendUsd;
      totalBlocked += customer.blockedLoopSpendUsd;
      totalCustCalls += customer.monthlyCalls;

      lines.push(
        rowLine([
          customer.companyName,
          customer.planName,
          customer.mrrUsd.toFixed(2),
          customer.monthlyCalls,
          customer.aiSpendUsd.toFixed(2),
          customer.blockedLoopSpendUsd.toFixed(2),
          grossMarginUsd.toFixed(2),
          `${grossMarginPct.toFixed(1)}%`,
          customer.topFeature,
          customer.throttled ? 'Throttled (Auto-Cap Active)' : 'Nominal',
        ])
      );
    }

    if (customers.length > 0) {
      const netMarginTotal = totalMrr - totalAiSpend;
      const netMarginPct = totalMrr > 0 ? (netMarginTotal / totalMrr) * 100 : 0;
      lines.push(
        rowLine([
          'TOTAL',
          `${customers.length} Accounts`,
          totalMrr.toFixed(2),
          totalCustCalls,
          totalAiSpend.toFixed(2),
          totalBlocked.toFixed(2),
          netMarginTotal.toFixed(2),
          `${netMarginPct.toFixed(1)}%`,
          '',
          '',
        ])
      );
    }

    const csvContent = `\uFEFF${lines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const slug = companyName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const dateStamp = nowIso.slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tokenops-ledger-margins-${slug || 'export'}-${timeframe}-${dateStamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2500);
  };

  return (
    <div className="space-y-6">
      {/* High-Priority Daily Token Spend Anomaly Banner */}
      {isDailyThresholdExceeded && !alertAcknowledged && (
        <section
          role="alert"
          aria-live="assertive"
          className="ops-anomaly-banner rounded-lg border border-red-200 bg-red-50 p-4 sm:p-5"
        >
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-700">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-red-800">
                  <span>High-Priority Cost Anomaly</span>
                  <span aria-hidden="true">·</span>
                  <span>Daily Threshold Exceeded</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {thresholdUtilizationPct.toFixed(0)}% of daily cap
                  </span>
                </div>
                <h2 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
                  Daily token spend ({formatCurrency(dailySpendUsd)}/day) exceeds the{' '}
                  {formatCurrency(dailyThresholdUsd)}/day limit by{' '}
                  <span className="font-mono text-red-800 tabular-nums">
                    +{formatCurrency(dailyOverageUsd)}/day (+{dailyOveragePct.toFixed(1)}%)
                  </span>
                </h2>
                <p className="text-xs text-slate-700 tabular-nums">
                  Burn rate: <strong className="font-mono text-slate-900">{formatCompactNumber(dailyTokens)} tokens/day</strong>
                  <span aria-hidden="true"> · </span>
                  Projected 30-day overage:{' '}
                  <strong className="font-mono text-red-800">
                    +{formatCurrency(dailyOverageUsd * 30)}
                  </strong>
                  {topSpendDriver && (
                    <>
                      <span aria-hidden="true"> · </span>
                      Top cost driver:{' '}
                      <strong className="text-slate-900">
                        {topSpendDriver.feature.featureName}
                      </strong>{' '}
                      <span className="font-mono text-slate-700">
                        ({formatCurrency(topDriverDailyUsd)}/day)
                      </span>
                    </>
                  )}
                </p>

                {/* Spend vs. Daily Limit Progress Meter */}
                <div className="pt-1 max-w-xl">
                  <div className="h-2 w-full overflow-hidden rounded-sm bg-white border border-red-200">
                    <div
                      className="h-full bg-red-600 transition-all duration-200"
                      style={{ width: `${Math.min(100, Math.max(8, thresholdUtilizationPct))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 lg:justify-end">
              {topSpendDriver && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectFeatureForRouter(topSpendDriver.feature.id);
                    onNavigate('router');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                >
                  Optimize Top Driver
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('anomalydetection')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Inspect Anomalies
              </button>
              <button
                type="button"
                onClick={openThresholdEditor}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Adjust Daily Limit
              </button>
              <button
                type="button"
                onClick={() => setAlertAcknowledged(true)}
                aria-label="Acknowledge daily cost anomaly alert"
                title="Acknowledge alert"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-slate-700 hover:bg-slate-50 shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {isEditingThreshold && (
            <form
              onSubmit={applyThresholdDraft}
              className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-red-200 pt-3 text-xs"
            >
              <label htmlFor="daily-threshold-input" className="font-medium text-slate-900">
                Daily threshold limit (USD / day):
              </label>
              <input
                id="daily-threshold-input"
                type="number"
                min={1}
                step={10}
                value={thresholdDraft}
                onChange={(e) => setThresholdDraft(e.target.value)}
                className="w-32 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums"
              />
              <button
                type="submit"
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Apply Limit
              </button>
              <button
                type="button"
                onClick={() => {
                  setCustomDailyThresholdUsd(null);
                  setIsEditingThreshold(false);
                }}
                className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                Reset Default
              </button>
              <button
                type="button"
                onClick={() => setIsEditingThreshold(false)}
                className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </form>
          )}
        </section>
      )}

      {isDailyThresholdExceeded && alertAcknowledged && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs"
        >
          <span className="inline-flex items-center gap-2 text-slate-900 tabular-nums">
            <AlertTriangle className="h-4 w-4 text-red-700 shrink-0" aria-hidden="true" />
            <span>
              Daily spend anomaly acknowledged:{' '}
              <strong className="font-mono text-red-800">
                {formatCurrency(dailySpendUsd)}/day
              </strong>{' '}
              vs. {formatCurrency(dailyThresholdUsd)}/day limit (+{dailyOveragePct.toFixed(1)}%)
            </span>
          </span>
          <button
            type="button"
            onClick={() => setAlertAcknowledged(false)}
            className="font-medium text-red-800 underline underline-offset-4 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Reopen alert
          </button>
        </div>
      )}

      {!isDailyThresholdExceeded && isEditingThreshold && (
        <form
          onSubmit={applyThresholdDraft}
          className="flex flex-wrap items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-4 py-3 text-xs"
        >
          <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <label htmlFor="daily-threshold-nominal-input" className="font-medium text-slate-900">
            Daily threshold limit (USD / day):
          </label>
          <input
            id="daily-threshold-nominal-input"
            type="number"
            min={1}
            step={10}
            value={thresholdDraft}
            onChange={(e) => setThresholdDraft(e.target.value)}
            className="w-32 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 tabular-nums"
          />
          <button
            type="submit"
            className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Apply Limit
          </button>
          <button
            type="button"
            onClick={() => {
              setCustomDailyThresholdUsd(null);
              setIsEditingThreshold(false);
            }}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            Reset Default
          </button>
          <button
            type="button"
            onClick={() => setIsEditingThreshold(false)}
            className="px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            Cancel
          </button>
        </form>
      )}

      {/* Workspace Control Strip */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> {segmentSummary}
            {!isDailyThresholdExceeded && (
              <>
                {' '}
                <span aria-hidden="true">·</span>{' '}
                <button
                  type="button"
                  onClick={openThresholdEditor}
                  className="font-mono text-emerald-700 underline-offset-4 hover:underline tabular-nums"
                >
                  Daily cap nominal ({formatCurrency(dailySpendUsd)} / {formatCurrency(dailyThresholdUsd)})
                </button>
              </>
            )}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            AI Spend &amp; Product Margin Ledger
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowWhatIfBranches((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              showWhatIfBranches
                ? 'border-teal-700 bg-teal-50 text-teal-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5 text-teal-700" />
            {showWhatIfBranches ? 'Hide What-If Branches' : 'What-If Simulator'}
          </button>

          <button
            type="button"
            onClick={() => setShowWeeklyDigest((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
              showWeeklyDigest
                ? 'border-teal-700 bg-teal-50 text-teal-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Mail className="h-3.5 w-3.5 text-teal-700" />
            {showWeeklyDigest ? 'Hide Weekly Summary' : 'Weekly Email Digest'}
          </button>

          <button
            type="button"
            onClick={handleExportLedgerCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
            title="Export current cost ledger and customer margin table as CSV"
          >
            {csvExported ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            )}
            {csvExported ? 'Exported CSV' : 'Export CSV'}
          </button>

          <button
            type="button"
            onClick={() => setShowRoiSimulator((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Calculator className="h-3.5 w-3.5 text-teal-700" />
            {showRoiSimulator ? 'Hide ROI Simulator' : 'ROI Simulator & API'}
          </button>

          <div
            role="group"
            aria-label="Environment filter"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1"
          >
            {(['all', 'production', 'staging'] as EnvironmentFilter[]).map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setEnvFilter(env)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  envFilter === env
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {env === 'all' ? 'All Envs' : env}
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Timeframe filter"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-1"
          >
            {(['7d', '30d', '90d'] as TimeframeFilter[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setTimeframe(tf)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  timeframe === tf
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {showRoiSimulator && (
        <RoiSimulator
          companyName={companyName}
          initialMonthlySpend={Math.round(totals.baseline)}
        />
      )}

      {showWhatIfBranches && (
        <WhatIfCostSimulator
          companyName={companyName}
          features={features}
          embedded
        />
      )}

      {showWeeklyDigest && (
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <WeeklyFinOpsSummaryGenerator
            companyName={companyName}
            features={features}
            blockedLoopTotalUsd={blockedLoopTotalUsd}
            onApplyFeaturePatch={onUpdateFeature}
            embedded
          />
        </div>
      )}

      <EnterpriseRoiRealizer companyName={companyName} features={features} />

      <CostAnomalyRuleEngine
        companyName={companyName}
        features={features}
        onApplyFeaturePatch={onUpdateFeature}
        onNavigate={onNavigate}
      />

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="ops-kpi-card rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Unoptimized Baseline</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.baseline)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCompactNumber(totals.calls)} calls <span aria-hidden="true">·</span> Frontier direct
          </p>
        </div>

        <div className="ops-kpi-card rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Net TokenOps Spend (Est.)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totals.optimized)}
          </p>
          <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 tabular-nums">
            <ArrowDownRight className="h-3.5 w-3.5" />
            -{savingsPct.toFixed(1)}% vs unoptimized baseline
          </p>
        </div>

        <div className="ops-kpi-card rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Verified Routing &amp; Cache Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(totals.savings)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {roiMultiple.toFixed(1)}x ROI on Growth ($299/mo)
          </p>
        </div>

        <div className="ops-kpi-card rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">
            Actual Billed (Stripe + AWS)
          </p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {reconciliation.totals.anyConnected
              ? formatCurrency(reconciliation.totals.actualUsd)
              : '—'}
          </p>
          <p
            className={`mt-1.5 font-mono text-xs tabular-nums ${
              !reconciliation.totals.anyConnected
                ? 'text-slate-500'
                : reconciliation.totals.varianceUsd > 0
                ? 'text-amber-700'
                : 'text-teal-700'
            }`}
          >
            {reconciliation.totals.anyConnected
              ? `${reconciliation.totals.varianceUsd >= 0 ? '+' : ''}${formatCurrency(
                  reconciliation.totals.varianceUsd
                )} (${reconciliation.totals.variancePct >= 0 ? '+' : ''}${reconciliation.totals.variancePct.toFixed(
                  1
                )}% vs est.)`
              : 'Connect Stripe or AWS Billing'}
          </p>
        </div>
      </div>

      {/* Actual vs. Estimated Billing Reconciliation Strip */}
      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white px-5 py-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
          <span className="font-semibold text-slate-900">
            Actual vs. Estimated Ledger Reconciliation
          </span>
          <span className="font-mono text-slate-600 tabular-nums">
            Stripe:{' '}
            <strong className="text-slate-900">
              {connectors.stripe.connected
                ? formatCurrency(reconciliation.totals.stripeActualUsd)
                : 'Paused'}
            </strong>
          </span>
          <span className="font-mono text-slate-600 tabular-nums">
            AWS Billing:{' '}
            <strong className="text-slate-900">
              {connectors.aws.connected
                ? formatCurrency(reconciliation.totals.awsActualUsd)
                : 'Paused'}
            </strong>
          </span>
          <span className="text-slate-500 tabular-nums">
            Blocked loops avoided: {formatCurrency(blockedLoopTotalUsd * multiplier)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!reconciliation.totals.anyConnected || isAnySyncing}
            onClick={() => triggerSync('all', features)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isAnySyncing ? 'animate-spin' : ''}`}
            />
            {isAnySyncing ? 'Syncing Billing...' : 'Sync Stripe & AWS'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('finopsconnector')}
            className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            FinOps Connector
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Daily Token Spend Trend Area Chart (Recharts, theme-aware gradients + 7d/30d/90d toggle) */}
      <DailySpendAreaChart
        dailySpendUsd={dailySpendUsd}
        dailyBaselineUsd={dailyBaselineUsd}
        dailyThresholdUsd={dailyThresholdUsd}
        dailyTokens={dailyTokens}
        companyName={companyName}
        initialRange={timeframe}
      />

      {/* Token Spend Distribution Pie Chart by Model Provider & Workflow Type (Recharts) */}
      <SpendDistributionPieChart
        rows={rows}
        timeframe={timeframe}
        multiplier={multiplier}
      />

      {/* Consumption Trend Line Chart (Recharts) */}
      <ConsumptionTrendChart
        timeframe={timeframe}
        baselineTotalUsd={totals.baseline}
        optimizedTotalUsd={totals.optimized}
      />

      {/* Cost Forecasting Engine (Linear Regression) */}
      <CostForecastingEngine
        monthlyBaselineUsd={totals.baseline / multiplier}
        monthlyOptimizedUsd={totals.optimized / multiplier}
        monthlyTokens={totals.monthlyTokens}
        onNavigate={onNavigate}
      />

      {/* Savings Breakdown Waterfall + Active Feature Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Optimization Waterfall ({timeframe.toUpperCase()})
              </h2>
              <p className="text-xs text-slate-500">
                Breakdown of gross frontier spend into net runtime cost across 4 levers
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('router')}
              className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Tune Policies
            </button>
          </div>

          <div className="mt-4 space-y-3">
            {waterfallItems.map((item) => {
              const absVal = Math.abs(item.amount);
              const widthPct = Math.max(2, (absVal / maxBar) * 100);
              const barColor =
                item.type === 'baseline'
                  ? 'bg-slate-300'
                  : item.type === 'net'
                  ? 'bg-slate-900'
                  : 'bg-teal-600';

              return (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span
                      className={`font-mono font-medium tabular-nums ${
                        item.type === 'saving' ? 'text-teal-700' : 'text-slate-900'
                      }`}
                    >
                      {item.type === 'saving'
                        ? `-${formatCurrency(absVal)}`
                        : formatCurrency(absVal)}
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                    <div
                      className={`h-full rounded-sm transition-all duration-200 ${barColor}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Feature Unit Economics Inspector */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Feature Unit Economics
            </h2>
            {selectedRow && (
              <span className="text-xs text-slate-500">
                {selectedRow.feature.workflowType} <span aria-hidden="true">·</span>{' '}
                {selectedRow.feature.environment}
              </span>
            )}
          </div>

          {selectedRow ? (
            <div className="mt-4 space-y-4">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {selectedRow.feature.featureName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Route: {selectedRow.cost.effectiveModelName}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 border-y border-slate-100 py-3">
                <div>
                  <p className="text-xs text-slate-500">
                    Baseline ({selectedRow.feature.unitMetricLabel})
                  </p>
                  <p className="mt-1 font-mono text-base font-medium text-slate-500 line-through tabular-nums">
                    ${selectedRow.cost.unitCostBaselineUsd.toFixed(5)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">
                    Optimized ({selectedRow.feature.unitMetricLabel})
                  </p>
                  <p className="mt-1 font-mono text-base font-semibold text-teal-700 tabular-nums">
                    ${selectedRow.cost.unitCostOptimizedUsd.toFixed(5)}
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Quality Parity (Shadow Eval)</span>
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {selectedRow.feature.qualityParityPct.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Avg Token Profile</span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    {selectedRow.feature.avgInputTokens.toLocaleString()} in /{' '}
                    {selectedRow.feature.avgOutputTokens.toLocaleString()} out
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Active Guardrails</span>
                  <span className="text-slate-700">
                    {selectedRow.feature.schemaGuardrail
                      ? 'JSON Schema + Escalation'
                      : 'Pass-through'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onSelectFeatureForRouter(selectedRow.feature.id);
                    onNavigate('router');
                  }}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  Edit Routing Policy
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('replay')}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Run Shadow Replay
                </button>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              No features match the current environment or search filter.
            </div>
          )}
        </div>
      </div>

      {/* High-Density Feature Attribution Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Feature-Level Cost Attribution
            </h2>
            <p className="text-xs text-slate-500">
              Click any row to inspect unit economics via x-tokenops-feature tags
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowActualComparison((v) => !v)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                showActualComparison
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {showActualComparison
                ? 'Actual vs. Est.: On'
                : 'Show Actual vs. Est.'}
            </button>

            <label className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter features..."
                className="w-44 rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </label>

            <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600">
              <SlidersHorizontal className="h-3.5 w-3.5 text-slate-400" />
              <select
                aria-label="Sort features"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="bg-transparent text-xs font-medium text-slate-700 focus:outline-none"
              >
                <option value="spend">Sort: Net Spend</option>
                <option value="savings">Sort: Savings</option>
                <option value="calls">Sort: Call Volume</option>
                <option value="parity">Sort: Quality Parity</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Feature / Workflow</th>
                <th className="px-4 py-2.5 font-medium">Active Route</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  <span className="inline-flex items-center gap-1">
                    Calls <ArrowUpDown className="h-3 w-3" />
                  </span>
                </th>
                <th className="px-4 py-2.5 text-right font-medium">Baseline</th>
                <th className="px-4 py-2.5 text-right font-medium">Estimated Spend</th>
                {showActualComparison && (
                  <>
                    <th className="px-4 py-2.5 text-right font-medium">
                      Actual Billed
                    </th>
                    <th className="px-4 py-2.5 text-right font-medium">
                      Variance
                    </th>
                  </>
                )}
                <th className="px-4 py-2.5 text-right font-medium">Saved</th>
                <th className="px-5 py-2.5 text-right font-medium">Quality Parity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={showActualComparison ? 9 : 7}
                    className="px-5 py-8 text-center text-slate-500"
                  >
                    No matching features found. Clear your search filter to restore all workloads.
                  </td>
                </tr>
              ) : (
                rows.map(({ feature, cost }) => {
                  const isSelected = selectedRow?.feature.id === feature.id;
                  const baselineModel = getModelById(feature.baselineModelId);
                  const targetModel = getModelById(feature.targetModelId);
                  const savedPct =
                    cost.baselineUsd > 0
                      ? (cost.totalSavingsUsd / cost.baselineUsd) * 100
                      : 0;
                  const rec = reconciliation.byFeatureId[feature.id];

                  return (
                    <tr
                      key={feature.id}
                      onClick={() => setSelectedFeatureId(feature.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900">
                          {feature.featureName}
                        </div>
                        <div className="text-slate-500">
                          {feature.workflowType} <span aria-hidden="true">·</span>{' '}
                          {feature.environment}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {feature.smartRoutingEnabled &&
                        targetModel.id !== baselineModel.id ? (
                          <span>
                            {targetModel.name}{' '}
                            <span className="text-slate-400">
                              (esc: {baselineModel.name})
                            </span>
                          </span>
                        ) : (
                          <span>{baselineModel.name}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                        {formatCompactNumber(feature.monthlyCalls * multiplier)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-slate-500 tabular-nums">
                        {formatCurrency(cost.baselineUsd)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatCurrency(cost.optimizedUsd)}
                      </td>
                      {showActualComparison && (
                        <>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {reconciliation.totals.anyConnected && rec
                              ? formatCurrency(rec.actualUsd)
                              : '—'}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums ${
                              !reconciliation.totals.anyConnected || !rec
                                ? 'text-slate-400'
                                : rec.varianceUsd > 0
                                ? 'text-amber-700'
                                : 'text-teal-700'
                            }`}
                          >
                            {reconciliation.totals.anyConnected && rec
                              ? `${rec.varianceUsd >= 0 ? '+' : ''}${rec.variancePct.toFixed(
                                  1
                                )}%`
                              : '—'}
                          </td>
                        </>
                      )}
                      <td className="px-4 py-3 text-right font-mono font-medium text-teal-700 tabular-nums">
                        {formatCurrency(cost.totalSavingsUsd)} ({savedPct.toFixed(0)}%)
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-slate-800 tabular-nums">
                        {feature.qualityParityPct.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Monthly Spend & Budget Alerts + Alert Routing + Policy Drift */}
      <BudgetAlerts
        currentMonthlySpend={Math.round(totals.optimized / multiplier)}
        features={features}
        onReevaluateFeatureRouting={(featureId, patch) => {
          if (onUpdateFeature) {
            onUpdateFeature(featureId, patch);
          }
        }}
        onSelectFeatureForRouter={onSelectFeatureForRouter}
        onNavigate={onNavigate}
      />
    </div>
  );
};

import React, { useMemo, useRef, useState } from 'react';
import { Check, FileSpreadsheet, Play, RotateCcw, Upload } from 'lucide-react';
import { DEFAULT_AUDIT_ITEMS, SAMPLE_BILLING_CSV } from '../data/mockData';
import { AuditLineItem, NavSection } from '../types/tokenops';
import { formatCompactNumber, formatCurrency } from '../utils/costCalculator';

interface WasteAuditToolProps {
  onApplyRecommendedPolicies: () => void;
  onNavigate: (section: NavSection) => void;
}

function parseBillingCsv(raw: string): { items: AuditLineItem[]; error: string | null } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      items: [],
      error: 'Include a header row and at least one billing line item.',
    };
  }

  const parsed: AuditLineItem[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 7) {
      return {
        items: [],
        error: `Row ${i + 1} needs 7 comma-separated columns: provider, model, feature, calls, input_tokens, output_tokens, spend_usd.`,
      };
    }
    const calls = Number(cols[3]);
    const inputTokens = Number(cols[4]);
    const outputTokens = Number(cols[5]);
    const spendUsd = Number(cols[6]);

    if (
      Number.isNaN(calls) ||
      Number.isNaN(inputTokens) ||
      Number.isNaN(outputTokens) ||
      Number.isNaN(spendUsd)
    ) {
      return {
        items: [],
        error: `Row ${i + 1} contains non-numeric values in calls, tokens, or spend_usd.`,
      };
    }

    parsed.push({
      provider: cols[0],
      model: cols[1],
      feature: cols[2],
      calls,
      inputTokens,
      outputTokens,
      spendUsd,
    });
  }

  return { items: parsed, error: null };
}

export const WasteAuditTool: React.FC<WasteAuditToolProps> = ({
  onApplyRecommendedPolicies,
  onNavigate,
}) => {
  const [csvText, setCsvText] = useState(SAMPLE_BILLING_CSV);
  const [items, setItems] = useState<AuditLineItem[]>(DEFAULT_AUDIT_ITEMS);
  const [parseError, setParseError] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const analysis = useMemo(() => {
    const totalSpend = items.reduce((sum, item) => sum + item.spendUsd, 0);
    const totalCalls = items.reduce((sum, item) => sum + item.calls, 0);

    const rowBreakdowns = items.map((item) => {
      const lowerModel = item.model.toLowerCase();
      const lowerFeature = item.feature.toLowerCase();
      const isFrontier =
        lowerModel.includes('4o') ||
        lowerModel.includes('sonnet') ||
        lowerModel.includes('pro') ||
        lowerModel.includes('opus');
      const isComplexAgent =
        lowerFeature.includes('agent') ||
        lowerFeature.includes('dispute') ||
        lowerFeature.includes('redline');

      // Realistic recoverable waste estimates
      const overProvisionedSavings =
        isFrontier && !isComplexAgent ? item.spendUsd * 0.44 : item.spendUsd * 0.08;
      const prefixCacheSavings = item.spendUsd * 0.12;
      const semanticDupSavings = isComplexAgent
        ? item.spendUsd * 0.04
        : item.spendUsd * 0.14;
      const contextBloatSavings = item.spendUsd * 0.06;

      const totalRowSavings = Math.min(
        item.spendUsd * 0.78,
        overProvisionedSavings +
          prefixCacheSavings +
          semanticDupSavings +
          contextBloatSavings
      );

      const recommendation =
        isFrontier && !isComplexAgent
          ? 'Route 80% traffic to Flash/Mini + Prefix Cache'
          : isComplexAgent
          ? 'Keep Frontier + Enable Loop Cap & Prefix Cache'
          : 'Enable Semantic Cache + Batch API';

      return {
        item,
        overProvisionedSavings,
        prefixCacheSavings,
        semanticDupSavings,
        contextBloatSavings,
        totalRowSavings,
        recommendation,
      };
    });

    const overProvisionedTotal = rowBreakdowns.reduce(
      (s, r) => s + r.overProvisionedSavings,
      0
    );
    const prefixTotal = rowBreakdowns.reduce(
      (s, r) => s + r.prefixCacheSavings,
      0
    );
    const semanticTotal = rowBreakdowns.reduce(
      (s, r) => s + r.semanticDupSavings,
      0
    );
    const loopBloatTotal = rowBreakdowns.reduce(
      (s, r) => s + r.contextBloatSavings,
      0
    );
    const monthlySavings = rowBreakdowns.reduce(
      (s, r) => s + r.totalRowSavings,
      0
    );
    const annualizedSavings = monthlySavings * 12;
    const growthPlanCost = 299;
    const paybackMultiple = monthlySavings / growthPlanCost;

    return {
      totalSpend,
      totalCalls,
      monthlySavings,
      annualizedSavings,
      paybackMultiple,
      levers: [
        {
          name: 'Over-Provisioned Frontier Models',
          detail: 'Classification, evals, and extraction running on GPT-4o / Sonnet',
          amount: overProvisionedTotal,
        },
        {
          name: 'Semantic & Exact Query Duplicates',
          detail: 'Repeated support/triage queries without vector cache deduplication',
          amount: semanticTotal,
        },
        {
          name: 'Uncached System Prompts & Tool Schemas',
          detail: 'Dynamic variables placed before static instructions breaking prefix cache',
          amount: prefixTotal,
        },
        {
          name: 'Context Bloat & Retry Loops',
          detail: 'Oversized RAG chunks and unthrottled agent retries',
          amount: loopBloatTotal,
        },
      ],
      rowBreakdowns,
    };
  }, [items]);

  const handleRunAudit = () => {
    const result = parseBillingCsv(csvText);
    if (result.error) {
      setParseError(result.error);
      return;
    }
    setParseError(null);
    setItems(result.items);
    setApplied(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result ?? '');
      setCsvText(content);
      const result = parseBillingCsv(content);
      if (result.error) {
        setParseError(result.error);
      } else {
        setParseError(null);
        setItems(result.items);
        setApplied(false);
      }
    };
    reader.readAsText(file);
  };

  const handleApplyPolicies = () => {
    onApplyRecommendedPolicies();
    setApplied(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            PLG Acquisition Wedge <span aria-hidden="true">·</span> Keyless 60-Second Diagnostic
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            30-Day Token Waste Audit
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Billing CSV
          </button>
          <button
            type="button"
            onClick={handleApplyPolicies}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            {applied ? <Check className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {applied ? 'Policies Applied' : 'Apply Recommended Policies'}
          </button>
        </div>
      </div>

      {/* Scorecard Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Audited 30-Day Spend</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(analysis.totalSpend, 2)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCompactNumber(analysis.totalCalls)} API requests parsed
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Recoverable Monthly Waste</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            {formatCurrency(analysis.monthlySavings, 0)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {analysis.totalSpend > 0
              ? `${((analysis.monthlySavings / analysis.totalSpend) * 100).toFixed(1)}% immediate reduction`
              : '0% reduction'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Projected Annual Savings</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(analysis.annualizedSavings, 0)}/yr
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Zero frontier consulting retainer required
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Self-Funding Payback</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {analysis.paybackMultiple.toFixed(1)}x ROI
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Versus Growth Plan ($299/mo)
          </p>
        </div>
      </div>

      {/* Input + 4-Lever Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-slate-500" />
              <h2 className="text-base font-semibold text-slate-900">
                Billing Export Input (CSV)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setCsvText(SAMPLE_BILLING_CSV);
                setItems(DEFAULT_AUDIT_ITEMS);
                setParseError(null);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              Load Sample Export
            </button>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            Paste exported provider usage rows (`provider,model,feature,calls,input_tokens,output_tokens,spend_usd`) or upload a file to recalculate waste.
          </p>

          <textarea
            aria-label="Billing CSV input"
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={7}
            className="mt-3 w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-800 focus:border-teal-600 focus:bg-white focus:outline-none"
          />

          {parseError && (
            <p className="mt-2 text-xs font-medium text-red-600">{parseError}</p>
          )}

          <div className="mt-3 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleRunAudit}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              Recalculate Waste Scorecard
            </button>
            {applied && (
              <button
                type="button"
                onClick={() => onNavigate('router')}
                className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap shrink-0"
              >
                Inspect Active Policies in Smart Router
              </button>
            )}
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-base font-semibold text-slate-900">
              Recoverable Savings by Optimization Lever
            </h2>
            <p className="text-xs text-slate-500">
              How TokenOps Atlas turns passive spend data into immediate margin recovery
            </p>
          </div>

          <div className="mt-4 divide-y divide-slate-100">
            {analysis.levers.map((lever) => {
              const share =
                analysis.monthlySavings > 0
                  ? (lever.amount / analysis.monthlySavings) * 100
                  : 0;
              return (
                <div key={lever.name} className="py-3 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="text-sm font-medium text-slate-900">
                      {lever.name}
                    </span>
                    <span className="font-mono text-sm font-semibold text-teal-700 tabular-nums">
                      +{formatCurrency(lever.amount, 0)}/mo
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-4 text-xs text-slate-500">
                    <span>{lever.detail}</span>
                    <span className="font-mono tabular-nums">{share.toFixed(0)}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Line-Item Recommendations Table */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Workload-Level Recommendations
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Feature</th>
                <th className="px-4 py-2.5 font-medium">Current Model</th>
                <th className="px-4 py-2.5 text-right font-medium">Monthly Spend</th>
                <th className="px-4 py-2.5 text-right font-medium">Est. Monthly Savings</th>
                <th className="px-5 py-2.5 font-medium">Recommended Policy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analysis.rowBreakdowns.map(({ item, totalRowSavings, recommendation }) => (
                <tr key={`${item.provider}-${item.feature}`} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{item.feature}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {item.provider} <span aria-hidden="true">·</span> {item.model}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {formatCurrency(item.spendUsd, 2)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                    {formatCurrency(totalRowSavings, 0)}/mo
                  </td>
                  <td className="px-5 py-3 text-slate-700">{recommendation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

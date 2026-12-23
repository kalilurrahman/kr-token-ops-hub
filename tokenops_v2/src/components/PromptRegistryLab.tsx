import React, { useMemo, useState } from "react";
import { Check, Cpu, GitPullRequest, RotateCcw } from "lucide-react";
import { PROMPT_RECORDS } from "../data/mockData";
import { FeaturePolicy, PromptVersionRecord } from "../types/tokenops";
import { formatCompactNumber, formatCurrency } from "../utils/costCalculator";

interface PromptRegistryLabProps {
  features: FeaturePolicy[];
  onApplyPromptSavings: (featureName: string, optimizedTokens: number) => void;
}

export const PromptRegistryLab: React.FC<PromptRegistryLabProps> = ({
  features,
  onApplyPromptSavings,
}) => {
  const [records, setRecords] = useState<PromptVersionRecord[]>(PROMPT_RECORDS);
  const [selectedId, setSelectedId] = useState<string>(PROMPT_RECORDS[0].id);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  interface FeedbackItem {
    id: string;
    promptSnippet: string;
    outputSnippet: string;
    label: "Helpful" | "Unhelpful" | "Unrated";
    timestamp: string;
  }
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([
    {
      id: "fb-1",
      promptSnippet: "Summarize customer churn risk for Enterprise account Acme Corp.",
      outputSnippet: "Risk score: 0.12 (Low churn risk, expansion candidate).",
      label: "Helpful",
      timestamp: "Today 08:30 UTC",
    },
    {
      id: "fb-2",
      promptSnippet: "Extract billing address from unstructured invoice PDF #9981.",
      outputSnippet: "Address parsing failed due to multi-column OCR artifact.",
      label: "Unhelpful",
      timestamp: "Today 09:04 UTC",
    },
  ]);

  const handleTagFeedback = (id: string, label: "Helpful" | "Unhelpful") => {
    setFeedbackList((prev) => prev.map((f) => (f.id === id ? { ...f, label } : f)));
    setStatusNotice(
      `Tagged output as "${label}". Saved to labeled dataset for fine-tuning pipeline training.`,
    );
  };

  // Batch Processing Estimator State
  const [batchDiscountPct, setBatchDiscountPct] = useState<number>(50);
  const [batchEligibleSharePct, setBatchEligibleSharePct] = useState<number>(35);

  const activeRecord = useMemo(
    () => records.find((r) => r.id === selectedId) ?? records[0],
    [records, selectedId],
  );

  const matchedFeature = useMemo(
    () =>
      features.find(
        (f) =>
          f.id === activeRecord.featureId ||
          f.featureName.toLowerCase() === activeRecord.featureName.toLowerCase(),
      ) ?? features[0],
    [features, activeRecord],
  );

  const tokenDelta = activeRecord.unoptimizedTokens - activeRecord.optimizedTokens;
  const tokenReductionPct =
    activeRecord.unoptimizedTokens > 0 ? (tokenDelta / activeRecord.unoptimizedTokens) * 100 : 0;

  const monthlyCalls = matchedFeature?.monthlyCalls ?? 150000;
  // Estimate $2.50/1M frontier input + prefix caching uplift
  const projectedMonthlySavingsUsd =
    ((monthlyCalls * tokenDelta) / 1_000_000) * 2.5 * (activeRecord.canaryTrafficPct / 100);

  const fullRolloutSavingsUsd = ((monthlyCalls * tokenDelta) / 1_000_000) * 2.5;

  // Batch Processing Savings Estimate Calculation
  const batchEstimates = useMemo(() => {
    const totalMonthlySpend = ((monthlyCalls * activeRecord.optimizedTokens) / 1_000_000) * 2.5;
    const batchEligibleSpend = totalMonthlySpend * (batchEligibleSharePct / 100);
    const monthlyBatchSavingsUsd = batchEligibleSpend * (batchDiscountPct / 100);
    const annualBatchSavingsUsd = monthlyBatchSavingsUsd * 12;

    return {
      totalMonthlySpend,
      batchEligibleSpend,
      monthlyBatchSavingsUsd,
      annualBatchSavingsUsd,
    };
  }, [monthlyCalls, activeRecord.optimizedTokens, batchEligibleSharePct, batchDiscountPct]);

  const updateCanaryPct = (pct: number) => {
    setRecords((prev) =>
      prev.map((r) => (r.id === activeRecord.id ? { ...r, canaryTrafficPct: pct } : r)),
    );
    setStatusNotice(null);
  };

  const handlePromoteFull = () => {
    updateCanaryPct(100);
    onApplyPromptSavings(activeRecord.featureName, activeRecord.optimizedTokens);
    setStatusNotice(
      `Promoted ${activeRecord.canaryVersion} to 100% production traffic and synced token profile.`,
    );
  };

  const handleRollback = () => {
    updateCanaryPct(0);
    setStatusNotice(
      `Rolled back traffic to stable ${activeRecord.activeVersion} (<1s edge propagation).`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            Product Operations Release Control <span aria-hidden="true">·</span> Prefix Caching
            &amp; Batch Offloading
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Prompt Registry &amp; Canary Rollouts
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select prompt template"
            value={activeRecord.id}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setStatusNotice(null);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {records.map((r) => (
              <option key={r.id} value={r.id}>
                {r.featureName} ({r.activeVersion} -&gt; {r.canaryVersion})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleRollback}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Rollback ({activeRecord.activeVersion})
          </button>

          <button
            type="button"
            onClick={handlePromoteFull}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Check className="h-3.5 w-3.5" />
            Promote Canary (100%)
          </button>
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs font-medium text-teal-900">
          {statusNotice}
        </div>
      )}

      {/* 4-Column Metric Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Prompt Token Compression</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            -{tokenDelta} tok (-{tokenReductionPct.toFixed(0)}%)
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {activeRecord.unoptimizedTokens.toLocaleString()} -&gt;{" "}
            {activeRecord.optimizedTokens.toLocaleString()} tokens/call
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Prefix Cache Hit Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {activeRecord.prefixCacheHitPct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Static instructions pinned before variables
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Canary Split</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {activeRecord.canaryTrafficPct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {activeRecord.canaryVersion} <span aria-hidden="true">·</span>{" "}
            {activeRecord.schemaPassRate.toFixed(1)}% schema pass
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Projected Monthly Impact</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            +{formatCurrency(projectedMonthlySavingsUsd, 0)}/mo
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCurrency(fullRolloutSavingsUsd, 0)}/mo at 100% (
            {formatCompactNumber(monthlyCalls)} calls)
          </p>
        </div>
      </div>

      {/* Batch Processing Savings Estimator Module */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <Cpu className="h-5 w-5 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Batch Processing Savings Estimator ({activeRecord.featureName})
          </h2>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-6">
            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="batch-share" className="font-medium text-slate-700">
                  Asynchronous / Batch-Eligible Workload Share
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {batchEligibleSharePct}% of traffic
                </span>
              </div>
              <input
                id="batch-share"
                type="range"
                min={10}
                max={90}
                step={5}
                value={batchEligibleSharePct}
                onChange={(e) => setBatchEligibleSharePct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Non-realtime jobs (evals, digests, bulk extractions) offloaded to 24-hr batch
                queues.
              </p>
            </div>

            <div>
              <div className="flex justify-between text-xs">
                <label htmlFor="batch-disc" className="font-medium text-slate-700">
                  Provider Batch Discount Rate
                </label>
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  {batchDiscountPct}% discount
                </span>
              </div>
              <input
                id="batch-disc"
                type="range"
                min={25}
                max={75}
                step={5}
                value={batchDiscountPct}
                onChange={(e) => setBatchDiscountPct(Number(e.target.value))}
                className="mt-2 w-full accent-teal-700"
              />
            </div>
          </div>

          <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-5 lg:col-span-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-800">
                Batch Offload Financial Impact
              </p>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">Monthly Batch Savings</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-teal-700 tabular-nums">
                    {formatCurrency(batchEstimates.monthlyBatchSavingsUsd, 0)}/mo
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Annualized Savings</p>
                  <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {formatCurrency(batchEstimates.annualBatchSavingsUsd, 0)} / yr
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-teal-200/60 pt-3 text-xs text-slate-600">
              By routing {batchEligibleSharePct}% of {activeRecord.featureName} calls through
              TokenOps async batch queues, you capture an additional {batchDiscountPct}% off
              standard inference rates without altering prompt quality.
            </div>
          </div>
        </div>
      </div>

      {/* Canary Traffic Controller + GitHub PR Cost Check */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-900">Canary Traffic Splitter</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Gradually shift live production requests from {activeRecord.activeVersion} to{" "}
            {activeRecord.canaryVersion}
          </p>

          <div className="mt-4">
            <div className="flex justify-between text-xs">
              <span className="font-medium text-slate-700">
                Canary Allocation ({activeRecord.canaryVersion})
              </span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {activeRecord.canaryTrafficPct}%
              </span>
            </div>
            <input
              aria-label="Canary traffic percentage"
              type="range"
              min={0}
              max={100}
              step={5}
              value={activeRecord.canaryTrafficPct}
              onChange={(e) => updateCanaryPct(Number(e.target.value))}
              className="mt-2 w-full accent-teal-700"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              {[0, 10, 25, 50, 100].map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => updateCanaryPct(pct)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium tabular-nums whitespace-nowrap shrink-0 ${
                    activeRecord.canaryTrafficPct === pct
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  {pct === 0 ? "0% (Off)" : `${pct}%`}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Automated GitHub PR Cost Diff Preview */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <GitPullRequest className="h-4 w-4 text-teal-700" />
              <h2 className="text-base font-semibold text-slate-900">
                GitHub Action: PR Cost Impact Check
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500">
              {activeRecord.prNumber} <span aria-hidden="true">·</span> @{activeRecord.prAuthor}
            </span>
          </div>

          <p className="mt-3 text-xs font-medium text-slate-900">{activeRecord.prTitle}</p>

          <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 space-y-1.5">
            <p className="font-semibold text-slate-900">
              TokenOps CI Check — Cost &amp; Regression Estimate
            </p>
            <p>
              • Prompt Tokens: {activeRecord.unoptimizedTokens} -&gt; {activeRecord.optimizedTokens}{" "}
              ({-tokenReductionPct.toFixed(1)}%)
            </p>
            <p>• Est. Monthly Savings at 100%: {formatCurrency(fullRolloutSavingsUsd, 0)}/mo</p>
            <p>
              • Staging Replay (250 traces): {activeRecord.schemaPassRate.toFixed(1)}% JSON schema
              pass (Passed gate)
            </p>
          </div>
        </div>
      </div>

      {/* Side-by-Side Prompt & Prefix Structure Diff */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-semibold text-slate-900">
            Prompt Prefix Restructuring Diff
          </h2>
          <p className="text-xs text-slate-500">
            Moving dynamic variables out of the leading lines unlocks provider-native prompt caching
            discounts
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Active {activeRecord.activeVersion} · {activeRecord.unoptimizedTokens} tokens ·
              Dynamic header breaks cache
            </p>
            <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-700 whitespace-pre-wrap">
              {activeRecord.unoptimizedPrompt}
            </pre>
          </div>

          <div>
            <p className="text-xs font-medium text-teal-700">
              Canary {activeRecord.canaryVersion} · {activeRecord.optimizedTokens} tokens · Static
              prefix ({activeRecord.prefixCacheHitPct}% hit rate)
            </p>
            <pre className="mt-2 overflow-x-auto rounded-md border border-teal-200 bg-teal-50/30 p-4 font-mono text-xs leading-relaxed text-slate-900 whitespace-pre-wrap">
              {activeRecord.optimizedPrompt}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};

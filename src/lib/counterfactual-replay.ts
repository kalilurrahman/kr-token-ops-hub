import type { TokenRun } from "@/types/token-tracker.types";

/**
 * Browser-safe Historical Run Counterfactual Replay Engine.
 * Replays actual logged Agent Run Tracker entries (or sample fleet runs when empty)
 * against alternate hosted models, prompt cache hit rates, batch offload, and output caps.
 */

export interface CounterfactualReplayConfig {
  targetModelId: string;
  targetModelName: string;
  targetInputPricePerMtok: number | null;
  targetOutputPricePerMtok: number | null;
  targetCachedInputPricePerMtok: number | null;
  targetCacheHitPct: number;
  batchSharePct: number;
  batchDiscountPct: number;
  outputCapReductionPct: number;
  enterpriseDiscountPct: number;
  runsPerMonthMultiplier: number;
}

export interface CounterfactualRunDiff {
  id: string;
  name: string;
  workload: string;
  runDate: string;
  originalModel: string;
  originalCostUsd: number;
  counterfactualCostUsd: number;
  deltaUsd: number;
  savingsPct: number;
  totalTokens: number;
  isRegression: boolean;
}

export interface WorkloadCounterfactualSummary {
  workload: string;
  runCount: number;
  originalCostUsd: number;
  counterfactualCostUsd: number;
  savingsUsd: number;
  savingsPct: number;
}

export interface CounterfactualReplayResult {
  pricingAvailable: boolean;
  runCount: number;
  totalOriginalCostUsd: number;
  totalCounterfactualCostUsd: number;
  totalSavingsUsd: number;
  savingsPct: number;
  projectedMonthlySavingsUsd: number;
  regressionCount: number;
  runs: CounterfactualRunDiff[];
  byWorkload: WorkloadCounterfactualSummary[];
}

export const SAMPLE_COUNTERFACTUAL_RUNS: readonly TokenRun[] = [
  {
    id: "sample-cf-1",
    name: "Support triage batch #41",
    workload: "Customer Support Triage",
    runDate: "2026-12-18",
    model: "Claude Opus 4.6",
    actual: { input: 2_850_000, cachedInput: 420_000, output: 310_000 },
    baseline: { input: 2_850_000, cachedInput: 0, output: 310_000 },
    actualCostUsd: 48.2,
    baselineCostUsd: 54.0,
    baselineMode: "per-run",
    controls: "Basic system prompt",
    findings: "Low cache hit rate due to request timestamp in header",
    source: "manual",
    createdAt: "2026-12-18T10:00:00Z",
    updatedAt: "2026-12-18T10:00:00Z",
  },
  {
    id: "sample-cf-2",
    name: "Contract clause extraction",
    workload: "Legal Document Extraction",
    runDate: "2026-12-19",
    model: "GPT-5.4",
    actual: { input: 4_100_000, cachedInput: 600_000, output: 480_000 },
    baseline: { input: 4_100_000, cachedInput: 0, output: 480_000 },
    actualCostUsd: 39.6,
    baselineCostUsd: 44.8,
    baselineMode: "per-run",
    controls: "Sync API calls",
    findings: "Eligible for 24h Batch API and structured JSON output caps",
    source: "manual",
    createdAt: "2026-12-19T14:00:00Z",
    updatedAt: "2026-12-19T14:00:00Z",
  },
  {
    id: "sample-cf-3",
    name: "PR code review agent",
    workload: "Autonomous Code Review",
    runDate: "2026-12-20",
    model: "Claude Sonnet 4.6",
    actual: { input: 3_600_000, cachedInput: 900_000, output: 410_000 },
    baseline: { input: 3_600_000, cachedInput: 0, output: 410_000 },
    actualCostUsd: 16.4,
    baselineCostUsd: 19.8,
    baselineMode: "per-run",
    controls: "Partial repo prefix cache",
    findings: "Verbose markdown explanations inflating output tokens",
    source: "trace-adviser",
    createdAt: "2026-12-20T09:00:00Z",
    updatedAt: "2026-12-20T09:00:00Z",
  },
  {
    id: "sample-cf-4",
    name: "Nightly catalog enrichment",
    workload: "Catalog Enrichment",
    runDate: "2026-12-21",
    model: "GPT-5.4",
    actual: { input: 5_200_000, cachedInput: 250_000, output: 690_000 },
    baseline: { input: 5_200_000, cachedInput: 0, output: 690_000 },
    actualCostUsd: 52.8,
    baselineCostUsd: 56.1,
    baselineMode: "per-run",
    controls: "No batching",
    findings: "100% async workload running on synchronous frontier tier",
    source: "manual",
    createdAt: "2026-12-21T22:00:00Z",
    updatedAt: "2026-12-21T22:00:00Z",
  },
];

export function replayHistoricalRuns(
  runs: readonly TokenRun[],
  config: CounterfactualReplayConfig,
): CounterfactualReplayResult {
  if (config.targetInputPricePerMtok === null || config.targetOutputPricePerMtok === null) {
    return {
      pricingAvailable: false,
      runCount: runs.length,
      totalOriginalCostUsd: runs.reduce((acc, r) => acc + Math.max(0, r.actualCostUsd), 0),
      totalCounterfactualCostUsd: 0,
      totalSavingsUsd: 0,
      savingsPct: 0,
      projectedMonthlySavingsUsd: 0,
      regressionCount: 0,
      runs: [],
      byWorkload: [],
    };
  }

  const cacheHitRatio = Math.min(0.95, Math.max(0, config.targetCacheHitPct / 100));
  const batchShare = Math.min(1, Math.max(0, config.batchSharePct / 100));
  const batchDiscount = Math.min(0.75, Math.max(0, config.batchDiscountPct / 100));
  const outputReduction = Math.min(0.7, Math.max(0, config.outputCapReductionPct / 100));
  const edpMultiplier = 1 - Math.min(0.6, Math.max(0, config.enterpriseDiscountPct / 100));
  const batchMultiplier = 1 - batchShare * batchDiscount;
  const monthlyMult = Math.max(1, config.runsPerMonthMultiplier);

  const inRate = Math.max(0, config.targetInputPricePerMtok);
  const outRate = Math.max(0, config.targetOutputPricePerMtok);
  const cachedRate =
    config.targetCachedInputPricePerMtok !== null
      ? Math.max(0, config.targetCachedInputPricePerMtok)
      : inRate * 0.25;

  let totalOriginalCostUsd = 0;
  let totalCounterfactualCostUsd = 0;
  let regressionCount = 0;
  const workloadMap = new Map<string, { runCount: number; orig: number; cf: number }>();

  const diffs: CounterfactualRunDiff[] = runs.map((run) => {
    const orig = Math.max(0, run.actualCostUsd);
    const totalInput = Math.max(0, run.actual.input);
    const totalOutput = Math.max(0, run.actual.output);

    const effectiveCachedInput = totalInput * cacheHitRatio;
    const effectiveUncachedInput = Math.max(0, totalInput - effectiveCachedInput);
    const effectiveOutput = totalOutput * (1 - outputReduction);

    const rawCounterfactual =
      (effectiveUncachedInput / 1_000_000) * inRate +
      (effectiveCachedInput / 1_000_000) * cachedRate +
      (effectiveOutput / 1_000_000) * outRate;

    const counterfactualCostUsd = rawCounterfactual * edpMultiplier * batchMultiplier;
    const deltaUsd = orig - counterfactualCostUsd;
    const savingsPct = orig > 0 ? (deltaUsd / orig) * 100 : 0;
    const isRegression = deltaUsd < -0.005;
    if (isRegression) regressionCount += 1;

    totalOriginalCostUsd += orig;
    totalCounterfactualCostUsd += counterfactualCostUsd;

    const wlKey = run.workload.trim() || "General";
    const existing = workloadMap.get(wlKey) ?? { runCount: 0, orig: 0, cf: 0 };
    existing.runCount += 1;
    existing.orig += orig;
    existing.cf += counterfactualCostUsd;
    workloadMap.set(wlKey, existing);

    return {
      id: run.id,
      name: run.name,
      workload: wlKey,
      runDate: run.runDate,
      originalModel: run.model || "Logged model",
      originalCostUsd: orig,
      counterfactualCostUsd,
      deltaUsd,
      savingsPct,
      totalTokens: totalInput + totalOutput,
      isRegression,
    };
  });

  const totalSavingsUsd = totalOriginalCostUsd - totalCounterfactualCostUsd;
  const savingsPct = totalOriginalCostUsd > 0 ? (totalSavingsUsd / totalOriginalCostUsd) * 100 : 0;

  const byWorkload: WorkloadCounterfactualSummary[] = [...workloadMap.entries()]
    .map(([workload, stats]) => {
      const savingsUsd = stats.orig - stats.cf;
      return {
        workload,
        runCount: stats.runCount,
        originalCostUsd: stats.orig,
        counterfactualCostUsd: stats.cf,
        savingsUsd,
        savingsPct: stats.orig > 0 ? (savingsUsd / stats.orig) * 100 : 0,
      };
    })
    .sort((a, b) => b.savingsUsd - a.savingsUsd);

  return {
    pricingAvailable: true,
    runCount: runs.length,
    totalOriginalCostUsd,
    totalCounterfactualCostUsd,
    totalSavingsUsd,
    savingsPct,
    projectedMonthlySavingsUsd: totalSavingsUsd * monthlyMult,
    regressionCount,
    runs: diffs.sort((a, b) => b.deltaUsd - a.deltaUsd),
    byWorkload,
  };
}

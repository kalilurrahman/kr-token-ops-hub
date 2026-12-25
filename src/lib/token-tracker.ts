import type {
  TokenRun,
  TokenUsage,
  TrackerSummary,
  TrackerTrendPoint,
} from "@/types/token-tracker.types";

export const EMPTY_USAGE: TokenUsage = { input: 0, cachedInput: 0, output: 0 };

export function createEmptyTokenRun(): TokenRun {
  const now = new Date().toISOString();
  return {
    id: "",
    name: "",
    workload: "",
    runDate: now.slice(0, 10),
    model: "",
    actual: { ...EMPTY_USAGE },
    baseline: { ...EMPTY_USAGE },
    actualCostUsd: 0,
    baselineCostUsd: 0,
    baselineMode: "per-run",
    controls: "",
    findings: "",
    source: "manual",
    createdAt: now,
    updatedAt: now,
  };
}

export function totalTokens(usage: TokenUsage): number {
  return usage.input + usage.output;
}

export function previousRunBaseline(previous: TokenRun) {
  return {
    baselineMode: "previous-run" as const,
    baseline: { ...previous.actual },
    baselineCostUsd: previous.actualCostUsd,
    baselineReference: previous.id,
  };
}

export function summarizeTokenRuns(runs: readonly TokenRun[]): TrackerSummary {
  const totals = runs.reduce(
    (sum, run) => ({
      actualTokens: sum.actualTokens + totalTokens(run.actual),
      baselineTokens: sum.baselineTokens + totalTokens(run.baseline),
      actualCostUsd: sum.actualCostUsd + run.actualCostUsd,
      baselineCostUsd: sum.baselineCostUsd + run.baselineCostUsd,
    }),
    { actualTokens: 0, baselineTokens: 0, actualCostUsd: 0, baselineCostUsd: 0 },
  );
  const savingsUsd = totals.baselineCostUsd - totals.actualCostUsd;
  return {
    runs: runs.length,
    ...totals,
    savedTokens: totals.baselineTokens - totals.actualTokens,
    savingsUsd,
    savingsPercent: totals.baselineCostUsd > 0 ? (savingsUsd / totals.baselineCostUsd) * 100 : null,
  };
}

export function buildTokenRunTrend(runs: readonly TokenRun[]): TrackerTrendPoint[] {
  let cumulativeSavingsUsd = 0;
  let cumulativeSavedTokens = 0;
  return [...runs]
    .sort((a, b) => a.runDate.localeCompare(b.runDate) || a.createdAt.localeCompare(b.createdAt))
    .map((run) => {
      const savings = run.baselineCostUsd - run.actualCostUsd;
      const savedTokens = totalTokens(run.baseline) - totalTokens(run.actual);
      cumulativeSavingsUsd += savings;
      cumulativeSavedTokens += savedTokens;
      return {
        id: run.id,
        label: `${run.runDate.slice(5)} · ${run.name}`,
        runDate: run.runDate,
        actualTokens: totalTokens(run.actual),
        baselineTokens: totalTokens(run.baseline),
        actualCostUsd: run.actualCostUsd,
        baselineCostUsd: run.baselineCostUsd,
        cumulativeSavingsUsd,
        cumulativeSavedTokens,
      };
    });
}

export function tokenRunsToCsv(runs: readonly TokenRun[]): string {
  const headers = [
    "Run date",
    "Run name",
    "Workload",
    "Model",
    "Actual input tokens",
    "Actual cached input tokens",
    "Actual output tokens",
    "Baseline input tokens",
    "Baseline cached input tokens",
    "Baseline output tokens",
    "Actual cost USD",
    "Baseline cost USD",
    "Baseline method",
    "Baseline reference",
    "Linked initiative ID",
    "Cost savings USD",
    "Token savings",
    "Controls applied",
    "Source",
    "Findings",
  ];
  const rows = runs.map((run) => [
    run.runDate,
    run.name,
    run.workload,
    run.model,
    run.actual.input,
    run.actual.cachedInput,
    run.actual.output,
    run.baseline.input,
    run.baseline.cachedInput,
    run.baseline.output,
    run.actualCostUsd,
    run.baselineCostUsd,
    run.baselineMode ?? "per-run",
    run.baselineReference ?? "",
    run.initiativeId ?? "",
    run.baselineCostUsd - run.actualCostUsd,
    totalTokens(run.baseline) - totalTokens(run.actual),
    run.controls,
    run.source,
    run.findings,
  ]);
  const cell = (value: string | number) => {
    const raw = String(value);
    const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return [headers, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
}

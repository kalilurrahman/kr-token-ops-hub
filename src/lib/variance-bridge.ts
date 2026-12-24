/**
 * Browser-safe Cost Variance Bridge Waterfall engine for CFO QBRs.
 * Decomposes Budget/Plan -> Actual Spend into Volume, Model Mix, Context/Reasoning Overruns,
 * Retry/Loop Waste, Prompt Cache Savings, and Batch/Tiering Savings with an exact balancing bar.
 */

export interface VarianceBridgeInput {
  periodLabel: string;
  plannedBudgetUsd: number;
  actualSpendUsd: number;
  volumeGrowthDeltaUsd: number;
  modelMixDeltaUsd: number;
  cliffAndReasoningDeltaUsd: number;
  retryLoopWasteUsd: number;
  promptCacheSavingsUsd: number;
  batchAndRoutingSavingsUsd: number;
}

export interface VarianceBridgeStep {
  id: string;
  label: string;
  deltaUsd: number;
  baseUsd: number;
  heightUsd: number;
  kind: "anchor" | "increase" | "decrease";
  cumulativeUsd: number;
}

export interface VarianceBridgeResult {
  totalVarianceUsd: number;
  totalVariancePct: number;
  unexplainedResidualUsd: number;
  steps: VarianceBridgeStep[];
}

export function buildVarianceBridge(input: VarianceBridgeInput): VarianceBridgeResult {
  const plan = Math.max(0, Number.isFinite(input.plannedBudgetUsd) ? input.plannedBudgetUsd : 0);
  const actual = Math.max(0, Number.isFinite(input.actualSpendUsd) ? input.actualSpendUsd : 0);

  const drivers: { id: string; label: string; delta: number }[] = [
    { id: "volume", label: "Volume", delta: input.volumeGrowthDeltaUsd },
    { id: "mix", label: "Model Mix", delta: input.modelMixDeltaUsd },
    { id: "cliffs", label: "Cliffs/Think", delta: input.cliffAndReasoningDeltaUsd },
    { id: "retries", label: "Retry/Loops", delta: Math.max(0, input.retryLoopWasteUsd) },
    { id: "cache", label: "Cache Hits", delta: -Math.abs(input.promptCacheSavingsUsd) },
    { id: "routing", label: "Batch/Route", delta: -Math.abs(input.batchAndRoutingSavingsUsd) },
  ];

  const explainedDelta = drivers.reduce((sum, d) => sum + d.delta, 0);
  const targetDelta = actual - plan;
  const unexplainedResidualUsd = targetDelta - explainedDelta;

  const steps: VarianceBridgeStep[] = [];
  let running = plan;

  steps.push({
    id: "plan",
    label: "Planned",
    deltaUsd: plan,
    baseUsd: 0,
    heightUsd: plan,
    kind: "anchor",
    cumulativeUsd: plan,
  });

  const allDrivers =
    Math.abs(unexplainedResidualUsd) >= 1
      ? [...drivers, { id: "residual", label: "FX/Other", delta: unexplainedResidualUsd }]
      : drivers;

  for (const d of allDrivers) {
    const start = running;
    const end = running + d.delta;
    const baseUsd = Math.max(0, Math.min(start, end));
    const heightUsd = Math.abs(end - start);
    steps.push({
      id: d.id,
      label: d.label,
      deltaUsd: d.delta,
      baseUsd: Math.round(baseUsd),
      heightUsd: Math.round(heightUsd),
      kind: d.delta >= 0 ? "increase" : "decrease",
      cumulativeUsd: Math.round(end),
    });
    running = end;
  }

  steps.push({
    id: "actual",
    label: "Actual",
    deltaUsd: actual,
    baseUsd: 0,
    heightUsd: Math.round(actual),
    kind: "anchor",
    cumulativeUsd: Math.round(actual),
  });

  return {
    totalVarianceUsd: targetDelta,
    totalVariancePct: plan > 0 ? (targetDelta / plan) * 100 : 0,
    unexplainedResidualUsd,
    steps,
  };
}

export function buildVarianceBridgeMarkdown(args: {
  orgName: string;
  periodLabel: string;
  input: VarianceBridgeInput;
  result: VarianceBridgeResult;
  formatMoney: (usd: number) => string;
}): string {
  const { orgName, periodLabel, input, result, formatMoney } = args;
  return [
    `# AI Spend Variance Bridge — ${orgName} (${periodLabel})`,
    `- **Planned Budget:** ${formatMoney(input.plannedBudgetUsd)}`,
    `- **Actual Spend:** ${formatMoney(input.actualSpendUsd)}`,
    `- **Total Variance:** ${result.totalVarianceUsd >= 0 ? "+" : ""}${formatMoney(result.totalVarianceUsd)} (${result.totalVariancePct >= 0 ? "+" : ""}${result.totalVariancePct.toFixed(1)}%)`,
    "",
    "| Bridge Driver | Impact | Ending Cumulative |",
    "| --- | ---: | ---: |",
    ...result.steps.map(
      (s) =>
        `| ${s.label} | ${s.kind === "anchor" ? formatMoney(s.deltaUsd) : `${s.deltaUsd >= 0 ? "+" : ""}${formatMoney(s.deltaUsd)}`} | ${formatMoney(s.cumulativeUsd)} |`,
    ),
  ].join("\n");
}

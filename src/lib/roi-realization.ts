import type { BusinessCaseItem } from "@/lib/workspace-context";
import type { TokenRun } from "@/types/token-tracker.types";

export type RealizationStatus = "untracked" | "behind" | "on-track" | "exceeded" | "regression";

export interface InitiativeRoiRow {
  initiative: BusinessCaseItem;
  linkedRunsCount: number;
  projectedMonthlyUsd: number;
  realizedSavingsUsd: number;
  actualSpendUsd: number;
  baselineSpendUsd: number;
  varianceUsd: number;
  realizationRatePct: number | null;
  status: RealizationStatus;
  latestRunDate: string | null;
}

export interface RoiRealizationSummary {
  initiatives: InitiativeRoiRow[];
  totalInitiatives: number;
  trackedInitiatives: number;
  untrackedInitiatives: number;
  totalProjectedMonthlyUsd: number;
  totalRealizedSavingsUsd: number;
  totalVarianceUsd: number;
  portfolioRealizationPct: number | null;
  unlinkedRunsCount: number;
  unlinkedSavingsUsd: number;
  orphanedRunsCount: number;
  orphanedSavingsUsd: number;
}

function classifyStatus(
  linkedRunsCount: number,
  projectedMonthlyUsd: number,
  realizedSavingsUsd: number,
): RealizationStatus {
  if (linkedRunsCount === 0) return "untracked";
  if (realizedSavingsUsd < 0) return "regression";
  if (projectedMonthlyUsd <= 0) return realizedSavingsUsd > 0 ? "exceeded" : "on-track";
  const pct = (realizedSavingsUsd / projectedMonthlyUsd) * 100;
  if (pct >= 100) return "exceeded";
  if (pct >= 75) return "on-track";
  return "behind";
}

export function evaluateRoiRealization(
  initiatives: readonly BusinessCaseItem[],
  runs: readonly TokenRun[],
): RoiRealizationSummary {
  const initiativeIds = new Set(initiatives.map((item) => item.id));
  const grouped = new Map<string, TokenRun[]>();

  let unlinkedRunsCount = 0;
  let unlinkedSavingsUsd = 0;
  let orphanedRunsCount = 0;
  let orphanedSavingsUsd = 0;

  for (const run of runs) {
    const runSavings = run.baselineCostUsd - run.actualCostUsd;
    const targetId = run.initiativeId?.trim();
    if (!targetId) {
      unlinkedRunsCount += 1;
      unlinkedSavingsUsd += runSavings;
      continue;
    }
    if (!initiativeIds.has(targetId)) {
      orphanedRunsCount += 1;
      orphanedSavingsUsd += runSavings;
      continue;
    }
    const bucket = grouped.get(targetId);
    if (bucket) bucket.push(run);
    else grouped.set(targetId, [run]);
  }

  const rows: InitiativeRoiRow[] = initiatives.map((initiative) => {
    const linked = grouped.get(initiative.id) ?? [];
    const projectedMonthlyUsd = Math.max(0, initiative.monthlyImpactUsd);
    const baselineSpendUsd = linked.reduce((sum, run) => sum + run.baselineCostUsd, 0);
    const actualSpendUsd = linked.reduce((sum, run) => sum + run.actualCostUsd, 0);
    const realizedSavingsUsd = baselineSpendUsd - actualSpendUsd;
    const varianceUsd = realizedSavingsUsd - projectedMonthlyUsd;
    const realizationRatePct =
      projectedMonthlyUsd > 0 && linked.length > 0
        ? (realizedSavingsUsd / projectedMonthlyUsd) * 100
        : null;
    const latestRunDate =
      linked.length > 0
        ? [...linked].sort((a, b) => b.runDate.localeCompare(a.runDate))[0].runDate
        : null;

    return {
      initiative,
      linkedRunsCount: linked.length,
      projectedMonthlyUsd,
      realizedSavingsUsd,
      actualSpendUsd,
      baselineSpendUsd,
      varianceUsd,
      realizationRatePct,
      status: classifyStatus(linked.length, projectedMonthlyUsd, realizedSavingsUsd),
      latestRunDate,
    };
  });

  const sortedRows = [...rows].sort(
    (a, b) =>
      b.projectedMonthlyUsd - a.projectedMonthlyUsd ||
      b.realizedSavingsUsd - a.realizedSavingsUsd,
  );

  const trackedInitiatives = sortedRows.filter((r) => r.linkedRunsCount > 0).length;
  const totalProjectedMonthlyUsd = sortedRows.reduce((sum, r) => sum + r.projectedMonthlyUsd, 0);
  const totalRealizedSavingsUsd = sortedRows.reduce((sum, r) => sum + r.realizedSavingsUsd, 0);
  const totalVarianceUsd = totalRealizedSavingsUsd - totalProjectedMonthlyUsd;
  const portfolioRealizationPct =
    totalProjectedMonthlyUsd > 0 && trackedInitiatives > 0
      ? (totalRealizedSavingsUsd / totalProjectedMonthlyUsd) * 100
      : null;

  return {
    initiatives: sortedRows,
    totalInitiatives: sortedRows.length,
    trackedInitiatives,
    untrackedInitiatives: sortedRows.length - trackedInitiatives,
    totalProjectedMonthlyUsd,
    totalRealizedSavingsUsd,
    totalVarianceUsd,
    portfolioRealizationPct,
    unlinkedRunsCount,
    unlinkedSavingsUsd,
    orphanedRunsCount,
    orphanedSavingsUsd,
  };
}

export function realizationStatusLabel(status: RealizationStatus): string {
  switch (status) {
    case "exceeded":
      return "Exceeded";
    case "on-track":
      return "On track";
    case "behind":
      return "Below target";
    case "regression":
      return "Regression";
    case "untracked":
      return "No runs linked";
  }
}

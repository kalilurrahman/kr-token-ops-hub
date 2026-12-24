/**
 * Browser-safe Internal Team Showback Invoice & Shared-Overhead Allocation engine.
 * Allocates shared platform/PTU/gateway/vector overhead across teams using
 * proportional spend, equal split, or peak-TPM weighted rules.
 */

export type AllocationMethod = "proportional" | "equal" | "peak-weighted";

export interface ShowbackTeamInput {
  id: string;
  teamName: string;
  costCenter: string;
  directAiSpendUsd: number;
  peakTpmSharePct: number;
  monthlyBudgetUsd: number;
}

export interface AllocatedTeamRow extends ShowbackTeamInput {
  overheadSharePct: number;
  allocatedOverheadUsd: number;
  totalShowbackUsd: number;
  effectiveBurdenRatePct: number;
  budgetVarianceUsd: number;
}

export interface ShowbackAllocationResult {
  method: AllocationMethod;
  rows: AllocatedTeamRow[];
  totalDirectSpendUsd: number;
  totalSharedOverheadUsd: number;
  grandTotalShowbackUsd: number;
  effectiveAvgBurdenPct: number;
}

export const DEFAULT_SHOWBACK_TEAMS: readonly ShowbackTeamInput[] = [
  {
    id: "tm-copilot",
    teamName: "Product Copilot",
    costCenter: "CC-4100",
    directAiSpendUsd: 28_500,
    peakTpmSharePct: 38,
    monthlyBudgetUsd: 35_000,
  },
  {
    id: "tm-platform",
    teamName: "AI Platform & Agents",
    costCenter: "CC-4200",
    directAiSpendUsd: 22_000,
    peakTpmSharePct: 30,
    monthlyBudgetUsd: 27_000,
  },
  {
    id: "tm-support",
    teamName: "Support Triage",
    costCenter: "CC-5100",
    directAiSpendUsd: 11_500,
    peakTpmSharePct: 18,
    monthlyBudgetUsd: 15_000,
  },
  {
    id: "tm-data",
    teamName: "Data & RAG",
    costCenter: "CC-6000",
    directAiSpendUsd: 9_000,
    peakTpmSharePct: 14,
    monthlyBudgetUsd: 12_000,
  },
];

export function computeShowbackAllocation(args: {
  teams: readonly ShowbackTeamInput[];
  sharedOverheadUsd: number;
  method: AllocationMethod;
}): ShowbackAllocationResult {
  const { teams, method } = args;
  const overhead = Math.max(
    0,
    Number.isFinite(args.sharedOverheadUsd) ? args.sharedOverheadUsd : 0,
  );
  const totalDirectSpendUsd = teams.reduce((s, t) => s + Math.max(0, t.directAiSpendUsd), 0);
  const totalPeakWeight = teams.reduce((s, t) => s + Math.max(0, t.peakTpmSharePct), 0);

  const weights = teams.map((team) => {
    if (teams.length === 0) return 0;
    if (method === "equal") return 1 / teams.length;
    if (method === "peak-weighted") {
      return totalPeakWeight > 0
        ? Math.max(0, team.peakTpmSharePct) / totalPeakWeight
        : 1 / teams.length;
    }
    return totalDirectSpendUsd > 0
      ? Math.max(0, team.directAiSpendUsd) / totalDirectSpendUsd
      : 1 / teams.length;
  });

  const rows: AllocatedTeamRow[] = teams.map((team, idx) => {
    const direct = Math.max(0, team.directAiSpendUsd);
    const share = weights[idx] ?? 0;
    const allocatedOverheadUsd = overhead * share;
    const totalShowbackUsd = direct + allocatedOverheadUsd;
    const effectiveBurdenRatePct = direct > 0 ? (allocatedOverheadUsd / direct) * 100 : 0;
    const budgetVarianceUsd = totalShowbackUsd - Math.max(0, team.monthlyBudgetUsd);

    return {
      ...team,
      overheadSharePct: share * 100,
      allocatedOverheadUsd,
      totalShowbackUsd,
      effectiveBurdenRatePct,
      budgetVarianceUsd,
    };
  });

  const grandTotalShowbackUsd = totalDirectSpendUsd + overhead;
  const effectiveAvgBurdenPct =
    totalDirectSpendUsd > 0 ? (overhead / totalDirectSpendUsd) * 100 : 0;

  return {
    method,
    rows,
    totalDirectSpendUsd,
    totalSharedOverheadUsd: overhead,
    grandTotalShowbackUsd,
    effectiveAvgBurdenPct,
  };
}

export function buildShowbackStatementMarkdown(args: {
  orgName: string;
  periodLabel: string;
  result: ShowbackAllocationResult;
  formatMoney: (usd: number) => string;
}): string {
  const { orgName, periodLabel, result, formatMoney } = args;
  const methodLabel =
    result.method === "proportional"
      ? "Proportional to Direct AI Spend"
      : result.method === "peak-weighted"
        ? "Peak TPM Capacity-Weighted"
        : "Equal Split Across Teams";

  return [
    `# Internal AI Showback Statement — ${orgName}`,
    `**Period:** ${periodLabel} | **Allocation Rule:** ${methodLabel}`,
    `**Direct Spend:** ${formatMoney(result.totalDirectSpendUsd)} | **Shared Platform Overhead:** ${formatMoney(result.totalSharedOverheadUsd)} (${result.effectiveAvgBurdenPct.toFixed(1)}% burden) | **Grand Total:** ${formatMoney(result.grandTotalShowbackUsd)}`,
    "",
    "| Team | Cost Center | Direct Spend | Overhead Share | Allocated Overhead | Total Showback | Budget Variance |",
    "| :--- | :--- | ---: | ---: | ---: | ---: | ---: |",
    ...result.rows.map(
      (r) =>
        `| ${r.teamName} | ${r.costCenter} | ${formatMoney(r.directAiSpendUsd)} | ${r.overheadSharePct.toFixed(1)}% | ${formatMoney(r.allocatedOverheadUsd)} | ${formatMoney(r.totalShowbackUsd)} | ${r.budgetVarianceUsd >= 0 ? "+" : ""}${formatMoney(r.budgetVarianceUsd)} |`,
    ),
    "",
  ].join("\n");
}

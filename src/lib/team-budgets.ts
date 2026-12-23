import type { TokenRun } from "@/types/token-tracker.types";

export interface TeamBudgetCap {
  id: string;
  teamSlug: string;
  monthlyCapUsd: number;
  warnAtPct: number;
}

export const DEFAULT_TEAM_BUDGET_CAPS: TeamBudgetCap[] = [
  { id: "tb-coding", teamSlug: "coding-agent", monthlyCapUsd: 28_000, warnAtPct: 80 },
  { id: "tb-support", teamSlug: "support-triage", monthlyCapUsd: 18_000, warnAtPct: 80 },
  { id: "tb-review", teamSlug: "pr-reviewer", monthlyCapUsd: 12_000, warnAtPct: 85 },
];

export interface TeamBudgetEvaluation {
  cap: TeamBudgetCap;
  actualSpendUsd: number;
  utilizationPct: number;
  varianceUsd: number;
  status: "ok" | "watch" | "over-budget";
  source: "tracker" | "workspace-estimate";
}

export function sanitizeTeamBudgets(raw: unknown): TeamBudgetCap[] {
  if (!Array.isArray(raw)) return DEFAULT_TEAM_BUDGET_CAPS.map((item) => ({ ...item }));
  const seen = new Set<string>();
  const clean: TeamBudgetCap[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Partial<TeamBudgetCap>;
    const slug =
      typeof obj.teamSlug === "string" ? obj.teamSlug.trim().toLowerCase().slice(0, 64) : "";
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const id =
      typeof obj.id === "string" && obj.id.trim()
        ? obj.id.trim().slice(0, 48)
        : `tb-${slug.replace(/[^a-z0-9-]+/g, "-")}`;
    const monthlyCapUsd =
      typeof obj.monthlyCapUsd === "number" && Number.isFinite(obj.monthlyCapUsd)
        ? Math.max(10, Math.round(obj.monthlyCapUsd))
        : 5_000;
    const warnAtPct =
      typeof obj.warnAtPct === "number" && Number.isFinite(obj.warnAtPct)
        ? Math.min(99, Math.max(20, Math.round(obj.warnAtPct)))
        : 80;
    clean.push({ id, teamSlug: slug, monthlyCapUsd, warnAtPct });
  }
  return clean.slice(0, 16);
}

const SAMPLE_WORKLOAD_SHARES = [0.42, 0.27, 0.19, 0.12] as const;

export function evaluateTeamBudgets(params: {
  caps: readonly TeamBudgetCap[];
  runs: readonly TokenRun[];
  fallbackMonthlySpendUsd: number;
}): {
  evaluations: TeamBudgetEvaluation[];
  totalCapUsd: number;
  totalAllocatedSpendUsd: number;
  overBudgetCount: number;
  watchCount: number;
} {
  const { caps, runs, fallbackMonthlySpendUsd } = params;
  const hasRuns = runs.length > 0;
  const runSpendBySlug = new Map<string, number>();

  for (const run of runs) {
    const key = run.workload.trim().toLowerCase() || "unassigned";
    runSpendBySlug.set(key, (runSpendBySlug.get(key) ?? 0) + run.actualCostUsd);
  }

  const evaluations: TeamBudgetEvaluation[] = caps.map((cap, index) => {
    const normSlug = cap.teamSlug.trim().toLowerCase();
    let actualSpendUsd = 0;
    let source: TeamBudgetEvaluation["source"] = "workspace-estimate";

    if (hasRuns) {
      source = "tracker";
      for (const [workloadKey, cost] of runSpendBySlug.entries()) {
        if (
          workloadKey === normSlug ||
          workloadKey.includes(normSlug) ||
          normSlug.includes(workloadKey)
        ) {
          actualSpendUsd += cost;
        }
      }
    } else {
      const share = SAMPLE_WORKLOAD_SHARES[index % SAMPLE_WORKLOAD_SHARES.length] ?? 0.15;
      actualSpendUsd = Math.max(0, fallbackMonthlySpendUsd) * share;
    }

    const capUsd = Math.max(1, cap.monthlyCapUsd);
    const utilizationPct = (actualSpendUsd / capUsd) * 100;
    const varianceUsd = actualSpendUsd - capUsd;
    const status: TeamBudgetEvaluation["status"] =
      utilizationPct >= 100 ? "over-budget" : utilizationPct >= cap.warnAtPct ? "watch" : "ok";

    return {
      cap,
      actualSpendUsd,
      utilizationPct,
      varianceUsd,
      status,
      source,
    };
  });

  const totalCapUsd = evaluations.reduce((sum, e) => sum + e.cap.monthlyCapUsd, 0);
  const totalAllocatedSpendUsd = evaluations.reduce((sum, e) => sum + e.actualSpendUsd, 0);
  const overBudgetCount = evaluations.filter((e) => e.status === "over-budget").length;
  const watchCount = evaluations.filter((e) => e.status === "watch").length;

  return {
    evaluations,
    totalCapUsd,
    totalAllocatedSpendUsd,
    overBudgetCount,
    watchCount,
  };
}

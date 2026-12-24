/**
 * Browser-safe Live Workspace FinOps Health Score & Quantified Action Feed engine,
 * plus CFO One-Pager Markdown generator. Synthesizes WorkspaceProfile and device-local
 * TokenRun telemetry into a 0–100 score and prioritized dollar-impact remediation items.
 */

import type { WorkspaceProfile } from "@/lib/workspace-context";
import type { TokenRun } from "@/types/token-tracker.types";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import { evaluateTeamBudgets } from "@/lib/team-budgets";

export interface FinOpsHealthDimension {
  id: "budget" | "cache" | "guardrails" | "telemetry" | "maturity";
  label: string;
  score: number; // 0..100
  weight: number; // fraction summing to 1.0
  status: "healthy" | "watch" | "action";
  detail: string;
}

export interface FinOpsActionItem {
  id: string;
  title: string;
  estimatedMonthlyImpactUsd: number;
  severity: "high" | "medium" | "low";
  effort: "Quick win (<1 day)" | "Sprint (1–2 wks)" | "Strategic (30d)";
  rationale: string;
  targetPath: "/optimize" | "/calculator" | "/governance" | "/token-tracker" | "/roadmap";
  targetHash?: string;
  ctaLabel: string;
}

export interface FinOpsHealthReport {
  overallScore: number;
  grade: "A" | "B" | "C" | "D";
  statusLabel: string;
  effectiveMonthlySpendUsd: number;
  effectiveBudgetUsd: number;
  budgetUtilizationPct: number;
  effectiveCacheHitPct: number;
  totalEstimatedOpportunityUsd: number;
  dimensions: FinOpsHealthDimension[];
  actions: FinOpsActionItem[];
}

export function evaluateWorkspaceFinOpsHealth(
  profile: WorkspaceProfile,
  runs: readonly TokenRun[],
): FinOpsHealthReport {
  const tracker = summarizeTokenRuns([...runs]);
  const hasLiveRuns = tracker.runs > 0;

  const liveInputTokens = runs.reduce((sum, r) => sum + r.actual.input, 0);
  const liveCachedTokens = runs.reduce((sum, r) => sum + r.actual.cachedInput, 0);
  const effectiveCacheHitPct =
    hasLiveRuns && liveInputTokens > 0
      ? (liveCachedTokens / liveInputTokens) * 100
      : profile.cacheHitRatePct;

  const effectiveMonthlySpendUsd = Math.max(
    1,
    hasLiveRuns
      ? Math.max(tracker.actualCostUsd, profile.monthlyAiSpendUsd)
      : profile.monthlyAiSpendUsd,
  );
  const effectiveBudgetUsd = Math.max(1, profile.monthlyAiBudgetUsd);
  const budgetUtilizationPct = (effectiveMonthlySpendUsd / effectiveBudgetUsd) * 100;

  // 1. Budget & Allocation Control (25%)
  const budgetEval = evaluateTeamBudgets({
    caps: profile.teamBudgets,
    runs,
    fallbackMonthlySpendUsd: effectiveMonthlySpendUsd,
  });
  const exceededTeams = budgetEval.overBudgetCount;
  let budgetScore = 92;
  if (budgetUtilizationPct > 110) budgetScore = 38;
  else if (budgetUtilizationPct > 100) budgetScore = 55;
  else if (budgetUtilizationPct > 90) budgetScore = 76;
  budgetScore = Math.max(20, budgetScore - exceededTeams * 12);
  if (profile.teamBudgets.length === 0) budgetScore = Math.min(budgetScore, 50);

  // 2. Prompt & Cache Efficiency (25%)
  const cacheScore = Math.min(100, Math.max(15, Math.round(effectiveCacheHitPct * 1.15 + 12)));

  // 3. Automated Guardrails & Circuit Breakers (20%)
  const enabledRules = profile.circuitBreakerRules.filter((r) => r.enabled);
  const hasAutoBlock = enabledRules.some(
    (r) => r.action === "halt_circuit" || r.action === "fallback_utility_model",
  );
  let guardrailsScore = Math.min(100, enabledRules.length * 22 + (hasAutoBlock ? 25 : 0));
  if (profile.zdrRequired) guardrailsScore = Math.min(100, guardrailsScore + 10);
  if (enabledRules.length === 0) guardrailsScore = 20;

  // 4. Telemetry & Reconciliation Coverage (15%)
  const telemetryScore = hasLiveRuns ? Math.min(100, 65 + Math.min(35, tracker.runs * 5)) : 35;

  // 5. FinOps Maturity & Pattern Adoption (15%)
  const maturity = evaluateMaturityScorecard(profile.maturityScores, profile.orgName);
  const patternRatio =
    FIFTEEN_PATTERNS.length > 0 ? profile.adoptedPatternIds.length / FIFTEEN_PATTERNS.length : 0;
  const maturityScore = Math.min(
    100,
    Math.round((maturity.averageScore / 5) * 70 + patternRatio * 30),
  );

  const toStatus = (s: number): FinOpsHealthDimension["status"] =>
    s >= 78 ? "healthy" : s >= 55 ? "watch" : "action";

  const dimensions: FinOpsHealthDimension[] = [
    {
      id: "budget",
      label: "Budget & Team Cap Adherence",
      score: Math.round(budgetScore),
      weight: 0.25,
      status: toStatus(budgetScore),
      detail:
        budgetUtilizationPct > 100
          ? `${budgetUtilizationPct.toFixed(0)}% of ceiling (${exceededTeams} team cap breach${exceededTeams === 1 ? "" : "es"})`
          : `${budgetUtilizationPct.toFixed(0)}% of ceiling across ${profile.teamBudgets.length} team caps`,
    },
    {
      id: "cache",
      label: "Prompt & Prefix Cache Efficiency",
      score: Math.round(cacheScore),
      weight: 0.25,
      status: toStatus(cacheScore),
      detail: `${effectiveCacheHitPct.toFixed(0)}% cache hit rate (target ≥ 70%)`,
    },
    {
      id: "guardrails",
      label: "Circuit Breakers & Policy Guardrails",
      score: Math.round(guardrailsScore),
      weight: 0.2,
      status: toStatus(guardrailsScore),
      detail: `${enabledRules.length} active circuit-breaker rule${enabledRules.length === 1 ? "" : "s"}${hasAutoBlock ? " with auto-fallback" : ""}`,
    },
    {
      id: "telemetry",
      label: "Telemetry & Invoice Verification",
      score: Math.round(telemetryScore),
      weight: 0.15,
      status: toStatus(telemetryScore),
      detail: hasLiveRuns
        ? `${tracker.runs} verified local run${tracker.runs === 1 ? "" : "s"} logged on-device`
        : "Running on workspace estimates — import provider CSV/JSON",
    },
    {
      id: "maturity",
      label: "FinOps Maturity & Pattern Adoption",
      score: Math.round(maturityScore),
      weight: 0.15,
      status: toStatus(maturityScore),
      detail: `Maturity ${maturity.averageScore.toFixed(1)}/5 · ${profile.adoptedPatternIds.length}/${FIFTEEN_PATTERNS.length} patterns adopted`,
    },
  ];

  const overallScore = Math.round(dimensions.reduce((sum, dim) => sum + dim.score * dim.weight, 0));
  const grade: FinOpsHealthReport["grade"] =
    overallScore >= 85 ? "A" : overallScore >= 70 ? "B" : overallScore >= 55 ? "C" : "D";
  const statusLabel =
    grade === "A"
      ? "FinOps Optimized"
      : grade === "B"
        ? "Healthy with Targeted Upside"
        : grade === "C"
          ? "Watch — Uncaptured Savings"
          : "Action Required — High Burn Risk";

  const actions: FinOpsActionItem[] = [];

  if (effectiveCacheHitPct < 70) {
    const gapPct = Math.min(50, 75 - effectiveCacheHitPct);
    const impactUsd = Math.round(effectiveMonthlySpendUsd * (gapPct / 100) * 0.42);
    actions.push({
      id: "fix-prefix-cache",
      title: `Raise prompt prefix cache hit rate from ${Math.round(effectiveCacheHitPct)}% to 75%`,
      estimatedMonthlyImpactUsd: impactUsd,
      severity: effectiveCacheHitPct < 45 ? "high" : "medium",
      effort: "Quick win (<1 day)",
      rationale:
        "Freeze static system prompts & MCP tool schemas at the prefix head and strip volatile timestamps before turning on 5-min / 1-hr TTL caching.",
      targetPath: "/optimize",
      targetHash: "prompt-tokenizer",
      ctaLabel: "Open Prompt Tokenizer Lab",
    });
  }

  if (
    profile.primaryWorkload === "coding-mcp-agents" ||
    !profile.adoptedPatternIds.includes("mcp-lazy-discovery")
  ) {
    const impactUsd = Math.round(effectiveMonthlySpendUsd * 0.14);
    actions.push({
      id: "audit-mcp-bloat",
      title: "Prune verbose MCP tool schemas & enable deferred tool-search",
      estimatedMonthlyImpactUsd: impactUsd,
      severity: "high",
      effort: "Quick win (<1 day)",
      rationale:
        "Loading 15–30 MCP tool JSON schemas on every agent turn burns 3K–15K input tokens before user reasoning starts.",
      targetPath: "/optimize",
      targetHash: "mcp-auditor",
      ctaLabel: "Audit MCP Tool Bloat",
    });
  }

  if (effectiveMonthlySpendUsd >= 20_000 && profile.enterpriseDiscountPct < 10) {
    const impactUsd = Math.round(effectiveMonthlySpendUsd * 0.18);
    actions.push({
      id: "evaluate-ptu-hybrid",
      title: "Model hybrid PTU/GSU baseline + PayGo spillover for steady weekday traffic",
      estimatedMonthlyImpactUsd: impactUsd,
      severity: "medium",
      effort: "Strategic (30d)",
      rationale:
        "Above $20k/mo steady spend, committing 55–70% of weekday peak TPM to PTUs with PayGo burst cuts effective rates 15–30% without 429 throttles.",
      targetPath: "/calculator",
      targetHash: "ptu-capacity",
      ctaLabel: "Open PTU Capacity Planner",
    });
  }

  if (budgetUtilizationPct > 95 || exceededTeams > 0) {
    const overrunUsd = Math.max(
      Math.round(effectiveMonthlySpendUsd * 0.08),
      Math.round(effectiveMonthlySpendUsd - effectiveBudgetUsd),
    );
    actions.push({
      id: "tighten-circuit-breakers",
      title: "Enforce automatic fallback-tier circuit breakers on overrun teams",
      estimatedMonthlyImpactUsd: overrunUsd,
      severity: "high",
      effort: "Sprint (1–2 wks)",
      rationale: `Spend is at ${budgetUtilizationPct.toFixed(0)}% of your monthly budget ceiling. Route overflow traffic to nano/mini tiers automatically.`,
      targetPath: "/governance",
      ctaLabel: "Configure Policy & Circuit Breakers",
    });
  }

  if (!hasLiveRuns) {
    actions.push({
      id: "import-provider-telemetry",
      title: "Import OpenAI/Anthropic CSV or OTel traces to verify real variance",
      estimatedMonthlyImpactUsd: Math.round(effectiveMonthlySpendUsd * 0.05),
      severity: "medium",
      effort: "Quick win (<1 day)",
      rationale:
        "Replace workspace estimates with real per-run cache hit rates, long-context cliff breaches, and invoice reconciliation.",
      targetPath: "/token-tracker",
      ctaLabel: "Import Usage in Tracker",
    });
  }

  if (actions.length < 3) {
    actions.push({
      id: "cascade-confidence-routing",
      title: "Deploy confidence-threshold cascade routing on high-volume endpoints",
      estimatedMonthlyImpactUsd: Math.round(effectiveMonthlySpendUsd * 0.16),
      severity: "medium",
      effort: "Sprint (1–2 wks)",
      rationale:
        "Route 65–75% of routine requests to low-cost tiers and escalate only low-confidence outputs to frontier reasoning models.",
      targetPath: "/calculator",
      targetHash: "cascade-tuner",
      ctaLabel: "Tune Cascade Thresholds",
    });
  }

  actions.sort((a, b) => b.estimatedMonthlyImpactUsd - a.estimatedMonthlyImpactUsd);

  // Cap overlapping savings conservatively at 55% of current monthly spend to avoid double-counting
  const rawOpportunitySum = actions
    .slice(0, 4)
    .reduce((sum, item) => sum + item.estimatedMonthlyImpactUsd, 0);
  const totalEstimatedOpportunityUsd = Math.min(
    Math.round(effectiveMonthlySpendUsd * 0.55),
    rawOpportunitySum,
  );

  return {
    overallScore,
    grade,
    statusLabel,
    effectiveMonthlySpendUsd,
    effectiveBudgetUsd,
    budgetUtilizationPct,
    effectiveCacheHitPct,
    totalEstimatedOpportunityUsd,
    dimensions,
    actions: actions.slice(0, 5),
  };
}

export function buildCfoOnePagerMarkdown(args: {
  profile: WorkspaceProfile;
  health: FinOpsHealthReport;
  runsCount: number;
  pricingReviewedDate: string;
  formatMoney: (usd: number) => string;
}): string {
  const { profile, health, runsCount, pricingReviewedDate, formatMoney } = args;
  const dateStr = new Date().toISOString().slice(0, 10);
  const annualizedOpportunity = health.totalEstimatedOpportunityUsd * 12;

  return [
    `# TokenOps CFO One-Pager — ${profile.orgName}`,
    `Date: ${dateStr} | Pricing Dataset: ${pricingReviewedDate} | Currency: ${profile.currency}`,
    "",
    "## Executive Summary",
    `- **FinOps Health Score:** ${health.overallScore} / 100 (Grade ${health.grade} — ${health.statusLabel})`,
    `- **Monthly AI Run-Rate:** ${formatMoney(health.effectiveMonthlySpendUsd)} vs. ${formatMoney(health.effectiveBudgetUsd)} budget (${health.budgetUtilizationPct.toFixed(1)}% utilized)`,
    `- **Quantified Savings Opportunity:** ${formatMoney(health.totalEstimatedOpportunityUsd)} / month (${formatMoney(annualizedOpportunity)} annualized, overlap-adjusted)`,
    `- **Prompt Cache Efficiency:** ${health.effectiveCacheHitPct.toFixed(1)}% hit rate | **EDP Discount:** ${profile.enterpriseDiscountPct}%`,
    `- **Evidence Mode:** ${runsCount > 0 ? `${runsCount} device-local telemetry runs verified` : "Workspace profile estimate (import CSV/JSON in Tracker for invoice verification)"}`,
    "",
    "## Health Pillar Scorecard",
    "| Pillar | Score | Status | Detail |",
    "| --- | ---: | --- | --- |",
    ...health.dimensions.map(
      (d) => `| ${d.label} | ${d.score}/100 | ${d.status.toUpperCase()} | ${d.detail} |`,
    ),
    "",
    "## Top Quantified 30-Day Actions",
    ...health.actions.map(
      (a, idx) =>
        `${idx + 1}. **${a.title}** — Est. ${formatMoney(a.estimatedMonthlyImpactUsd)}/mo (${a.effort})  \n   ${a.rationale}`,
    ),
    "",
    "---",
    "_Generated 100% browser-locally by TokenOps Atlas. Zero telemetry or spend records left this device._",
  ].join("\n");
}

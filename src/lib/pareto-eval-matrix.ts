/**
 * Browser-safe Cost-vs-Quality Pareto Model Migration Eval Matrix.
 * Evaluates candidate hosted & custom private SKUs on Cost per 1K Accepted Outcomes
 * (accounting for quality-adjusted retries), identifies the Pareto-optimal frontier,
 * and generates a Markdown Migration Sign-Off Scorecard.
 */

export type EvalSuitePresetId =
  "support-triage" | "sql-generation" | "agentic-code-review" | "json-extraction" | "rag-synthesis";

export interface EvalCandidateInput {
  id: string;
  modelName: string;
  provider: string;
  isCustomSku?: boolean;
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  cachedInputPricePerMtok: number | null;
  passRatePct: number; // 1..100
  p95LatencyMs: number;
}

export interface EvalSuitePreset {
  id: EvalSuitePresetId;
  label: string;
  description: string;
  avgInputTokens: number;
  avgOutputTokens: number;
  cacheHitRatePct: number;
  monthlyVolume: number;
  minAcceptablePassRatePct: number;
  defaultScoresByTier: {
    frontier: { passRatePct: number; p95LatencyMs: number };
    balanced: { passRatePct: number; p95LatencyMs: number };
    fast: { passRatePct: number; p95LatencyMs: number };
    custom: { passRatePct: number; p95LatencyMs: number };
  };
}

export const EVAL_SUITE_PRESETS: readonly EvalSuitePreset[] = [
  {
    id: "support-triage",
    label: "Support Ticket Triage & Routing",
    description:
      "Intent classification, SLA priority tagging, and KB lookup across 85K tickets/mo.",
    avgInputTokens: 1_800,
    avgOutputTokens: 280,
    cacheHitRatePct: 65,
    monthlyVolume: 85_000,
    minAcceptablePassRatePct: 90,
    defaultScoresByTier: {
      frontier: { passRatePct: 97.5, p95LatencyMs: 2_850 },
      balanced: { passRatePct: 95.8, p95LatencyMs: 1_420 },
      fast: { passRatePct: 92.4, p95LatencyMs: 560 },
      custom: { passRatePct: 94.5, p95LatencyMs: 780 },
    },
  },
  {
    id: "sql-generation",
    label: "Analytics Text-to-SQL Generation",
    description: "Schema-grounded PostgreSQL queries validated by EXPLAIN execution checks.",
    avgInputTokens: 5_200,
    avgOutputTokens: 480,
    cacheHitRatePct: 75,
    monthlyVolume: 45_000,
    minAcceptablePassRatePct: 88,
    defaultScoresByTier: {
      frontier: { passRatePct: 95.2, p95LatencyMs: 3_600 },
      balanced: { passRatePct: 91.6, p95LatencyMs: 1_850 },
      fast: { passRatePct: 82.0, p95LatencyMs: 720 },
      custom: { passRatePct: 90.4, p95LatencyMs: 1_100 },
    },
  },
  {
    id: "agentic-code-review",
    label: "Agentic PR Code & Security Review",
    description: "Multi-file diff inspection with structured vulnerability & regression findings.",
    avgInputTokens: 18_500,
    avgOutputTokens: 1_600,
    cacheHitRatePct: 55,
    monthlyVolume: 22_000,
    minAcceptablePassRatePct: 90,
    defaultScoresByTier: {
      frontier: { passRatePct: 96.4, p95LatencyMs: 5_400 },
      balanced: { passRatePct: 92.8, p95LatencyMs: 2_700 },
      fast: { passRatePct: 79.5, p95LatencyMs: 1_150 },
      custom: { passRatePct: 91.2, p95LatencyMs: 1_900 },
    },
  },
  {
    id: "json-extraction",
    label: "Strict JSON Invoice & Contract Extraction",
    description: "High-volume structured schema extraction with deterministic Zod validation.",
    avgInputTokens: 3_400,
    avgOutputTokens: 420,
    cacheHitRatePct: 40,
    monthlyVolume: 250_000,
    minAcceptablePassRatePct: 94,
    defaultScoresByTier: {
      frontier: { passRatePct: 98.4, p95LatencyMs: 2_400 },
      balanced: { passRatePct: 97.1, p95LatencyMs: 1_180 },
      fast: { passRatePct: 95.3, p95LatencyMs: 490 },
      custom: { passRatePct: 96.2, p95LatencyMs: 650 },
    },
  },
  {
    id: "rag-synthesis",
    label: "Enterprise RAG Citation Synthesis",
    description: "Grounded Q&A over top-6 reranked enterprise chunks with faithfulness checks.",
    avgInputTokens: 7_800,
    avgOutputTokens: 650,
    cacheHitRatePct: 50,
    monthlyVolume: 120_000,
    minAcceptablePassRatePct: 89,
    defaultScoresByTier: {
      frontier: { passRatePct: 95.8, p95LatencyMs: 3_400 },
      balanced: { passRatePct: 93.4, p95LatencyMs: 1_650 },
      fast: { passRatePct: 86.2, p95LatencyMs: 690 },
      custom: { passRatePct: 92.1, p95LatencyMs: 1_050 },
    },
  },
];

export interface ParetoEvalOptions {
  avgInputTokens: number;
  avgOutputTokens: number;
  cacheHitRatePct: number;
  monthlyVolume: number;
  minAcceptablePassRatePct: number;
  retryOnFailure: boolean;
  baselineModelId?: string;
  enterpriseDiscountPct?: number;
}

export interface ParetoCandidateResult extends EvalCandidateInput {
  rawCostPer1kCallsUsd: number;
  effectiveAttemptsPerAccepted: number;
  costPer1kAcceptedUsd: number;
  monthlySpendUsd: number;
  meetsQualityBar: boolean;
  isParetoOptimal: boolean;
  savingsVsBaselineMonthlyUsd: number;
  savingsVsBaselinePct: number;
}

export interface ParetoEvalResult {
  candidates: ParetoCandidateResult[];
  paretoFrontierIds: string[];
  baselineCandidate: ParetoCandidateResult | null;
  recommendedMigration: ParetoCandidateResult | null;
  maxMonthlySavingsUsd: number;
}

export function evaluateParetoMatrix(
  candidates: readonly EvalCandidateInput[],
  options: ParetoEvalOptions,
): ParetoEvalResult {
  const avgIn = Math.max(
    1,
    Number.isFinite(options.avgInputTokens) ? options.avgInputTokens : 1000,
  );
  const avgOut = Math.max(
    1,
    Number.isFinite(options.avgOutputTokens) ? options.avgOutputTokens : 200,
  );
  const cacheHitRatio = Math.min(1, Math.max(0, (options.cacheHitRatePct || 0) / 100));
  const volume = Math.max(1, Number.isFinite(options.monthlyVolume) ? options.monthlyVolume : 1000);
  const minPass = Math.min(100, Math.max(1, options.minAcceptablePassRatePct || 85));
  const discountFactor = 1 - Math.min(60, Math.max(0, options.enterpriseDiscountPct ?? 0)) / 100;

  const computed: ParetoCandidateResult[] = candidates.map((c) => {
    const passRatePct = Math.min(
      100,
      Math.max(5, Number.isFinite(c.passRatePct) ? c.passRatePct : 80),
    );
    const effectiveDiscount = c.isCustomSku ? 1 : discountFactor;
    const inRate = Math.max(0, c.inputPricePerMtok) * effectiveDiscount;
    const cachedRate =
      (c.cachedInputPricePerMtok !== null
        ? Math.max(0, c.cachedInputPricePerMtok)
        : inRate * 0.25) * effectiveDiscount;
    const outRate = Math.max(0, c.outputPricePerMtok) * effectiveDiscount;

    const effectiveInRate = inRate * (1 - cacheHitRatio) + cachedRate * cacheHitRatio;
    const rawCostPerCall = (avgIn * effectiveInRate + avgOut * outRate) / 1_000_000;
    const rawCostPer1kCallsUsd = rawCostPerCall * 1_000;

    // Quality-adjusted attempts: if passRate is 80%, expected attempts per accepted outcome is 1 / 0.8 = 1.25
    const effectiveAttemptsPerAccepted = options.retryOnFailure
      ? Math.min(4, 100 / passRatePct)
      : 1;
    const costPer1kAcceptedUsd = rawCostPer1kCallsUsd * effectiveAttemptsPerAccepted;
    const monthlySpendUsd = (costPer1kAcceptedUsd / 1_000) * volume;

    return {
      ...c,
      passRatePct,
      rawCostPer1kCallsUsd,
      effectiveAttemptsPerAccepted,
      costPer1kAcceptedUsd,
      monthlySpendUsd,
      meetsQualityBar: passRatePct >= minPass,
      isParetoOptimal: false,
      savingsVsBaselineMonthlyUsd: 0,
      savingsVsBaselinePct: 0,
    };
  });

  // Pareto frontier: candidate A is dominated if another candidate B has >= passRate AND <= costPer1kAccepted (with at least one strict)
  const paretoFrontierIds: string[] = [];
  for (const a of computed) {
    const dominated = computed.some(
      (b) =>
        b.id !== a.id &&
        b.passRatePct >= a.passRatePct &&
        b.costPer1kAcceptedUsd <= a.costPer1kAcceptedUsd &&
        (b.passRatePct > a.passRatePct || b.costPer1kAcceptedUsd < a.costPer1kAcceptedUsd),
    );
    a.isParetoOptimal = !dominated;
    if (a.isParetoOptimal) paretoFrontierIds.push(a.id);
  }

  const baselineCandidate =
    computed.find((c) => c.id === options.baselineModelId) ??
    [...computed].sort((a, b) => b.monthlySpendUsd - a.monthlySpendUsd)[0] ??
    null;

  for (const c of computed) {
    if (baselineCandidate) {
      c.savingsVsBaselineMonthlyUsd = baselineCandidate.monthlySpendUsd - c.monthlySpendUsd;
      c.savingsVsBaselinePct =
        baselineCandidate.monthlySpendUsd > 0
          ? (c.savingsVsBaselineMonthlyUsd / baselineCandidate.monthlySpendUsd) * 100
          : 0;
    }
  }

  // Recommended migration: lowest monthlySpend among candidates meeting quality bar & Pareto optimal
  const eligible = computed.filter((c) => c.meetsQualityBar);
  const recommendedMigration =
    [...eligible].sort((a, b) => a.costPer1kAcceptedUsd - b.costPer1kAcceptedUsd)[0] ??
    [...computed].sort((a, b) => b.passRatePct - a.passRatePct)[0] ??
    null;

  const maxMonthlySavingsUsd =
    recommendedMigration && baselineCandidate
      ? Math.max(0, baselineCandidate.monthlySpendUsd - recommendedMigration.monthlySpendUsd)
      : 0;

  computed.sort((a, b) => a.costPer1kAcceptedUsd - b.costPer1kAcceptedUsd);

  return {
    candidates: computed,
    paretoFrontierIds,
    baselineCandidate,
    recommendedMigration,
    maxMonthlySavingsUsd,
  };
}

export function buildMigrationSignoffMarkdown(args: {
  orgName: string;
  suiteLabel: string;
  result: ParetoEvalResult;
  minPassRatePct: number;
  monthlyVolume: number;
  formatMoney: (usd: number) => string;
}): string {
  const { orgName, suiteLabel, result, minPassRatePct, monthlyVolume, formatMoney } = args;
  const dateStr = new Date().toISOString().slice(0, 10);
  const rec = result.recommendedMigration;
  const base = result.baselineCandidate;

  return [
    `# Model Migration Eval Sign-Off — ${orgName}`,
    `Date: ${dateStr} | Eval Suite: ${suiteLabel} | Quality Gate: ≥ ${minPassRatePct}% | Volume: ${monthlyVolume.toLocaleString()}/mo`,
    "",
    "## Executive Recommendation",
    rec && base
      ? `- **Migrate from ${base.modelName} → ${rec.modelName}** (${rec.passRatePct.toFixed(1)}% pass rate, ${rec.p95LatencyMs}ms P95)`
      : "- Insufficient candidate models evaluated.",
    `- **Estimated Monthly Savings:** ${formatMoney(result.maxMonthlySavingsUsd)}/mo (${formatMoney(result.maxMonthlySavingsUsd * 12)}/yr annualized)`,
    "",
    "## Candidate Pareto Matrix",
    "| Model | Provider | Pass Rate | P95 Latency | Cost / 1K Accepted | Monthly Spend | Frontier |",
    "| --- | --- | ---: | ---: | ---: | ---: | --- |",
    ...result.candidates.map(
      (c) =>
        `| ${c.modelName}${c.isCustomSku ? " (Custom SKU)" : ""} | ${c.provider} | ${c.passRatePct.toFixed(1)}% | ${c.p95LatencyMs}ms | ${formatMoney(c.costPer1kAcceptedUsd)} | ${formatMoney(c.monthlySpendUsd)} | ${c.isParetoOptimal ? "PARETO" : c.meetsQualityBar ? "Dominated" : "Below gate"} |`,
    ),
  ].join("\n");
}

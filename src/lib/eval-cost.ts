/**
 * Browser-safe LLM-as-a-Judge & CI Eval Suite Cost Estimator.
 * Compares unoptimized full-suite frontier judging on every PR against
 * golden-set sampling + two-tier judge cascading (cheap screen → frontier tie-break).
 */

export interface EvalCostInput {
  goldenSetCases: number;
  avgCaseInputTokens: number;
  avgCaseOutputTokens: number;
  prRunsPerMonth: number;
  nightlyRunsPerMonth: number;
  /** Target model under test rates ($ / 1M tokens) */
  sutInputPrice: number;
  sutOutputPrice: number;
  /** Frontier judge model rates ($ / 1M tokens) */
  frontierJudgeInputPrice: number;
  frontierJudgeOutputPrice: number;
  /** Cheap screener judge rates ($ / 1M tokens) */
  cheapJudgeInputPrice: number;
  cheapJudgeOutputPrice: number;
  /** Optimization controls */
  prSampleRatePct: number;
  cascadedJudgeEnabled: boolean;
  /** Share of cases escalated from cheap judge to frontier judge when uncertain/failing */
  escalationRatePct: number;
  judgeOutputTokensPerCase: number;
}

export interface EvalCostResult {
  baselineTotalRuns: number;
  optimizedTotalRuns: number;
  baselineSutMonthlyUsd: number;
  baselineJudgeMonthlyUsd: number;
  baselineMonthlyTotalUsd: number;
  optimizedSutMonthlyUsd: number;
  optimizedJudgeMonthlyUsd: number;
  optimizedMonthlyTotalUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPct: number;
  costPerFullSuiteRunUsd: number;
  costPerSampledPrRunUsd: number;
}

export const DEFAULT_EVAL_COST_INPUT: EvalCostInput = {
  goldenSetCases: 600,
  avgCaseInputTokens: 2_800,
  avgCaseOutputTokens: 450,
  prRunsPerMonth: 180,
  nightlyRunsPerMonth: 30,
  sutInputPrice: 2.5,
  sutOutputPrice: 12,
  frontierJudgeInputPrice: 5,
  frontierJudgeOutputPrice: 20,
  cheapJudgeInputPrice: 0.25,
  cheapJudgeOutputPrice: 1,
  prSampleRatePct: 25,
  cascadedJudgeEnabled: true,
  escalationRatePct: 18,
  judgeOutputTokensPerCase: 160,
};

export function calculateEvalSuiteCost(input: EvalCostInput): EvalCostResult {
  const cases = Math.max(1, input.goldenSetCases);
  const inMtok = Math.max(0, input.avgCaseInputTokens) / 1_000_000;
  const outMtok = Math.max(0, input.avgCaseOutputTokens) / 1_000_000;
  const judgeOutMtok = Math.max(0, input.judgeOutputTokensPerCase) / 1_000_000;
  const judgeInMtok = inMtok + outMtok + 0.0004; // rubric + prompt + response

  const prRuns = Math.max(0, input.prRunsPerMonth);
  const nightlyRuns = Math.max(0, input.nightlyRunsPerMonth);
  const sampleFrac = Math.min(100, Math.max(5, input.prSampleRatePct)) / 100;
  const escalationFrac = Math.min(100, Math.max(0, input.escalationRatePct)) / 100;

  const sutCostPerCase =
    inMtok * Math.max(0, input.sutInputPrice) + outMtok * Math.max(0, input.sutOutputPrice);
  const frontierJudgePerCase =
    judgeInMtok * Math.max(0, input.frontierJudgeInputPrice) +
    judgeOutMtok * Math.max(0, input.frontierJudgeOutputPrice);
  const cheapJudgePerCase =
    judgeInMtok * Math.max(0, input.cheapJudgeInputPrice) +
    judgeOutMtok * Math.max(0, input.cheapJudgeOutputPrice);

  const optimizedJudgePerCase = input.cascadedJudgeEnabled
    ? cheapJudgePerCase + escalationFrac * frontierJudgePerCase
    : frontierJudgePerCase;

  const baselineCasesEvaluated = cases * (prRuns + nightlyRuns);
  const optimizedCasesEvaluated = cases * (prRuns * sampleFrac + nightlyRuns);

  const baselineSutMonthlyUsd = baselineCasesEvaluated * sutCostPerCase;
  const baselineJudgeMonthlyUsd = baselineCasesEvaluated * frontierJudgePerCase;
  const baselineMonthlyTotalUsd = baselineSutMonthlyUsd + baselineJudgeMonthlyUsd;

  const optimizedSutMonthlyUsd = optimizedCasesEvaluated * sutCostPerCase;
  const optimizedJudgeMonthlyUsd = optimizedCasesEvaluated * optimizedJudgePerCase;
  const optimizedMonthlyTotalUsd = optimizedSutMonthlyUsd + optimizedJudgeMonthlyUsd;

  const monthlySavingsUsd = Math.max(0, baselineMonthlyTotalUsd - optimizedMonthlyTotalUsd);
  const savingsPct =
    baselineMonthlyTotalUsd > 0 ? (monthlySavingsUsd / baselineMonthlyTotalUsd) * 100 : 0;

  return {
    baselineTotalRuns: baselineCasesEvaluated,
    optimizedTotalRuns: Math.round(optimizedCasesEvaluated),
    baselineSutMonthlyUsd,
    baselineJudgeMonthlyUsd,
    baselineMonthlyTotalUsd,
    optimizedSutMonthlyUsd,
    optimizedJudgeMonthlyUsd,
    optimizedMonthlyTotalUsd,
    monthlySavingsUsd,
    annualSavingsUsd: monthlySavingsUsd * 12,
    savingsPct,
    costPerFullSuiteRunUsd: cases * (sutCostPerCase + frontierJudgePerCase),
    costPerSampledPrRunUsd: cases * sampleFrac * (sutCostPerCase + optimizedJudgePerCase),
  };
}

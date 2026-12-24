/**
 * Browser-safe Fine-Tuning vs. Prompt-Caching vs. PayGo Cumulative Crossover engine.
 * Models 18-month cumulative TCO including dataset curation, SFT/LoRA training,
 * evaluation runs, dedicated hosting floor, and periodic drift re-training.
 */

export interface FinetuneCrossoverInput {
  monthlyRequests: number;
  staticPrefixTokens: number;
  dynamicInputTokens: number;
  outputTokens: number;
  /** Frontier API rates ($ / 1M tokens) */
  frontierInputPrice: number;
  frontierCachedPrice: number;
  frontierOutputPrice: number;
  cacheHitRatePct: number;
  /** Fine-tuned model economics */
  datasetPrepOneTimeUsd: number;
  initialTrainingOneTimeUsd: number;
  evalGatePerCycleUsd: number;
  retrainCadenceMonths: number;
  retrainCostUsd: number;
  /** Monthly dedicated GPU/hosting floor for the fine-tuned model */
  finetuneMonthlyHostingFloorUsd: number;
  /** Incremental per-token fee if serverless FT endpoint ($/1M), or 0 for dedicated */
  finetuneInputPrice: number;
  finetuneOutputPrice: number;
  /** Expected monthly prompt growth rate (%) */
  monthlyVolumeGrowthPct: number;
  horizonMonths?: number;
}

export interface CrossoverMonthPoint {
  month: number;
  label: string;
  monthlyRequests: number;
  paygoCumulativeUsd: number;
  cachedCumulativeUsd: number;
  finetuneCumulativeUsd: number;
  retrainEvent: boolean;
}

export interface FinetuneCrossoverResult {
  points: CrossoverMonthPoint[];
  crossoverVsPaygoMonth: number | null;
  crossoverVsCachedMonth: number | null;
  finalPaygoUsd: number;
  finalCachedUsd: number;
  finalFinetuneUsd: number;
  winningStrategy: "paygo" | "prompt-caching" | "fine-tuning";
  netAdvantageVsCachedUsd: number;
}

export const DEFAULT_FINETUNE_CROSSOVER_INPUT: FinetuneCrossoverInput = {
  monthlyRequests: 1_200_000,
  staticPrefixTokens: 3_500,
  dynamicInputTokens: 600,
  outputTokens: 320,
  frontierInputPrice: 3,
  frontierCachedPrice: 0.3,
  frontierOutputPrice: 15,
  cacheHitRatePct: 82,
  datasetPrepOneTimeUsd: 18_000,
  initialTrainingOneTimeUsd: 6_500,
  evalGatePerCycleUsd: 2_000,
  retrainCadenceMonths: 3,
  retrainCostUsd: 3_500,
  finetuneMonthlyHostingFloorUsd: 3_600,
  finetuneInputPrice: 0,
  finetuneOutputPrice: 0,
  monthlyVolumeGrowthPct: 6,
  horizonMonths: 18,
};

export function simulateFinetuneCrossover(input: FinetuneCrossoverInput): FinetuneCrossoverResult {
  const months = Math.min(36, Math.max(6, Math.round(input.horizonMonths ?? 18)));
  const growth = Math.max(-20, Math.min(60, input.monthlyVolumeGrowthPct)) / 100;
  const cacheFrac = Math.min(100, Math.max(0, input.cacheHitRatePct)) / 100;
  const retrainEvery = Math.max(0, Math.round(input.retrainCadenceMonths));

  let paygoCum = 0;
  let cachedCum = 0;
  let finetuneCum =
    Math.max(0, input.datasetPrepOneTimeUsd) +
    Math.max(0, input.initialTrainingOneTimeUsd) +
    Math.max(0, input.evalGatePerCycleUsd);

  let crossoverVsPaygoMonth: number | null = null;
  let crossoverVsCachedMonth: number | null = null;

  const points: CrossoverMonthPoint[] = [];

  for (let m = 1; m <= months; m += 1) {
    const reqs = Math.max(0, input.monthlyRequests) * Math.pow(1 + growth, m - 1);
    const staticMtok = (reqs * Math.max(0, input.staticPrefixTokens)) / 1_000_000;
    const dynamicMtok = (reqs * Math.max(0, input.dynamicInputTokens)) / 1_000_000;
    const outMtok = (reqs * Math.max(0, input.outputTokens)) / 1_000_000;

    const monthlyPaygo =
      (staticMtok + dynamicMtok) * Math.max(0, input.frontierInputPrice) +
      outMtok * Math.max(0, input.frontierOutputPrice);

    const monthlyCached =
      staticMtok *
        (cacheFrac * Math.max(0, input.frontierCachedPrice) +
          (1 - cacheFrac) * Math.max(0, input.frontierInputPrice)) +
      dynamicMtok * Math.max(0, input.frontierInputPrice) +
      outMtok * Math.max(0, input.frontierOutputPrice);

    const retrainEvent = retrainEvery > 0 && m > 1 && (m - 1) % retrainEvery === 0;
    const monthlyFinetune =
      Math.max(0, input.finetuneMonthlyHostingFloorUsd) +
      dynamicMtok * Math.max(0, input.finetuneInputPrice) +
      outMtok * Math.max(0, input.finetuneOutputPrice) +
      (retrainEvent
        ? Math.max(0, input.retrainCostUsd) + Math.max(0, input.evalGatePerCycleUsd)
        : 0);

    paygoCum += monthlyPaygo;
    cachedCum += monthlyCached;
    finetuneCum += monthlyFinetune;

    if (crossoverVsPaygoMonth === null && finetuneCum <= paygoCum) {
      crossoverVsPaygoMonth = m;
    }
    if (crossoverVsCachedMonth === null && finetuneCum <= cachedCum) {
      crossoverVsCachedMonth = m;
    }

    points.push({
      month: m,
      label: `M${m}`,
      monthlyRequests: Math.round(reqs),
      paygoCumulativeUsd: Math.round(paygoCum),
      cachedCumulativeUsd: Math.round(cachedCum),
      finetuneCumulativeUsd: Math.round(finetuneCum),
      retrainEvent,
    });
  }

  const finalPaygoUsd = Math.round(paygoCum);
  const finalCachedUsd = Math.round(cachedCum);
  const finalFinetuneUsd = Math.round(finetuneCum);

  const lowest = Math.min(finalPaygoUsd, finalCachedUsd, finalFinetuneUsd);
  const winningStrategy: FinetuneCrossoverResult["winningStrategy"] =
    lowest === finalFinetuneUsd
      ? "fine-tuning"
      : lowest === finalCachedUsd
        ? "prompt-caching"
        : "paygo";

  return {
    points,
    crossoverVsPaygoMonth,
    crossoverVsCachedMonth,
    finalPaygoUsd,
    finalCachedUsd,
    finalFinetuneUsd,
    winningStrategy,
    netAdvantageVsCachedUsd: finalCachedUsd - finalFinetuneUsd,
  };
}

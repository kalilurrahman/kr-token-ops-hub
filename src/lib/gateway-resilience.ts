/**
 * Browser-safe AI Gateway Failover, 429 Retry-Storm & Latency SLO Simulator.
 * Compares naive retry-until-timeout against circuit-breaker + tiered failover
 * across error rates, retry multipliers, timeout token waste, and SLO penalties.
 */

export interface GatewayResilienceInput {
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  primaryInputPrice: number;
  primaryOutputPrice: number;
  fallbackInputPrice: number;
  fallbackOutputPrice: number;
  /** % of requests experiencing HTTP 429 / 5xx on primary */
  primaryErrorRatePct: number;
  /** Max retries on naive policy before failing */
  naiveMaxRetries: number;
  /** Cross-region failover surcharge % on fallback */
  failoverSurchargePct: number;
  /** Fraction of timed-out calls that still billed input tokens (%) */
  timeoutBilledPct: number;
  /** Estimated p95 latency (seconds) for primary healthy vs retry vs fallback */
  primaryLatencySec: number;
  retryBackoffSec: number;
  fallbackLatencySec: number;
  /** SLA latency target (seconds) & penalty per 1,000 breached requests */
  sloTargetSec: number;
  sloPenaltyPer1kUsd: number;
}

export interface GatewayResiliencePoint {
  errorRatePct: number;
  naiveMonthlyUsd: number;
  resilientMonthlyUsd: number;
}

export interface GatewayResilienceResult {
  healthyBaseMonthlyUsd: number;
  naiveMonthlyTotalUsd: number;
  naiveRetryWasteUsd: number;
  naiveSloPenaltyUsd: number;
  naiveEffectiveMultiplier: number;
  naiveP95LatencySec: number;
  resilientMonthlyTotalUsd: number;
  resilientFailoverPremiumUsd: number;
  resilientSloPenaltyUsd: number;
  resilientEffectiveMultiplier: number;
  resilientP95LatencySec: number;
  monthlySavingsUsd: number;
  savingsPct: number;
  sensitivityCurve: GatewayResiliencePoint[];
}

export const DEFAULT_GATEWAY_RESILIENCE_INPUT: GatewayResilienceInput = {
  monthlyRequests: 2_500_000,
  avgInputTokens: 2_400,
  avgOutputTokens: 420,
  primaryInputPrice: 3,
  primaryOutputPrice: 15,
  fallbackInputPrice: 0.8,
  fallbackOutputPrice: 4,
  primaryErrorRatePct: 8,
  naiveMaxRetries: 3,
  failoverSurchargePct: 10,
  timeoutBilledPct: 65,
  primaryLatencySec: 2.2,
  retryBackoffSec: 1.8,
  fallbackLatencySec: 1.6,
  sloTargetSec: 4.5,
  sloPenaltyPer1kUsd: 12,
};

function evaluateAtErrorRate(input: GatewayResilienceInput, errorRatePct: number) {
  const reqs = Math.max(0, input.monthlyRequests);
  const err = Math.min(60, Math.max(0, errorRatePct)) / 100;
  const inMtok = Math.max(0, input.avgInputTokens) / 1_000_000;
  const outMtok = Math.max(0, input.avgOutputTokens) / 1_000_000;
  const billedFrac = Math.min(100, Math.max(0, input.timeoutBilledPct)) / 100;
  const surcharge = 1 + Math.max(0, input.failoverSurchargePct) / 100;

  const primaryCallCost = inMtok * input.primaryInputPrice + outMtok * input.primaryOutputPrice;
  const primaryTimeoutCost = inMtok * input.primaryInputPrice * billedFrac;
  const fallbackCallCost =
    (inMtok * input.fallbackInputPrice + outMtok * input.fallbackOutputPrice) * surcharge;

  const healthyBaseMonthlyUsd = reqs * primaryCallCost;

  // Naive retry-all: expected wasted attempts on primary before success or exhaustion
  const retries = Math.max(1, Math.min(8, Math.round(input.naiveMaxRetries)));
  let expectedExtraAttempts = 0;
  for (let k = 1; k <= retries; k += 1) {
    expectedExtraAttempts += Math.pow(err, k);
  }
  const naiveRetryWasteUsd = reqs * expectedExtraAttempts * primaryTimeoutCost;
  const naiveMonthlyTotalUsd = healthyBaseMonthlyUsd + naiveRetryWasteUsd;
  const naiveEffectiveMultiplier = 1 + expectedExtraAttempts;

  // Naive latency: fraction experiencing >=1 retry crosses p95 quickly
  const naiveP95LatencySec =
    input.primaryLatencySec +
    (err > 0.05
      ? retries * input.retryBackoffSec * Math.min(1, err * 6)
      : err * input.retryBackoffSec);
  const naiveBreachShare = naiveP95LatencySec > input.sloTargetSec ? Math.min(1, err * 1.4) : 0;
  const naiveSloPenaltyUsd =
    ((reqs * naiveBreachShare) / 1_000) * Math.max(0, input.sloPenaltyPer1kUsd);

  // Resilient circuit-breaker + fast fallback: 1 quick probe timeout then fallback immediately
  const resilientFailoverReqs = reqs * err;
  const resilientPrimaryCost = reqs * (1 - err) * primaryCallCost;
  const resilientFallbackCost =
    resilientFailoverReqs * (fallbackCallCost + primaryTimeoutCost * 0.25);
  const resilientMonthlyTotalUsd = resilientPrimaryCost + resilientFallbackCost;
  const resilientFailoverPremiumUsd = Math.max(0, resilientMonthlyTotalUsd - healthyBaseMonthlyUsd);
  const resilientEffectiveMultiplier = 1 + err * 0.25;
  const resilientP95LatencySec =
    err > 0.05
      ? Math.max(input.primaryLatencySec, input.fallbackLatencySec + 0.5)
      : input.primaryLatencySec;
  const resilientBreachShare =
    resilientP95LatencySec > input.sloTargetSec ? Math.min(0.25, err * 0.3) : 0;
  const resilientSloPenaltyUsd =
    ((reqs * resilientBreachShare) / 1_000) * Math.max(0, input.sloPenaltyPer1kUsd);

  return {
    healthyBaseMonthlyUsd,
    naiveMonthlyTotalUsd,
    naiveRetryWasteUsd,
    naiveSloPenaltyUsd,
    naiveEffectiveMultiplier,
    naiveP95LatencySec,
    resilientMonthlyTotalUsd,
    resilientFailoverPremiumUsd,
    resilientSloPenaltyUsd,
    resilientEffectiveMultiplier,
    resilientP95LatencySec,
  };
}

export function simulateGatewayResilience(input: GatewayResilienceInput): GatewayResilienceResult {
  const current = evaluateAtErrorRate(input, input.primaryErrorRatePct);
  const naiveAllIn = current.naiveMonthlyTotalUsd + current.naiveSloPenaltyUsd;
  const resilientAllIn = current.resilientMonthlyTotalUsd + current.resilientSloPenaltyUsd;
  const monthlySavingsUsd = Math.max(0, naiveAllIn - resilientAllIn);
  const savingsPct = naiveAllIn > 0 ? (monthlySavingsUsd / naiveAllIn) * 100 : 0;

  const rates = [0, 2, 5, 8, 12, 16, 20, 25];
  const sensitivityCurve: GatewayResiliencePoint[] = rates.map((rate) => {
    const pt = evaluateAtErrorRate(input, rate);
    return {
      errorRatePct: rate,
      naiveMonthlyUsd: Math.round(pt.naiveMonthlyTotalUsd + pt.naiveSloPenaltyUsd),
      resilientMonthlyUsd: Math.round(pt.resilientMonthlyTotalUsd + pt.resilientSloPenaltyUsd),
    };
  });

  return {
    ...current,
    monthlySavingsUsd,
    savingsPct,
    sensitivityCurve,
  };
}

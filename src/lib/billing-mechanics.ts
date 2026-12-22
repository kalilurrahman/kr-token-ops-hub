export interface BlendedSavingsInput {
  requestsPerMonth: number;
  inputTokens: number;
  outputTokens: number;
  cacheHitRatePercent: number;
  batchSharePercent: number;
  cheapModelSharePercent: number;
  implementationCost: number;
  premiumInput: number;
  premiumOutput: number;
  premiumCachedInput: number;
  premiumCacheWrite: number;
  premiumLongContextThreshold?: number | null;
  premiumLongContextInput?: number | null;
  premiumLongContextOutput?: number | null;
  cheapInput: number;
  cheapOutput: number;
  cheapCachedInput: number;
  cheapCacheWrite: number;
  cheapLongContextThreshold?: number | null;
  cheapLongContextInput?: number | null;
  cheapLongContextOutput?: number | null;
}

export interface BlendedSavingsResult {
  baselineMonthly: number;
  optimizedMonthly: number;
  savings: number;
  savingsPct: number;
  paybackMonths: number;
  premiumCliffTriggered: boolean;
  cheapCliffTriggered: boolean;
  effectivePremiumInput: number;
  effectivePremiumOutput: number;
}

export interface ReasoningTaxInput {
  requestsPerMonth: number;
  inputTokens: number;
  visibleOutputTokens: number;
  thinkingMultiplier: number;
  targetThinkingMultiplier: number;
  inputPrice: number;
  outputPrice: number;
}

export interface ReasoningTaxResult {
  baselineThinkingTokensPerReq: number;
  targetThinkingTokensPerReq: number;
  baselineMonthly: number;
  hiddenThinkingTaxMonthly: number;
  targetMonthly: number;
  monthlySavings: number;
  thinkingShareOfBillPct: number;
}

export interface ContextCliffInput {
  requestsPerMonth: number;
  inputTokens: number;
  outputTokens: number;
  compactedInputTokens: number;
  cliffThresholdTokens: number;
  standardInputPrice: number;
  standardOutputPrice: number;
  longContextInputPrice: number;
  longContextOutputPrice: number;
  compactionMonthlyOverhead: number;
}

export interface ContextCliffResult {
  crossesCliff: boolean;
  uncompactedMonthly: number;
  compactedMonthly: number;
  cliffSurchargeMonthly: number;
  netMonthlySavings: number;
  tokensOverCliff: number;
}

export interface CacheTtlBreakEvenInput {
  prefixTokens: number;
  requestsPerMinute: number;
  ttlMinutes: number;
  inputPrice: number;
  cacheWritePrice: number;
  cacheReadPrice: number;
  hoursPerDay: number;
}

export interface CacheTtlBreakEvenResult {
  expectedHitRate: number;
  writesPerHour: number;
  readsPerHour: number;
  uncachedMonthly: number;
  cachedMonthly: number;
  monthlyNetDifference: number;
  breakEvenRpm: number | null;
  isWorthwhile: boolean;
}

const nonneg = (n: number) => (Number.isFinite(n) ? Math.max(0, n) : 0);
const clampPct = (n: number) => Math.min(100, nonneg(n)) / 100;

/**
 * Blended savings using real cached-input prices, cache-write prices on misses,
 * and automatic whole-request long-context cliff repricing when applicable.
 */
export function calculateBlendedSavings(input: BlendedSavingsInput): BlendedSavingsResult {
  const reqs = nonneg(input.requestsPerMonth);
  const inTok = nonneg(input.inputTokens);
  const outTok = nonneg(input.outputTokens);
  const hit = clampPct(input.cacheHitRatePercent);
  const cheapShare = clampPct(input.cheapModelSharePercent);
  const premiumShare = 1 - cheapShare;
  const batchDiscount = 1 - clampPct(input.batchSharePercent) * 0.5;

  const premiumCliffTriggered =
    input.premiumLongContextThreshold != null &&
    inTok > input.premiumLongContextThreshold &&
    input.premiumLongContextInput != null &&
    input.premiumLongContextOutput != null;
  const cheapCliffTriggered =
    input.cheapLongContextThreshold != null &&
    inTok > input.cheapLongContextThreshold &&
    input.cheapLongContextInput != null &&
    input.cheapLongContextOutput != null;

  const effPremIn = premiumCliffTriggered
    ? input.premiumLongContextInput!
    : nonneg(input.premiumInput);
  const effPremOut = premiumCliffTriggered
    ? input.premiumLongContextOutput!
    : nonneg(input.premiumOutput);
  const premScale = input.premiumInput > 0 ? effPremIn / input.premiumInput : 1;
  const effPremCached = nonneg(input.premiumCachedInput) * premScale;
  const effPremWrite = nonneg(input.premiumCacheWrite) * premScale;

  const effCheapIn = cheapCliffTriggered ? input.cheapLongContextInput! : nonneg(input.cheapInput);
  const effCheapOut = cheapCliffTriggered
    ? input.cheapLongContextOutput!
    : nonneg(input.cheapOutput);
  const cheapScale = input.cheapInput > 0 ? effCheapIn / input.cheapInput : 1;
  const effCheapCached = nonneg(input.cheapCachedInput) * cheapScale;
  const effCheapWrite = nonneg(input.cheapCacheWrite) * cheapScale;

  const baselinePerReq = (inTok * effPremIn + outTok * effPremOut) / 1_000_000;
  const baselineMonthly = baselinePerReq * reqs;

  // When cacheHitRate is 0, traffic pays standard input (no cache write surcharge).
  // When cacheHitRate > 0, misses pay cache write rate and hits pay cached read rate.
  const premInputRate = hit > 0 ? hit * effPremCached + (1 - hit) * effPremWrite : effPremIn;
  const cheapInputRate = hit > 0 ? hit * effCheapCached + (1 - hit) * effCheapWrite : effCheapIn;

  const premiumCost = (inTok * premInputRate + outTok * effPremOut) / 1_000_000;
  const cheapCost = (inTok * cheapInputRate + outTok * effCheapOut) / 1_000_000;

  const optimizedMonthly =
    (premiumShare * premiumCost + cheapShare * cheapCost) * reqs * batchDiscount;
  const savings = baselineMonthly - optimizedMonthly;

  return {
    baselineMonthly,
    optimizedMonthly,
    savings,
    savingsPct: baselineMonthly > 0 ? (savings / baselineMonthly) * 100 : 0,
    paybackMonths: savings > 0 ? nonneg(input.implementationCost) / savings : 0,
    premiumCliffTriggered,
    cheapCliffTriggered,
    effectivePremiumInput: effPremIn,
    effectivePremiumOutput: effPremOut,
  };
}

/**
 * Models always-on or tunable reasoning models where hidden thinking tokens are billed as output.
 */
export function calculateReasoningTax(input: ReasoningTaxInput): ReasoningTaxResult {
  const reqs = nonneg(input.requestsPerMonth);
  const inTok = nonneg(input.inputTokens);
  const visOut = nonneg(input.visibleOutputTokens);
  const baseMult = nonneg(input.thinkingMultiplier);
  const targetMult = nonneg(input.targetThinkingMultiplier);
  const inPrice = nonneg(input.inputPrice);
  const outPrice = nonneg(input.outputPrice);

  const baselineThinkingTokensPerReq = visOut * baseMult;
  const targetThinkingTokensPerReq = visOut * targetMult;

  const inputMonthly = (reqs * inTok * inPrice) / 1_000_000;
  const visibleOutMonthly = (reqs * visOut * outPrice) / 1_000_000;
  const hiddenThinkingTaxMonthly = (reqs * baselineThinkingTokensPerReq * outPrice) / 1_000_000;
  const targetThinkingMonthly = (reqs * targetThinkingTokensPerReq * outPrice) / 1_000_000;

  const baselineMonthly = inputMonthly + visibleOutMonthly + hiddenThinkingTaxMonthly;
  const targetMonthly = inputMonthly + visibleOutMonthly + targetThinkingMonthly;

  return {
    baselineThinkingTokensPerReq,
    targetThinkingTokensPerReq,
    baselineMonthly,
    hiddenThinkingTaxMonthly,
    targetMonthly,
    monthlySavings: baselineMonthly - targetMonthly,
    thinkingShareOfBillPct:
      baselineMonthly > 0 ? (hiddenThinkingTaxMonthly / baselineMonthly) * 100 : 0,
  };
}

/**
 * Models whole-request long-context repricing cliffs (100K, 200K, 272K) vs. compacting below the threshold.
 */
export function calculateContextCliff(input: ContextCliffInput): ContextCliffResult {
  const reqs = nonneg(input.requestsPerMonth);
  const inTok = nonneg(input.inputTokens);
  const outTok = nonneg(input.outputTokens);
  const compTok = nonneg(input.compactedInputTokens);
  const threshold = nonneg(input.cliffThresholdTokens);

  const crossesCliff = inTok > threshold;
  const activeInPrice = crossesCliff
    ? nonneg(input.longContextInputPrice)
    : nonneg(input.standardInputPrice);
  const activeOutPrice = crossesCliff
    ? nonneg(input.longContextOutputPrice)
    : nonneg(input.standardOutputPrice);

  const uncompactedMonthly = (reqs * (inTok * activeInPrice + outTok * activeOutPrice)) / 1_000_000;
  const standardOnlyMonthly =
    (reqs *
      (inTok * nonneg(input.standardInputPrice) + outTok * nonneg(input.standardOutputPrice))) /
    1_000_000;

  const compCrosses = compTok > threshold;
  const compInPrice = compCrosses
    ? nonneg(input.longContextInputPrice)
    : nonneg(input.standardInputPrice);
  const compOutPrice = compCrosses
    ? nonneg(input.longContextOutputPrice)
    : nonneg(input.standardOutputPrice);
  const compactedMonthly =
    (reqs * (compTok * compInPrice + outTok * compOutPrice)) / 1_000_000 +
    nonneg(input.compactionMonthlyOverhead);

  return {
    crossesCliff,
    uncompactedMonthly,
    compactedMonthly,
    cliffSurchargeMonthly: Math.max(0, uncompactedMonthly - standardOnlyMonthly),
    netMonthlySavings: uncompactedMonthly - compactedMonthly,
    tokensOverCliff: Math.max(0, inTok - threshold),
  };
}

/**
 * Models Poisson traffic arrival over a sliding or fixed cache TTL window.
 * Every cache miss pays cacheWritePrice; subsequent arrivals within ttlMinutes pay cacheReadPrice.
 * Probability next request hits an active cache under Poisson arrivals: P(hit) = 1 - exp(-rpm * ttlMinutes).
 */
export function calculateCacheTtlBreakEven(input: CacheTtlBreakEvenInput): CacheTtlBreakEvenResult {
  const prefix = nonneg(input.prefixTokens);
  const rpm = nonneg(input.requestsPerMinute);
  const ttl = nonneg(input.ttlMinutes);
  const inPrice = nonneg(input.inputPrice);
  const writePrice = nonneg(input.cacheWritePrice);
  const readPrice = nonneg(input.cacheReadPrice);
  const hoursPerDay = Math.min(24, nonneg(input.hoursPerDay));

  const expectedHitRate = rpm > 0 && ttl > 0 ? 1 - Math.exp(-rpm * ttl) : 0;
  const reqsPerHour = rpm * 60;
  const readsPerHour = reqsPerHour * expectedHitRate;
  const writesPerHour = reqsPerHour * (1 - expectedHitRate);

  const monthlyRequests = reqsPerHour * hoursPerDay * 30;
  const uncachedMonthly = (monthlyRequests * prefix * inPrice) / 1_000_000;
  const blendedRate = expectedHitRate * readPrice + (1 - expectedHitRate) * writePrice;
  const cachedMonthly = (monthlyRequests * prefix * blendedRate) / 1_000_000;
  const monthlyNetDifference = uncachedMonthly - cachedMonthly;

  // Solve hit * read + (1 - hit) * write = inPrice -> hit_be = (write - inPrice) / (write - read)
  let breakEvenRpm: number | null = null;
  if (writePrice <= inPrice && readPrice < inPrice) {
    breakEvenRpm = 0;
  } else if (writePrice > readPrice && ttl > 0) {
    const hitBreakEven = (writePrice - inPrice) / (writePrice - readPrice);
    if (hitBreakEven > 0 && hitBreakEven < 1) {
      breakEvenRpm = -Math.log(1 - hitBreakEven) / ttl;
    }
  }

  return {
    expectedHitRate,
    writesPerHour,
    readsPerHour,
    uncachedMonthly,
    cachedMonthly,
    monthlyNetDifference,
    breakEvenRpm,
    isWorthwhile: monthlyNetDifference > 0,
  };
}

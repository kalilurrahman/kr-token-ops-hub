/**
 * Browser-safe Cache TTL Arrival-Pattern & Keep-Alive Ping ROI Simulator.
 * Compares Uncached, 5-min TTL, 1-hr TTL, and 5-min TTL + Synthetic Keep-Alive
 * across realistic diurnal traffic (peak vs quiet hours).
 */

export interface CacheWarmupInput {
  prefixTokens: number;
  baseInputPricePerMtok: number;
  cacheReadMultiplier: number;
  shortWriteMultiplier: number;
  longWriteMultiplier: number;
  /** Peak hours per day (1-24) and requests/hr during peak vs off-peak */
  peakHoursPerDay: number;
  peakRequestsPerHour: number;
  offPeakRequestsPerHour: number;
  /** Number of independent cache shards/tenants sharing same prefix */
  cacheShards: number;
}

export interface CacheWarmupStrategy {
  id: "uncached" | "ttl-5m" | "ttl-1h" | "ttl-5m-keepalive";
  label: string;
  monthlyWriteUsd: number;
  monthlyReadUsd: number;
  monthlyPingUsd: number;
  monthlyTotalUsd: number;
  savingsVsUncachedPct: number;
  effectiveHitRatePct: number;
}

export interface CacheWarmupResult {
  strategies: CacheWarmupStrategy[];
  winner: CacheWarmupStrategy;
  keepAliveWorthIt: boolean;
  monthlySavingsOverNaive5mUsd: number;
}

export const DEFAULT_CACHE_WARMUP_INPUT: CacheWarmupInput = {
  prefixTokens: 18_000,
  baseInputPricePerMtok: 3,
  cacheReadMultiplier: 0.1,
  shortWriteMultiplier: 1.25,
  longWriteMultiplier: 2.0,
  peakHoursPerDay: 10,
  peakRequestsPerHour: 120,
  offPeakRequestsPerHour: 4,
  cacheShards: 3,
};

/** Probability an exponential Poisson gap between arrivals exceeds ttlMinutes. */
function probGapExceeds(requestsPerHourPerShard: number, ttlMinutes: number): number {
  if (requestsPerHourPerShard <= 0) return 1;
  const lambdaPerMin = requestsPerHourPerShard / 60;
  return Math.exp(-lambdaPerMin * ttlMinutes);
}

export function simulateCacheWarmup(input: CacheWarmupInput): CacheWarmupResult {
  const days = 30;
  const peakHours = Math.min(24, Math.max(0, input.peakHoursPerDay));
  const offPeakHours = 24 - peakHours;
  const shards = Math.max(1, Math.round(input.cacheShards));

  const peakTotalReqs = peakHours * days * Math.max(0, input.peakRequestsPerHour);
  const offPeakTotalReqs = offPeakHours * days * Math.max(0, input.offPeakRequestsPerHour);
  const totalReqs = peakTotalReqs + offPeakTotalReqs;

  const peakPerShardHr = Math.max(0, input.peakRequestsPerHour) / shards;
  const offPeakPerShardHr = Math.max(0, input.offPeakRequestsPerHour) / shards;

  const mtokPerReq = Math.max(0, input.prefixTokens) / 1_000_000;
  const basePrice = Math.max(0, input.baseInputPricePerMtok);
  const readPrice = basePrice * input.cacheReadMultiplier;
  const write5mPrice = basePrice * input.shortWriteMultiplier;
  const write1hPrice = basePrice * input.longWriteMultiplier;

  const uncachedTotal = totalReqs * mtokPerReq * basePrice;

  const evalTtl = (
    id: "ttl-5m" | "ttl-1h",
    label: string,
    ttlMin: number,
    writePrice: number,
  ): CacheWarmupStrategy => {
    const pMissPeak = probGapExceeds(peakPerShardHr, ttlMin);
    const pMissOff = probGapExceeds(offPeakPerShardHr, ttlMin);
    const misses = peakTotalReqs * pMissPeak + offPeakTotalReqs * pMissOff;
    const hits = Math.max(0, totalReqs - misses);
    const monthlyWriteUsd = misses * mtokPerReq * writePrice;
    const monthlyReadUsd = hits * mtokPerReq * readPrice;
    const monthlyTotalUsd = monthlyWriteUsd + monthlyReadUsd;
    return {
      id,
      label,
      monthlyWriteUsd,
      monthlyReadUsd,
      monthlyPingUsd: 0,
      monthlyTotalUsd,
      savingsVsUncachedPct:
        uncachedTotal > 0 ? ((uncachedTotal - monthlyTotalUsd) / uncachedTotal) * 100 : 0,
      effectiveHitRatePct: totalReqs > 0 ? (hits / totalReqs) * 100 : 0,
    };
  };

  const ttl5m = evalTtl("ttl-5m", "5-min TTL (Natural Traffic)", 5, write5mPrice);
  const ttl1h = evalTtl("ttl-1h", "1-hr TTL (Extended Write)", 60, write1hPrice);

  // Synthetic keep-alive: ping every 4.5 min per shard during off-peak hours (keeps cache warm)
  const pingsPerOffPeakHrPerShard = 60 / 4.5;
  const monthlyPings = offPeakHours * days * shards * pingsPerOffPeakHrPerShard;
  const keepAlivePingUsd = monthlyPings * mtokPerReq * readPrice;
  // With keep-alive, only 1 initial write per shard per day + rare peak misses eliminated
  const initialWrites = shards * days;
  const kaWriteUsd = initialWrites * mtokPerReq * write5mPrice;
  const kaReadUsd = Math.max(0, totalReqs - initialWrites) * mtokPerReq * readPrice;
  const kaTotal = kaWriteUsd + kaReadUsd + keepAlivePingUsd;

  const ttl5mKeepAlive: CacheWarmupStrategy = {
    id: "ttl-5m-keepalive",
    label: "5-min TTL + Keep-Alive Ping",
    monthlyWriteUsd: kaWriteUsd,
    monthlyReadUsd: kaReadUsd,
    monthlyPingUsd: keepAlivePingUsd,
    monthlyTotalUsd: kaTotal,
    savingsVsUncachedPct: uncachedTotal > 0 ? ((uncachedTotal - kaTotal) / uncachedTotal) * 100 : 0,
    effectiveHitRatePct: totalReqs > 0 ? ((totalReqs - initialWrites) / totalReqs) * 100 : 0,
  };

  const uncached: CacheWarmupStrategy = {
    id: "uncached",
    label: "Uncached Prefix Baseline",
    monthlyWriteUsd: 0,
    monthlyReadUsd: 0,
    monthlyPingUsd: 0,
    monthlyTotalUsd: uncachedTotal,
    savingsVsUncachedPct: 0,
    effectiveHitRatePct: 0,
  };

  const strategies = [uncached, ttl5m, ttl1h, ttl5mKeepAlive];
  const winner = [...strategies].sort((a, b) => a.monthlyTotalUsd - b.monthlyTotalUsd)[0];
  const keepAliveWorthIt = ttl5mKeepAlive.monthlyTotalUsd < ttl5m.monthlyTotalUsd;
  const monthlySavingsOverNaive5mUsd = Math.max(0, ttl5m.monthlyTotalUsd - winner.monthlyTotalUsd);

  return {
    strategies,
    winner,
    keepAliveWorthIt,
    monthlySavingsOverNaive5mUsd,
  };
}

export interface CacheTtlCurveInput {
  baseInputPerMtok: number;
  cachedReadPerMtok: number;
  cacheWriteShortPerMtok: number | null;
  cacheWriteLongPerMtok: number | null;
  prefixTokens: number;
  enterpriseDiscountPct?: number;
  requestsPerHourPoints?: readonly number[];
}

export interface CacheTtlPoint {
  requestsPerHour: number;
  label: string;
  missRateShort: number;
  missRateLong: number;
  noCachePerMtok: number;
  shortTtlPerMtok: number;
  longTtlPerMtok: number;
  noCacheMonthlyUsd: number;
  shortTtlMonthlyUsd: number;
  longTtlMonthlyUsd: number;
  recommended: "No cache" | "5-min TTL" | "1-hr TTL";
}

export interface CacheTtlAnalysis {
  points: CacheTtlPoint[];
  shortWritePerMtok: number;
  longWritePerMtok: number;
  shortVsUncachedBreakEvenRph: number | null;
  longVsUncachedBreakEvenRph: number | null;
  longVsShortBreakEvenRph: number | null;
}

export const DEFAULT_RPH_POINTS: readonly number[] = [0.25, 0.5, 1, 2, 4, 6, 12, 24, 60];

const SHORT_TTL_HOURS = 5 / 60;
const LONG_TTL_HOURS = 1;
const HOURS_PER_MONTH = 730;

function formatRphLabel(rph: number): string {
  return rph < 1 ? `${rph}/h` : `${Number.isInteger(rph) ? rph : rph.toFixed(1)}/h`;
}

/**
 * Fixed renewal-window miss probability under steady request arrival rate `rph`:
 * after one write, requests arriving inside the TTL window hit cache, yielding
 * expected writes per request = 1 / (1 + rph * ttlHours).
 */
export function fixedWindowMissRate(requestsPerHour: number, ttlHours: number): number {
  const safeRph = Math.max(0, requestsPerHour);
  return 1 / (1 + safeRph * ttlHours);
}

function solveTtlVsUncached(
  base: number,
  read: number,
  write: number,
  ttlHours: number,
): number | null {
  if (read >= base) return null;
  if (write <= base) return 0;
  const maxMiss = (base - read) / (write - read);
  if (maxMiss <= 0 || maxMiss >= 1) return null;
  return (1 / maxMiss - 1) / ttlHours;
}

function solveLongVsShort(
  read: number,
  writeShort: number,
  writeLong: number,
  ttlShort: number,
  ttlLong: number,
): number | null {
  const deltaShort = writeShort - read;
  const deltaLong = writeLong - read;
  if (deltaLong <= 0) return 0;
  if (deltaShort <= 0) return null;
  // (1 + r * ttlLong) / (1 + r * ttlShort) > deltaLong / deltaShort
  const ratio = deltaLong / deltaShort;
  if (ratio <= 1) return 0;
  const denom = ttlLong - ratio * ttlShort;
  if (denom <= 0) return null;
  return (ratio - 1) / denom;
}

export function calculateCacheTtlCurves(input: CacheTtlCurveInput): CacheTtlAnalysis {
  const discountMult = 1 - Math.min(80, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;
  const base = Math.max(0, input.baseInputPerMtok) * discountMult;
  const read = Math.max(0, input.cachedReadPerMtok) * discountMult;
  const writeShort =
    Math.max(0, input.cacheWriteShortPerMtok ?? input.baseInputPerMtok) * discountMult;
  const writeLong =
    Math.max(0, input.cacheWriteLongPerMtok ?? input.baseInputPerMtok * 2) * discountMult;
  const prefixMtok = Math.max(0, input.prefixTokens) / 1_000_000;
  const rphPoints = input.requestsPerHourPoints ?? DEFAULT_RPH_POINTS;

  const points: CacheTtlPoint[] = rphPoints.map((rph) => {
    const missRateShort = fixedWindowMissRate(rph, SHORT_TTL_HOURS);
    const missRateLong = fixedWindowMissRate(rph, LONG_TTL_HOURS);
    const noCachePerMtok = base;
    const shortTtlPerMtok = missRateShort * writeShort + (1 - missRateShort) * read;
    const longTtlPerMtok = missRateLong * writeLong + (1 - missRateLong) * read;

    const monthlyRequests = rph * HOURS_PER_MONTH;
    const noCacheMonthlyUsd = monthlyRequests * prefixMtok * noCachePerMtok;
    const shortTtlMonthlyUsd = monthlyRequests * prefixMtok * shortTtlPerMtok;
    const longTtlMonthlyUsd = monthlyRequests * prefixMtok * longTtlPerMtok;

    const minCost = Math.min(noCachePerMtok, shortTtlPerMtok, longTtlPerMtok);
    const recommended: CacheTtlPoint["recommended"] =
      longTtlPerMtok <= minCost + 1e-9
        ? "1-hr TTL"
        : shortTtlPerMtok <= minCost + 1e-9
          ? "5-min TTL"
          : "No cache";

    return {
      requestsPerHour: rph,
      label: formatRphLabel(rph),
      missRateShort,
      missRateLong,
      noCachePerMtok,
      shortTtlPerMtok,
      longTtlPerMtok,
      noCacheMonthlyUsd,
      shortTtlMonthlyUsd,
      longTtlMonthlyUsd,
      recommended,
    };
  });

  return {
    points,
    shortWritePerMtok: writeShort,
    longWritePerMtok: writeLong,
    shortVsUncachedBreakEvenRph: solveTtlVsUncached(base, read, writeShort, SHORT_TTL_HOURS),
    longVsUncachedBreakEvenRph: solveTtlVsUncached(base, read, writeLong, LONG_TTL_HOURS),
    longVsShortBreakEvenRph: solveLongVsShort(
      read,
      writeShort,
      writeLong,
      SHORT_TTL_HOURS,
      LONG_TTL_HOURS,
    ),
  };
}

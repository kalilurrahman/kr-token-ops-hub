export type GreenOpsRegionId =
  "us-west-hydro" | "eu-nordics" | "eu-central" | "us-east-grid" | "ap-south-coal";

export type GreenOpsModelTier = "nano" | "balanced" | "frontier" | "reasoning";

export interface GreenOpsRegionMeta {
  id: GreenOpsRegionId;
  label: string;
  gCo2PerKwh: number;
}

export const GREENOPS_REGIONS: readonly GreenOpsRegionMeta[] = [
  { id: "eu-nordics", label: "EU Nordics (Hydro / Wind)", gCo2PerKwh: 42 },
  { id: "us-west-hydro", label: "US West (Hydro / Solar)", gCo2PerKwh: 118 },
  { id: "eu-central", label: "EU Central (Mixed Grid)", gCo2PerKwh: 285 },
  { id: "us-east-grid", label: "US East (Mixed Grid)", gCo2PerKwh: 380 },
  { id: "ap-south-coal", label: "AP South (Coal-Heavy)", gCo2PerKwh: 675 },
];

/** Indicative energy intensity (Wh per 1,000 uncached input tokens). Output tokens ≈ 3× input. */
export const WH_PER_1K_INPUT_BY_TIER: Record<GreenOpsModelTier, number> = {
  nano: 0.08,
  balanced: 0.28,
  frontier: 0.85,
  reasoning: 1.9,
};

export interface GreenOpsInput {
  monthlyTokens: number;
  outputSharePct: number;
  region: GreenOpsRegionId;
  modelTier: GreenOpsModelTier;
  cacheHitRatePct: number;
  batchSharePct: number;
}

export interface GreenOpsRegionComparison {
  regionId: GreenOpsRegionId;
  label: string;
  gCo2PerKwh: number;
  kgCo2ePerMonth: number;
}

export interface GreenOpsEstimate {
  kwhPerMonth: number;
  kgCo2ePerMonth: number;
  annualTonnesCo2e: number;
  equivalentKmDriven: number;
  optimizedKgCo2e: number;
  potentialReductionPct: number;
  regionComparison: GreenOpsRegionComparison[];
}

const PUE_FACTOR = 1.15;
const OUTPUT_ENERGY_MULTIPLIER = 3;
const CACHED_INPUT_MULTIPLIER = 0.15;
const KG_CO2_PER_KM_CAR = 0.17;

export function estimateGreenOpsEmissions(input: GreenOpsInput): GreenOpsEstimate {
  const totalTokens = Math.max(0, input.monthlyTokens);
  const outShare = Math.min(0.95, Math.max(0, input.outputSharePct / 100));
  const inShare = 1 - outShare;
  const cacheHit = Math.min(0.98, Math.max(0, input.cacheHitRatePct / 100));
  const batchShare = Math.min(1, Math.max(0, input.batchSharePct / 100));

  const whPer1kIn = WH_PER_1K_INPUT_BY_TIER[input.modelTier];
  const uncachedInWh = totalTokens * inShare * (1 - cacheHit) * (whPer1kIn / 1000);
  const cachedInWh =
    totalTokens * inShare * cacheHit * (whPer1kIn / 1000) * CACHED_INPUT_MULTIPLIER;
  const outputWh = totalTokens * outShare * (whPer1kIn / 1000) * OUTPUT_ENERGY_MULTIPLIER;

  const kwhPerMonth = ((uncachedInWh + cachedInWh + outputWh) * PUE_FACTOR) / 1000;
  // Batch off-peak scheduling shifts workload toward cleaner grid windows (~15% carbon intensity reduction)
  const batchGridFactor = 1 - batchShare * 0.15;

  const regionMeta = GREENOPS_REGIONS.find((r) => r.id === input.region) ?? GREENOPS_REGIONS[1];
  const kgCo2ePerMonth = (kwhPerMonth * regionMeta.gCo2PerKwh * batchGridFactor) / 1000;
  const annualTonnesCo2e = (kgCo2ePerMonth * 12) / 1000;
  const equivalentKmDriven = kgCo2ePerMonth / KG_CO2_PER_KM_CAR;

  // What-if optimized scenario: shift +20% batch, +20% cache hit, and migrate one tier lower where feasible
  const lowerTier: Record<GreenOpsModelTier, GreenOpsModelTier> = {
    reasoning: "frontier",
    frontier: "balanced",
    balanced: "nano",
    nano: "nano",
  };
  const optWh = WH_PER_1K_INPUT_BY_TIER[lowerTier[input.modelTier]];
  const optCache = Math.min(0.92, cacheHit + 0.2);
  const optBatchFactor = 1 - Math.min(1, batchShare + 0.2) * 0.15;
  const optKwh =
    ((totalTokens * inShare * (1 - optCache) * (optWh / 1000) +
      totalTokens * inShare * optCache * (optWh / 1000) * CACHED_INPUT_MULTIPLIER +
      totalTokens * outShare * (optWh / 1000) * OUTPUT_ENERGY_MULTIPLIER) *
      PUE_FACTOR) /
    1000;
  const optimizedKgCo2e = (optKwh * regionMeta.gCo2PerKwh * optBatchFactor) / 1000;
  const potentialReductionPct =
    kgCo2ePerMonth > 0
      ? Math.max(0, ((kgCo2ePerMonth - optimizedKgCo2e) / kgCo2ePerMonth) * 100)
      : 0;

  const regionComparison = GREENOPS_REGIONS.map((r) => ({
    regionId: r.id,
    label: r.label,
    gCo2PerKwh: r.gCo2PerKwh,
    kgCo2ePerMonth: (kwhPerMonth * r.gCo2PerKwh * batchGridFactor) / 1000,
  }));

  return {
    kwhPerMonth,
    kgCo2ePerMonth,
    annualTonnesCo2e,
    equivalentKmDriven,
    optimizedKgCo2e,
    potentialReductionPct,
    regionComparison,
  };
}

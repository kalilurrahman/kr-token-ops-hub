/**
 * Browser-safe Noisy-Neighbor Tenant COGS & Gross-Margin Heatmap engine.
 * Identifies top AI-cost tenants compressing SaaS gross margins, computes
 * per-seat cost density, outlier intensity, and surcharge recommendations.
 */

export type TenantMarginStatus = "healthy" | "watch" | "underwater";

export interface TenantMarginInput {
  id: string;
  name: string;
  tier: "Enterprise" | "Growth" | "Starter";
  monthlyMrrUsd: number;
  activeSeats: number;
  monthlyAiCostUsd: number;
  monthlyTokensMillions: number;
  cacheHitRatePct: number;
}

export interface EvaluatedTenantMargin extends TenantMarginInput {
  grossProfitUsd: number;
  grossMarginPct: number;
  aiCogsRatioPct: number;
  aiCostPerSeatUsd: number;
  outlierFactor: number;
  status: TenantMarginStatus;
  recommendedAction: string;
  suggestedMonthlySurchargeUsd: number;
}

export interface TenantMarginPortfolioSummary {
  tenants: EvaluatedTenantMargin[];
  totalMrrUsd: number;
  totalAiCostUsd: number;
  totalGrossProfitUsd: number;
  blendedGrossMarginPct: number;
  medianCostPerSeatUsd: number;
  healthyCount: number;
  watchCount: number;
  underwaterCount: number;
  noisyNeighborCostSharePct: number;
  totalRecoverableSurchargeUsd: number;
}

export const SAMPLE_TENANT_PORTFOLIO: readonly TenantMarginInput[] = [
  {
    id: "ten-apex",
    name: "Apex Robotics",
    tier: "Enterprise",
    monthlyMrrUsd: 18_000,
    activeSeats: 120,
    monthlyAiCostUsd: 19_400,
    monthlyTokensMillions: 6_200,
    cacheHitRatePct: 22,
  },
  {
    id: "ten-northstar",
    name: "Northstar Logistics",
    tier: "Enterprise",
    monthlyMrrUsd: 24_000,
    activeSeats: 310,
    monthlyAiCostUsd: 5_200,
    monthlyTokensMillions: 2_100,
    cacheHitRatePct: 76,
  },
  {
    id: "ten-veridian",
    name: "Veridian Health",
    tier: "Enterprise",
    monthlyMrrUsd: 15_500,
    activeSeats: 190,
    monthlyAiCostUsd: 7_900,
    monthlyTokensMillions: 2_900,
    cacheHitRatePct: 48,
  },
  {
    id: "ten-helios",
    name: "Helios Media",
    tier: "Growth",
    monthlyMrrUsd: 4_800,
    activeSeats: 42,
    monthlyAiCostUsd: 6_150,
    monthlyTokensMillions: 1_950,
    cacheHitRatePct: 18,
  },
  {
    id: "ten-cobalt",
    name: "Cobalt Systems",
    tier: "Growth",
    monthlyMrrUsd: 6_200,
    activeSeats: 95,
    monthlyAiCostUsd: 1_120,
    monthlyTokensMillions: 520,
    cacheHitRatePct: 81,
  },
  {
    id: "ten-lumen",
    name: "Lumen Retail",
    tier: "Growth",
    monthlyMrrUsd: 5_400,
    activeSeats: 80,
    monthlyAiCostUsd: 2_150,
    monthlyTokensMillions: 860,
    cacheHitRatePct: 54,
  },
  {
    id: "ten-foundry",
    name: "Foundry Legal",
    tier: "Enterprise",
    monthlyMrrUsd: 22_000,
    activeSeats: 250,
    monthlyAiCostUsd: 4_100,
    monthlyTokensMillions: 1_650,
    cacheHitRatePct: 74,
  },
  {
    id: "ten-orbit",
    name: "Orbit DevTools",
    tier: "Starter",
    monthlyMrrUsd: 1_900,
    activeSeats: 24,
    monthlyAiCostUsd: 2_380,
    monthlyTokensMillions: 910,
    cacheHitRatePct: 15,
  },
  {
    id: "ten-meridian",
    name: "Meridian FinServ",
    tier: "Enterprise",
    monthlyMrrUsd: 28_500,
    activeSeats: 400,
    monthlyAiCostUsd: 6_400,
    monthlyTokensMillions: 2_800,
    cacheHitRatePct: 79,
  },
  {
    id: "ten-harbor",
    name: "Harbor Support",
    tier: "Starter",
    monthlyMrrUsd: 1_400,
    activeSeats: 35,
    monthlyAiCostUsd: 280,
    monthlyTokensMillions: 140,
    cacheHitRatePct: 68,
  },
];

function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function evaluateTenantMarginPortfolio(
  inputs: readonly TenantMarginInput[],
  targetGrossMarginPct = 70,
): TenantMarginPortfolioSummary {
  const safeTarget = Math.min(95, Math.max(10, targetGrossMarginPct));
  const watchThreshold = Math.max(10, safeTarget - 20);
  const costPerSeatValues = inputs.map((t) =>
    t.activeSeats > 0 ? Math.max(0, t.monthlyAiCostUsd) / t.activeSeats : 0,
  );
  const medianCostPerSeatUsd = computeMedian(costPerSeatValues);

  const evaluated: EvaluatedTenantMargin[] = inputs.map((tenant) => {
    const mrr = Math.max(0, tenant.monthlyMrrUsd);
    const aiCost = Math.max(0, tenant.monthlyAiCostUsd);
    const seats = Math.max(1, tenant.activeSeats);
    const grossProfitUsd = mrr - aiCost;
    const grossMarginPct = mrr > 0 ? (grossProfitUsd / mrr) * 100 : aiCost > 0 ? -100 : 0;
    const aiCogsRatioPct = mrr > 0 ? (aiCost / mrr) * 100 : 0;
    const aiCostPerSeatUsd = aiCost / seats;
    const outlierFactor = medianCostPerSeatUsd > 0 ? aiCostPerSeatUsd / medianCostPerSeatUsd : 1;

    const status: TenantMarginStatus =
      grossMarginPct < 30 ? "underwater" : grossMarginPct < safeTarget ? "watch" : "healthy";

    // Revenue needed so AI cost represents (1 - targetMargin) of revenue
    const requiredRevenueForTarget = safeTarget < 100 ? aiCost / (1 - safeTarget / 100) : aiCost;
    const suggestedMonthlySurchargeUsd =
      status === "healthy" ? 0 : Math.max(0, Math.round(requiredRevenueForTarget - mrr));

    let recommendedAction = "Healthy margin — maintain caching SLA";
    if (status === "underwater") {
      recommendedAction =
        tenant.cacheHitRatePct < 35
          ? "Fix broken cache prefix + enforce credit cap"
          : "Move to usage-based tier or add fair-use overage";
    } else if (status === "watch") {
      recommendedAction =
        outlierFactor >= 2
          ? "Cap runaway turns & route background jobs to cheap tier"
          : grossMarginPct < watchThreshold
            ? "Introduce credit top-up pack at renewal"
            : "Optimize prompt prefix & monitor seat velocity";
    }

    return {
      ...tenant,
      grossProfitUsd,
      grossMarginPct,
      aiCogsRatioPct,
      aiCostPerSeatUsd,
      outlierFactor,
      status,
      recommendedAction,
      suggestedMonthlySurchargeUsd,
    };
  });

  // Sort worst gross margin first so noisy neighbors surface immediately
  evaluated.sort((a, b) => a.grossMarginPct - b.grossMarginPct);

  const totalMrrUsd = evaluated.reduce((s, t) => s + Math.max(0, t.monthlyMrrUsd), 0);
  const totalAiCostUsd = evaluated.reduce((s, t) => s + Math.max(0, t.monthlyAiCostUsd), 0);
  const totalGrossProfitUsd = totalMrrUsd - totalAiCostUsd;
  const blendedGrossMarginPct = totalMrrUsd > 0 ? (totalGrossProfitUsd / totalMrrUsd) * 100 : 0;

  const healthyCount = evaluated.filter((t) => t.status === "healthy").length;
  const watchCount = evaluated.filter((t) => t.status === "watch").length;
  const underwaterCount = evaluated.filter((t) => t.status === "underwater").length;

  const noisyNeighborCost = evaluated
    .filter((t) => t.status === "underwater")
    .reduce((s, t) => s + Math.max(0, t.monthlyAiCostUsd), 0);
  const noisyNeighborCostSharePct =
    totalAiCostUsd > 0 ? (noisyNeighborCost / totalAiCostUsd) * 100 : 0;
  const totalRecoverableSurchargeUsd = evaluated.reduce(
    (s, t) => s + t.suggestedMonthlySurchargeUsd,
    0,
  );

  return {
    tenants: evaluated,
    totalMrrUsd,
    totalAiCostUsd,
    totalGrossProfitUsd,
    blendedGrossMarginPct,
    medianCostPerSeatUsd,
    healthyCount,
    watchCount,
    underwaterCount,
    noisyNeighborCostSharePct,
    totalRecoverableSurchargeUsd,
  };
}

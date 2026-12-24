/**
 * Browser-safe SaaS AI Pricing Tier, Credit-Pack, and Gross-Margin Designer.
 * Models Free / Pro / Team / Enterprise seat economics, heavy-tail power-user skew,
 * hard-cap vs soft-throttle vs metered credit-pack top-ups, and break-even seat pricing.
 */

export type OveragePolicy = "hard-cap" | "soft-throttle" | "metered-topup";

export interface SaasTierConfig {
  id: string;
  name: string;
  seats: number;
  seatPriceMonthlyUsd: number;
  includedMtokPerSeat: number;
  medianUsageMtok: number;
  /** Fraction of seats that are power users (0–25%). */
  powerUserPct: number;
  /** Usage multiplier for power users vs median (e.g. 5x). */
  powerUserMultiplier: number;
  overagePolicy: OveragePolicy;
}

export interface SaasTierDesignerInput {
  tiers: readonly SaasTierConfig[];
  /** Primary model blended rate ($/Mtok) before cache. */
  inputPricePerMtok: number;
  outputPricePerMtok: number;
  cachedInputPricePerMtok: number;
  outputSharePct: number;
  cacheHitRatePct: number;
  /** Optional top-up credit pack pricing ($ per 1M extra tokens) for metered-topup tiers. */
  creditPackPricePerMtokUsd: number;
  /** Non-AI cloud/support COGS per active seat ($/month). */
  infraCogsPerSeatUsd: number;
  enterpriseDiscountPct?: number;
}

export interface SaasTierResult {
  id: string;
  name: string;
  seats: number;
  subscriptionRevenueUsd: number;
  topUpRevenueUsd: number;
  totalRevenueUsd: number;
  aiCogsUsd: number;
  infraCogsUsd: number;
  totalCogsUsd: number;
  grossProfitUsd: number;
  grossMarginPct: number;
  aiCogsPerSeatUsd: number;
  breakEvenSeatPriceUsd: number;
  overageTokensMtok: number;
  marginStatus: "healthy" | "watch" | "underwater";
}

export interface SaasPortfolioMarginResult {
  blendedAiCostPerMtokUsd: number;
  totalSeats: number;
  totalSubscriptionRevenueUsd: number;
  totalTopUpRevenueUsd: number;
  totalRevenueUsd: number;
  totalAiCogsUsd: number;
  totalCogsUsd: number;
  totalGrossProfitUsd: number;
  blendedGrossMarginPct: number;
  tiers: SaasTierResult[];
}

export const DEFAULT_SAAS_TIERS: readonly SaasTierConfig[] = [
  {
    id: "free",
    name: "Free / Trial",
    seats: 3_500,
    seatPriceMonthlyUsd: 0,
    includedMtokPerSeat: 0.15,
    medianUsageMtok: 0.08,
    powerUserPct: 6,
    powerUserMultiplier: 3,
    overagePolicy: "hard-cap",
  },
  {
    id: "pro",
    name: "Pro Individual",
    seats: 1_200,
    seatPriceMonthlyUsd: 29,
    includedMtokPerSeat: 1.5,
    medianUsageMtok: 0.9,
    powerUserPct: 8,
    powerUserMultiplier: 6,
    overagePolicy: "metered-topup",
  },
  {
    id: "team",
    name: "Team / Growth",
    seats: 480,
    seatPriceMonthlyUsd: 59,
    includedMtokPerSeat: 3.5,
    medianUsageMtok: 2.2,
    powerUserPct: 10,
    powerUserMultiplier: 5,
    overagePolicy: "soft-throttle",
  },
  {
    id: "enterprise",
    name: "Enterprise",
    seats: 180,
    seatPriceMonthlyUsd: 115,
    includedMtokPerSeat: 8.0,
    medianUsageMtok: 4.5,
    powerUserPct: 12,
    powerUserMultiplier: 4,
    overagePolicy: "metered-topup",
  },
];

export function calculateSaasTierEconomics(
  input: SaasTierDesignerInput,
): SaasPortfolioMarginResult {
  const outputShare = Math.min(0.8, Math.max(0.05, (input.outputSharePct || 22) / 100));
  const inputShare = 1 - outputShare;
  const cacheHit = Math.min(1, Math.max(0, (input.cacheHitRatePct || 0) / 100));
  const discountFactor = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;

  const effInput =
    (Math.max(0, input.inputPricePerMtok) * (1 - cacheHit) +
      Math.max(0, input.cachedInputPricePerMtok) * cacheHit) *
    discountFactor;
  const effOutput = Math.max(0, input.outputPricePerMtok) * discountFactor;
  const blendedAiCostPerMtokUsd = effInput * inputShare + effOutput * outputShare;

  const creditPackPrice = Math.max(0, input.creditPackPricePerMtokUsd);
  const infraPerSeat = Math.max(0, input.infraCogsPerSeatUsd);

  const tiers: SaasTierResult[] = input.tiers.map((tier) => {
    const seats = Math.max(0, Math.round(tier.seats));
    const powerShare = Math.min(0.5, Math.max(0, tier.powerUserPct / 100));
    const regularSeats = seats * (1 - powerShare);
    const powerSeats = seats * powerShare;

    const regularUsage = Math.max(0, tier.medianUsageMtok);
    const rawPowerUsage = regularUsage * Math.max(1, tier.powerUserMultiplier);
    const cap = Math.max(0.01, tier.includedMtokPerSeat);

    let effectivePowerUsage = rawPowerUsage;
    let effectiveRegularUsage = regularUsage;
    let overageMtokPerPowerSeat = 0;

    if (tier.overagePolicy === "hard-cap") {
      effectivePowerUsage = Math.min(rawPowerUsage, cap);
      effectiveRegularUsage = Math.min(regularUsage, cap);
    } else if (tier.overagePolicy === "soft-throttle") {
      // Soft throttle routes excess usage to a ~70% cheaper utility model
      const excessPower = Math.max(0, rawPowerUsage - cap);
      effectivePowerUsage = cap + excessPower * 0.3;
    } else {
      // Metered credit-pack top-up bills excess tokens above included allowance
      overageMtokPerPowerSeat = Math.max(0, rawPowerUsage - cap);
    }

    const totalMtok = regularSeats * effectiveRegularUsage + powerSeats * effectivePowerUsage;
    const overageTokensMtok =
      tier.overagePolicy === "metered-topup" ? powerSeats * overageMtokPerPowerSeat : 0;

    const subscriptionRevenueUsd = seats * Math.max(0, tier.seatPriceMonthlyUsd);
    const topUpRevenueUsd = overageTokensMtok * creditPackPrice;
    const totalRevenueUsd = subscriptionRevenueUsd + topUpRevenueUsd;

    const aiCogsUsd = totalMtok * blendedAiCostPerMtokUsd;
    const infraCogsUsd = seats * infraPerSeat;
    const totalCogsUsd = aiCogsUsd + infraCogsUsd;
    const grossProfitUsd = totalRevenueUsd - totalCogsUsd;
    const grossMarginPct = totalRevenueUsd > 0 ? (grossProfitUsd / totalRevenueUsd) * 100 : -100;
    const aiCogsPerSeatUsd = seats > 0 ? aiCogsUsd / seats : 0;
    // Break-even seat price targeting 75% SaaS gross margin (COGS / 0.25)
    const breakEvenSeatPriceUsd = seats > 0 ? totalCogsUsd / seats / 0.25 : 0;

    const marginStatus: SaasTierResult["marginStatus"] =
      tier.seatPriceMonthlyUsd === 0
        ? aiCogsPerSeatUsd <= 1.5
          ? "watch"
          : "underwater"
        : grossMarginPct >= 70
          ? "healthy"
          : grossMarginPct >= 45
            ? "watch"
            : "underwater";

    return {
      id: tier.id,
      name: tier.name,
      seats,
      subscriptionRevenueUsd,
      topUpRevenueUsd,
      totalRevenueUsd,
      aiCogsUsd,
      infraCogsUsd,
      totalCogsUsd,
      grossProfitUsd,
      grossMarginPct,
      aiCogsPerSeatUsd,
      breakEvenSeatPriceUsd,
      overageTokensMtok,
      marginStatus,
    };
  });

  const totalSeats = tiers.reduce((sum, t) => sum + t.seats, 0);
  const totalSubscriptionRevenueUsd = tiers.reduce((sum, t) => sum + t.subscriptionRevenueUsd, 0);
  const totalTopUpRevenueUsd = tiers.reduce((sum, t) => sum + t.topUpRevenueUsd, 0);
  const totalRevenueUsd = tiers.reduce((sum, t) => sum + t.totalRevenueUsd, 0);
  const totalAiCogsUsd = tiers.reduce((sum, t) => sum + t.aiCogsUsd, 0);
  const totalCogsUsd = tiers.reduce((sum, t) => sum + t.totalCogsUsd, 0);
  const totalGrossProfitUsd = totalRevenueUsd - totalCogsUsd;
  const blendedGrossMarginPct =
    totalRevenueUsd > 0 ? (totalGrossProfitUsd / totalRevenueUsd) * 100 : 0;

  return {
    blendedAiCostPerMtokUsd,
    totalSeats,
    totalSubscriptionRevenueUsd,
    totalTopUpRevenueUsd,
    totalRevenueUsd,
    totalAiCogsUsd,
    totalCogsUsd,
    totalGrossProfitUsd,
    blendedGrossMarginPct,
    tiers,
  };
}

/**
 * Browser-safe Coding Agent Seat vs. API BYOK ROI engine.
 * Models engineering org cohorts (heavy autonomous CLI/MCP devs, daily IDE copilot devs,
 * occasional reviewers) comparing Flat Seat Plans, Pure API BYOK, and Hybrid Seat+BYOK.
 */

export interface CodingAgentRoiInput {
  heavyAgentDevs: number;
  standardIdeDevs: number;
  occasionalDevs: number;
  workdaysPerMonth: number;
  /** Flat seat price ($/seat/mo) + included fair-use allowance */
  seatPriceUsd: number;
  heavySeatOverageUsdPerMonth: number;
  /** API BYOK usage assumptions */
  heavyDailyInputTokens: number;
  heavyDailyOutputTokens: number;
  standardDailyInputTokens: number;
  standardDailyOutputTokens: number;
  occasionalDailyInputTokens: number;
  occasionalDailyOutputTokens: number;
  /** Model rates ($ / 1M tokens) */
  frontierInputPrice: number;
  frontierCachedPrice: number;
  frontierOutputPrice: number;
  cheapInputPrice: number;
  cheapOutputPrice: number;
  /** Optimization controls */
  cacheHitRatePct: number;
  cheapTierRoutingSharePct: number;
  /** In Hybrid: occasional + heavy overflow use BYOK, standard stay on seats */
  hybridSeatDevsSharePct: number;
}

export interface CodingCohortBreakdown {
  cohort: string;
  devs: number;
  seatMonthlyUsd: number;
  rawByokMonthlyUsd: number;
  optimizedByokMonthlyUsd: number;
  recommendedMode: "Flat Seat" | "API BYOK";
}

export interface CodingAgentRoiResult {
  totalDevs: number;
  flatSeatsMonthlyUsd: number;
  rawByokMonthlyUsd: number;
  optimizedByokMonthlyUsd: number;
  hybridMonthlyUsd: number;
  winningStrategy: "flat-seats" | "api-byok" | "hybrid";
  winningMonthlyUsd: number;
  monthlySavingsVsFlatUsd: number;
  annualSavingsVsFlatUsd: number;
  cohorts: CodingCohortBreakdown[];
}

export const DEFAULT_CODING_AGENT_ROI_INPUT: CodingAgentRoiInput = {
  heavyAgentDevs: 18,
  standardIdeDevs: 65,
  occasionalDevs: 40,
  workdaysPerMonth: 21,
  seatPriceUsd: 39,
  heavySeatOverageUsdPerMonth: 45,
  heavyDailyInputTokens: 650_000,
  heavyDailyOutputTokens: 48_000,
  standardDailyInputTokens: 160_000,
  standardDailyOutputTokens: 14_000,
  occasionalDailyInputTokens: 28_000,
  occasionalDailyOutputTokens: 3_000,
  frontierInputPrice: 3,
  frontierCachedPrice: 0.3,
  frontierOutputPrice: 15,
  cheapInputPrice: 0.4,
  cheapOutputPrice: 2,
  cacheHitRatePct: 78,
  cheapTierRoutingSharePct: 45,
  hybridSeatDevsSharePct: 60,
};

export function evaluateCodingAgentRoi(input: CodingAgentRoiInput): CodingAgentRoiResult {
  const days = Math.max(1, Math.min(31, input.workdaysPerMonth));
  const cacheFrac = Math.min(100, Math.max(0, input.cacheHitRatePct)) / 100;
  const cheapFrac = Math.min(100, Math.max(0, input.cheapTierRoutingSharePct)) / 100;

  const effFrontierIn =
    cacheFrac * Math.max(0, input.frontierCachedPrice) +
    (1 - cacheFrac) * Math.max(0, input.frontierInputPrice);
  const effCheapIn =
    cacheFrac * (Math.max(0, input.cheapInputPrice) * 0.25) +
    (1 - cacheFrac) * Math.max(0, input.cheapInputPrice);

  const calcCohortApi = (devs: number, dailyIn: number, dailyOut: number) => {
    const count = Math.max(0, devs);
    const inMtok = (count * days * Math.max(0, dailyIn)) / 1_000_000;
    const outMtok = (count * days * Math.max(0, dailyOut)) / 1_000_000;
    const raw =
      inMtok * Math.max(0, input.frontierInputPrice) +
      outMtok * Math.max(0, input.frontierOutputPrice);
    const optimized =
      inMtok * ((1 - cheapFrac) * effFrontierIn + cheapFrac * effCheapIn) +
      outMtok *
        ((1 - cheapFrac) * Math.max(0, input.frontierOutputPrice) +
          cheapFrac * Math.max(0, input.cheapOutputPrice));
    return { raw, optimized };
  };

  const heavy = calcCohortApi(
    input.heavyAgentDevs,
    input.heavyDailyInputTokens,
    input.heavyDailyOutputTokens,
  );
  const standard = calcCohortApi(
    input.standardIdeDevs,
    input.standardDailyInputTokens,
    input.standardDailyOutputTokens,
  );
  const occasional = calcCohortApi(
    input.occasionalDevs,
    input.occasionalDailyInputTokens,
    input.occasionalDailyOutputTokens,
  );

  const heavySeats =
    Math.max(0, input.heavyAgentDevs) *
    (Math.max(0, input.seatPriceUsd) + Math.max(0, input.heavySeatOverageUsdPerMonth));
  const standardSeats = Math.max(0, input.standardIdeDevs) * Math.max(0, input.seatPriceUsd);
  const occasionalSeats = Math.max(0, input.occasionalDevs) * Math.max(0, input.seatPriceUsd);

  const flatSeatsMonthlyUsd = heavySeats + standardSeats + occasionalSeats;
  const rawByokMonthlyUsd = heavy.raw + standard.raw + occasional.raw;
  const optimizedByokMonthlyUsd = heavy.optimized + standard.optimized + occasional.optimized;

  // Hybrid: pick cheaper option per cohort, weighted by hybridSeatDevsSharePct for standard tier
  const standardSeatShare = Math.min(100, Math.max(0, input.hybridSeatDevsSharePct)) / 100;
  const hybridMonthlyUsd =
    Math.min(heavySeats, heavy.optimized) +
    (standardSeatShare * standardSeats + (1 - standardSeatShare) * standard.optimized) +
    Math.min(occasionalSeats, occasional.optimized);

  const minCost = Math.min(flatSeatsMonthlyUsd, optimizedByokMonthlyUsd, hybridMonthlyUsd);
  const winningStrategy: CodingAgentRoiResult["winningStrategy"] =
    minCost === hybridMonthlyUsd
      ? "hybrid"
      : minCost === optimizedByokMonthlyUsd
        ? "api-byok"
        : "flat-seats";

  const cohorts: CodingCohortBreakdown[] = [
    {
      cohort: "Heavy CLI / Autonomous Agents",
      devs: Math.max(0, input.heavyAgentDevs),
      seatMonthlyUsd: heavySeats,
      rawByokMonthlyUsd: heavy.raw,
      optimizedByokMonthlyUsd: heavy.optimized,
      recommendedMode: heavySeats <= heavy.optimized ? "Flat Seat" : "API BYOK",
    },
    {
      cohort: "Daily IDE Copilot Devs",
      devs: Math.max(0, input.standardIdeDevs),
      seatMonthlyUsd: standardSeats,
      rawByokMonthlyUsd: standard.raw,
      optimizedByokMonthlyUsd: standard.optimized,
      recommendedMode: standardSeats <= standard.optimized ? "Flat Seat" : "API BYOK",
    },
    {
      cohort: "Occasional / PR Reviewers",
      devs: Math.max(0, input.occasionalDevs),
      seatMonthlyUsd: occasionalSeats,
      rawByokMonthlyUsd: occasional.raw,
      optimizedByokMonthlyUsd: occasional.optimized,
      recommendedMode: occasionalSeats <= occasional.optimized ? "Flat Seat" : "API BYOK",
    },
  ];

  const monthlySavingsVsFlatUsd = Math.max(0, flatSeatsMonthlyUsd - minCost);

  return {
    totalDevs:
      Math.max(0, input.heavyAgentDevs) +
      Math.max(0, input.standardIdeDevs) +
      Math.max(0, input.occasionalDevs),
    flatSeatsMonthlyUsd,
    rawByokMonthlyUsd,
    optimizedByokMonthlyUsd,
    hybridMonthlyUsd,
    winningStrategy,
    winningMonthlyUsd: minCost,
    monthlySavingsVsFlatUsd,
    annualSavingsVsFlatUsd: monthlySavingsVsFlatUsd * 12,
    cohorts,
  };
}

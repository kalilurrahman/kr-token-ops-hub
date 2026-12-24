/**
 * Browser-safe Provisioned Throughput Unit (PTU / GSU / Bedrock PT) vs On-Demand PayGo
 * diurnal capacity & spillover burst planner. Models 24-hour weekday/weekend demand curves,
 * hybrid PTU baseline + PayGo burst spillover, break-even utilization, and 429 throttle risk.
 */

export type DiurnalPatternId = "business-hours" | "global-24x7" | "batch-night" | "spiky-consumer";

export type PtuProviderPresetId = "openai-azure-ptu" | "google-vertex-gsu" | "aws-bedrock-pt";

export interface PtuProviderPreset {
  id: PtuProviderPresetId;
  label: string;
  unitName: string;
  /** Indicative tokens-per-minute capacity per reserved unit (input-equivalent TPM). */
  tpmPerUnit: number;
  /** Indicative monthly reservation price per unit in USD (1-month term). */
  monthlyUsdPerUnit: number;
  /** Minimum units / block step. */
  minUnits: number;
  note: string;
}

export const PTU_PROVIDER_PRESETS: readonly PtuProviderPreset[] = [
  {
    id: "openai-azure-ptu",
    label: "OpenAI / Azure PTU",
    unitName: "PTU",
    tpmPerUnit: 3_000,
    monthlyUsdPerUnit: 260,
    minUnits: 15,
    note: "Provisioned Throughput Units (monthly reservation; output tokens weigh ~3–4× input).",
  },
  {
    id: "google-vertex-gsu",
    label: "Google Vertex GSU",
    unitName: "GSU",
    tpmPerUnit: 4_500,
    monthlyUsdPerUnit: 340,
    minUnits: 10,
    note: "Generative AI Scale Units with optional PayGo overflow routing on Vertex AI.",
  },
  {
    id: "aws-bedrock-pt",
    label: "AWS Bedrock PT",
    unitName: "MU",
    tpmPerUnit: 5_000,
    monthlyUsdPerUnit: 390,
    minUnits: 5,
    note: "Bedrock Model Units (1-month or 6-month no-upfront commitment).",
  },
];

/** 24-hour normalized traffic multipliers (0..1 of peak TPM) for weekday traffic. */
export const DIURNAL_CURVES: Record<
  DiurnalPatternId,
  { label: string; description: string; hourlyLoad: readonly number[] }
> = {
  "business-hours": {
    label: "Single-Region Business Hours",
    description: "Sharp 09:00–18:00 weekday peak with quiet overnight trough.",
    hourlyLoad: [
      0.12, 0.1, 0.08, 0.08, 0.09, 0.14, 0.25, 0.48, 0.78, 0.94, 1.0, 0.96, 0.88, 0.95, 0.98, 0.92,
      0.82, 0.65, 0.42, 0.28, 0.22, 0.18, 0.15, 0.13,
    ],
  },
  "global-24x7": {
    label: "Global Follow-the-Sun",
    description: "Broad multi-region demand plateau across Americas, EMEA, and APAC.",
    hourlyLoad: [
      0.62, 0.68, 0.74, 0.78, 0.72, 0.66, 0.7, 0.82, 0.9, 0.96, 1.0, 0.95, 0.92, 0.94, 0.96, 0.91,
      0.86, 0.8, 0.74, 0.68, 0.64, 0.6, 0.58, 0.6,
    ],
  },
  "batch-night": {
    label: "Overnight ETL + Interactive Day",
    description: "High overnight scheduled pipelines with moderate daytime copilot load.",
    hourlyLoad: [
      0.95, 1.0, 0.98, 0.92, 0.85, 0.62, 0.36, 0.4, 0.52, 0.58, 0.62, 0.6, 0.55, 0.58, 0.6, 0.56,
      0.48, 0.38, 0.32, 0.35, 0.48, 0.72, 0.86, 0.92,
    ],
  },
  "spiky-consumer": {
    label: "Spiky Consumer Evening",
    description: "Low morning baseline with steep evening consumer peaks.",
    hourlyLoad: [
      0.24, 0.16, 0.12, 0.1, 0.1, 0.12, 0.18, 0.28, 0.36, 0.42, 0.46, 0.52, 0.58, 0.54, 0.5, 0.56,
      0.68, 0.84, 0.96, 1.0, 0.94, 0.82, 0.6, 0.38,
    ],
  },
};

export interface PtuCapacityInput {
  providerId: PtuProviderPresetId;
  /** Peak weekday demand in total tokens per minute (input + weighted output). */
  peakTpm: number;
  /** Share of output tokens in total tokens (0–80%). */
  outputSharePct: number;
  /** PayGo list input rate ($/Mtok). */
  paygoInputPerMtok: number;
  /** PayGo list output rate ($/Mtok). */
  paygoOutputPerMtok: number;
  /** Committed units provisioned for baseline traffic. */
  committedUnits: number;
  /** Custom override for monthly USD per unit (defaults to provider preset). */
  monthlyUsdPerUnit: number;
  /** Custom override for TPM capacity per unit (defaults to provider preset). */
  tpmPerUnit: number;
  /** Diurnal traffic curve ID. */
  diurnalPattern: DiurnalPatternId;
  /** Weekend demand as a % of weekday demand (10–100%). */
  weekendTrafficPct: number;
  /** Whether excess demand above PTU ceiling bursts cleanly to PayGo instead of 429 throttling. */
  allowPaygoSpillover: boolean;
  /** Optional enterprise EDP discount applied to PayGo rates (0–60%). */
  enterpriseDiscountPct?: number;
}

export interface PtuHourlyPoint {
  hour: string;
  demandTpm: number;
  ptuServedTpm: number;
  spilloverTpm: number;
  ptuCeilingTpm: number;
  utilizationPct: number;
}

export interface PtuCapacityResult {
  ptuCeilingTpm: number;
  monthlyTotalTokens: number;
  monthlyPtuServedTokens: number;
  monthlySpilloverTokens: number;
  effectiveUtilizationPct: number;
  breakEvenUtilizationPct: number;
  paygoOnlyMonthlyUsd: number;
  ptuFixedMonthlyUsd: number;
  spilloverMonthlyUsd: number;
  hybridTotalMonthlyUsd: number;
  fullPeakPtuUnits: number;
  fullPeakPtuMonthlyUsd: number;
  recommendedUnits: number;
  recommendedHybridMonthlyUsd: number;
  netMonthlySavingsVsPaygoUsd: number;
  netSavingsPct: number;
  throttledHoursPerWeekday: number;
  throttleRiskLevel: "none" | "low" | "moderate" | "high";
  hourlyProfile: PtuHourlyPoint[];
}

const WEEKDAYS_PER_MONTH = 21.7;
const WEEKEND_DAYS_PER_MONTH = 8.7;
const MINUTES_PER_HOUR = 60;

export function calculatePtuCapacityPlan(input: PtuCapacityInput): PtuCapacityResult {
  const peakTpm = Math.max(1_000, Number.isFinite(input.peakTpm) ? input.peakTpm : 100_000);
  const outputShare = Math.min(0.8, Math.max(0.05, (input.outputSharePct || 20) / 100));
  const inputShare = 1 - outputShare;
  const discountFactor = 1 - Math.min(60, Math.max(0, input.enterpriseDiscountPct ?? 0)) / 100;

  const blendedPaygoPerMtok =
    (Math.max(0, input.paygoInputPerMtok) * inputShare +
      Math.max(0, input.paygoOutputPerMtok) * outputShare) *
    discountFactor;

  const tpmPerUnit = Math.max(100, Number.isFinite(input.tpmPerUnit) ? input.tpmPerUnit : 3_000);
  const monthlyUsdPerUnit = Math.max(
    1,
    Number.isFinite(input.monthlyUsdPerUnit) ? input.monthlyUsdPerUnit : 260,
  );
  const committedUnits = Math.max(0, Math.round(input.committedUnits));
  const ptuCeilingTpm = committedUnits * tpmPerUnit;
  const weekendFactor = Math.min(1, Math.max(0.1, (input.weekendTrafficPct || 40) / 100));

  const curve =
    DIURNAL_CURVES[input.diurnalPattern]?.hourlyLoad ?? DIURNAL_CURVES["business-hours"].hourlyLoad;

  let weekdayTotalTokens = 0;
  let weekdayPtuTokens = 0;
  let weekdaySpilloverTokens = 0;
  let weekendTotalTokens = 0;
  let weekendPtuTokens = 0;
  let weekendSpilloverTokens = 0;
  let throttledHoursPerWeekday = 0;

  const hourlyProfile: PtuHourlyPoint[] = curve.map((mult, hourIdx) => {
    const demandTpm = Math.round(peakTpm * mult);
    const ptuServedTpm = Math.min(demandTpm, ptuCeilingTpm);
    const spilloverTpm = Math.max(0, demandTpm - ptuCeilingTpm);
    if (spilloverTpm > 0) throttledHoursPerWeekday += 1;

    weekdayTotalTokens += demandTpm * MINUTES_PER_HOUR;
    weekdayPtuTokens += ptuServedTpm * MINUTES_PER_HOUR;
    weekdaySpilloverTokens += spilloverTpm * MINUTES_PER_HOUR;

    const wkndDemand = demandTpm * weekendFactor;
    const wkndPtu = Math.min(wkndDemand, ptuCeilingTpm);
    const wkndSpill = Math.max(0, wkndDemand - ptuCeilingTpm);
    weekendTotalTokens += wkndDemand * MINUTES_PER_HOUR;
    weekendPtuTokens += wkndPtu * MINUTES_PER_HOUR;
    weekendSpilloverTokens += wkndSpill * MINUTES_PER_HOUR;

    const utilizationPct =
      ptuCeilingTpm > 0 ? Math.min(100, (ptuServedTpm / ptuCeilingTpm) * 100) : 0;

    return {
      hour: `${String(hourIdx).padStart(2, "0")}:00`,
      demandTpm,
      ptuServedTpm,
      spilloverTpm,
      ptuCeilingTpm,
      utilizationPct: Math.round(utilizationPct),
    };
  });

  const monthlyTotalTokens =
    weekdayTotalTokens * WEEKDAYS_PER_MONTH + weekendTotalTokens * WEEKEND_DAYS_PER_MONTH;
  const monthlyPtuServedTokens =
    weekdayPtuTokens * WEEKDAYS_PER_MONTH + weekendPtuTokens * WEEKEND_DAYS_PER_MONTH;
  const monthlySpilloverTokens =
    weekdaySpilloverTokens * WEEKDAYS_PER_MONTH + weekendSpilloverTokens * WEEKEND_DAYS_PER_MONTH;

  const totalMonthMinutes = (WEEKDAYS_PER_MONTH + WEEKEND_DAYS_PER_MONTH) * 24 * MINUTES_PER_HOUR;
  const maxMonthlyPtuCapacityTokens = ptuCeilingTpm * totalMonthMinutes;
  const effectiveUtilizationPct =
    maxMonthlyPtuCapacityTokens > 0
      ? Math.min(100, (monthlyPtuServedTokens / maxMonthlyPtuCapacityTokens) * 100)
      : 0;

  // Break-even utilization: at what % of theoretical monthly PTU capacity does PTU cost == PayGo cost?
  const maxTokensPerUnitMonth = tpmPerUnit * totalMonthMinutes;
  const paygoValueOfFullUnit = (maxTokensPerUnitMonth * blendedPaygoPerMtok) / 1_000_000;
  const breakEvenUtilizationPct =
    paygoValueOfFullUnit > 0
      ? Math.min(100, (monthlyUsdPerUnit / paygoValueOfFullUnit) * 100)
      : 100;

  const paygoOnlyMonthlyUsd = (monthlyTotalTokens * blendedPaygoPerMtok) / 1_000_000;
  const ptuFixedMonthlyUsd = committedUnits * monthlyUsdPerUnit;
  const spilloverMonthlyUsd = input.allowPaygoSpillover
    ? (monthlySpilloverTokens * blendedPaygoPerMtok) / 1_000_000
    : 0;
  const hybridTotalMonthlyUsd = ptuFixedMonthlyUsd + spilloverMonthlyUsd;

  const fullPeakPtuUnits = Math.ceil(peakTpm / tpmPerUnit);
  const fullPeakPtuMonthlyUsd = fullPeakPtuUnits * monthlyUsdPerUnit;

  // Search integer unit count from 0..fullPeakPtuUnits to find minimum hybrid cost
  let recommendedUnits = 0;
  let recommendedHybridMonthlyUsd = paygoOnlyMonthlyUsd;
  const step = Math.max(1, Math.floor(fullPeakPtuUnits / 40));
  for (let u = 0; u <= fullPeakPtuUnits; u += step) {
    const ceiling = u * tpmPerUnit;
    let spill = 0;
    for (const mult of curve) {
      const wd = peakTpm * mult;
      const wk = wd * weekendFactor;
      spill +=
        Math.max(0, wd - ceiling) * MINUTES_PER_HOUR * WEEKDAYS_PER_MONTH +
        Math.max(0, wk - ceiling) * MINUTES_PER_HOUR * WEEKEND_DAYS_PER_MONTH;
    }
    const cost = u * monthlyUsdPerUnit + (spill * blendedPaygoPerMtok) / 1_000_000;
    if (cost < recommendedHybridMonthlyUsd) {
      recommendedHybridMonthlyUsd = cost;
      recommendedUnits = u;
    }
  }

  const netMonthlySavingsVsPaygoUsd = paygoOnlyMonthlyUsd - hybridTotalMonthlyUsd;
  const netSavingsPct =
    paygoOnlyMonthlyUsd > 0 ? (netMonthlySavingsVsPaygoUsd / paygoOnlyMonthlyUsd) * 100 : 0;

  const spilloverRatio = monthlyTotalTokens > 0 ? monthlySpilloverTokens / monthlyTotalTokens : 0;
  let throttleRiskLevel: PtuCapacityResult["throttleRiskLevel"] = "none";
  if (!input.allowPaygoSpillover && spilloverRatio > 0) {
    throttleRiskLevel = spilloverRatio > 0.15 ? "high" : spilloverRatio > 0.05 ? "moderate" : "low";
  } else if (spilloverRatio > 0.25) {
    throttleRiskLevel = "low";
  }

  return {
    ptuCeilingTpm,
    monthlyTotalTokens,
    monthlyPtuServedTokens,
    monthlySpilloverTokens,
    effectiveUtilizationPct,
    breakEvenUtilizationPct,
    paygoOnlyMonthlyUsd,
    ptuFixedMonthlyUsd,
    spilloverMonthlyUsd,
    hybridTotalMonthlyUsd,
    fullPeakPtuUnits,
    fullPeakPtuMonthlyUsd,
    recommendedUnits,
    recommendedHybridMonthlyUsd,
    netMonthlySavingsVsPaygoUsd,
    netSavingsPct,
    throttledHoursPerWeekday,
    throttleRiskLevel,
    hourlyProfile,
  };
}

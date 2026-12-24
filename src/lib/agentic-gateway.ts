/**
 * Browser-safe Agentic Multi-Tenant LLM Gateway & Real-Time Circuit Breaker Simulator.
 * Models multi-tenant request arrival spikes, token burn velocity, breaker trips, and fallback cost savings.
 */

export interface AgenticGatewayInput {
  tenantsCount: number;
  avgRequestsPerMinutePerTenant: number;
  avgInputTokensPerReq: number;
  avgOutputTokensPerReq: number;
  frontierModelInputPricePerMtok: number;
  frontierModelOutputPricePerMtok: number;
  fallbackModelInputPricePerMtok: number;
  fallbackModelOutputPricePerMtok: number;
  circuitBreakerThresholdUsdPerMinute: number;
  autoFallbackEnabled: boolean;
  spikeArrivalMultiplier: number;
}

export interface TenantGatewayMetric {
  tenantId: string;
  name: string;
  rpm: number;
  monthlySpendUsd: number;
  status: "healthy" | "throttled" | "fallback";
  savingsUsd: number;
}

export interface AgenticGatewayResult {
  totalMonthlySpendUsd: number;
  optimizedMonthlySpendUsd: number;
  monthlySavingsUsd: number;
  savingsPct: number;
  trippedBreakerCount: number;
  fallbackActiveCount: number;
  tenants: TenantGatewayMetric[];
}

export const DEFAULT_AGENTIC_GATEWAY_INPUT: AgenticGatewayInput = {
  tenantsCount: 12,
  avgRequestsPerMinutePerTenant: 85,
  avgInputTokensPerReq: 12_000,
  avgOutputTokensPerReq: 1_200,
  frontierModelInputPricePerMtok: 3.0,
  frontierModelOutputPricePerMtok: 15.0,
  fallbackModelInputPricePerMtok: 0.4,
  fallbackModelOutputPricePerMtok: 2.0,
  circuitBreakerThresholdUsdPerMinute: 0.5,
  autoFallbackEnabled: true,
  spikeArrivalMultiplier: 2.4,
};

const TENANT_NAMES = [
  "Apex Copilot",
  "Northstar Analytics",
  "Meridian Support",
  "Vanguard Code",
  "Pioneer Research",
  "Sentinel Triage",
  "Horizon Insights",
  "Atlas Automation",
  "Summit Dispatch",
  "Beacon Search",
  "Nexus Workflow",
  "Paradigm Chat",
];

export function simulateAgenticGateway(input: AgenticGatewayInput): AgenticGatewayResult {
  const count = Math.max(1, input.tenantsCount);
  const rpm = Math.max(1, input.avgRequestsPerMinutePerTenant);
  const inTokens = Math.max(100, input.avgInputTokensPerReq);
  const outTokens = Math.max(10, input.avgOutputTokensPerReq);
  const spike = Math.max(1, input.spikeArrivalMultiplier);
  const threshold = Math.max(0.01, input.circuitBreakerThresholdUsdPerMinute);

  const frontInRate = Math.max(0, input.frontierModelInputPricePerMtok);
  const frontOutRate = Math.max(0, input.frontierModelOutputPricePerMtok);
  const fallInRate = Math.max(0, input.fallbackModelInputPricePerMtok);
  const fallOutRate = Math.max(0, input.fallbackModelOutputPricePerMtok);

  let totalMonthlySpendUsd = 0;
  let optimizedMonthlySpendUsd = 0;
  let trippedBreakerCount = 0;
  let fallbackActiveCount = 0;

  const tenants: TenantGatewayMetric[] = [];

  for (let i = 0; i < count; i++) {
    const tenantId = `ten-${i + 101}`;
    const name = TENANT_NAMES[i % TENANT_NAMES.length] ?? `Tenant #${i + 1}`;
    // Introduce slight variance per tenant
    const loadFactor = 0.7 + ((i * 37) % 60) / 100;
    const effectiveRpm = rpm * loadFactor;
    const peakRpm = effectiveRpm * spike;

    const minutesPerMonth = 43_800;

    const baseMinInMtok = (effectiveRpm * inTokens) / 1_000_000;
    const baseMinOutMtok = (effectiveRpm * outTokens) / 1_000_000;
    const peakMinInMtok = (peakRpm * inTokens) / 1_000_000;
    const peakMinOutMtok = (peakRpm * outTokens) / 1_000_000;

    const normalSpendPerMinUsd = baseMinInMtok * frontInRate + baseMinOutMtok * frontOutRate;
    const peakSpendPerMinUsd = peakMinInMtok * frontInRate + peakMinOutMtok * frontOutRate;

    // Unshielded baseline: 70% normal + 30% peak surge all on expensive frontier model
    const monthlyBaselineUsd =
      normalSpendPerMinUsd * (minutesPerMonth * 0.7) + peakSpendPerMinUsd * (minutesPerMonth * 0.3);

    let tenantOptimizedMonthlyUsd = monthlyBaselineUsd;
    let status: TenantGatewayMetric["status"] = "healthy";

    if (peakSpendPerMinUsd > threshold) {
      trippedBreakerCount += 1;
      if (input.autoFallbackEnabled) {
        status = "fallback";
        fallbackActiveCount += 1;
        const fallMinInMtok = (peakRpm * inTokens) / 1_000_000;
        const fallMinOutMtok = (peakRpm * outTokens) / 1_000_000;
        const fallbackSpendPerMinUsd = fallMinInMtok * fallInRate + fallMinOutMtok * fallOutRate;
        // Optimized: normal on frontier, peak surge redirected to cheap fallback model
        tenantOptimizedMonthlyUsd =
          normalSpendPerMinUsd * (minutesPerMonth * 0.7) +
          fallbackSpendPerMinUsd * (minutesPerMonth * 0.3);
      } else {
        status = "throttled";
        // Throttled: normal on frontier, peak surge rate-limited by 25%
        tenantOptimizedMonthlyUsd =
          normalSpendPerMinUsd * (minutesPerMonth * 0.7) +
          peakSpendPerMinUsd * 0.75 * (minutesPerMonth * 0.3);
      }
    }

    const savings = Math.max(0, monthlyBaselineUsd - tenantOptimizedMonthlyUsd);
    totalMonthlySpendUsd += monthlyBaselineUsd;
    optimizedMonthlySpendUsd += tenantOptimizedMonthlyUsd;

    tenants.push({
      tenantId,
      name,
      rpm: Math.round(effectiveRpm),
      monthlySpendUsd: Math.round(monthlyBaselineUsd),
      status,
      savingsUsd: Math.round(savings),
    });
  }

  const monthlySavingsUsd = Math.max(0, totalMonthlySpendUsd - optimizedMonthlySpendUsd);
  const savingsPct =
    totalMonthlySpendUsd > 0 ? (monthlySavingsUsd / totalMonthlySpendUsd) * 100 : 0;

  return {
    totalMonthlySpendUsd: Math.round(totalMonthlySpendUsd),
    optimizedMonthlySpendUsd: Math.round(optimizedMonthlySpendUsd),
    monthlySavingsUsd: Math.round(monthlySavingsUsd),
    savingsPct,
    trippedBreakerCount,
    fallbackActiveCount,
    tenants: tenants.sort((a, b) => b.monthlySpendUsd - a.monthlySpendUsd),
  };
}

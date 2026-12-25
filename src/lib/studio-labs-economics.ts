import pricingDataset from "../../data/pricing.json";

export interface StudioHostedModel {
  id: string;
  providerKey: string;
  providerLabel: string;
  displayName: string;
  tier: string;
  inputPerMtok: number;
  outputPerMtok: number;
  cachedInputPerMtok: number | null;
  contextTokens: number;
  longContextThresholdTokens: number | null;
  inputPerMtokLongContext: number | null;
  outputPerMtokLongContext: number | null;
  verifiedDate: string;
  zdrEligible: boolean;
}

interface RawPricingModel {
  display_name: string;
  input_per_mtok: number | null;
  output_per_mtok: number | null;
  cached_input_per_mtok?: number | null;
  context_tokens: number;
  tier: string;
  verified_date: string;
  long_context_threshold_tokens?: number;
  input_per_mtok_long_context?: number;
  output_per_mtok_long_context?: number;
  zdr_eligible?: boolean;
}

interface RawPricingProvider {
  label: string;
  models: Record<string, RawPricingModel>;
}

const rawProviders = pricingDataset.providers as unknown as Record<string, RawPricingProvider>;

export const PRICING_REVIEWED_DATE: string = pricingDataset.meta.reviewed_date;

/**
 * Returns all hosted generative models from data/pricing.json with verified non-null token prices.
 * Open/self-hosted models with null token rates and input-only typed decision models are excluded
 * so unavailable rates are never treated as zero.
 */
export function getHostedStudioModels(): StudioHostedModel[] {
  const models: StudioHostedModel[] = [];
  for (const [providerKey, provider] of Object.entries(rawProviders)) {
    for (const [modelKey, raw] of Object.entries(provider.models)) {
      if (
        typeof raw.input_per_mtok !== "number" ||
        typeof raw.output_per_mtok !== "number" ||
        raw.tier === "decision"
      ) {
        continue;
      }
      models.push({
        id: `${providerKey}/${modelKey}`,
        providerKey,
        providerLabel: provider.label,
        displayName: raw.display_name,
        tier: raw.tier,
        inputPerMtok: raw.input_per_mtok,
        outputPerMtok: raw.output_per_mtok,
        cachedInputPerMtok:
          typeof raw.cached_input_per_mtok === "number" ? raw.cached_input_per_mtok : null,
        contextTokens: raw.context_tokens,
        longContextThresholdTokens:
          typeof raw.long_context_threshold_tokens === "number"
            ? raw.long_context_threshold_tokens
            : null,
        inputPerMtokLongContext:
          typeof raw.input_per_mtok_long_context === "number"
            ? raw.input_per_mtok_long_context
            : null,
        outputPerMtokLongContext:
          typeof raw.output_per_mtok_long_context === "number"
            ? raw.output_per_mtok_long_context
            : null,
        verifiedDate: raw.verified_date,
        zdrEligible: Boolean(raw.zdr_eligible),
      });
    }
  }
  return models;
}

export function findHostedStudioModel(modelId: string): StudioHostedModel {
  const list = getHostedStudioModels();
  return list.find((m) => m.id === modelId) ?? list[0];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function edpMultiplier(enterpriseDiscountPct: number): number {
  return 1 - clamp(enterpriseDiscountPct, 0, 60) / 100;
}

/* -------------------------------------------------------------------------- */
/* 1. Gateway Proxy Routing & Failover Simulation                             */
/* -------------------------------------------------------------------------- */

export type EndpointHealth = "healthy" | "degraded" | "outage";
export type RoutingStrategy = "cost-first" | "latency-first" | "balanced";

export interface GatewayEndpointConfig {
  id: string;
  modelId: string;
  region: string;
  baseLatencyMs: number;
  currentLoadPct: number;
  health: EndpointHealth;
}

export interface GatewayFailoverInput {
  endpoints: readonly GatewayEndpointConfig[];
  monthlyRequests: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  cacheHitRatePct: number;
  maxLatencyThresholdMs: number;
  circuitBreakerLoadPct: number;
  strategy: RoutingStrategy;
  enterpriseDiscountPct: number;
}

export interface GatewayEndpointResult {
  id: string;
  modelId: string;
  displayName: string;
  providerLabel: string;
  region: string;
  health: EndpointHealth;
  currentLoadPct: number;
  effectiveLatencyMs: number;
  blendedPerMtokUsd: number;
  routedSharePct: number;
  routedRequests: number;
  monthlyCostUsd: number;
  breakerTripped: boolean;
}

export interface GatewayFailoverResult {
  endpoints: GatewayEndpointResult[];
  successRatePct: number;
  failoverSharePct: number;
  failoverRequests: number;
  droppedRequests: number;
  weightedAvgLatencyMs: number;
  p95LatencyMs: number;
  monthlyRoutedCostUsd: number;
  singlePrimaryBaselineUsd: number;
  monthlySavingsUsd: number;
  slaMet: boolean;
}

export const DEFAULT_GATEWAY_ENDPOINTS: readonly GatewayEndpointConfig[] = [
  {
    id: "ep-anthropic-primary",
    modelId: "anthropic/claude-sonnet-5-6",
    region: "us-east-1",
    baseLatencyMs: 310,
    currentLoadPct: 58,
    health: "healthy",
  },
  {
    id: "ep-openai-secondary",
    modelId: "openai/gpt-6-2-sol",
    region: "us-west-2",
    baseLatencyMs: 285,
    currentLoadPct: 72,
    health: "healthy",
  },
  {
    id: "ep-google-fast",
    modelId: "google/gemini-helium",
    region: "global",
    baseLatencyMs: 245,
    currentLoadPct: 88,
    health: "degraded",
  },
  {
    id: "ep-utility-spillover",
    modelId: "google/gemini-3-8-flash",
    region: "eu-central-1",
    baseLatencyMs: 195,
    currentLoadPct: 34,
    health: "healthy",
  },
];

function effectiveEndpointCostPerRequest(
  model: StudioHostedModel,
  avgInputTokens: number,
  avgOutputTokens: number,
  cacheHitRatePct: number,
  edpMult: number,
): number {
  const hit = clamp(cacheHitRatePct, 0, 95) / 100;
  const cachedRate = model.cachedInputPerMtok ?? model.inputPerMtok;
  const effectiveInputRate = (1 - hit) * model.inputPerMtok + hit * cachedRate;
  const rawUsd =
    (avgInputTokens * effectiveInputRate + avgOutputTokens * model.outputPerMtok) / 1_000_000;
  return rawUsd * edpMult;
}

export function simulateGatewayFailover(input: GatewayFailoverInput): GatewayFailoverResult {
  const requests = Math.max(0, input.monthlyRequests);
  const avgIn = Math.max(1, input.avgInputTokens);
  const avgOut = Math.max(1, input.avgOutputTokens);
  const edpMult = edpMultiplier(input.enterpriseDiscountPct);
  const tokensPerReq = avgIn + avgOut;

  const enriched = input.endpoints.map((ep) => {
    const model = findHostedStudioModel(ep.modelId);
    const loadPenaltyMs =
      ep.currentLoadPct >= input.circuitBreakerLoadPct ? 185 : ep.currentLoadPct > 75 ? 70 : 15;
    const healthPenaltyMs = ep.health === "degraded" ? 210 : ep.health === "outage" ? 9999 : 0;
    const effectiveLatencyMs =
      ep.health === "outage" ? 0 : ep.baseLatencyMs + loadPenaltyMs + healthPenaltyMs;
    const costPerReqUsd = effectiveEndpointCostPerRequest(
      model,
      avgIn,
      avgOut,
      input.cacheHitRatePct,
      edpMult,
    );
    const blendedPerMtokUsd = (costPerReqUsd * 1_000_000) / tokensPerReq;
    const breakerTripped =
      ep.health === "outage" ||
      ep.currentLoadPct >= input.circuitBreakerLoadPct ||
      effectiveLatencyMs > input.maxLatencyThresholdMs;

    return {
      ep,
      model,
      effectiveLatencyMs,
      costPerReqUsd,
      blendedPerMtokUsd,
      breakerTripped,
    };
  });

  // Single-provider unrouted baseline: first configured endpoint (primary)
  const primaryBaselineCost = enriched.length > 0 ? enriched[0].costPerReqUsd * requests : 0;

  const scoreFor = (item: (typeof enriched)[number]): number => {
    if (input.strategy === "cost-first") return item.blendedPerMtokUsd;
    if (input.strategy === "latency-first") return item.effectiveLatencyMs;
    // balanced: normalized cost + latency score
    return item.blendedPerMtokUsd * 140 + item.effectiveLatencyMs;
  };

  const healthyUnblocked = enriched
    .filter((i) => i.ep.health !== "outage" && !i.breakerTripped)
    .sort((a, b) => scoreFor(a) - scoreFor(b));
  const degradedFallback = enriched
    .filter((i) => i.ep.health !== "outage" && i.breakerTripped)
    .sort((a, b) => scoreFor(a) - scoreFor(b));

  const shareById = new Map<string, number>();
  let droppedShare = 0;
  let failoverShare = 0;

  if (healthyUnblocked.length > 0) {
    // Primary preferred pool gets 70%, secondary healthy gets 22%, remaining split 8%
    const weights =
      healthyUnblocked.length === 1
        ? [100]
        : healthyUnblocked.length === 2
          ? [74, 26]
          : healthyUnblocked.length === 3
            ? [65, 25, 10]
            : [58, 24, 12, 6];
    const totalW = weights.reduce((s, w) => s + w, 0);
    healthyUnblocked.forEach((item, idx) => {
      const share = ((weights[idx] ?? 4) / totalW) * 100;
      shareById.set(item.ep.id, share);
    });
    // Any configured endpoint that was tripped/outage counts as failover diversion
    const trippedCount = enriched.filter((i) => i.breakerTripped).length;
    if (trippedCount > 0) {
      failoverShare = Math.min(100, Math.round((trippedCount / enriched.length) * 100));
    }
  } else if (degradedFallback.length > 0) {
    // All non-outage endpoints are degraded or above breaker threshold: best-effort degraded routing
    const best = degradedFallback[0];
    shareById.set(best.ep.id, 82);
    droppedShare = 18;
    failoverShare = 82;
  } else {
    droppedShare = 100;
  }

  let monthlyRoutedCostUsd = 0;
  let weightedLatencySum = 0;
  let activeShareSum = 0;
  let maxActiveLatency = 0;

  const endpointResults: GatewayEndpointResult[] = enriched.map((item) => {
    const sharePct = Number((shareById.get(item.ep.id) ?? 0).toFixed(1));
    const routedRequests = Math.round((requests * sharePct) / 100);
    const monthlyCostUsd = routedRequests * item.costPerReqUsd;
    monthlyRoutedCostUsd += monthlyCostUsd;
    if (sharePct > 0) {
      weightedLatencySum += item.effectiveLatencyMs * sharePct;
      activeShareSum += sharePct;
      maxActiveLatency = Math.max(maxActiveLatency, item.effectiveLatencyMs);
    }
    return {
      id: item.ep.id,
      modelId: item.model.id,
      displayName: item.model.displayName,
      providerLabel: item.model.providerLabel,
      region: item.ep.region,
      health: item.ep.health,
      currentLoadPct: item.ep.currentLoadPct,
      effectiveLatencyMs: item.effectiveLatencyMs,
      blendedPerMtokUsd: Number(item.blendedPerMtokUsd.toFixed(3)),
      routedSharePct: sharePct,
      routedRequests,
      monthlyCostUsd: Number(monthlyCostUsd.toFixed(2)),
      breakerTripped: item.breakerTripped,
    };
  });

  const successRatePct = Number((100 - droppedShare).toFixed(2));
  const droppedRequests = Math.round((requests * droppedShare) / 100);
  const failoverRequests = Math.round((requests * failoverShare) / 100);
  const weightedAvgLatencyMs =
    activeShareSum > 0 ? Math.round(weightedLatencySum / activeShareSum) : 0;
  const p95LatencyMs =
    activeShareSum > 0
      ? Math.round(Math.max(weightedAvgLatencyMs * 1.38, maxActiveLatency * 1.15))
      : 0;
  const monthlySavingsUsd = Number((primaryBaselineCost - monthlyRoutedCostUsd).toFixed(2));

  return {
    endpoints: endpointResults,
    successRatePct,
    failoverSharePct: failoverShare,
    failoverRequests,
    droppedRequests,
    weightedAvgLatencyMs,
    p95LatencyMs,
    monthlyRoutedCostUsd: Number(monthlyRoutedCostUsd.toFixed(2)),
    singlePrimaryBaselineUsd: Number(primaryBaselineCost.toFixed(2)),
    monthlySavingsUsd,
    slaMet: successRatePct >= 99.5 && weightedAvgLatencyMs <= input.maxLatencyThresholdMs,
  };
}

export function buildLiteLlmFailoverYaml(
  input: GatewayFailoverInput,
  result: GatewayFailoverResult,
): string {
  const ordered = [...result.endpoints].sort((a, b) => b.routedSharePct - a.routedSharePct);
  const modelListLines = ordered
    .map(
      (ep, index) => `  - model_name: prod-tier-${index === 0 ? "primary" : `fallback-${index}`}
    litellm_params:
      model: ${ep.modelId}
      api_base: https://gateway.internal/${ep.region}
      timeout: ${Math.max(5, Math.round(input.maxLatencyThresholdMs / 100))}
      rpm_limit_pct: ${input.circuitBreakerLoadPct}
    model_info:
      target_share_pct: ${ep.routedSharePct}`,
    )
    .join("\n");

  const fallbackChain = ordered
    .slice(1)
    .map((_, idx) => `prod-tier-fallback-${idx + 1}`)
    .join(", ");

  return `# TokenOps Atlas · LiteLLM Proxy Failover Config (Dec 2026 pricing)
# Routing strategy: ${input.strategy} | Max latency SLA: ${input.maxLatencyThresholdMs}ms | Circuit breaker: ${input.circuitBreakerLoadPct}% load
model_list:
${modelListLines}

router_settings:
  routing_strategy: ${input.strategy === "cost-first" ? "cost-based-routing" : input.strategy === "latency-first" ? "latency-based-routing" : "usage-based-routing-v2"}
  num_retries: 2
  cooldown_time: 45
  allowed_fails: 3
  fallbacks:
    - prod-tier-primary: [${fallbackChain}]
`;
}

/* -------------------------------------------------------------------------- */
/* 2. Prompt Latency & Regional Cost Arbitrage                                */
/* -------------------------------------------------------------------------- */

export interface CloudRegionProfile {
  region: string;
  location: string;
  ttftMs: number;
  priceMultiplier: number;
  renewableEnergyPct: number;
  carbonGPerMtok: number;
  complianceCert: string;
  tierLabel: string;
}

export const CLOUD_REGION_PROFILES: readonly CloudRegionProfile[] = [
  {
    region: "us-east-1",
    location: "N. Virginia, USA",
    ttftMs: 215,
    priceMultiplier: 1.0,
    renewableEnergyPct: 48,
    carbonGPerMtok: 280,
    complianceCert: "SOC2 / HIPAA",
    tierLabel: "Standard API",
  },
  {
    region: "us-west-2",
    location: "Oregon, USA (Hydro)",
    ttftMs: 195,
    priceMultiplier: 0.96,
    renewableEnergyPct: 91,
    carbonGPerMtok: 95,
    complianceCert: "SOC2 / FedRAMP",
    tierLabel: "Low-Carbon Standard",
  },
  {
    region: "eu-central-1",
    location: "Frankfurt, Germany",
    ttftMs: 365,
    priceMultiplier: 1.08,
    renewableEnergyPct: 76,
    carbonGPerMtok: 175,
    complianceCert: "GDPR / ISO27001",
    tierLabel: "EU Residency (+8%)",
  },
  {
    region: "ap-northeast-1",
    location: "Tokyo, Japan",
    ttftMs: 420,
    priceMultiplier: 1.1,
    renewableEnergyPct: 58,
    carbonGPerMtok: 245,
    complianceCert: "APPI / SOC2",
    tierLabel: "APAC Residency (+10%)",
  },
  {
    region: "eu-west-3-batch",
    location: "Paris, France (Off-Peak / Batch)",
    ttftMs: 520,
    priceMultiplier: 0.55,
    renewableEnergyPct: 94,
    carbonGPerMtok: 68,
    complianceCert: "GDPR / EU Sovereign",
    tierLabel: "Off-Peak Batch (-45%)",
  },
];

export interface RegionalArbitrageInput {
  modelId: string;
  monthlyTokensMillions: number;
  inputSharePct: number;
  cacheHitRatePct: number;
  primaryRegion: string;
  targetRegion: string;
  enterpriseDiscountPct: number;
}

export interface RegionalComparisonRow {
  region: string;
  location: string;
  tierLabel: string;
  ttftMs: number;
  effectiveInputPerMtokUsd: number;
  effectiveOutputPerMtokUsd: number;
  monthlySpendUsd: number;
  renewableEnergyPct: number;
  monthlyCarbonKg: number;
  complianceCert: string;
}

export interface RegionalArbitrageResult {
  model: StudioHostedModel;
  primary: RegionalComparisonRow;
  target: RegionalComparisonRow;
  allRegions: RegionalComparisonRow[];
  monthlySavingsUsd: number;
  savingsPct: number;
  latencyDeltaMs: number;
  carbonSavedKg: number;
}

export function calculateRegionalArbitrage(input: RegionalArbitrageInput): RegionalArbitrageResult {
  const model = findHostedStudioModel(input.modelId);
  const volumeM = Math.max(1, input.monthlyTokensMillions);
  const inputShare = clamp(input.inputSharePct, 10, 95) / 100;
  const outputShare = 1 - inputShare;
  const cacheHit = clamp(input.cacheHitRatePct, 0, 95) / 100;
  const edpMult = edpMultiplier(input.enterpriseDiscountPct);
  const cachedRate = model.cachedInputPerMtok ?? model.inputPerMtok;
  const baseEffectiveInput = (1 - cacheHit) * model.inputPerMtok + cacheHit * cachedRate;

  const allRegions: RegionalComparisonRow[] = CLOUD_REGION_PROFILES.map((profile) => {
    const effectiveInputPerMtokUsd = Number(
      (baseEffectiveInput * profile.priceMultiplier * edpMult).toFixed(4),
    );
    const effectiveOutputPerMtokUsd = Number(
      (model.outputPerMtok * profile.priceMultiplier * edpMult).toFixed(4),
    );
    const monthlySpendUsd = Number(
      (
        volumeM *
        (inputShare * effectiveInputPerMtokUsd + outputShare * effectiveOutputPerMtokUsd)
      ).toFixed(2),
    );
    const monthlyCarbonKg = Number(((volumeM * profile.carbonGPerMtok) / 1000).toFixed(1));

    return {
      region: profile.region,
      location: profile.location,
      tierLabel: profile.tierLabel,
      ttftMs: profile.ttftMs,
      effectiveInputPerMtokUsd,
      effectiveOutputPerMtokUsd,
      monthlySpendUsd,
      renewableEnergyPct: profile.renewableEnergyPct,
      monthlyCarbonKg,
      complianceCert: profile.complianceCert,
    };
  });

  const primary = allRegions.find((r) => r.region === input.primaryRegion) ?? allRegions[0];
  const target = allRegions.find((r) => r.region === input.targetRegion) ?? allRegions[4];
  const monthlySavingsUsd = Number((primary.monthlySpendUsd - target.monthlySpendUsd).toFixed(2));
  const savingsPct =
    primary.monthlySpendUsd > 0
      ? Number(((monthlySavingsUsd / primary.monthlySpendUsd) * 100).toFixed(1))
      : 0;

  return {
    model,
    primary,
    target,
    allRegions,
    monthlySavingsUsd,
    savingsPct,
    latencyDeltaMs: target.ttftMs - primary.ttftMs,
    carbonSavedKg: Number((primary.monthlyCarbonKg - target.monthlyCarbonKg).toFixed(1)),
  };
}

export function buildRegionalPolicyJson(
  input: RegionalArbitrageInput,
  result: RegionalArbitrageResult,
): string {
  return JSON.stringify(
    {
      schema: "tokenops-regional-arbitrage/v1",
      pricingVerifiedDate: result.model.verifiedDate,
      model: result.model.id,
      monthlyVolumeMillions: input.monthlyTokensMillions,
      primaryRegion: result.primary.region,
      arbitrageTargetRegion: result.target.region,
      routingRules: [
        {
          match: { latencySlaMs: { lte: result.primary.ttftMs + 60 } },
          routeTo: result.primary.region,
        },
        {
          match: { latencySlaMs: { gt: result.primary.ttftMs + 60 } },
          routeTo: result.target.region,
          compliance: result.target.complianceCert,
        },
      ],
      projectedImpact: {
        monthlySavingsUsd: result.monthlySavingsUsd,
        savingsPct: result.savingsPct,
        latencyDeltaMs: result.latencyDeltaMs,
        carbonSavedKgPerMonth: result.carbonSavedKg,
      },
    },
    null,
    2,
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Multi-Cloud Commitment Pool & Amortized Discount Optimizer              */
/* -------------------------------------------------------------------------- */

export type CommitTermYears = 1 | 2 | 3;

export interface MultiCloudCommitInput {
  monthlyUncommittedSpendUsd: number;
  anthropicSharePct: number;
  openaiSharePct: number;
  googleSharePct: number;
  utilizationPct: number;
  termYears: CommitTermYears;
}

export interface ProviderCommitBreakdown {
  provider: string;
  poolLabel: string;
  sharePct: number;
  monthlyUncommittedUsd: number;
  discountPct: number;
  effectiveMonthlyCostUsd: number;
  annualSavingsUsd: number;
}

export interface AmortizationMonthPoint {
  month: string;
  uncommittedCumulativeUsd: number;
  committedCumulativeUsd: number;
  netSavingsCumulativeUsd: number;
}

export interface MultiCloudCommitResult {
  totalAllocatedPct: number;
  onDemandSpilloverPct: number;
  blendedDiscountPct: number;
  annualUncommittedUsd: number;
  annualEffectiveUsd: number;
  annualNetSavingsUsd: number;
  monthlyNetSavingsUsd: number;
  breakagePenaltyAnnualUsd: number;
  providers: ProviderCommitBreakdown[];
  amortizationCurve: AmortizationMonthPoint[];
}

const TERM_BONUS_PCT: Record<CommitTermYears, number> = {
  1: 0,
  2: 6,
  3: 11,
};

function providerTierDiscount(
  monthlyPoolUsd: number,
  baseDiscount: number,
  termBonus: number,
): number {
  const volumeBonus =
    monthlyPoolUsd >= 50_000 ? 10 : monthlyPoolUsd >= 20_000 ? 6 : monthlyPoolUsd >= 8_000 ? 3 : 0;
  return Math.min(42, baseDiscount + volumeBonus + termBonus);
}

export function calculateMultiCloudCommitments(
  input: MultiCloudCommitInput,
): MultiCloudCommitResult {
  const monthlySpend = Math.max(1_000, input.monthlyUncommittedSpendUsd);
  const rawTotal = input.anthropicSharePct + input.openaiSharePct + input.googleSharePct;
  const scale = rawTotal > 100 ? 100 / rawTotal : 1;

  const anthropicPct = Number((clamp(input.anthropicSharePct, 0, 100) * scale).toFixed(1));
  const openaiPct = Number((clamp(input.openaiSharePct, 0, 100) * scale).toFixed(1));
  const googlePct = Number((clamp(input.googleSharePct, 0, 100) * scale).toFixed(1));
  const allocatedPct = Number(Math.min(100, anthropicPct + openaiPct + googlePct).toFixed(1));
  const spilloverPct = Number(Math.max(0, 100 - allocatedPct).toFixed(1));

  const util = clamp(input.utilizationPct, 50, 100) / 100;
  const termBonus = TERM_BONUS_PCT[input.termYears];

  const poolSpecs = [
    {
      provider: "Anthropic",
      poolLabel: "PTU + Annual Commit",
      sharePct: anthropicPct,
      baseDiscount: 12,
    },
    { provider: "OpenAI", poolLabel: "Enterprise EDP Pool", sharePct: openaiPct, baseDiscount: 14 },
    {
      provider: "Google Cloud",
      poolLabel: "Vertex CUD / Flex",
      sharePct: googlePct,
      baseDiscount: 15,
    },
    {
      provider: "On-Demand Spillover",
      poolLabel: "Pay-As-You-Go Buffer",
      sharePct: spilloverPct,
      baseDiscount: 0,
    },
  ];

  let annualEffectiveUsd = 0;
  let breakagePenaltyAnnualUsd = 0;

  const providers: ProviderCommitBreakdown[] = poolSpecs
    .filter((p) => p.sharePct > 0)
    .map((spec) => {
      const poolMonthly = (monthlySpend * spec.sharePct) / 100;
      const discountPct =
        spec.baseDiscount === 0
          ? 0
          : providerTierDiscount(poolMonthly, spec.baseDiscount, termBonus);
      const discountedMonthly = poolMonthly * (1 - discountPct / 100);
      // Unused committed capacity cannot be refunded on committed pools (spillover has zero breakage)
      const unusedPenaltyMonthly =
        spec.baseDiscount === 0 ? 0 : discountedMonthly * ((1 - util) * 0.65);
      const effectiveMonthlyCostUsd = discountedMonthly + unusedPenaltyMonthly;
      const annualSavingsUsd = (poolMonthly - effectiveMonthlyCostUsd) * 12;

      annualEffectiveUsd += effectiveMonthlyCostUsd * 12;
      breakagePenaltyAnnualUsd += unusedPenaltyMonthly * 12;

      return {
        provider: spec.provider,
        poolLabel: spec.poolLabel,
        sharePct: spec.sharePct,
        monthlyUncommittedUsd: Number(poolMonthly.toFixed(2)),
        discountPct,
        effectiveMonthlyCostUsd: Number(effectiveMonthlyCostUsd.toFixed(2)),
        annualSavingsUsd: Number(annualSavingsUsd.toFixed(2)),
      };
    });

  const annualUncommittedUsd = monthlySpend * 12;
  const annualNetSavingsUsd = Number((annualUncommittedUsd - annualEffectiveUsd).toFixed(2));
  const monthlyNetSavingsUsd = Number((annualNetSavingsUsd / 12).toFixed(2));
  const blendedDiscountPct = Number(
    ((annualNetSavingsUsd / annualUncommittedUsd) * 100).toFixed(1),
  );

  const amortizationCurve: AmortizationMonthPoint[] = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const uncommittedCumulativeUsd = Math.round(monthlySpend * m);
    const committedCumulativeUsd = Math.round((annualEffectiveUsd / 12) * m);
    return {
      month: `M${m}`,
      uncommittedCumulativeUsd,
      committedCumulativeUsd,
      netSavingsCumulativeUsd: uncommittedCumulativeUsd - committedCumulativeUsd,
    };
  });

  return {
    totalAllocatedPct: allocatedPct,
    onDemandSpilloverPct: spilloverPct,
    blendedDiscountPct,
    annualUncommittedUsd: Number(annualUncommittedUsd.toFixed(2)),
    annualEffectiveUsd: Number(annualEffectiveUsd.toFixed(2)),
    annualNetSavingsUsd,
    monthlyNetSavingsUsd,
    breakagePenaltyAnnualUsd: Number(breakagePenaltyAnnualUsd.toFixed(2)),
    providers,
    amortizationCurve,
  };
}

export function buildCommitmentBriefMarkdown(
  input: MultiCloudCommitInput,
  result: MultiCloudCommitResult,
): string {
  const rows = result.providers
    .map(
      (p) =>
        `| ${p.provider} | ${p.poolLabel} | ${p.sharePct}% | ${p.discountPct}% | $${Math.round(p.effectiveMonthlyCostUsd).toLocaleString()}/mo | $${Math.round(p.annualSavingsUsd).toLocaleString()}/yr |`,
    )
    .join("\n");

  return `# Multi-Cloud AI Commitment Negotiation Brief (${input.termYears}-Year Term)

- **Baseline Uncommitted Run-Rate:** $${Math.round(result.annualUncommittedUsd).toLocaleString()}/yr
- **Projected Effective Spend (${input.utilizationPct}% utilization):** $${Math.round(result.annualEffectiveUsd).toLocaleString()}/yr
- **Net Blended Discount:** ${result.blendedDiscountPct}% ($${Math.round(result.annualNetSavingsUsd).toLocaleString()}/yr saved)
- **Estimated Breakage Exposure:** $${Math.round(result.breakagePenaltyAnnualUsd).toLocaleString()}/yr

| Provider | Pool Vehicle | Share | Tier Discount | Effective Monthly | Annual Net Savings |
|---|---|---:|---:|---:|---:|
${rows}

## Recommended Procurement Guardrails
1. Keep at least **10–15% On-Demand Spillover** so burst agent workloads do not trigger overage surcharges.
2. Negotiate **cross-model drawdown portability** across December 2026 flagship and utility tiers within each provider pool.
3. Require **quarterly utilization true-ups** with carry-forward credits if utilization drops below ${input.utilizationPct}%.
`;
}

/* -------------------------------------------------------------------------- */
/* 4. Agentic Multi-Turn Memory Compaction & Token Bloat                      */
/* -------------------------------------------------------------------------- */

export interface AgentMemoryInput {
  modelId: string;
  dailySessions: number;
  turnsPerSession: number;
  systemPromptTokens: number;
  avgTokensPerTurn: number;
  avgOutputTokensPerTurn: number;
  windowTurnsKept: number;
  compactionRatioPct: number;
  cacheHitRatePct: number;
  enterpriseDiscountPct: number;
}

export interface AgentTurnPoint {
  turn: number;
  rawInputTokens: number;
  compactedInputTokens: number;
  longContextCliffTriggered: boolean;
}

export interface AgentMemoryResult {
  model: StudioHostedModel;
  rawTokensPerSession: number;
  compactedTokensPerSession: number;
  tokenReductionPct: number;
  dailyRawTokensM: number;
  dailyCompactedTokensM: number;
  dailySavedTokensM: number;
  monthlyRawCostUsd: number;
  monthlyCompactedCostUsd: number;
  monthlySavingsUsd: number;
  rawLongContextCliffTurns: number;
  compactedLongContextCliffTurns: number;
  turnCurve: AgentTurnPoint[];
}

export function calculateAgentMemoryCompaction(input: AgentMemoryInput): AgentMemoryResult {
  const model = findHostedStudioModel(input.modelId);
  const sessions = Math.max(1, input.dailySessions);
  const turns = Math.round(clamp(input.turnsPerSession, 2, 50));
  const sysTokens = Math.max(0, input.systemPromptTokens);
  const turnTokens = Math.max(100, input.avgTokensPerTurn);
  const outTokens = Math.max(50, input.avgOutputTokensPerTurn);
  const keepWindow = Math.round(clamp(input.windowTurnsKept, 1, Math.max(1, turns - 1)));
  const retainedSummaryFactor = 1 - clamp(input.compactionRatioPct, 0, 92) / 100;
  const cacheHit = clamp(input.cacheHitRatePct, 0, 95) / 100;
  const edpMult = edpMultiplier(input.enterpriseDiscountPct);
  const cachedRate = model.cachedInputPerMtok ?? model.inputPerMtok;

  const priceTurn = (inputToks: number): { costUsd: number; cliff: boolean } => {
    const cliff =
      model.longContextThresholdTokens !== null && inputToks > model.longContextThresholdTokens;
    const inRate =
      cliff && model.inputPerMtokLongContext !== null
        ? model.inputPerMtokLongContext
        : model.inputPerMtok;
    const outRate =
      cliff && model.outputPerMtokLongContext !== null
        ? model.outputPerMtokLongContext
        : model.outputPerMtok;
    const effectiveCached = cliff ? inRate * 0.1 : cachedRate;
    const effectiveIn = (1 - cacheHit) * inRate + cacheHit * effectiveCached;
    const costUsd = ((inputToks * effectiveIn + outTokens * outRate) / 1_000_000) * edpMult;
    return { costUsd, cliff };
  };

  let rawTokensPerSession = 0;
  let compactedTokensPerSession = 0;
  let rawSessionCostUsd = 0;
  let compactedSessionCostUsd = 0;
  let rawLongContextCliffTurns = 0;
  let compactedLongContextCliffTurns = 0;

  const turnCurve: AgentTurnPoint[] = [];

  for (let t = 1; t <= turns; t += 1) {
    const rawIn = sysTokens + t * turnTokens;
    const olderTurns = Math.max(0, t - keepWindow);
    const activeWindowTurns = Math.min(t, keepWindow);
    const compactedIn = Math.round(
      sysTokens + activeWindowTurns * turnTokens + olderTurns * turnTokens * retainedSummaryFactor,
    );

    const rawPricing = priceTurn(rawIn);
    const compactedPricing = priceTurn(compactedIn);

    rawTokensPerSession += rawIn + outTokens;
    compactedTokensPerSession += compactedIn + outTokens;
    rawSessionCostUsd += rawPricing.costUsd;
    compactedSessionCostUsd += compactedPricing.costUsd;
    if (rawPricing.cliff) rawLongContextCliffTurns += 1;
    if (compactedPricing.cliff) compactedLongContextCliffTurns += 1;

    turnCurve.push({
      turn: t,
      rawInputTokens: rawIn,
      compactedInputTokens: compactedIn,
      longContextCliffTriggered: rawPricing.cliff,
    });
  }

  const dailyRawTokensM = Number(((sessions * rawTokensPerSession) / 1_000_000).toFixed(2));
  const dailyCompactedTokensM = Number(
    ((sessions * compactedTokensPerSession) / 1_000_000).toFixed(2),
  );
  const dailySavedTokensM = Number(Math.max(0, dailyRawTokensM - dailyCompactedTokensM).toFixed(2));
  const tokenReductionPct =
    rawTokensPerSession > 0
      ? Number(
          (((rawTokensPerSession - compactedTokensPerSession) / rawTokensPerSession) * 100).toFixed(
            1,
          ),
        )
      : 0;

  const monthlyRawCostUsd = Number((rawSessionCostUsd * sessions * 30).toFixed(2));
  const monthlyCompactedCostUsd = Number((compactedSessionCostUsd * sessions * 30).toFixed(2));
  const monthlySavingsUsd = Number(
    Math.max(0, monthlyRawCostUsd - monthlyCompactedCostUsd).toFixed(2),
  );

  return {
    model,
    rawTokensPerSession,
    compactedTokensPerSession,
    tokenReductionPct,
    dailyRawTokensM,
    dailyCompactedTokensM,
    dailySavedTokensM,
    monthlyRawCostUsd,
    monthlyCompactedCostUsd,
    monthlySavingsUsd,
    rawLongContextCliffTurns,
    compactedLongContextCliffTurns,
    turnCurve,
  };
}

export function buildCompactionPolicyMarkdown(
  input: AgentMemoryInput,
  result: AgentMemoryResult,
): string {
  const thresholdNote = result.model.longContextThresholdTokens
    ? `${result.model.longContextThresholdTokens.toLocaleString()} tokens (avoids ${result.rawLongContextCliffTurns} cliff turns/session)`
    : "No tiered long-context surcharge on this model";

  return `# Agent Memory Compaction Guardrail Policy

- **Target Model:** ${result.model.displayName} (${result.model.providerLabel}, verified ${result.model.verifiedDate})
- **Sliding Window:** Keep last **${input.windowTurnsKept}** verbatim turns; summarize older turns at **${input.compactionRatioPct}%** token reduction.
- **Prefix Cache Hygiene:** Pin static system prompt (${input.systemPromptTokens.toLocaleString()} tokens) at index 0 to sustain **${input.cacheHitRatePct}%** cache hit rate.
- **Long-Context Cliff Watch:** ${thresholdNote}
- **Projected Token Reduction:** ${result.tokenReductionPct}% (${result.dailySavedTokensM}M tokens/day saved)
- **Projected Monthly Cost Impact:** $${Math.round(result.monthlySavingsUsd).toLocaleString()}/mo saved across ${input.dailySessions.toLocaleString()} daily sessions
`;
}

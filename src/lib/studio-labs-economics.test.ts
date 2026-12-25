import assert from "node:assert/strict";
import test from "node:test";
import pricing from "../../data/pricing.json";
import {
  DEFAULT_GATEWAY_ENDPOINTS,
  buildCommitmentBriefMarkdown,
  buildCompactionPolicyMarkdown,
  buildLiteLlmFailoverYaml,
  buildRegionalPolicyJson,
  calculateAgentMemoryCompaction,
  calculateMultiCloudCommitments,
  calculateRegionalArbitrage,
  getHostedStudioModels,
  simulateGatewayFailover,
} from "./studio-labs-economics";

test("getHostedStudioModels derives live Dec 2026 hosted models and excludes null open-model rates", () => {
  const models = getHostedStudioModels();
  assert.ok(models.length >= 12);

  // Verify GPT-6.3 Astra matches data/pricing.json exactly
  const astra = models.find((m) => m.id === "openai/gpt-6-3-astra");
  assert.ok(astra);
  assert.equal(astra.inputPerMtok, pricing.providers.openai.models["gpt-6-3-astra"].input_per_mtok);
  assert.equal(
    astra.outputPerMtok,
    pricing.providers.openai.models["gpt-6-3-astra"].output_per_mtok,
  );
  assert.equal(astra.longContextThresholdTokens, 272000);

  // Open-weight models with null token prices must never be coerced to zero
  const openModel = models.find((m) => m.id === "openai/gpt-oss-120b");
  assert.equal(openModel, undefined);
  for (const m of models) {
    assert.ok(m.inputPerMtok > 0);
    assert.ok(m.outputPerMtok > 0);
  }
});

test("simulateGatewayFailover deterministically routes around outages and applies EDP discount", () => {
  const baseInput = {
    endpoints: DEFAULT_GATEWAY_ENDPOINTS,
    monthlyRequests: 1_000_000,
    avgInputTokens: 1_500,
    avgOutputTokens: 500,
    cacheHitRatePct: 40,
    maxLatencyThresholdMs: 500,
    circuitBreakerLoadPct: 85,
    strategy: "cost-first" as const,
    enterpriseDiscountPct: 0,
  };

  const healthyRes = simulateGatewayFailover(baseInput);
  assert.equal(healthyRes.successRatePct, 100);
  assert.ok(healthyRes.monthlyRoutedCostUsd > 0);
  assert.ok(healthyRes.monthlyRoutedCostUsd < healthyRes.singlePrimaryBaselineUsd);
  assert.ok(healthyRes.monthlySavingsUsd > 0);

  // Applying a 20% EDP discount must reduce routed cost by ~20%
  const edpRes = simulateGatewayFailover({ ...baseInput, enterpriseDiscountPct: 20 });
  assert.ok(Math.abs(edpRes.monthlyRoutedCostUsd - healthyRes.monthlyRoutedCostUsd * 0.8) < 1);

  // All outages -> 0% success rate
  const allDown = simulateGatewayFailover({
    ...baseInput,
    endpoints: DEFAULT_GATEWAY_ENDPOINTS.map((e) => ({ ...e, health: "outage" as const })),
  });
  assert.equal(allDown.successRatePct, 0);
  assert.equal(allDown.droppedRequests, 1_000_000);

  const yaml = buildLiteLlmFailoverYaml(baseInput, healthyRes);
  assert.ok(yaml.includes("routing_strategy: cost-based-routing"));
  assert.ok(yaml.includes("model_list:"));
});

test("calculateRegionalArbitrage derives pricing.json rates and exports valid routing JSON", () => {
  const input = {
    modelId: "anthropic/claude-sonnet-5-6",
    monthlyTokensMillions: 200,
    inputSharePct: 75,
    cacheHitRatePct: 20,
    primaryRegion: "us-east-1",
    targetRegion: "eu-west-3-batch",
    enterpriseDiscountPct: 10,
  };
  const res = calculateRegionalArbitrage(input);
  assert.equal(res.model.displayName, "Claude Sonnet 5.6");
  assert.ok(res.monthlySavingsUsd > 0);
  assert.equal(res.savingsPct, 45);
  assert.ok(res.carbonSavedKg > 0);

  const exported = JSON.parse(buildRegionalPolicyJson(input, res));
  assert.equal(exported.model, "anthropic/claude-sonnet-5-6");
  assert.equal(exported.arbitrageTargetRegion, "eu-west-3-batch");
});

test("calculateMultiCloudCommitments normalizes >100% splits and models utilization breakage", () => {
  const fullUtil = calculateMultiCloudCommitments({
    monthlyUncommittedSpendUsd: 60_000,
    anthropicSharePct: 40,
    openaiSharePct: 35,
    googleSharePct: 15,
    utilizationPct: 100,
    termYears: 2,
  });
  assert.equal(fullUtil.totalAllocatedPct, 90);
  assert.equal(fullUtil.onDemandSpilloverPct, 10);
  assert.equal(fullUtil.breakagePenaltyAnnualUsd, 0);
  assert.ok(fullUtil.annualNetSavingsUsd > 0);
  assert.equal(fullUtil.amortizationCurve.length, 12);

  const lowUtil = calculateMultiCloudCommitments({
    monthlyUncommittedSpendUsd: 60_000,
    anthropicSharePct: 40,
    openaiSharePct: 35,
    googleSharePct: 15,
    utilizationPct: 70,
    termYears: 2,
  });
  assert.ok(lowUtil.breakagePenaltyAnnualUsd > 0);
  assert.ok(lowUtil.annualNetSavingsUsd < fullUtil.annualNetSavingsUsd);

  const brief = buildCommitmentBriefMarkdown(
    {
      monthlyUncommittedSpendUsd: 60_000,
      anthropicSharePct: 40,
      openaiSharePct: 35,
      googleSharePct: 15,
      utilizationPct: 90,
      termYears: 2,
    },
    fullUtil,
  );
  assert.ok(brief.includes("Multi-Cloud AI Commitment Negotiation Brief"));
});

test("calculateAgentMemoryCompaction captures quadratic growth and long-context pricing cliffs", () => {
  const res = calculateAgentMemoryCompaction({
    modelId: "anthropic/claude-haiku-5-5",
    dailySessions: 2_000,
    turnsPerSession: 24,
    systemPromptTokens: 2_000,
    avgTokensPerTurn: 5_000,
    avgOutputTokensPerTurn: 400,
    windowTurnsKept: 4,
    compactionRatioPct: 70,
    cacheHitRatePct: 30,
    enterpriseDiscountPct: 0,
  });

  // Haiku 5.5 crosses 100K long-context cliff around turn 20 when uncompacted
  assert.ok(res.rawLongContextCliffTurns > 0);
  assert.equal(res.compactedLongContextCliffTurns, 0);
  assert.ok(res.tokenReductionPct > 30);
  assert.ok(res.monthlySavingsUsd > 0);
  assert.equal(res.turnCurve.length, 24);

  const policy = buildCompactionPolicyMarkdown(
    {
      modelId: "anthropic/claude-haiku-5-5",
      dailySessions: 2_000,
      turnsPerSession: 24,
      systemPromptTokens: 2_000,
      avgTokensPerTurn: 5_000,
      avgOutputTokensPerTurn: 400,
      windowTurnsKept: 4,
      compactionRatioPct: 70,
      cacheHitRatePct: 30,
      enterpriseDiscountPct: 0,
    },
    res,
  );
  assert.ok(policy.includes("Claude Haiku 5.5"));
});

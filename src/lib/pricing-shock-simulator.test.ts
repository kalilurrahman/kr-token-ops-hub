import assert from "node:assert/strict";
import test from "node:test";
import type { ModelCatalogueEntry } from "@/types/model-economics.types";
import type { TokenRun } from "@/types/token-tracker.types";
import { extractPromoExpiryWatchlist, simulatePricingShock } from "./pricing-shock-simulator";

const MOCK_CATALOGUE: ModelCatalogueEntry[] = [
  {
    id: "anthropic/sonnet",
    provider: "Anthropic",
    name: "Claude Sonnet 5.6",
    inputPrice: 3.0,
    cachedInputPrice: 0.3,
    cacheWriteShortPrice: 3.75,
    cacheWriteLongPrice: 6.0,
    cacheWriteShortLabel: "5m",
    cacheWriteLongLabel: "1h",
    outputPrice: 15.0,
    contextTokens: 200_000,
    longContextThreshold: null,
    longContextInputPrice: null,
    longContextOutputPrice: null,
    thinkingAlwaysOn: false,
    zdrEligible: true,
    promoExpires: null,
    serverlessHostRange: null,
    tier: "balanced",
    accessModel: "proprietary",
    deployment: "API",
    license: "Proprietary",
    verifiedDate: "2026-12-01",
    verifiedUrl: "https://example.com",
    notes: "Standard rate",
  },
  {
    id: "openai/astra",
    provider: "OpenAI",
    name: "GPT-6.3 Astra",
    inputPrice: 2.5,
    cachedInputPrice: 0.25,
    cacheWriteShortPrice: null,
    cacheWriteLongPrice: null,
    cacheWriteShortLabel: null,
    cacheWriteLongLabel: null,
    outputPrice: 10.0,
    contextTokens: 256_000,
    longContextThreshold: null,
    longContextInputPrice: null,
    longContextOutputPrice: null,
    thinkingAlwaysOn: false,
    zdrEligible: true,
    promoExpires: "2027-02-01",
    serverlessHostRange: null,
    tier: "frontier",
    accessModel: "proprietary",
    deployment: "API",
    license: "Proprietary",
    verifiedDate: "2026-12-01",
    verifiedUrl: "https://example.com",
    notes: "Introductory rate doubles when promo expires.",
  },
  {
    id: "google/flash",
    provider: "Google",
    name: "Gemini 3.8 Flash",
    inputPrice: 0.35,
    cachedInputPrice: 0.04,
    cacheWriteShortPrice: null,
    cacheWriteLongPrice: null,
    cacheWriteShortLabel: null,
    cacheWriteLongLabel: null,
    outputPrice: 1.4,
    contextTokens: 1_000_000,
    longContextThreshold: null,
    longContextInputPrice: null,
    longContextOutputPrice: null,
    thinkingAlwaysOn: false,
    zdrEligible: true,
    promoExpires: null,
    serverlessHostRange: null,
    tier: "fast",
    accessModel: "proprietary",
    deployment: "API",
    license: "Proprietary",
    verifiedDate: "2026-12-01",
    verifiedUrl: "https://example.com",
    notes: "Low-cost utility tier",
  },
];

test("extractPromoExpiryWatchlist flags dated promotional SKUs and detects 2x jump notes", () => {
  const list = extractPromoExpiryWatchlist(MOCK_CATALOGUE);
  assert.equal(list.length, 1);
  assert.equal(list[0].modelName, "GPT-6.3 Astra");
  assert.equal(list[0].expectedShockPct, 100);
});

test("simulatePricingShock computes multiplicative provider + promo shock and swap mitigation", () => {
  const runs: TokenRun[] = [
    {
      id: "r1",
      name: "Agent Run",
      workload: "coding-agent",
      runDate: "2026-12-10",
      model: "GPT-6.3 Astra",
      actual: { input: 1_000_000, cachedInput: 0, output: 200_000 },
      baseline: { input: 1_000_000, cachedInput: 0, output: 200_000 },
      actualCostUsd: 1000,
      baselineCostUsd: 1000,
      baselineMode: "per-run",
      controls: "",
      findings: "",
      source: "manual",
      createdAt: "2026-12-10T10:00:00Z",
      updatedAt: "2026-12-10T10:00:00Z",
    },
    {
      id: "r2",
      name: "Coding Run",
      workload: "coding-agent",
      runDate: "2026-12-11",
      model: "Claude Sonnet 5.6",
      actual: { input: 1_000_000, cachedInput: 0, output: 200_000 },
      baseline: { input: 1_000_000, cachedInput: 0, output: 200_000 },
      actualCostUsd: 2000,
      baselineCostUsd: 2000,
      baselineMode: "per-run",
      controls: "",
      findings: "",
      source: "manual",
      createdAt: "2026-12-11T10:00:00Z",
      updatedAt: "2026-12-11T10:00:00Z",
    },
  ];

  const summary = simulatePricingShock({
    catalogue: MOCK_CATALOGUE,
    runs,
    fallbackMonthlySpendUsd: 50_000,
    shock: {
      openaiPct: 20,
      anthropicPct: 10,
      googlePct: 0,
      customPct: 0,
      applyKnownPromoExpiries: true,
    },
  });

  assert.equal(summary.sourceMode, "tracker");
  assert.equal(summary.baselineMonthlyUsd, 3000);
  // GPT-6.3 Astra: $1000 * 1.2 * 2.0 = $2400; Claude Sonnet: $2000 * 1.1 = $2200 => $4600
  assert.ok(Math.abs(summary.postShockMonthlyUsd - 4600) < 1e-6);
  assert.ok(Math.abs(summary.netMonthlyShockUsd - 1600) < 1e-6);
  assert.ok(summary.totalSwapMitigationMonthlyUsd > 0);
});

test("simulatePricingShock falls back to workspace mix when no tracker runs exist", () => {
  const summary = simulatePricingShock({
    catalogue: MOCK_CATALOGUE,
    runs: [],
    fallbackMonthlySpendUsd: 40_000,
    shock: {
      openaiPct: 0,
      anthropicPct: 25,
      googlePct: -10,
      customPct: 0,
      applyKnownPromoExpiries: false,
    },
  });

  assert.equal(summary.sourceMode, "workspace-mix");
  assert.ok(Math.abs(summary.baselineMonthlyUsd - 40_000) < 1e-6);
  assert.equal(summary.rows.length, 4);
});

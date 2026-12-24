import test from "node:test";
import assert from "node:assert/strict";
import { compareModelsHeadToHead, DEFAULT_HEAD_TO_HEAD_WORKLOAD } from "./model-comparator.ts";
import type { ModelCatalogueEntry } from "../types/model-economics.types.ts";

const MOCK_FRONTIER: ModelCatalogueEntry = {
  id: "frontier",
  provider: "Provider A",
  name: "Frontier 5",
  inputPrice: 3.0,
  cachedInputPrice: 0.3,
  cacheWriteShortPrice: 3.75,
  cacheWriteLongPrice: null,
  cacheWriteShortLabel: "5m",
  cacheWriteLongLabel: null,
  outputPrice: 15.0,
  contextTokens: 200_000,
  longContextThreshold: 100_000,
  longContextInputPrice: 6.0,
  longContextOutputPrice: 22.5,
  thinkingAlwaysOn: false,
  zdrEligible: true,
  promoExpires: null,
  serverlessHostRange: null,
  tier: "frontier",
  accessModel: "proprietary",
  deployment: "API",
  license: "Commercial",
  verifiedDate: "2026-12-01",
  verifiedUrl: "https://example.com",
  notes: "",
};

const MOCK_MINI: ModelCatalogueEntry = {
  ...MOCK_FRONTIER,
  id: "mini",
  name: "Mini Fast",
  inputPrice: 0.4,
  cachedInputPrice: 0.04,
  cacheWriteShortPrice: null,
  outputPrice: 1.6,
  longContextThreshold: null,
  longContextInputPrice: null,
  longContextOutputPrice: null,
};

const MOCK_SELF_HOSTED: ModelCatalogueEntry = {
  ...MOCK_MINI,
  id: "self-hosted",
  name: "Open 70B",
  inputPrice: null,
  cachedInputPrice: null,
  outputPrice: null,
  accessModel: "open-weight",
};

test("compareModelsHeadToHead identifies cheapest hosted model and computes spread", () => {
  const res = compareModelsHeadToHead([MOCK_FRONTIER, MOCK_MINI], DEFAULT_HEAD_TO_HEAD_WORKLOAD);
  assert.equal(res.cheapestHostedId, "mini");
  assert.equal(res.mostExpensiveHostedId, "frontier");
  assert.ok(res.maxMonthlySpreadUsd > 1_000);
  const miniRow = res.rows.find((r) => r.model.id === "mini")!;
  assert.equal(miniRow.deltaVsCheapestUsd, 0);
});

test("compareModelsHeadToHead triggers long-context cliff repricing accurately", () => {
  const normal = compareModelsHeadToHead([MOCK_FRONTIER], {
    ...DEFAULT_HEAD_TO_HEAD_WORKLOAD,
    inputTokens: 50_000,
    cacheHitPct: 0,
    batchSharePct: 0,
  });
  const cliff = compareModelsHeadToHead([MOCK_FRONTIER], {
    ...DEFAULT_HEAD_TO_HEAD_WORKLOAD,
    inputTokens: 120_000,
    cacheHitPct: 0,
    batchSharePct: 0,
  });
  assert.equal(normal.rows[0].cliffTriggered, false);
  assert.equal(cliff.rows[0].cliffTriggered, true);
  assert.equal(cliff.rows[0].effectiveInputRate, 6.0);
});

test("compareModelsHeadToHead preserves null pricing for self-hosted open models", () => {
  const res = compareModelsHeadToHead([MOCK_MINI, MOCK_SELF_HOSTED], DEFAULT_HEAD_TO_HEAD_WORKLOAD);
  const openRow = res.rows.find((r) => r.model.id === "self-hosted")!;
  assert.equal(openRow.isSelfHosted, true);
  assert.equal(openRow.monthlyCostUsd, null);
  assert.equal(openRow.effectiveInputRate, null);
});

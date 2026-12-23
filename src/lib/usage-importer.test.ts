import assert from "node:assert/strict";
import test from "node:test";
import { modelCatalogue } from "../tokenops/data";
import {
  SAMPLE_USAGE_EXPORTS,
  analyzeRawTraceJson,
  detectAndParseUsageExport,
  matchModelInCatalogue,
  parseCsvRows,
} from "./usage-importer";

test("parseCsvRows handles quoted values and normalizes headers", () => {
  const rows = parseCsvRows('Date,Model,"Notes"\n2026-12-20,gpt-6-luna,"hello, world"');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].model, "gpt-6-luna");
  assert.equal(rows[0].notes, "hello, world");
});

test("detectAndParseUsageExport parses Anthropic CSV and LiteLLM JSON with enterprise discount", () => {
  const anthropic = detectAndParseUsageExport(SAMPLE_USAGE_EXPORTS.anthropicCsv, modelCatalogue, 0);
  assert.equal(anthropic.format, "anthropic-csv");
  assert.equal(anthropic.runs.length, 3);
  assert.ok(anthropic.totalCachedTokens > 0);
  assert.ok(anthropic.totalBaselineCostUsd > anthropic.totalActualCostUsd);

  const discounted = detectAndParseUsageExport(
    SAMPLE_USAGE_EXPORTS.anthropicCsv,
    modelCatalogue,
    20,
  );
  assert.ok(
    Math.abs(discounted.totalActualCostUsd - anthropic.totalActualCostUsd * 0.8) < 0.01,
    "20% discount scales imported cost proportionally",
  );

  const litellm = detectAndParseUsageExport(SAMPLE_USAGE_EXPORTS.litellmJson, modelCatalogue, 0);
  assert.equal(litellm.format, "litellm-json");
  assert.equal(litellm.runs.length, 3);
  assert.equal(litellm.runs[0].model, "GPT-6.3 Astra");
});

test("analyzeRawTraceJson detects cache-miss storms, reasoning bloat, and context cliff breaches", () => {
  const result = analyzeRawTraceJson(SAMPLE_USAGE_EXPORTS.rawTraceJson, modelCatalogue, 0);
  assert.equal(result.valid, true);
  assert.equal(result.turnCount, 4);
  assert.equal(result.modelName, "Claude Sonnet 5.6");
  assert.ok(result.cacheHitRatePct < 20);
  assert.ok(result.reasoningShareOfOutputPct > 70);
  assert.ok(result.diagnostics.some((d) => d.code === "CACHE_MISS_STORM"));
  assert.ok(result.diagnostics.some((d) => d.code === "REASONING_BLOAT"));
  assert.ok(result.diagnostics.some((d) => d.code === "CONTEXT_CLIFF_BREACH"));
  assert.ok(result.estimatedWastedUsd > 0);
  assert.equal(result.steps.length, 4);
  assert.equal(result.steps[3].cliffCrossed, true);
  assert.equal(result.steps[1].isErrorOrRetry, true);
  assert.ok(result.wasteBreakdown.cacheMissUsd > 0);
  assert.ok(result.wasteBreakdown.contextCliffUsd > 0);
  assert.ok(result.suggestedRun !== null);
});

test("matchModelInCatalogue maps exact and family model IDs cleanly", () => {
  assert.equal(matchModelInCatalogue("gpt-6-luna", modelCatalogue)?.id, "openai/gpt-6-luna");
  assert.equal(
    matchModelInCatalogue("claude-sonnet-5-6-20261201", modelCatalogue)?.id,
    "anthropic/claude-sonnet-5-6",
  );
});

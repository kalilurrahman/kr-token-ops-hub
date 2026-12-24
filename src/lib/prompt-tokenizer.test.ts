import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  analyzeContextBudget,
  compareTokenizerFamilies,
  tokenizeForVisualization,
} from "./prompt-tokenizer";

describe("prompt-tokenizer", () => {
  it("tokenizes prose, numbers, and JSON syntax deterministically", () => {
    const sample = '{"tool":"github_search","limit":1000,"query":"tokenization optimization"}';
    const visual = tokenizeForVisualization(sample, 200);
    assert.ok(visual.totalVisualTokens > 10);
    assert.equal(visual.spans.length, visual.totalVisualTokens);
    assert.equal(visual.truncated, false);
    assert.ok(visual.jsonSharePct > 10);
    assert.ok(visual.spans.some((s) => s.kind === "json"));
    assert.ok(visual.spans.some((s) => s.kind === "number"));
    assert.ok(visual.spans.some((s) => s.kind === "subword"));
  });

  it("compares token estimates across all four 2026 model families", () => {
    const families = compareTokenizerFamilies(
      "Analyze these Kubernetes logs and return strict JSON with root cause and cost impact.",
    );
    assert.equal(families.length, 4);
    const gpt = families.find((f) => f.family === "gpt-6");
    const claude = families.find((f) => f.family === "claude-5");
    const gemini = families.find((f) => f.family === "gemini-4");
    assert.ok(gpt && claude && gemini);
    assert.ok(claude.tokenCount >= gpt.tokenCount);
    assert.ok(gemini.tokenCount <= claude.tokenCount);
  });

  it("detects long-context cliff repricing penalty accurately", () => {
    const model = {
      id: "gpt-6-3-astra",
      label: "GPT-6.3 Astra",
      provider: "OpenAI",
      contextWindow: 1_000_000,
      cliffThresholdTokens: 272_000,
      baseInputPerMtok: 8,
      baseOutputPerMtok: 40,
      cliffInputPerMtok: 16,
      cliffOutputPerMtok: 80,
      cliffNote: "Entire request reprices 2x above 272K input.",
    };

    const safe = analyzeContextBudget(
      {
        systemPromptTokens: 2_000,
        toolSchemaTokens: 6_000,
        ragAndFewShotTokens: 40_000,
        userPromptTokens: 2_000,
        expectedOutputTokens: 2_000,
      },
      model,
    );
    assert.equal(safe.cliffTriggered, false);
    assert.equal(safe.cliffPenaltyPerTurnUsd, 0);
    assert.equal(safe.tokensToCliff, 222_000);

    const breached = analyzeContextBudget(
      {
        systemPromptTokens: 4_000,
        toolSchemaTokens: 12_000,
        ragAndFewShotTokens: 260_000,
        userPromptTokens: 4_000,
        expectedOutputTokens: 2_000,
      },
      model,
    );
    assert.equal(breached.cliffTriggered, true);
    assert.ok(breached.cliffPenaltyPerTurnUsd > 0);
    assert.equal(breached.effectiveInputRate, 16);
    assert.equal(breached.effectiveOutputRate, 80);
  });
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateVisionPdfEconomics,
  calculateVoiceRealtimeEconomics,
} from "@/lib/multimodal-economics";

test("calculateVoiceRealtimeEconomics quantifies VAD + cache savings and compares against cascaded STT+LLM+TTS", () => {
  const result = calculateVoiceRealtimeEconomics({
    monthlyCalls: 10_000,
    avgCallMinutes: 6,
    userSpeakingSharePct: 45,
    agentSpeakingSharePct: 40,
    silenceOverheadPct: 35,
    contextCompoundingFactor: 2.5,
    nativeAudioInputPricePerMtok: 32,
    nativeAudioOutputPricePerMtok: 64,
    cacheHitRatePct: 60,
    sttCostPerMinuteUsd: 0.0043,
    ttsCostPer1kCharsUsd: 0.02,
    cascadeTextLlmPerMinuteUsd: 0.004,
  });

  assert.equal(result.totalMinutesPerMonth, 60_000);
  assert.ok(result.nativeUncachedMonthlyUsd > result.nativeOptimizedMonthlyUsd);
  assert.ok(result.vadAndCacheSavingsMonthlyUsd > 0);
  assert.ok(result.cascadedPipelineMonthlyUsd < result.nativeOptimizedMonthlyUsd);
  assert.equal(result.recommendedArchitecture, "cascaded-pipeline");
});

test("calculateVisionPdfEconomics shows hybrid OCR + selective Vision beating full high-res Vision", () => {
  const result = calculateVisionPdfEconomics({
    monthlyDocuments: 25_000,
    avgPagesPerDoc: 12,
    highResTokensPerPage: 1500,
    lowResTokensPerPage: 258,
    ocrTokensPerPage: 450,
    ocrFeePer1kPagesUsd: 1.2,
    visualPagesSharePct: 20,
    modelInputPricePerMtok: 4,
    modelOutputPricePerMtok: 20,
    avgOutputTokensPerDoc: 300,
  });

  assert.equal(result.totalPagesPerMonth, 300_000);
  assert.ok(result.hybridSmartRoutingMonthlyUsd < result.highResVisionMonthlyUsd);
  assert.ok(result.monthlySavingsHybridVsHighResUsd > 0);
  assert.ok(result.tokensSavedPerMonth > 0);
  assert.ok(result.savingsPctHybridVsHighRes > 35);
});

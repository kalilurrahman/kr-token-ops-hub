import assert from "node:assert/strict";
import test from "node:test";
import { calculateMediaGenerationCost } from "./media-generation-cost";

test("calculateMediaGenerationCost models preview staging and TTS cache savings", () => {
  const res = calculateMediaGenerationCost({
    monthlyFinalImages: 15_000,
    imageDraftTakesPerFinal: 4,
    imageStandardRateUsd: 0.015,
    imageHighDetailRateUsd: 0.04,
    monthlyFinalClips: 800,
    avgClipSeconds: 8,
    videoDraftTakesPerFinal: 3,
    videoFast720pRatePerSecUsd: 0.15,
    videoHq1080pRatePerSecUsd: 0.5,
    monthlyTtsRequests: 120_000,
    avgCharsPerTts: 380,
    ttsRatePer1kCharsUsd: 0.02,
    ttsCacheHitRatePct: 45,
  });

  assert.equal(res.modalities.length, 3);
  assert.ok(res.optimizedMonthlyUsd < res.baselineMonthlyUsd);
  assert.ok(res.savingsPct > 35);
  assert.equal(res.annualSavingsUsd, res.monthlySavingsUsd * 12);
});

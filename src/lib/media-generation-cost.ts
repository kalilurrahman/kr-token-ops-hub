/**
 * Browser-safe Image, Video & Neural TTS Media Generation Cost Estimator.
 * Unit rates derive from data/pricing.json multimodal_rates via callers or
 * explicit defaults synced to the catalog.
 */

export interface MediaGenerationInput {
  /** Image generation */
  monthlyFinalImages: number;
  imageDraftTakesPerFinal: number;
  imageStandardRateUsd: number;
  imageHighDetailRateUsd: number;
  /** Video generation */
  monthlyFinalClips: number;
  avgClipSeconds: number;
  videoDraftTakesPerFinal: number;
  videoFast720pRatePerSecUsd: number;
  videoHq1080pRatePerSecUsd: number;
  /** Neural TTS synthesis */
  monthlyTtsRequests: number;
  avgCharsPerTts: number;
  ttsRatePer1kCharsUsd: number;
  ttsCacheHitRatePct: number;
}

export interface MediaModalitySummary {
  modality: string;
  baselineUsd: number;
  optimizedUsd: number;
  savingsUsd: number;
  optimizationNote: string;
}

export interface MediaGenerationResult {
  modalities: MediaModalitySummary[];
  baselineMonthlyUsd: number;
  optimizedMonthlyUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPct: number;
}

export function calculateMediaGenerationCost(input: MediaGenerationInput): MediaGenerationResult {
  const finalImages = Math.max(0, input.monthlyFinalImages);
  const imgTakes = Math.max(1, input.imageDraftTakesPerFinal);
  // Baseline: all draft + final renders run at High-Detail rate
  const imgBaselineUsd = finalImages * imgTakes * Math.max(0, input.imageHighDetailRateUsd);
  // Optimized: draft iterations run at low-cost standard preview; only 1 final render at High-Detail
  const imgOptimizedUsd =
    finalImages *
    (Math.max(0, imgTakes - 1) * Math.max(0, input.imageStandardRateUsd) +
      Math.max(0, input.imageHighDetailRateUsd));

  const finalClips = Math.max(0, input.monthlyFinalClips);
  const clipSec = Math.max(1, input.avgClipSeconds);
  const vidTakes = Math.max(1, input.videoDraftTakesPerFinal);
  // Baseline: all multi-take regenerations run at 1080p HQ rate
  const vidBaselineUsd =
    finalClips * clipSec * vidTakes * Math.max(0, input.videoHq1080pRatePerSecUsd);
  // Optimized: storyboard preview takes in 720p fast, only final approved take in 1080p
  const vidOptimizedUsd =
    finalClips *
    clipSec *
    (Math.max(0, vidTakes - 1) * Math.max(0, input.videoFast720pRatePerSecUsd) +
      Math.max(0, input.videoHq1080pRatePerSecUsd));

  const ttsReqs = Math.max(0, input.monthlyTtsRequests);
  const ttsChars = Math.max(0, input.avgCharsPerTts);
  const ttsRate = Math.max(0, input.ttsRatePer1kCharsUsd);
  const ttsCacheFrac = Math.min(95, Math.max(0, input.ttsCacheHitRatePct)) / 100;
  const ttsBaselineUsd = ((ttsReqs * ttsChars) / 1_000) * ttsRate;
  const ttsOptimizedUsd = ttsBaselineUsd * (1 - ttsCacheFrac);

  const modalities: MediaModalitySummary[] = [
    {
      modality: "Image Generation",
      baselineUsd: imgBaselineUsd,
      optimizedUsd: imgOptimizedUsd,
      savingsUsd: Math.max(0, imgBaselineUsd - imgOptimizedUsd),
      optimizationNote: "Low-cost standard previews for draft takes; HD on final export only",
    },
    {
      modality: "Video Generation",
      baselineUsd: vidBaselineUsd,
      optimizedUsd: vidOptimizedUsd,
      savingsUsd: Math.max(0, vidBaselineUsd - vidOptimizedUsd),
      optimizationNote: "720p storyboard drafts before 1080p native-audio final render",
    },
    {
      modality: "Neural TTS Audio",
      baselineUsd: ttsBaselineUsd,
      optimizedUsd: ttsOptimizedUsd,
      savingsUsd: Math.max(0, ttsBaselineUsd - ttsOptimizedUsd),
      optimizationNote: `CDN audio caching (${Math.round(ttsCacheFrac * 100)}% hit rate on repeated phrases)`,
    },
  ];

  const baselineMonthlyUsd = imgBaselineUsd + vidBaselineUsd + ttsBaselineUsd;
  const optimizedMonthlyUsd = imgOptimizedUsd + vidOptimizedUsd + ttsOptimizedUsd;
  const monthlySavingsUsd = Math.max(0, baselineMonthlyUsd - optimizedMonthlyUsd);
  const savingsPct = baselineMonthlyUsd > 0 ? (monthlySavingsUsd / baselineMonthlyUsd) * 100 : 0;

  return {
    modalities,
    baselineMonthlyUsd,
    optimizedMonthlyUsd,
    monthlySavingsUsd,
    annualSavingsUsd: monthlySavingsUsd * 12,
    savingsPct,
  };
}

export interface VoiceRealtimeInput {
  monthlyCalls: number;
  avgCallMinutes: number;
  /** Share of call duration where the caller is speaking (0–100). */
  userSpeakingSharePct: number;
  /** Share of call duration where the AI agent is speaking (0–100). */
  agentSpeakingSharePct: number;
  /** Extra silence/background frames streamed when VAD is disabled (0–100). */
  silenceOverheadPct: number;
  /** Multi-turn history amplification factor for uncompacted audio sessions (1.0–5.0). */
  contextCompoundingFactor: number;
  /** Native S2S audio input $/1M tokens. */
  nativeAudioInputPricePerMtok: number;
  /** Native S2S audio output $/1M tokens. */
  nativeAudioOutputPricePerMtok: number;
  /** Cache hit rate applied to static instructions + compacted context (0–95%). */
  cacheHitRatePct: number;
  /** Cascaded pipeline STT cost per minute ($). */
  sttCostPerMinuteUsd: number;
  /** Cascaded pipeline Neural TTS cost per 1,000 characters ($). */
  ttsCostPer1kCharsUsd: number;
  /** Cascaded pipeline text LLM cost per minute of conversation ($). */
  cascadeTextLlmPerMinuteUsd: number;
}

export interface VoiceRealtimeResult {
  totalMinutesPerMonth: number;
  nativeUncachedMonthlyUsd: number;
  nativeOptimizedMonthlyUsd: number;
  cascadedPipelineMonthlyUsd: number;
  nativeUncachedPerMinuteUsd: number;
  nativeOptimizedPerMinuteUsd: number;
  cascadedPerMinuteUsd: number;
  vadAndCacheSavingsMonthlyUsd: number;
  cascadeVsNativeSavingsMonthlyUsd: number;
  recommendedArchitecture: "native-optimized" | "cascaded-pipeline";
}

// Indicative 2026 audio tokenization constants: ~600 input tok/min, ~1,200 output tok/min, ~900 chars/min speech.
const AUDIO_INPUT_TOKENS_PER_MIN = 600;
const AUDIO_OUTPUT_TOKENS_PER_MIN = 1200;
const AGENT_CHARS_PER_SPEAKING_MIN = 900;

export function calculateVoiceRealtimeEconomics(input: VoiceRealtimeInput): VoiceRealtimeResult {
  const calls = Math.max(0, input.monthlyCalls);
  const mins = Math.max(0, input.avgCallMinutes);
  const totalMinutesPerMonth = calls * mins;

  const userShare = Math.min(100, Math.max(0, input.userSpeakingSharePct)) / 100;
  const agentShare = Math.min(100, Math.max(0, input.agentSpeakingSharePct)) / 100;
  const silenceOverhead = Math.min(100, Math.max(0, input.silenceOverheadPct)) / 100;
  const compounding = Math.max(1, Math.min(6, input.contextCompoundingFactor));
  const cacheHit = Math.min(95, Math.max(0, input.cacheHitRatePct)) / 100;

  // Uncached native S2S: streams both active speech and silence frames + uncompacted history compounding
  const uncachedInputTokensPerMin =
    AUDIO_INPUT_TOKENS_PER_MIN * Math.min(1, userShare + silenceOverhead) * compounding;
  const outputTokensPerMin = AUDIO_OUTPUT_TOKENS_PER_MIN * agentShare;

  const nativeUncachedPerMinuteUsd =
    (uncachedInputTokensPerMin / 1_000_000) * input.nativeAudioInputPricePerMtok +
    (outputTokensPerMin / 1_000_000) * input.nativeAudioOutputPricePerMtok;

  // Optimized native S2S: strict VAD strips silence frames + sliding window caps compounding to ~1.35x + cached reads ~10% rate
  const optimizedCompounding = Math.min(compounding, 1.35);
  const optimizedInputTokensPerMin = AUDIO_INPUT_TOKENS_PER_MIN * userShare * optimizedCompounding;
  const effectiveInputRate = input.nativeAudioInputPricePerMtok * (1 - cacheHit + cacheHit * 0.1);
  const nativeOptimizedPerMinuteUsd =
    (optimizedInputTokensPerMin / 1_000_000) * effectiveInputRate +
    (outputTokensPerMin / 1_000_000) * input.nativeAudioOutputPricePerMtok;

  // Cascaded STT + Text LLM + Neural TTS
  const ttsCharsPerMin = AGENT_CHARS_PER_SPEAKING_MIN * agentShare;
  const cascadedPerMinuteUsd =
    Math.max(0, input.sttCostPerMinuteUsd) +
    (ttsCharsPerMin / 1000) * Math.max(0, input.ttsCostPer1kCharsUsd) +
    Math.max(0, input.cascadeTextLlmPerMinuteUsd);

  const nativeUncachedMonthlyUsd = totalMinutesPerMonth * nativeUncachedPerMinuteUsd;
  const nativeOptimizedMonthlyUsd = totalMinutesPerMonth * nativeOptimizedPerMinuteUsd;
  const cascadedPipelineMonthlyUsd = totalMinutesPerMonth * cascadedPerMinuteUsd;

  return {
    totalMinutesPerMonth,
    nativeUncachedMonthlyUsd,
    nativeOptimizedMonthlyUsd,
    cascadedPipelineMonthlyUsd,
    nativeUncachedPerMinuteUsd,
    nativeOptimizedPerMinuteUsd,
    cascadedPerMinuteUsd,
    vadAndCacheSavingsMonthlyUsd: Math.max(0, nativeUncachedMonthlyUsd - nativeOptimizedMonthlyUsd),
    cascadeVsNativeSavingsMonthlyUsd: nativeOptimizedMonthlyUsd - cascadedPipelineMonthlyUsd,
    recommendedArchitecture:
      cascadedPipelineMonthlyUsd < nativeOptimizedMonthlyUsd * 0.75
        ? "cascaded-pipeline"
        : "native-optimized",
  };
}

export interface VisionPdfInput {
  monthlyDocuments: number;
  avgPagesPerDoc: number;
  /** High-resolution vision tokens per page (typical: 1,100–1,600). */
  highResTokensPerPage: number;
  /** Low-resolution vision tokens per page (typical: 150–300). */
  lowResTokensPerPage: number;
  /** Extracted plain-text tokens per page via OCR/PDF parser (typical: 350–650). */
  ocrTokensPerPage: number;
  /** External OCR/document parser fee per 1,000 pages ($). */
  ocrFeePer1kPagesUsd: number;
  /** Share of pages containing charts, tables, or diagrams requiring high-res vision (0–100). */
  visualPagesSharePct: number;
  /** LLM input rate ($/1M tokens). */
  modelInputPricePerMtok: number;
  /** LLM output rate ($/1M tokens). */
  modelOutputPricePerMtok: number;
  /** Structured output tokens produced per document. */
  avgOutputTokensPerDoc: number;
}

export interface VisionPdfResult {
  totalPagesPerMonth: number;
  highResVisionMonthlyUsd: number;
  lowResVisionMonthlyUsd: number;
  pureOcrTextMonthlyUsd: number;
  hybridSmartRoutingMonthlyUsd: number;
  highResCostPerDocUsd: number;
  hybridCostPerDocUsd: number;
  monthlySavingsHybridVsHighResUsd: number;
  savingsPctHybridVsHighRes: number;
  tokensSavedPerMonth: number;
}

export function calculateVisionPdfEconomics(input: VisionPdfInput): VisionPdfResult {
  const docs = Math.max(0, input.monthlyDocuments);
  const pagesPerDoc = Math.max(0, input.avgPagesPerDoc);
  const totalPagesPerMonth = docs * pagesPerDoc;
  const visualShare = Math.min(100, Math.max(0, input.visualPagesSharePct)) / 100;

  const outputMonthlyUsd =
    ((docs * Math.max(0, input.avgOutputTokensPerDoc)) / 1_000_000) *
    Math.max(0, input.modelOutputPricePerMtok);

  const highResInputTokens = totalPagesPerMonth * Math.max(0, input.highResTokensPerPage);
  const lowResInputTokens = totalPagesPerMonth * Math.max(0, input.lowResTokensPerPage);
  const ocrInputTokens = totalPagesPerMonth * Math.max(0, input.ocrTokensPerPage);
  const ocrEngineFeeUsd = (totalPagesPerMonth / 1000) * Math.max(0, input.ocrFeePer1kPagesUsd);

  const highResVisionMonthlyUsd =
    (highResInputTokens / 1_000_000) * input.modelInputPricePerMtok + outputMonthlyUsd;
  const lowResVisionMonthlyUsd =
    (lowResInputTokens / 1_000_000) * input.modelInputPricePerMtok + outputMonthlyUsd;
  const pureOcrTextMonthlyUsd =
    (ocrInputTokens / 1_000_000) * input.modelInputPricePerMtok +
    ocrEngineFeeUsd +
    outputMonthlyUsd;

  // Hybrid: visual pages go to high-res vision; remaining text pages go through OCR + text LLM
  const hybridVisualPages = totalPagesPerMonth * visualShare;
  const hybridTextPages = totalPagesPerMonth * (1 - visualShare);
  const hybridInputTokens =
    hybridVisualPages * Math.max(0, input.highResTokensPerPage) +
    hybridTextPages * Math.max(0, input.ocrTokensPerPage);
  const hybridOcrFeeUsd = (hybridTextPages / 1000) * Math.max(0, input.ocrFeePer1kPagesUsd);
  const hybridSmartRoutingMonthlyUsd =
    (hybridInputTokens / 1_000_000) * input.modelInputPricePerMtok +
    hybridOcrFeeUsd +
    outputMonthlyUsd;

  const monthlySavingsHybridVsHighResUsd = Math.max(
    0,
    highResVisionMonthlyUsd - hybridSmartRoutingMonthlyUsd,
  );
  const savingsPctHybridVsHighRes =
    highResVisionMonthlyUsd > 0
      ? (monthlySavingsHybridVsHighResUsd / highResVisionMonthlyUsd) * 100
      : 0;

  return {
    totalPagesPerMonth,
    highResVisionMonthlyUsd,
    lowResVisionMonthlyUsd,
    pureOcrTextMonthlyUsd,
    hybridSmartRoutingMonthlyUsd,
    highResCostPerDocUsd: docs > 0 ? highResVisionMonthlyUsd / docs : 0,
    hybridCostPerDocUsd: docs > 0 ? hybridSmartRoutingMonthlyUsd / docs : 0,
    monthlySavingsHybridVsHighResUsd,
    savingsPctHybridVsHighRes,
    tokensSavedPerMonth: Math.max(0, highResInputTokens - hybridInputTokens),
  };
}

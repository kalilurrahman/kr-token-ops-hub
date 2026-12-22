import { useMemo, useState } from "react";
import { NumberField, Result } from "@/components/advanced-calculators";
import { GENERATIVE_MODELS, ModelSelect } from "@/components/optimization-calculators";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  calculateVisionPdfEconomics,
  calculateVoiceRealtimeEconomics,
} from "@/lib/multimodal-economics";
import { multimodalCatalogue } from "@/tokenops/data";

const VOICE_PRESETS = multimodalCatalogue.filter((item) => item.modality === "voice-realtime");

export function MultimodalCalculators() {
  return (
    <>
      <VoiceRealtimeCalculator />
      <VisionPdfCalculator />
    </>
  );
}

function VoiceRealtimeCalculator() {
  const { formatMoney } = useWorkspace();
  const [presetId, setPresetId] = useState(VOICE_PRESETS[0]?.id ?? "openai/gpt-realtime-audio");
  const [monthlyCalls, setMonthlyCalls] = useState(12_000);
  const [avgCallMinutes, setAvgCallMinutes] = useState(5.5);
  const [userShare, setUserShare] = useState(45);
  const [agentShare, setAgentShare] = useState(40);
  const [silenceOverhead, setSilenceOverhead] = useState(35);
  const [compounding, setCompounding] = useState(2.4);
  const [cacheHitRate, setCacheHitRate] = useState(65);
  const [sttRate, setSttRate] = useState(0.0043);
  const [ttsRate, setTtsRate] = useState(0.02);
  const [cascadeLlmRate, setCascadeLlmRate] = useState(0.004);

  const selectedPreset = VOICE_PRESETS.find((item) => item.id === presetId) ?? VOICE_PRESETS[0];

  const result = useMemo(
    () =>
      calculateVoiceRealtimeEconomics({
        monthlyCalls,
        avgCallMinutes,
        userSpeakingSharePct: userShare,
        agentSpeakingSharePct: agentShare,
        silenceOverheadPct: silenceOverhead,
        contextCompoundingFactor: compounding,
        nativeAudioInputPricePerMtok: selectedPreset?.primaryRateUsd ?? 32,
        nativeAudioOutputPricePerMtok: selectedPreset?.secondaryRateUsd ?? 64,
        cacheHitRatePct: cacheHitRate,
        sttCostPerMinuteUsd: sttRate,
        ttsCostPer1kCharsUsd: ttsRate,
        cascadeTextLlmPerMinuteUsd: cascadeLlmRate,
      }),
    [
      monthlyCalls,
      avgCallMinutes,
      userShare,
      agentShare,
      silenceOverhead,
      compounding,
      selectedPreset,
      cacheHitRate,
      sttRate,
      ttsRate,
      cascadeLlmRate,
    ],
  );

  return (
    <article className="calc-card scroll-mt-24" id="voice-realtime">
      <h2>Voice &amp; realtime audio agent economics</h2>
      <p>
        Native speech-to-speech models deliver sub-500ms barge-in, but streaming silence frames
        without Voice Activity Detection (VAD) and uncompacted audio history can inflate per-minute
        COGS 4–8× over a cascaded STT + Text LLM + Neural TTS pipeline.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <label>
            Native realtime audio tier
            <select value={presetId} onChange={(e) => setPresetId(e.target.value)}>
              {VOICE_PRESETS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} (${item.primaryRateUsd}/M in · ${item.secondaryRateUsd}/M out)
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label="Voice calls / month"
            value={monthlyCalls}
            onChange={setMonthlyCalls}
          />
          <NumberField
            label="Average call length (minutes)"
            value={avgCallMinutes}
            onChange={setAvgCallMinutes}
          />
          <NumberField
            label="Caller speaking share (%)"
            value={userShare}
            onChange={(v) => setUserShare(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Agent speaking share (%)"
            value={agentShare}
            onChange={(v) => setAgentShare(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Silence / idle audio streamed w/o VAD (%)"
            value={silenceOverhead}
            onChange={(v) => setSilenceOverhead(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Uncompacted session history factor (1–5×)"
            value={compounding}
            onChange={(v) => setCompounding(Math.min(5, Math.max(1, v)))}
            max={5}
          />
          <NumberField
            label="Native audio prefix cache hit rate (%)"
            value={cacheHitRate}
            onChange={(v) => setCacheHitRate(Math.min(95, v))}
            max={95}
          />
          <NumberField label="Cascaded STT rate ($/min)" value={sttRate} onChange={setSttRate} />
          <NumberField
            label="Cascaded TTS rate ($/1K chars)"
            value={ttsRate}
            onChange={setTtsRate}
          />
          <NumberField
            label="Cascaded text LLM cost ($/min)"
            value={cascadeLlmRate}
            onChange={setCascadeLlmRate}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Monthly audio volume"
            value={`${result.totalMinutesPerMonth.toLocaleString(undefined, { maximumFractionDigits: 0 })} mins`}
          />
          <Result
            label="Native S2S (no VAD / uncompacted)"
            value={`${formatMoney(result.nativeUncachedMonthlyUsd, { applyDiscount: true })}/mo (${formatMoney(result.nativeUncachedPerMinuteUsd, { applyDiscount: true, maximumFractionDigits: 4 })}/min)`}
          />
          <Result
            label="Native S2S + strict VAD + sliding window"
            value={`${formatMoney(result.nativeOptimizedMonthlyUsd, { applyDiscount: true })}/mo (${formatMoney(result.nativeOptimizedPerMinuteUsd, { applyDiscount: true, maximumFractionDigits: 4 })}/min)`}
          />
          <Result
            label="Cascaded STT + Text LLM + Neural TTS"
            value={`${formatMoney(result.cascadedPipelineMonthlyUsd)}/mo (${formatMoney(result.cascadedPerMinuteUsd, { maximumFractionDigits: 4 })}/min)`}
          />
          <Result
            label="Monthly savings from VAD + compaction alone"
            value={formatMoney(result.vadAndCacheSavingsMonthlyUsd, { applyDiscount: true })}
          />
          <div className="row accent">
            <span>
              {result.cascadeVsNativeSavingsMonthlyUsd >= 0
                ? "Additional savings via cascaded pipeline"
                : "Advantage for optimized native S2S"}
            </span>
            <strong>
              {formatMoney(Math.abs(result.cascadeVsNativeSavingsMonthlyUsd), {
                applyDiscount: true,
              })}
              /mo
            </strong>
          </div>
          <p>
            {result.recommendedArchitecture === "cascaded-pipeline"
              ? "Cascaded STT + cached Text LLM + TTS wins on unit economics here. Reserve native speech-to-speech for interrupt-heavy sales or concierge flows where sub-500ms barge-in lifts conversion."
              : "Optimized native audio (with server VAD and sliding context truncation) is cost-competitive with a cascaded pipeline while delivering faster turn-taking."}
          </p>
        </div>
      </div>
    </article>
  );
}

function VisionPdfCalculator() {
  const { formatMoney } = useWorkspace();
  const [modelId, setModelId] = useState(GENERATIVE_MODELS[0]?.id ?? "");
  const [monthlyDocs, setMonthlyDocs] = useState(20_000);
  const [pagesPerDoc, setPagesPerDoc] = useState(14);
  const [highResTokens, setHighResTokens] = useState(1_500);
  const [lowResTokens, setLowResTokens] = useState(258);
  const [ocrTokens, setOcrTokens] = useState(450);
  const [ocrFeePer1k, setOcrFeePer1k] = useState(1.2);
  const [visualSharePct, setVisualSharePct] = useState(20);
  const [outputTokensPerDoc, setOutputTokensPerDoc] = useState(350);

  const model = GENERATIVE_MODELS.find((entry) => entry.id === modelId) ?? GENERATIVE_MODELS[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateVisionPdfEconomics({
      monthlyDocuments: monthlyDocs,
      avgPagesPerDoc: pagesPerDoc,
      highResTokensPerPage: highResTokens,
      lowResTokensPerPage: lowResTokens,
      ocrTokensPerPage: ocrTokens,
      ocrFeePer1kPagesUsd: ocrFeePer1k,
      visualPagesSharePct: visualSharePct,
      modelInputPricePerMtok: model.inputPrice,
      modelOutputPricePerMtok: model.outputPrice,
      avgOutputTokensPerDoc: outputTokensPerDoc,
    });
  }, [
    model,
    monthlyDocs,
    pagesPerDoc,
    highResTokens,
    lowResTokens,
    ocrTokens,
    ocrFeePer1k,
    visualSharePct,
    outputTokensPerDoc,
  ]);

  if (!model || !result) return null;

  return (
    <article className="calc-card scroll-mt-24" id="vision-pdf">
      <h2>Vision, PDF page-to-token &amp; hybrid OCR router</h2>
      <p>
        Sending entire multi-page PDFs as high-resolution image tiles burns 1,200–1,600 input tokens
        per page even on plain legal or financial prose. Model hybrid routing: run deterministic OCR
        on text pages and escalate only chart/diagram pages to high-res vision.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <ModelSelect value={modelId} onChange={setModelId} />
          <NumberField label="Documents / month" value={monthlyDocs} onChange={setMonthlyDocs} />
          <NumberField label="Avg pages / document" value={pagesPerDoc} onChange={setPagesPerDoc} />
          <NumberField
            label="High-res vision tokens / page"
            value={highResTokens}
            onChange={setHighResTokens}
          />
          <NumberField
            label="Low-res vision tokens / page"
            value={lowResTokens}
            onChange={setLowResTokens}
          />
          <NumberField
            label="OCR extracted text tokens / page"
            value={ocrTokens}
            onChange={setOcrTokens}
          />
          <NumberField
            label="OCR / PDF parser fee ($ / 1K pages)"
            value={ocrFeePer1k}
            onChange={setOcrFeePer1k}
          />
          <NumberField
            label="Pages needing vision (charts/tables, %)"
            value={visualSharePct}
            onChange={(v) => setVisualSharePct(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Output tokens / document"
            value={outputTokensPerDoc}
            onChange={setOutputTokensPerDoc}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Monthly pages processed"
            value={result.totalPagesPerMonth.toLocaleString()}
          />
          <Result
            label="Full high-res Vision (every page as image)"
            value={`${formatMoney(result.highResVisionMonthlyUsd, { applyDiscount: true })}/mo (${formatMoney(result.highResCostPerDocUsd, { applyDiscount: true, maximumFractionDigits: 4 })}/doc)`}
          />
          <Result
            label="Low-res Vision (258 tok/page thumbnails)"
            value={`${formatMoney(result.lowResVisionMonthlyUsd, { applyDiscount: true })}/mo`}
          />
          <Result
            label="Pure OCR + text LLM (incl. OCR fee)"
            value={`${formatMoney(result.pureOcrTextMonthlyUsd, { applyDiscount: true })}/mo`}
          />
          <Result
            label={`Hybrid router (${visualSharePct}% vision + ${100 - visualSharePct}% OCR)`}
            value={`${formatMoney(result.hybridSmartRoutingMonthlyUsd, { applyDiscount: true })}/mo (${formatMoney(result.hybridCostPerDocUsd, { applyDiscount: true, maximumFractionDigits: 4 })}/doc)`}
          />
          <div className="row accent">
            <span>Monthly savings (Hybrid vs. full Vision)</span>
            <strong>
              {formatMoney(result.monthlySavingsHybridVsHighResUsd, { applyDiscount: true })} (
              {result.savingsPctHybridVsHighRes.toFixed(0)}%)
            </strong>
          </div>
          <p>
            Hybrid routing eliminates{" "}
            <strong>{(result.tokensSavedPerMonth / 1_000_000).toFixed(1)}M input tokens/mo</strong>{" "}
            on {model.name} without losing chart or scanned-table comprehension.
          </p>
        </div>
      </div>
    </article>
  );
}

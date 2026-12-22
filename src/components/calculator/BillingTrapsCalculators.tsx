import { useMemo, useState } from "react";
import { NumberField, Result, dollars } from "@/components/advanced-calculators";
import { GENERATIVE_MODELS, ModelSelect } from "@/components/optimization-calculators";
import {
  calculateCacheTtlBreakEven,
  calculateContextCliff,
  calculateReasoningTax,
} from "@/lib/billing-mechanics";

const EFFORT_PRESETS = [
  { label: "Minimal (0.5x)", mult: 0.5 },
  { label: "Low (1.5x)", mult: 1.5 },
  { label: "Medium (3.5x)", mult: 3.5 },
  { label: "High (7.0x)", mult: 7.0 },
  { label: "Max (12.0x)", mult: 12.0 },
] as const;

export function BillingTrapsCalculators() {
  return (
    <>
      <ReasoningTaxCalculator />
      <ContextCliffCalculator />
      <CacheTtlBreakEvenCalculator />
    </>
  );
}

function ReasoningTaxCalculator() {
  const defaultReasoning =
    GENERATIVE_MODELS.find((m) => m.thinkingAlwaysOn)?.id ?? GENERATIVE_MODELS[0]?.id ?? "";
  const [modelId, setModelId] = useState(defaultReasoning);
  const [requests, setRequests] = useState(250_000);
  const [inputTokens, setInputTokens] = useState(2_500);
  const [visibleOutput, setVisibleOutput] = useState(400);
  const [currentMult, setCurrentMult] = useState(7.0);
  const [targetMult, setTargetMult] = useState(1.5);

  const model = GENERATIVE_MODELS.find((entry) => entry.id === modelId) ?? GENERATIVE_MODELS[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateReasoningTax({
      requestsPerMonth: requests,
      inputTokens,
      visibleOutputTokens: visibleOutput,
      thinkingMultiplier: currentMult,
      targetThinkingMultiplier: targetMult,
      inputPrice: model.inputPrice,
      outputPrice: model.outputPrice,
    });
  }, [model, requests, inputTokens, visibleOutput, currentMult, targetMult]);

  if (!model || !result) return null;

  return (
    <article className="calc-card scroll-mt-24" id="reasoning-tax">
      <h2>Reasoning &amp; thinking-token tax</h2>
      <p>
        Always-on reasoning models (such as Claude Sonnet 5.6, Fable 5.2, and Gemini Helium) bill
        internal thinking tokens at full output rates. Model the hidden output multiplier and tune
        effort per route.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <ModelSelect value={modelId} onChange={setModelId} />
          <NumberField label="Requests / month" value={requests} onChange={setRequests} />
          <NumberField
            label="Input tokens / request"
            value={inputTokens}
            onChange={setInputTokens}
          />
          <NumberField
            label="Visible output tokens / request"
            value={visibleOutput}
            onChange={setVisibleOutput}
          />
          <label>
            Current thinking effort (hidden : visible ratio)
            <select
              value={String(currentMult)}
              onChange={(event) => setCurrentMult(Number(event.target.value))}
            >
              {EFFORT_PRESETS.map((preset) => (
                <option key={preset.label} value={String(preset.mult)}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Target effort after tuning / routing
            <select
              value={String(targetMult)}
              onChange={(event) => setTargetMult(Number(event.target.value))}
            >
              {EFFORT_PRESETS.map((preset) => (
                <option key={preset.label} value={String(preset.mult)}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Hidden thinking tokens / req"
            value={Math.round(result.baselineThinkingTokensPerReq).toLocaleString()}
          />
          <Result label="Baseline monthly spend" value={dollars(result.baselineMonthly)} />
          <Result
            label="Hidden thinking tax / month"
            value={`${dollars(result.hiddenThinkingTaxMonthly)} (${result.thinkingShareOfBillPct.toFixed(1)}% of bill)`}
          />
          <Result label="Tuned effort monthly spend" value={dollars(result.targetMonthly)} />
          <div className="row accent">
            <span>Estimated monthly savings</span>
            <strong>{dollars(result.monthlySavings)}</strong>
          </div>
          <p>
            {model.thinkingAlwaysOn
              ? `${model.name} has always-on thinking billed at $${model.outputPrice}/M output. Cap effort on extraction, routing, and formatting steps.`
              : `Verify reasoning token ratios on your own traces; thinking tokens count toward output rate limits and latency.`}
          </p>
        </div>
      </div>
    </article>
  );
}

function ContextCliffCalculator() {
  const cliffModels = GENERATIVE_MODELS.filter(
    (m) =>
      m.longContextThreshold != null &&
      m.longContextInputPrice != null &&
      m.longContextOutputPrice != null,
  );
  const [modelId, setModelId] = useState(cliffModels[0]?.id ?? "");
  const [requests, setRequests] = useState(40_000);
  const [inputTokens, setInputTokens] = useState(290_000);
  const [outputTokens, setOutputTokens] = useState(1_200);
  const [compactedTokens, setCompactedTokens] = useState(140_000);
  const [overhead, setOverhead] = useState(250);

  const model = cliffModels.find((entry) => entry.id === modelId) ?? cliffModels[0];

  const result = useMemo(() => {
    if (
      !model ||
      model.longContextThreshold == null ||
      model.longContextInputPrice == null ||
      model.longContextOutputPrice == null
    ) {
      return null;
    }
    return calculateContextCliff({
      requestsPerMonth: requests,
      inputTokens,
      outputTokens,
      compactedInputTokens: compactedTokens,
      cliffThresholdTokens: model.longContextThreshold,
      standardInputPrice: model.inputPrice,
      standardOutputPrice: model.outputPrice,
      longContextInputPrice: model.longContextInputPrice,
      longContextOutputPrice: model.longContextOutputPrice,
      compactionMonthlyOverhead: overhead,
    });
  }, [model, requests, inputTokens, outputTokens, compactedTokens, overhead]);

  if (!model || !result || model.longContextThreshold == null) return null;

  return (
    <article className="calc-card scroll-mt-24" id="context-cliff">
      <h2>Long-context cliff &amp; compaction trigger</h2>
      <p>
        Models like GPT-6.x (272K), Gemini 3.1 Pro (200K), and Claude Haiku 5.5 (100K) reprice the{" "}
        <strong>entire request</strong> once input crosses the threshold. Quantify the cliff tax vs.
        compacting history early.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <label>
            Model with context cliff
            <select
              value={modelId}
              onChange={(event) => {
                const nextId = event.target.value;
                setModelId(nextId);
                const picked = cliffModels.find((m) => m.id === nextId);
                if (picked?.longContextThreshold) {
                  setInputTokens(Math.round(picked.longContextThreshold * 1.12));
                  setCompactedTokens(Math.round(picked.longContextThreshold * 0.65));
                }
              }}
            >
              {cliffModels.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.provider} · {entry.name} (cliff{" "}
                  {Math.round((entry.longContextThreshold ?? 0) / 1000)}K)
                </option>
              ))}
            </select>
          </label>
          <NumberField
            label="Long-context requests / month"
            value={requests}
            onChange={setRequests}
          />
          <NumberField
            label="Uncompacted input tokens / req"
            value={inputTokens}
            onChange={setInputTokens}
          />
          <NumberField
            label="Output tokens / req"
            value={outputTokens}
            onChange={setOutputTokens}
          />
          <NumberField
            label="Compacted input tokens / req"
            value={compactedTokens}
            onChange={setCompactedTokens}
          />
          <NumberField
            label="Monthly compaction pipeline overhead ($)"
            value={overhead}
            onChange={setOverhead}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Cliff threshold"
            value={`${model.longContextThreshold.toLocaleString()} tokens`}
          />
          <Result
            label="Status"
            value={
              result.crossesCliff
                ? `Repriced (+${result.tokensOverCliff.toLocaleString()} tokens over cliff)`
                : "Under standard-rate threshold"
            }
          />
          <Result label="Uncompacted monthly spend" value={dollars(result.uncompactedMonthly)} />
          <Result
            label="Pure cliff surcharge / month"
            value={dollars(result.cliffSurchargeMonthly)}
          />
          <Result label="Compacted monthly + overhead" value={dollars(result.compactedMonthly)} />
          <div className="row accent">
            <span>Net monthly savings</span>
            <strong>{dollars(result.netMonthlySavings)}</strong>
          </div>
          <p>
            Standard rate: ${model.inputPrice}/${model.outputPrice} per MTok. Above{" "}
            {Math.round(model.longContextThreshold / 1000)}K: ${model.longContextInputPrice}/$
            {model.longContextOutputPrice} per MTok across the full prompt.
          </p>
        </div>
      </div>
    </article>
  );
}

function CacheTtlBreakEvenCalculator() {
  const cacheWriteModels = GENERATIVE_MODELS.filter(
    (m) => m.cacheWriteShortPrice != null && m.cachedInputPrice != null,
  );
  const [modelId, setModelId] = useState(cacheWriteModels[0]?.id ?? "");
  const [tier, setTier] = useState<"short" | "long">("short");
  const [prefixTokens, setPrefixTokens] = useState(12_000);
  const [rpm, setRpm] = useState(0.5);
  const [hoursPerDay, setHoursPerDay] = useState(12);

  const model = cacheWriteModels.find((entry) => entry.id === modelId) ?? cacheWriteModels[0];

  const ttlConfig = useMemo(() => {
    if (!model) return null;
    const useLong = tier === "long" && model.cacheWriteLongPrice != null;
    const writePrice = useLong
      ? model.cacheWriteLongPrice!
      : (model.cacheWriteShortPrice ?? model.inputPrice);
    const label = useLong
      ? (model.cacheWriteLongLabel ?? "Long TTL")
      : (model.cacheWriteShortLabel ?? "Short TTL");
    let ttlMinutes = 5;
    if (label.includes("12-hr")) ttlMinutes = 720;
    else if (label.includes("1-hr")) ttlMinutes = 60;
    else if (label.includes("30-min")) ttlMinutes = 30;
    return {
      writePrice,
      label,
      ttlMinutes,
      hasLong: model.cacheWriteLongPrice != null,
    };
  }, [model, tier]);

  const result = useMemo(() => {
    if (!model || !ttlConfig || model.cachedInputPrice == null) return null;
    return calculateCacheTtlBreakEven({
      prefixTokens,
      requestsPerMinute: rpm,
      ttlMinutes: ttlConfig.ttlMinutes,
      inputPrice: model.inputPrice,
      cacheWritePrice: ttlConfig.writePrice,
      cacheReadPrice: model.cachedInputPrice,
      hoursPerDay,
    });
  }, [model, ttlConfig, prefixTokens, rpm, hoursPerDay]);

  if (!model || !ttlConfig || !result || model.cachedInputPrice == null) return null;

  return (
    <article className="calc-card scroll-mt-24" id="cache-ttl-breakeven">
      <h2>Cache-write TTL break-even (traffic QPS)</h2>
      <p>
        Explicit cache writes cost 1.25×–2.5× base input. On bursty or low-traffic endpoints,
        caching can <strong>lose money</strong> if the prefix expires before reuse. Estimate
        Poisson-arrival hit rate by TTL tier.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <label>
            Model with billed cache writes
            <select
              value={modelId}
              onChange={(event) => {
                setModelId(event.target.value);
                setTier("short");
              }}
            >
              {cacheWriteModels.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.provider} · {entry.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Cache retention TTL tier
            <select
              value={tier}
              onChange={(event) => setTier(event.target.value === "long" ? "long" : "short")}
            >
              <option value="short">
                {model.cacheWriteShortLabel ?? "Short TTL"} (${model.cacheWriteShortPrice}/M write)
              </option>
              {ttlConfig.hasLong && (
                <option value="long">
                  {model.cacheWriteLongLabel ?? "Long TTL"} (${model.cacheWriteLongPrice}/M write)
                </option>
              )}
            </select>
          </label>
          <NumberField
            label="Cacheable prefix tokens"
            value={prefixTokens}
            onChange={setPrefixTokens}
          />
          <NumberField label="Arrival rate (requests / minute)" value={rpm} onChange={setRpm} />
          <NumberField
            label="Active traffic hours / day"
            value={hoursPerDay}
            onChange={(v) => setHoursPerDay(Math.min(24, v))}
            max={24}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Expected cache hit rate"
            value={`${(result.expectedHitRate * 100).toFixed(1)}%`}
          />
          <Result
            label="Break-even arrival rate"
            value={
              result.breakEvenRpm === null
                ? "Not profitable"
                : `${result.breakEvenRpm.toFixed(3)} req/min`
            }
          />
          <Result label="Uncached prefix spend / mo" value={dollars(result.uncachedMonthly)} />
          <Result label="With cache writes + reads / mo" value={dollars(result.cachedMonthly)} />
          <div className="row accent">
            <span>
              {result.isWorthwhile ? "Estimated monthly savings" : "Estimated monthly loss"}
            </span>
            <strong>
              {result.monthlyNetDifference >= 0
                ? dollars(result.monthlyNetDifference)
                : `-${dollars(Math.abs(result.monthlyNetDifference))}`}
            </strong>
          </div>
          <p>
            {result.isWorthwhile
              ? `Profitable at ${rpm} req/min over a ${ttlConfig.ttlMinutes}-minute window ($${ttlConfig.writePrice}/M write, $${model.cachedInputPrice}/M read).`
              : `Below break-even traffic: cache-write surcharges exceed read discounts. Keep caching off or batch requests into warmer bursts.`}
          </p>
        </div>
      </div>
    </article>
  );
}

import { useMemo, useState } from "react";
import { NumberField, Result, dollars } from "@/components/advanced-calculators";
import { GENERATIVE_MODELS, ModelSelect } from "@/components/optimization-calculators";
import {
  calculateFineTuneVsCache,
  calculateMcpFanOut,
  calculateSaasMarginStress,
} from "@/lib/platform-economics";

export function PlatformCalculators() {
  return (
    <>
      <SaasMarginStressCalculator />
      <McpFanOutCalculator />
      <FineTuneVsCacheCalculator />
    </>
  );
}

function SaasMarginStressCalculator() {
  const [paidSeats, setPaidSeats] = useState(2_500);
  const [seatPrice, setSeatPrice] = useState(49);
  const [nonAiMargin, setNonAiMargin] = useState(86);
  const [avgTokens, setAvgTokens] = useState(2_400_000);
  const [topPct, setTopPct] = useState(5);
  const [powerShare, setPowerShare] = useState(48);
  const [blendedCost, setBlendedCost] = useState(3.8);
  const [fairUseCap, setFairUseCap] = useState(8_000_000);
  const [overagePrice, setOveragePrice] = useState(7.5);

  const result = useMemo(
    () =>
      calculateSaasMarginStress({
        paidSeats,
        seatPriceUsd: seatPrice,
        nonAiGrossMarginPct: nonAiMargin,
        avgMonthlyTokensPerSeat: avgTokens,
        topPowerUserPct: topPct,
        powerUserSpendSharePct: powerShare,
        blendedCostPerMtok: blendedCost,
        fairUseCapTokensPerSeat: fairUseCap,
        overagePackPricePerMtok: overagePrice,
      }),
    [
      paidSeats,
      seatPrice,
      nonAiMargin,
      avgTokens,
      topPct,
      powerShare,
      blendedCost,
      fairUseCap,
      overagePrice,
    ],
  );

  return (
    <article className="calc-card scroll-mt-24" id="saas-margin-stress">
      <h2>SaaS AI margin &amp; power-user stress tester</h2>
      <p>
        Flat-rate seat pricing looks healthy on averages until the top 5% of power users consume
        nearly half of all tokens. Stress-test cohort gross margin erosion and model fair-use caps
        with credit-pack overages.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <NumberField label="Paid seats" value={paidSeats} onChange={setPaidSeats} />
          <NumberField label="Monthly seat price ($)" value={seatPrice} onChange={setSeatPrice} />
          <NumberField
            label="Non-AI SaaS gross margin (%)"
            value={nonAiMargin}
            onChange={(v) => setNonAiMargin(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Average monthly tokens / seat"
            value={avgTokens}
            onChange={setAvgTokens}
          />
          <NumberField
            label="Top power-user cohort (% of seats)"
            value={topPct}
            onChange={(v) => setTopPct(Math.min(50, Math.max(1, v)))}
            max={50}
          />
          <NumberField
            label="Power-user share of total tokens (%)"
            value={powerShare}
            onChange={(v) => setPowerShare(Math.min(99, Math.max(1, v)))}
            max={99}
          />
          <NumberField
            label="Blended model cost ($ / 1M tokens)"
            value={blendedCost}
            onChange={setBlendedCost}
          />
          <NumberField
            label="Fair-use included cap (tokens / seat)"
            value={fairUseCap}
            onChange={setFairUseCap}
          />
          <NumberField
            label="Overage credit-pack price ($ / 1M tokens)"
            value={overagePrice}
            onChange={setOveragePrice}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result label="Monthly subscription revenue" value={dollars(result.monthlyRevenue)} />
          <Result
            label="Blended AI COGS / seat"
            value={`${dollars(result.blendedAiCogsPerSeat)} (${dollars(result.monthlyAiCogs)}/mo total)`}
          />
          <Result
            label="Overall gross margin (uncapped)"
            value={`${result.overallGrossMarginPct.toFixed(1)}%`}
          />
          <Result
            label={`Top ${topPct}% cohort (${result.powerUserSeatCount.toLocaleString()} seats) AI COGS / seat`}
            value={`${dollars(result.powerUserAiCogsPerSeat)} (${(result.powerUserTokensPerSeat / 1_000_000).toFixed(1)}M tok)`}
          />
          <Result
            label={`Top ${topPct}% cohort gross margin`}
            value={`${result.powerUserGrossMarginPct.toFixed(1)}% (${
              result.powerUserMonthlyContribution >= 0
                ? `+${dollars(result.powerUserMonthlyContribution)}`
                : `-${dollars(Math.abs(result.powerUserMonthlyContribution))}`
            }/mo)`}
          />
          <Result
            label="Remaining 95% cohort gross margin"
            value={`${result.medianUserGrossMarginPct.toFixed(1)}%`}
          />
          <div className="row accent">
            <span>Gross margin after fair-use overage pack</span>
            <strong>{result.restoredOverallGrossMarginPct.toFixed(1)}%</strong>
          </div>
          <p>
            {result.isPowerUserNegativeMargin
              ? `Margin cliff detected: each top-${topPct}% user costs ${dollars(result.powerUserAiCogsPerSeat)}/mo in tokens on a ${dollars(seatPrice)} seat. Capping included usage at ${(fairUseCap / 1_000_000).toFixed(1)}M tokens recovers ${dollars(result.restoredMonthlyOverageRevenue)}/mo.`
              : `Power-user cohort stays contribution-positive (${result.powerUserGrossMarginPct.toFixed(1)}% margin). Fair-use overages add ${dollars(result.restoredMonthlyOverageRevenue)}/mo in upside.`}
          </p>
        </div>
      </div>
    </article>
  );
}

function McpFanOutCalculator() {
  const [modelId, setModelId] = useState(GENERATIVE_MODELS[0]?.id ?? "");
  const [monthlyRuns, setMonthlyRuns] = useState(60_000);
  const [toolCount, setToolCount] = useState(42);
  const [tokensPerTool, setTokensPerTool] = useState(320);
  const [turnsPerRun, setTurnsPerRun] = useState(8);
  const [subAgentFanOut, setSubAgentFanOut] = useState(3);
  const [cacheHitRate, setCacheHitRate] = useState(70);
  const [lazyToolCount, setLazyToolCount] = useState(6);
  const [schemaPruningPct, setSchemaPruningPct] = useState(35);

  const model = GENERATIVE_MODELS.find((entry) => entry.id === modelId) ?? GENERATIVE_MODELS[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateMcpFanOut({
      monthlyRuns,
      toolCount,
      avgTokensPerToolSchema: tokensPerTool,
      turnsPerRun,
      subAgentFanOut,
      inputPricePerMtok: model.inputPrice,
      cachedInputPricePerMtok: model.cachedInputPrice ?? model.inputPrice,
      cacheHitRatePct: cacheHitRate,
      lazyToolCount,
      schemaPruningPct,
    });
  }, [
    model,
    monthlyRuns,
    toolCount,
    tokensPerTool,
    turnsPerRun,
    subAgentFanOut,
    cacheHitRate,
    lazyToolCount,
    schemaPruningPct,
  ]);

  if (!model || !result) return null;

  return (
    <article className="calc-card scroll-mt-24" id="mcp-fanout">
      <h2>MCP schema tax &amp; multi-agent fan-out simulator</h2>
      <p>
        Every connected MCP server injects JSON tool definitions on every turn — multiplied by every
        sub-agent spawned in a workflow. Quantify the hidden schema tax vs. lazy tool discovery and
        description pruning.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <ModelSelect value={modelId} onChange={setModelId} />
          <NumberField
            label="Agent workflow runs / month"
            value={monthlyRuns}
            onChange={setMonthlyRuns}
          />
          <NumberField
            label="Connected MCP tools / run"
            value={toolCount}
            onChange={setToolCount}
          />
          <NumberField
            label="Avg schema tokens / tool"
            value={tokensPerTool}
            onChange={setTokensPerTool}
          />
          <NumberField
            label="Turns per sub-agent run"
            value={turnsPerRun}
            onChange={setTurnsPerRun}
          />
          <NumberField
            label="Sub-agent fan-out (agents / workflow)"
            value={subAgentFanOut}
            onChange={setSubAgentFanOut}
          />
          <NumberField
            label="Prefix cache hit rate (%)"
            value={cacheHitRate}
            onChange={(v) => setCacheHitRate(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Tools loaded via lazy discovery"
            value={lazyToolCount}
            onChange={(v) => setLazyToolCount(Math.min(toolCount, v))}
            max={toolCount}
          />
          <NumberField
            label="Schema prose pruning (%)"
            value={schemaPruningPct}
            onChange={(v) => setSchemaPruningPct(Math.min(90, v))}
            max={90}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Schema tokens resent per LLM call"
            value={`${Math.round(result.baselineSchemaTokensPerCall).toLocaleString()} → ${Math.round(result.optimizedSchemaTokensPerCall).toLocaleString()} tok (-${result.schemaReductionPct.toFixed(0)}%)`}
          />
          <Result
            label="Total LLM calls / month (runs × turns × agents)"
            value={result.totalCallsPerMonth.toLocaleString()}
          />
          <Result
            label="Uncached schema tax / month"
            value={dollars(result.baselineMonthlyUncachedUsd)}
          />
          <Result
            label="Cached schema tax (all tools attached)"
            value={dollars(result.baselineMonthlyWithCacheUsd)}
          />
          <Result
            label="After lazy discovery + pruning + cache"
            value={dollars(result.optimizedMonthlyWithCacheUsd)}
          />
          <div className="row accent">
            <span>Monthly schema savings (vs. uncached)</span>
            <strong>{dollars(result.monthlySavingsVsUncached)}</strong>
          </div>
          <p>
            Even with {cacheHitRate}% cache hits, lazy tool loading saves{" "}
            <strong>{dollars(result.monthlySavingsVsCached)}/mo</strong> on {model.name} and keeps
            tool selection accuracy high by shrinking context distraction.
          </p>
        </div>
      </div>
    </article>
  );
}

function FineTuneVsCacheCalculator() {
  const [modelId, setModelId] = useState(GENERATIVE_MODELS[0]?.id ?? "");
  const [monthlyRequests, setMonthlyRequests] = useState(1_500_000);
  const [inputTokens, setInputTokens] = useState(3_200);
  const [outputTokens, setOutputTokens] = useState(450);
  const [cacheHitRate, setCacheHitRate] = useState(75);
  const [initialTrainingUsd, setInitialTrainingUsd] = useState(18_000);
  const [monthlyRetrainUsd, setMonthlyRetrainUsd] = useState(3_500);
  const [monthlyGpuUsd, setMonthlyGpuUsd] = useState(6_800);
  const [months, setMonths] = useState(12);

  const model = GENERATIVE_MODELS.find((entry) => entry.id === modelId) ?? GENERATIVE_MODELS[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateFineTuneVsCache({
      monthlyRequests,
      inputTokens,
      outputTokens,
      apiInputPricePerMtok: model.inputPrice,
      apiCachedInputPricePerMtok: model.cachedInputPrice ?? model.inputPrice,
      apiOutputPricePerMtok: model.outputPrice,
      apiCacheHitRatePct: cacheHitRate,
      initialTrainingAndEvalUsd: initialTrainingUsd,
      monthlyRetrainingAndEvalUsd: monthlyRetrainUsd,
      monthlyDedicatedGpuUsd: monthlyGpuUsd,
      promptReductionFromFineTunePct: 0,
      months,
    });
  }, [
    model,
    monthlyRequests,
    inputTokens,
    outputTokens,
    cacheHitRate,
    initialTrainingUsd,
    monthlyRetrainUsd,
    monthlyGpuUsd,
    months,
  ]);

  if (!model || !result) return null;

  return (
    <article className="calc-card scroll-mt-24" id="finetune-vs-cache">
      <h2>Fine-tuning vs. prompt-caching 12-month break-even</h2>
      <p>
        Most teams fine-tune too early and underestimate dataset curation, eval harnesses, drift
        retraining, and dedicated GPU idling. Compare 12-month TCO against a prompt-cached hosted
        API route.
      </p>
      <div className="calc-grid">
        <form onSubmit={(event) => event.preventDefault()}>
          <ModelSelect value={modelId} onChange={setModelId} />
          <NumberField
            label="Requests / month"
            value={monthlyRequests}
            onChange={setMonthlyRequests}
          />
          <NumberField
            label="Input tokens / request"
            value={inputTokens}
            onChange={setInputTokens}
          />
          <NumberField
            label="Output tokens / request"
            value={outputTokens}
            onChange={setOutputTokens}
          />
          <NumberField
            label="Hosted API cache hit rate (%)"
            value={cacheHitRate}
            onChange={(v) => setCacheHitRate(Math.min(100, v))}
            max={100}
          />
          <NumberField
            label="Initial dataset, SFT & eval build ($)"
            value={initialTrainingUsd}
            onChange={setInitialTrainingUsd}
          />
          <NumberField
            label="Monthly drift retraining & eval ops ($)"
            value={monthlyRetrainUsd}
            onChange={setMonthlyRetrainUsd}
          />
          <NumberField
            label="Monthly dedicated GPU hosting ($)"
            value={monthlyGpuUsd}
            onChange={setMonthlyGpuUsd}
          />
          <NumberField
            label="Evaluation horizon (months)"
            value={months}
            onChange={(v) => setMonths(Math.min(36, Math.max(1, v)))}
            max={36}
          />
        </form>
        <div className="calc-results tabular-nums" aria-live="polite">
          <Result
            label="Prompt-cached API run rate / mo"
            value={dollars(result.monthlyCachedApiUsd)}
          />
          <Result
            label="Fine-tuned GPU + ops run rate / mo"
            value={dollars(result.monthlyFineTunedRunRateUsd)}
          />
          <Result
            label={`${months}-month cached API total`}
            value={dollars(result.horizonCachedApiTotalUsd)}
          />
          <Result
            label={`${months}-month fine-tuned TCO (incl. setup)`}
            value={dollars(result.horizonFineTunedTotalUsd)}
          />
          <Result
            label="Payback month"
            value={
              result.breakEvenMonth !== null
                ? `Month ${result.breakEvenMonth}`
                : `No payback within ${months} months`
            }
          />
          <div className="row accent">
            <span>
              {result.netHorizonDeltaUsd >= 0
                ? `${months}-month net fine-tuning savings`
                : `${months}-month advantage for cached API`}
            </span>
            <strong>{dollars(Math.abs(result.netHorizonDeltaUsd))}</strong>
          </div>
          <p>
            {result.recommendation === "fine-tune-wins"
              ? `Fine-tuning wins comfortably: volume is high enough to amortize ${dollars(initialTrainingUsd)} setup by Month ${result.breakEvenMonth} and save ${dollars(result.monthlyRunRateSavingsUsd)}/mo thereafter.`
              : result.recommendation === "marginal"
                ? `Marginal win: payback takes ${result.breakEvenMonth} months. Verify whether frontier model price drops over the next two quarters will erase the spread.`
                : `Stay on prompt-cached ${model.name}: dedicated GPU + drift ops exceed cached API spend or fail to amortize training within ${months} months.`}
          </p>
        </div>
      </div>
    </article>
  );
}

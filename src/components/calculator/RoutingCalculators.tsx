import { useMemo, useState } from "react";
import { fmt, getHostedModel, ModelField, NumField, usd } from "./calculator-fields";
import { calcRAGCost, calcRoutingSavings } from "@/tokenops/data";

export function RAGCalculator() {
  const [modelId, setModelId] = useState("anthropic/claude-sonnet-5");
  const [docs, setDocs] = useState(5);
  const [chunk, setChunk] = useState(350);
  const [qpd, setQpd] = useState(12000);
  const [sys, setSys] = useState(1200);
  const [out, setOut] = useState(400);
  const selectedModel = getHostedModel(modelId);
  const pIn = selectedModel?.inputPrice ?? 0;
  const pOut = selectedModel?.outputPrice ?? 0;
  const [hit, setHit] = useState(0.5);
  const [disc, setDisc] = useState(0.9);
  const r = useMemo(
    () =>
      calcRAGCost({
        docsPerQuery: docs,
        avgChunkTokens: chunk,
        queriesPerDay: qpd,
        systemPromptTokens: sys,
        avgOutputTokens: out,
        modelInputPrice: pIn,
        modelOutputPrice: pOut,
        cacheHitRate: hit,
        cachePriceDiscount: disc,
      }),
    [docs, chunk, qpd, sys, out, pIn, pOut, hit, disc],
  );
  return (
    <div className="calc-card">
      <h2>RAG Pipeline Cost Estimator</h2>
      <p>
        Model the true cost of retrieval-augmented generation including chunk context, system
        prompts, and cache hit rates.
      </p>
      <div className="calc-grid">
        <form onSubmit={(e) => e.preventDefault()}>
          <ModelField label="Hosted model" value={modelId} set={setModelId} />
          <NumField label="Chunks retrieved per query" value={docs} set={setDocs} />
          <NumField label="Avg tokens per chunk" value={chunk} set={setChunk} />
          <NumField label="Queries per day" value={qpd} set={setQpd} />
          <NumField label="System prompt tokens" value={sys} set={setSys} />
          <NumField label="Avg output tokens" value={out} set={setOut} />
          <NumField label="Cache hit rate (0–1)" value={hit} set={setHit} step={0.05} />
          <NumField label="Cache discount (0–1)" value={disc} set={setDisc} step={0.05} />
        </form>
        <div className="calc-results">
          <div className="row">
            <span>Input tokens / query</span>
            <strong>{fmt(r.inputTokensPerQuery)}</strong>
          </div>
          <div className="row">
            <span>Cost per query</span>
            <strong>{usd(r.costPerQuery, 4)}</strong>
          </div>
          <div className="row">
            <span>Daily cost</span>
            <strong>{usd(r.dailyCost)}</strong>
          </div>
          <div className="row">
            <span>Monthly (no cache)</span>
            <strong>{usd(r.monthlyCost)}</strong>
          </div>
          <div className="row accent">
            <span>Monthly (with cache)</span>
            <strong>{usd(r.monthlyCostWithCache)}</strong>
          </div>
          <div className="row">
            <span>Cache savings</span>
            <strong>{usd(r.cacheSavings)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RoutingCalculator() {
  const [premiumModelId, setPremiumModelId] = useState("openai/gpt-6-astra");
  const [economyModelId, setEconomyModelId] = useState("openai/gpt-5-6-luna");
  const [calls, setCalls] = useState(3_000_000);
  const [premF, setPremF] = useState(0.3);
  const [cheapF, setCheapF] = useState(0.7);
  const [inT, setInT] = useState(1500);
  const [outT, setOutT] = useState(400);
  const premiumModel = getHostedModel(premiumModelId);
  const economyModel = getHostedModel(economyModelId);
  const pI = premiumModel?.inputPrice ?? 0;
  const pO = premiumModel?.outputPrice ?? 0;
  const cI = economyModel?.inputPrice ?? 0;
  const cO = economyModel?.outputPrice ?? 0;
  const r = useMemo(
    () =>
      calcRoutingSavings({
        totalCallsPerMonth: calls,
        premiumFraction: premF,
        cheapFraction: cheapF,
        avgInputTokens: inT,
        avgOutputTokens: outT,
        premiumInputPrice: pI,
        premiumOutputPrice: pO,
        cheapInputPrice: cI,
        cheapOutputPrice: cO,
      }),
    [calls, premF, cheapF, inT, outT, pI, pO, cI, cO],
  );
  const status = r.savingsPercent > 50 ? "ok" : r.savingsPercent > 20 ? "warn" : "bad";
  return (
    <div className="calc-card">
      <h2>Model Routing Savings</h2>
      <p>
        Calculate monthly and annual savings from routing a fraction of traffic to cheaper models.
      </p>
      <div className="calc-grid">
        <form onSubmit={(e) => e.preventDefault()}>
          <ModelField label="Premium route" value={premiumModelId} set={setPremiumModelId} />
          <ModelField label="Economy route" value={economyModelId} set={setEconomyModelId} />
          <NumField label="Total calls / month" value={calls} set={setCalls} />
          <NumField label="Premium share (0–1)" value={premF} set={setPremF} step={0.05} />
          <NumField label="Cheap share (0–1)" value={cheapF} set={setCheapF} step={0.05} />
          <NumField label="Avg input tokens" value={inT} set={setInT} />
          <NumField label="Avg output tokens" value={outT} set={setOutT} />
        </form>
        <div className="calc-results">
          <div className="row">
            <span>Baseline / month</span>
            <strong>{usd(r.baselineMonthlyCost)}</strong>
          </div>
          <div className="row">
            <span>Optimised / month</span>
            <strong>{usd(r.optimisedMonthlyCost)}</strong>
          </div>
          <div className="row accent">
            <span>Monthly savings</span>
            <strong>{usd(r.monthlySavings)}</strong>
          </div>
          <div className="row">
            <span>Annual savings</span>
            <strong>{usd(r.annualSavings)}</strong>
          </div>
          <div className="row">
            <span>Savings rate</span>
            <strong>{r.savingsPercent.toFixed(1)}%</strong>
          </div>
          <span className={`calc-status ${status}`}>
            {status === "ok" ? "Excellent" : status === "warn" ? "Good" : "Marginal"}
          </span>
        </div>
      </div>
    </div>
  );
}

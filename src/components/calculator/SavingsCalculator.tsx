import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Download, Link2, RefreshCw } from "lucide-react";
import { Route } from "@/routes/calculator";
import { AdvancedCalculators } from "@/components/advanced-calculators";
import { LastReviewed } from "@/components/LastReviewed";
import { OptimizationCalculators } from "@/components/optimization-calculators";
import { ScenarioComparison } from "@/components/scenario-comparison";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { spendToBand } from "@/lib/workspace-context";
import { providerPresets, exportScenarioCSV, pricingReviewedDate } from "@/tokenops/data";
import { scenarioFromSearch, scenarioShareUrl, scenarioToSearch } from "@/lib/calculator-scenario";
import { calculateBlendedSavings } from "@/lib/billing-mechanics";
import { RAGCalculator, RoutingCalculator } from "./RoutingCalculators";
import { BudgetCalculator, CachingCalculator } from "./BudgetCalculators";
import { SelfHostedCalculator, TCOCalculator } from "./InfrastructureCalculators";
import { BillingTrapsCalculators } from "./BillingTrapsCalculators";
import { PlatformCalculators } from "./PlatformCalculators";
import { MultimodalCalculators } from "./MultimodalCalculators";
import {
  BatchArbitrageCalculator,
  MultiAgentLoopSimulator,
  ReasoningEffortTuner,
} from "./AgentBatchReasoningLabs";
import { SemanticCacheSimulator, StructuredOutputCalculator } from "./CacheAndSchemaCalculators";
import { GpuBreakEvenCalculator } from "./GpuBreakEvenCalculator";

type CalcCategory = "all" | "billing" | "platform" | "multimodal" | "agents" | "routing" | "infra";

const CALC_TABS: readonly { id: CalcCategory; label: string }[] = [
  { id: "all", label: "All calculators (27)" },
  { id: "billing", label: "2026 Billing Mechanics" },
  { id: "platform", label: "Platform & SaaS Margin" },
  { id: "multimodal", label: "Voice & Vision" },
  { id: "agents", label: "Agents & Quality" },
  { id: "routing", label: "Routing, RAG & Batch" },
  { id: "infra", label: "Infra, Budget & TCO" },
];

export function SavingsCalculator() {
  // A shared link seeds the inputs (server render included); defaults otherwise.
  const search = Route.useSearch();
  const { profile, updateProfile, formatMoney, formatRate } = useWorkspace();
  const [initial] = useState(() => scenarioFromSearch(search, Object.keys(providerPresets)));
  const navigate = useNavigate({ from: Route.fullPath });
  const [provider, setProvider] = useState(initial.provider);
  const [requestsPerMonth, setRequestsPerMonth] = useState(initial.requestsPerMonth);
  const [inputTokens, setInputTokens] = useState(initial.inputTokens);
  const [outputTokens, setOutputTokens] = useState(initial.outputTokens);
  const [cacheHitRate, setCacheHitRate] = useState(initial.cacheHitRate);
  const [batchShare, setBatchShare] = useState(initial.batchShare);
  const [cheapModelShare, setCheapModelShare] = useState(initial.cheapModelShare);
  const [implementationCost, setImplementationCost] = useState(initial.implementationCost);
  const [activeCategory, setActiveCategory] = useState<CalcCategory>("all");
  const [workspaceSynced, setWorkspaceSynced] = useState(false);
  const [shareState, setShareState] = useState<{
    status: "idle" | "copied" | "manual";
    url: string;
  }>({ status: "idle", url: "" });
  const pricing = providerPresets[provider];

  const summary = useMemo(
    () =>
      calculateBlendedSavings({
        requestsPerMonth,
        inputTokens,
        outputTokens,
        cacheHitRatePercent: cacheHitRate,
        batchSharePercent: batchShare,
        cheapModelSharePercent: cheapModelShare,
        implementationCost,
        premiumInput: pricing.premiumInput,
        premiumOutput: pricing.premiumOutput,
        premiumCachedInput: pricing.premiumCachedInput,
        premiumCacheWrite: pricing.premiumCacheWrite,
        premiumLongContextThreshold: pricing.premiumLongContextThreshold,
        premiumLongContextInput: pricing.premiumLongContextInput,
        premiumLongContextOutput: pricing.premiumLongContextOutput,
        cheapInput: pricing.cheapInput,
        cheapOutput: pricing.cheapOutput,
        cheapCachedInput: pricing.cheapCachedInput,
        cheapCacheWrite: pricing.cheapCacheWrite,
        cheapLongContextThreshold: pricing.cheapLongContextThreshold,
        cheapLongContextInput: pricing.cheapLongContextInput,
        cheapLongContextOutput: pricing.cheapLongContextOutput,
      }),
    [
      requestsPerMonth,
      inputTokens,
      outputTokens,
      cacheHitRate,
      batchShare,
      cheapModelShare,
      implementationCost,
      pricing,
    ],
  );

  const exportCSV = () => {
    exportScenarioCSV([
      ["Provider", providerPresets[provider].label],
      ["Requests/Month", requestsPerMonth],
      ["Input Tokens", inputTokens],
      ["Output Tokens", outputTokens],
      ["Cache Hit Rate", `${cacheHitRate}%`],
      ["Batch Share", `${batchShare}%`],
      ["Lower-cost Model Share", `${cheapModelShare}%`],
      ["Baseline Monthly USD", summary.baselineMonthly.toFixed(2)],
      ["Optimized Monthly USD", summary.optimizedMonthly.toFixed(2)],
      ["Monthly Savings USD", summary.savings.toFixed(2)],
      ["Savings Percent", `${summary.savingsPct.toFixed(1)}%`],
      ["Payback Months", summary.paybackMonths.toFixed(1)],
    ]);
  };

  const copyScenarioLink = async () => {
    const scenario = {
      provider,
      requestsPerMonth,
      inputTokens,
      outputTokens,
      cacheHitRate,
      batchShare,
      cheapModelShare,
      implementationCost,
    };
    const url = scenarioShareUrl(window.location.origin, scenario);
    // Keep the address bar in step with the copied link.
    void navigate({ search: scenarioToSearch(scenario), replace: true, resetScroll: false });
    try {
      await navigator.clipboard.writeText(url);
      setShareState({ status: "copied", url });
    } catch {
      setShareState({ status: "manual", url });
    }
  };

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Calculators</p>
        <h1>TokenOps Economics &amp; Savings Calculators</h1>
        <p>
          Twenty-seven calculators derived from the model catalogue verified {pricingReviewedDate} —
          covering cached-read rates, cache-write surcharges, reasoning-token taxes, long-context
          cliffs, SaaS power-user margins, MCP fan-out, Voice/Realtime audio, Vision/PDF hybrid
          routing, fine-tune break-even, and self-hosted GPU economics.
        </p>
        <LastReviewed page="/calculator" />
      </div>
      <div className="calculator-layout">
        <form className="control-surface" onSubmit={(e) => e.preventDefault()}>
          <label>
            Pricing preset
            <select value={provider} onChange={(e) => setProvider(e.target.value)}>
              {Object.entries(providerPresets).map(([key, value]) => (
                <option key={key} value={key}>
                  {value.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Requests / month
            <input
              type="number"
              value={requestsPerMonth}
              onChange={(e) => setRequestsPerMonth(Number(e.target.value))}
            />
          </label>
          <label>
            Input tokens / request
            <input
              type="number"
              value={inputTokens}
              onChange={(e) => setInputTokens(Number(e.target.value))}
            />
          </label>
          <label>
            Output tokens / request
            <input
              type="number"
              value={outputTokens}
              onChange={(e) => setOutputTokens(Number(e.target.value))}
            />
          </label>
          <label>
            Cache hit rate (%)
            <input
              type="number"
              value={cacheHitRate}
              onChange={(e) => setCacheHitRate(Number(e.target.value))}
            />
          </label>
          <label>
            Batch share (%)
            <input
              type="number"
              value={batchShare}
              onChange={(e) => setBatchShare(Number(e.target.value))}
            />
          </label>
          <label>
            Lower-cost model share (%)
            <input
              type="number"
              value={cheapModelShare}
              onChange={(e) => setCheapModelShare(Number(e.target.value))}
            />
          </label>
          <label>
            Implementation cost ($)
            <input
              type="number"
              value={implementationCost}
              onChange={(e) => setImplementationCost(Number(e.target.value))}
            />
          </label>
        </form>
        <div className="result-surface tabular-nums">
          <div className="metric-row">
            <span>Baseline monthly ({profile.currency})</span>
            <strong>{formatMoney(summary.baselineMonthly, { applyDiscount: true })}</strong>
          </div>
          <div className="metric-row">
            <span>Optimized monthly ({profile.currency})</span>
            <strong>{formatMoney(summary.optimizedMonthly, { applyDiscount: true })}</strong>
          </div>
          <div className="metric-row accent">
            <span>Monthly savings</span>
            <strong>{formatMoney(summary.savings, { applyDiscount: true })}</strong>
          </div>
          <div className="metric-row">
            <span>Savings rate</span>
            <strong>{summary.savingsPct.toFixed(1)}%</strong>
          </div>
          <div className="metric-row">
            <span>Payback</span>
            <strong>{summary.paybackMonths.toFixed(1)} months</strong>
          </div>
          <div className="executive-note">
            Uses verified cached-read ({formatRate(pricing.premiumCachedInput)}/M) and cache-write (
            {formatRate(pricing.premiumCacheWrite)}/M) rates on misses
            {profile.enterpriseDiscountPct > 0
              ? ` with your -${profile.enterpriseDiscountPct}% enterprise discount applied`
              : " — not zero-cost cache assumptions"}
            .
            {(summary.premiumCliffTriggered || summary.cheapCliffTriggered) && (
              <span className="mt-1 block font-semibold text-risk">
                Long-context cliff active: input exceeds threshold and reprices the entire request (
                {formatRate(summary.effectivePremiumInput)}/
                {formatRate(summary.effectivePremiumOutput)} per MTok).
              </span>
            )}
          </div>
          <div className="result-actions">
            <button className="primary-action button-action" type="button" onClick={exportCSV}>
              <Download size={17} /> Download CSV
            </button>
            <button
              className="secondary-action"
              type="button"
              onClick={() => void copyScenarioLink()}
            >
              <Link2 size={17} aria-hidden="true" /> Copy scenario link
            </button>
            <button
              className="secondary-action"
              type="button"
              onClick={() => {
                const netMonthly = Math.round(
                  summary.optimizedMonthly * (1 - profile.enterpriseDiscountPct / 100),
                );
                updateProfile({
                  monthlyAiSpendUsd: netMonthly,
                  monthlyAiBudgetUsd: Math.max(1000, Math.round(netMonthly * 1.1)),
                  cacheHitRatePct: Math.min(100, Math.max(0, cacheHitRate)),
                  spendBand: spendToBand(netMonthly),
                });
                setWorkspaceSynced(true);
                setTimeout(() => setWorkspaceSynced(false), 1800);
              }}
            >
              {workspaceSynced ? (
                <Check size={17} aria-hidden="true" />
              ) : (
                <RefreshCw size={17} aria-hidden="true" />
              )}
              {workspaceSynced ? "Synced to Workspace" : "Sync to Workspace"}
            </button>
          </div>
          <div role="status" className="result-share-status">
            {shareState.status === "copied" && (
              <p>Link copied. Anyone who opens it sees this scenario.</p>
            )}
            {shareState.status === "manual" && (
              <label>
                Copy this link to share the scenario
                <input
                  type="url"
                  readOnly
                  value={shareState.url}
                  onFocus={(event) => event.currentTarget.select()}
                />
              </label>
            )}
          </div>
        </div>
      </div>

      <div className="filter-tabs" role="tablist" aria-label="Filter calculators by focus">
        {CALC_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeCategory === tab.id}
            className={`filter-tab whitespace-nowrap ${activeCategory === tab.id ? "active" : ""}`}
            onClick={() => setActiveCategory(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="calc-stack">
        <ScenarioComparison />
        {(activeCategory === "all" || activeCategory === "billing") && <BillingTrapsCalculators />}
        {(activeCategory === "all" || activeCategory === "platform") && <PlatformCalculators />}
        {(activeCategory === "all" || activeCategory === "multimodal") && <MultimodalCalculators />}
        {(activeCategory === "all" || activeCategory === "agents") && <MultiAgentLoopSimulator />}
        {(activeCategory === "all" || activeCategory === "agents") && <ReasoningEffortTuner />}
        {(activeCategory === "all" || activeCategory === "agents") && (
          <StructuredOutputCalculator />
        )}
        {(activeCategory === "all" || activeCategory === "agents") && <OptimizationCalculators />}
        {(activeCategory === "all" || activeCategory === "agents") && <AdvancedCalculators />}
        {(activeCategory === "all" || activeCategory === "routing") && (
          <>
            <SemanticCacheSimulator />
            <BatchArbitrageCalculator />
            <RAGCalculator />
            <RoutingCalculator />
          </>
        )}
        {(activeCategory === "all" || activeCategory === "infra") && (
          <>
            <GpuBreakEvenCalculator />
            <BudgetCalculator />
            <CachingCalculator />
            <SelfHostedCalculator />
            <TCOCalculator />
          </>
        )}
      </div>
    </section>
  );
}

import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Download, Link2 } from "lucide-react";
import { Route } from "@/routes/calculator";
import { AdvancedCalculators } from "@/components/advanced-calculators";
import { LastReviewed } from "@/components/LastReviewed";
import { OptimizationCalculators } from "@/components/optimization-calculators";
import { ScenarioComparison } from "@/components/scenario-comparison";
import { providerPresets, exportScenarioCSV, pricingReviewedDate } from "@/tokenops/data";
import { scenarioFromSearch, scenarioShareUrl, scenarioToSearch } from "@/lib/calculator-scenario";
import { RAGCalculator, RoutingCalculator } from "./RoutingCalculators";
import { BudgetCalculator, CachingCalculator } from "./BudgetCalculators";
import { SelfHostedCalculator, TCOCalculator } from "./InfrastructureCalculators";

export function SavingsCalculator() {
  // A shared link seeds the inputs (server render included); defaults otherwise.
  const search = Route.useSearch();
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
  const [shareState, setShareState] = useState<{
    status: "idle" | "copied" | "manual";
    url: string;
  }>({ status: "idle", url: "" });
  const pricing = providerPresets[provider];

  const summary = useMemo(() => {
    const basePerRequest =
      (inputTokens * pricing.premiumInput + outputTokens * pricing.premiumOutput) / 1_000_000;
    const baselineMonthly = basePerRequest * requestsPerMonth;
    const effectiveInput = inputTokens * (1 - cacheHitRate / 100);
    const cheapShare = cheapModelShare / 100;
    const premiumShare = 1 - cheapShare;
    const premiumCost =
      (effectiveInput * pricing.premiumInput + outputTokens * pricing.premiumOutput) / 1_000_000;
    const cheapCost =
      (effectiveInput * pricing.cheapInput + outputTokens * pricing.cheapOutput) / 1_000_000;
    const batchDiscount = 1 - (batchShare / 100) * 0.5;
    const optimizedMonthly =
      (premiumShare * premiumCost + cheapShare * cheapCost) * requestsPerMonth * batchDiscount;
    const savings = baselineMonthly - optimizedMonthly;
    return {
      baselineMonthly,
      optimizedMonthly,
      savings,
      savingsPct: baselineMonthly ? (savings / baselineMonthly) * 100 : 0,
      paybackMonths: savings > 0 ? implementationCost / savings : 0,
    };
  }, [
    requestsPerMonth,
    inputTokens,
    outputTokens,
    cacheHitRate,
    batchShare,
    cheapModelShare,
    implementationCost,
    pricing,
  ]);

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
        <h1>TokenOps Savings Calculator</h1>
        <p>
          Thirteen calculators using the model catalogue updated {pricingReviewedDate}: blended
          savings, decision routing, maintained knowledge, agent loops, quality-adjusted retries,
          tool-result trimming, batch processing, RAG, routing, budget, caching, self-hosted
          economics, and total cost of ownership.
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
        <div className="result-surface">
          <div className="metric-row">
            <span>Baseline monthly</span>
            <strong>
              ${summary.baselineMonthly.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </strong>
          </div>
          <div className="metric-row">
            <span>Optimized monthly</span>
            <strong>
              ${summary.optimizedMonthly.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </strong>
          </div>
          <div className="metric-row accent">
            <span>Monthly savings</span>
            <strong>
              ${summary.savings.toLocaleString(undefined, { maximumFractionDigits: 0 })}
            </strong>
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
            At {requestsPerMonth.toLocaleString()} monthly requests, this scenario lowers run-rate
            by {summary.savingsPct.toFixed(1)}% while preserving a clear optimization audit trail.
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

      <div className="calc-stack">
        <ScenarioComparison />
        <OptimizationCalculators />
        <AdvancedCalculators />
        <RAGCalculator />
        <RoutingCalculator />
        <BudgetCalculator />
        <CachingCalculator />
        <SelfHostedCalculator />
        <TCOCalculator />
      </div>
    </section>
  );
}

const fmt = (n: number, d = 0) =>
  Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d }) : "—";
const usd = (n: number, d = 0) => "$" + fmt(n, d);

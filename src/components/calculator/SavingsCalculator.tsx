import { useEffect, type ReactNode, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Briefcase,
  Check,
  Download,
  Link2,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  Share2,
  X,
} from "lucide-react";
import { Route } from "@/routes/calculator";
import { AdvancedCalculators } from "@/components/advanced-calculators";
import { LastReviewed } from "@/components/LastReviewed";
import { OptimizationCalculators } from "@/components/optimization-calculators";
import { ScenarioComparison } from "@/components/scenario-comparison";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { spendToBand } from "@/lib/workspace-context";
import { providerPresets, exportScenarioCSV, pricingReviewedDate } from "@/tokenops/data";
import {
  scenarioFromSearch,
  scenarioShareUrl,
  scenarioToSearch,
  type CalculatorCategoryParam,
} from "@/lib/calculator-scenario";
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
import { CascadeRoutingCalculator } from "./CascadeRoutingCalculator";
import { RagRerankerTcoCalculator } from "./RagRerankerTcoCalculator";
import { PtuCapacityPlanner } from "./PtuCapacityPlanner";
import { SaasTierDesignerCalculator } from "./SaasTierDesignerCalculator";

type CalcCategory = CalculatorCategoryParam;

const CALC_TABS: readonly { id: CalcCategory; label: string }[] = [
  { id: "all", label: "All calculators (31)" },
  { id: "billing", label: "2026 Billing Mechanics" },
  { id: "platform", label: "Platform & SaaS Margin" },
  { id: "multimodal", label: "Voice & Vision" },
  { id: "agents", label: "Agents & Quality" },
  { id: "routing", label: "Routing, RAG & Batch" },
  { id: "infra", label: "Infra, PTU & TCO" },
];

interface CalcModuleSpec {
  id: string;
  category: Exclude<CalcCategory, "all">;
  title: string;
  keywords: string;
  render: () => ReactNode;
}

const CALC_MODULES: readonly CalcModuleSpec[] = [
  {
    id: "billing-traps",
    category: "billing",
    title: "2026 Billing Traps Suite (Cache Write TTL, Long-Context Cliff, Effort Cap)",
    keywords: "cache write ttl long context cliff reasoning effort billing trap",
    render: () => <BillingTrapsCalculators />,
  },
  {
    id: "saas-tier-designer",
    category: "platform",
    title: "SaaS Tier, Credit-Pack & Gross-Margin Designer",
    keywords: "saas tier seat pricing credit pack top up overage gross margin power user",
    render: () => <SaasTierDesignerCalculator />,
  },
  {
    id: "platform-saas",
    category: "platform",
    title: "Platform & SaaS Gross Margin (Power-User, MCP Fan-Out, Tenant Cap)",
    keywords: "saas margin power user mcp fan out tenant cap platform",
    render: () => <PlatformCalculators />,
  },
  {
    id: "multimodal-voice-vision",
    category: "multimodal",
    title: "Voice, Realtime Audio & Vision OCR Calculators",
    keywords: "voice audio realtime vision pdf ocr image multimodal",
    render: () => <MultimodalCalculators />,
  },
  {
    id: "multi-agent-loop",
    category: "agents",
    title: "Multi-Agent Loop & Circuit-Breaker Simulator",
    keywords: "multi agent loop circuit breaker runaway turns",
    render: () => <MultiAgentLoopSimulator />,
  },
  {
    id: "reasoning-tuner",
    category: "agents",
    title: "Reasoning-Effort vs. Accuracy Cost Curve Tuner",
    keywords: "reasoning effort accuracy minimal low medium high thinking",
    render: () => <ReasoningEffortTuner />,
  },
  {
    id: "structured-output",
    category: "agents",
    title: "Structured-Output JSON Schema Overhead & Retry Simulator",
    keywords: "structured output json schema retry overhead validation",
    render: () => <StructuredOutputCalculator />,
  },
  {
    id: "optimization-suite",
    category: "agents",
    title: "Optimization Levers Suite",
    keywords: "optimization caching batch prompt compression",
    render: () => <OptimizationCalculators />,
  },
  {
    id: "advanced-decision",
    category: "agents",
    title: "Advanced Decision Routing & Fine-Tune Break-Even",
    keywords: "decision routing jev fine tune break even advanced",
    render: () => <AdvancedCalculators />,
  },
  {
    id: "cascade-tuner",
    category: "routing",
    title: "Confidence-Threshold Cascade Routing Tuner",
    keywords: "cascade confidence threshold escalation frontier judge verifier routing",
    render: () => <CascadeRoutingCalculator />,
  },
  {
    id: "semantic-cache",
    category: "routing",
    title: "Semantic Caching vs. Exact-Match Hit-Rate Simulator",
    keywords: "semantic cache vector embedding exact match hit rate",
    render: () => <SemanticCacheSimulator />,
  },
  {
    id: "batch-arbitrage",
    category: "routing",
    title: "Batch API 50% Arbitrage & SLA Calculator",
    keywords: "batch api 50 discount sla async queue",
    render: () => <BatchArbitrageCalculator />,
  },
  {
    id: "rag-reranker-tco",
    category: "routing",
    title: "RAG Chunking, Vector Churn & Reranker TCO Simulator",
    keywords: "rag chunk overlap embedding churn vector db reranker top k tco",
    render: () => <RagRerankerTcoCalculator />,
  },
  {
    id: "rag-pipeline",
    category: "routing",
    title: "RAG Pipeline Cost Estimator",
    keywords: "rag retrieval chunks context system prompt",
    render: () => <RAGCalculator />,
  },
  {
    id: "model-routing",
    category: "routing",
    title: "Two-Tier Model Routing Estimator",
    keywords: "two tier model routing split cheap frontier",
    render: () => <RoutingCalculator />,
  },
  {
    id: "ptu-capacity",
    category: "infra",
    title: "PTU / GSU vs. PayGo Diurnal Capacity & Spillover Planner",
    keywords: "ptu gsu bedrock provisioned throughput diurnal spillover burst tpm 429 capacity",
    render: () => <PtuCapacityPlanner />,
  },
  {
    id: "gpu-tco",
    category: "infra",
    title: "Self-Hosted GPU Cluster vs. Hosted API Break-Even",
    keywords: "gpu cluster self hosted vllm h100 b200 l40s open weight tco break even",
    render: () => <GpuBreakEvenCalculator />,
  },
  {
    id: "budget-planner",
    category: "infra",
    title: "Monthly Token Budget Allocator",
    keywords: "budget monthly token allocator planning",
    render: () => <BudgetCalculator />,
  },
  {
    id: "caching-roi",
    category: "infra",
    title: "Prefix Caching ROI Estimator",
    keywords: "prefix cache roi ttl savings",
    render: () => <CachingCalculator />,
  },
  {
    id: "self-hosted",
    category: "infra",
    title: "Self-Hosted Per-Million Token Cost",
    keywords: "self hosted open weight compute throughput",
    render: () => <SelfHostedCalculator />,
  },
  {
    id: "tco-estimator",
    category: "infra",
    title: "Total Cost of Ownership (TCO) Estimator",
    keywords: "tco total cost ownership ops engineering infra",
    render: () => <TCOCalculator />,
  },
];

export function SavingsCalculator() {
  // A shared link seeds the inputs (server render included); defaults otherwise.
  const search = Route.useSearch();
  const { profile, updateProfile, formatMoney, formatRate, addBusinessCaseItem } = useWorkspace();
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
  const [activeCategory, setActiveCategory] = useState<CalcCategory>(() =>
    typeof search.cat === "string" ? (search.cat as CalcCategory) : "all",
  );
  const [calcQuery, setCalcQuery] = useState(() => (typeof search.q === "string" ? search.q : ""));
  const [showPinnedOnly, setShowPinnedOnly] = useState(false);
  const [workspaceSynced, setWorkspaceSynced] = useState(false);
  const [copiedSuiteId, setCopiedSuiteId] = useState<string | null>(null);
  const [shareState, setShareState] = useState<{
    status: "idle" | "copied" | "manual";
    url: string;
  }>({ status: "idle", url: "" });
  const pricing = providerPresets[provider];

  const hasSharedParams = Object.keys(search).length > 0;

  useEffect(() => {
    if (typeof search.focus === "string" && typeof document !== "undefined") {
      const target = document.getElementById(search.focus);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }
  }, [search.focus]);

  const copySuiteShareLink = async (focusId?: string) => {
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
    const url = scenarioShareUrl(window.location.origin, scenario, {
      cat: activeCategory,
      q: calcQuery,
      focus: focusId,
    });
    const nextSearch: Record<string, string | number> = {
      ...scenarioToSearch(scenario),
      ...(activeCategory !== "all" ? { cat: activeCategory } : {}),
      ...(calcQuery.trim() ? { q: calcQuery.trim() } : {}),
      ...(focusId ? { focus: focusId } : {}),
    };
    void navigate({ search: nextSearch, replace: true, resetScroll: false });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSuiteId(focusId ?? "__view__");
      setTimeout(() => setCopiedSuiteId(null), 1800);
    } catch {
      setShareState({ status: "manual", url });
    }
  };

  const pinnedSet = useMemo(() => new Set(profile.pinnedCalculators), [profile.pinnedCalculators]);

  const togglePinCalculator = (calcId: string) => {
    const next = pinnedSet.has(calcId)
      ? profile.pinnedCalculators.filter((id) => id !== calcId)
      : [...profile.pinnedCalculators, calcId];
    updateProfile({ pinnedCalculators: next });
  };

  const visibleModules = useMemo(() => {
    const q = calcQuery.trim().toLowerCase();
    return CALC_MODULES.filter((mod) => {
      if (activeCategory !== "all" && mod.category !== activeCategory) return false;
      if (showPinnedOnly && !pinnedSet.has(mod.id)) return false;
      if (!q) return true;
      return (
        mod.title.toLowerCase().includes(q) ||
        mod.keywords.toLowerCase().includes(q) ||
        mod.id.toLowerCase().includes(q)
      );
    }).sort((a, b) => Number(pinnedSet.has(b.id)) - Number(pinnedSet.has(a.id)));
  }, [activeCategory, calcQuery, pinnedSet, showPinnedOnly]);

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
          Thirty-one calculators derived from the model catalogue verified {pricingReviewedDate} —
          covering SaaS tier &amp; credit-pack gross margins, PTU/GSU diurnal capacity &amp; burst
          spillover, cached-read rates, cache-write surcharges, reasoning-token taxes, confidence
          cascade routing, RAG chunking and reranker TCO, long-context cliffs, MCP fan-out,
          Voice/Realtime audio, Vision/PDF hybrid routing, fine-tune break-even, and self-hosted GPU
          economics.
        </p>
        {hasSharedParams && (
          <div className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg border border-saving/40 bg-saving/10 px-3 py-1.5 text-xs text-foreground">
            <Link2 size={13} className="text-saving" aria-hidden="true" />
            <span>
              Loaded from a URL-shared calculator link — zero backend state; edits stay local in
              your browser.
            </span>
          </div>
        )}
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
            <button
              className="secondary-action"
              type="button"
              onClick={() => {
                const netSavings = Math.round(
                  summary.savings * (1 - profile.enterpriseDiscountPct / 100),
                );
                if (netSavings <= 0) return;
                addBusinessCaseItem({
                  id: `blended-savings-${provider}`,
                  title: `Blended Optimization (${pricing.label})`,
                  sourceTool: "Blended Savings Calculator",
                  sourcePath: "/calculator",
                  monthlyImpactUsd: netSavings,
                  implementationCostUsd: implementationCost,
                  category: "savings",
                  notes: `${cacheHitRate}% cache hit, ${batchShare}% batch, ${cheapModelShare}% tiering (${summary.savingsPct.toFixed(1)}% cut).`,
                });
              }}
            >
              <Briefcase size={17} aria-hidden="true" /> Add to Business Case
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

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="relative min-w-[240px] flex-1">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={calcQuery}
            onChange={(e) => setCalcQuery(e.target.value)}
            placeholder="Filter calculators by keyword (e.g. cascade, gpu, batch, semantic, ocr)..."
            aria-label="Filter calculators by keyword"
            className="w-full rounded-lg border border-border bg-surface-1 py-2 pr-8 pl-9 text-xs text-foreground"
          />
          {calcQuery && (
            <button
              type="button"
              onClick={() => setCalcQuery("")}
              aria-label="Clear calculator filter"
              className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => void copySuiteShareLink()}
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            {copiedSuiteId === "__view__" ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Share2 size={13} aria-hidden="true" />
            )}
            <span>
              {copiedSuiteId === "__view__" ? "View link copied" : "Copy shareable view link"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setShowPinnedOnly((prev) => !prev)}
            className={`secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs ${showPinnedOnly ? "border-money-text text-money-text" : ""}`}
          >
            <Pin size={13} aria-hidden="true" />
            <span>
              {showPinnedOnly ? "Showing pinned" : "Pinned only"} (
              {profile.pinnedCalculators.length})
            </span>
          </button>
          <span className="font-mono tabular-nums text-muted-foreground">
            {visibleModules.length} of {CALC_MODULES.length} suites visible
          </span>
        </div>
      </div>

      <div className="calc-stack">
        <ScenarioComparison />
        {visibleModules.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No calculators match your current filter. Clear the keyword search or disable{" "}
            <strong className="text-foreground">Pinned only</strong> to view all suites.
          </div>
        ) : (
          visibleModules.map((mod) => {
            const isPinned = pinnedSet.has(mod.id);
            const isLinkCopied = copiedSuiteId === mod.id;
            return (
              <div key={mod.id} className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs">
                  <a
                    href={`#${mod.id}`}
                    className="font-medium text-muted-foreground hover:text-foreground"
                  >
                    {mod.title}
                  </a>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copySuiteShareLink(mod.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {isLinkCopied ? (
                        <>
                          <Check size={12} aria-hidden="true" />
                          <span>Link copied</span>
                        </>
                      ) : (
                        <>
                          <Link2 size={12} aria-hidden="true" />
                          <span>Share link</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePinCalculator(mod.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        isPinned
                          ? "border-money-text bg-surface-1 text-money-text"
                          : "border-border bg-card text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {isPinned ? (
                        <>
                          <PinOff size={12} aria-hidden="true" />
                          <span>Pinned</span>
                        </>
                      ) : (
                        <>
                          <Pin size={12} aria-hidden="true" />
                          <span>Pin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                {mod.render()}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

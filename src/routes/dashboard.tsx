import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Check,
  Coins,
  Cpu,
  Database,
  FileText,
  GitCompareArrows,
  RefreshCw,
  ShieldAlert,
  Upload,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useChartTheme } from "@/lib/chart-theme";
import { useIsMobile } from "@/hooks/use-mobile";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { ForecastAndAlertsPanel } from "@/components/dashboard/ForecastAndAlertsPanel";
import { GreenOpsEmissionsPanel } from "@/components/dashboard/GreenOpsEmissionsPanel";
import { TeamBudgetsPanel } from "@/components/dashboard/TeamBudgetsPanel";
import { LiveAgentAnomalySuite } from "@/components/dashboard/LiveAgentAnomalySuite";
import { LiveTokenStreamPanel } from "@/components/dashboard/LiveTokenStreamPanel";
import { FinOpsHealthAndCfoBrief } from "@/components/dashboard/FinOpsHealthAndCfoBrief";
import { CloudCommitOptimizerPanel } from "@/components/dashboard/CloudCommitOptimizerPanel";
import { ProbabilisticForecastPanel } from "@/components/dashboard/ProbabilisticForecastPanel";
import { VarianceBridgeWaterfallPanel } from "@/components/finops/VarianceBridgeWaterfallPanel";
import { TenantMarginHeatmapPanel } from "@/components/dashboard/TenantMarginHeatmapPanel";
import { AgenticGatewaySimulatorPanel } from "@/components/gateway/AgenticGatewaySimulatorPanel";
import { MonthEndClosePackPanel } from "@/components/finops/MonthEndClosePackPanel";
import { dispatchOpenScenarioCompare } from "@/components/WorkspaceScenarioCompareModal";
import { convertFromUsd, spendToBand } from "@/lib/workspace-context";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

export type DashboardTab = "overview" | "forecast" | "margins" | "gateway" | "ops";

const DASHBOARD_TABS: readonly {
  id: DashboardTab;
  label: string;
  shortLabel: string;
  summary: string;
}[] = [
  {
    id: "overview",
    label: "Overview & Telemetry",
    shortLabel: "Overview",
    summary: "KPIs, spend trend, FinOps health score & anomalies",
  },
  {
    id: "gateway",
    label: "Live Stream & Breakers",
    shortLabel: "Live Stream",
    summary: "Real-time token feed, gateway circuit breakers & swarm anomalies",
  },
  {
    id: "forecast",
    label: "Forecast & Commits",
    shortLabel: "Forecast",
    summary: "P10–P90 bands, variance bridge, alerts & EDP/MACC/CUD commits",
  },
  {
    id: "margins",
    label: "Budgets & Margins",
    shortLabel: "Budgets",
    summary: "Team caps and noisy-neighbor tenant COGS heatmap",
  },
  {
    id: "ops",
    label: "Close Pack & GreenOps",
    shortLabel: "Close & ESG",
    summary: "Month-end FinOps close pack & carbon footprint estimator",
  },
];

const DASHBOARD_HASH_TO_TAB: Record<string, DashboardTab> = {
  "finops-health": "overview",
  "cfo-brief": "overview",
  "live-token-stream": "gateway",
  "agentic-gateway": "gateway",
  "live-anomaly-suite": "gateway",
  "circuit-breaker-rules": "forecast",
  "cloud-commit-optimizer": "forecast",
  "budget-forecast-bands": "forecast",
  "variance-bridge": "forecast",
  "team-budgets-heading": "margins",
  "tenant-margin-heatmap": "margins",
  "greenops-emissions": "ops",
  "month-end-close-pack": "ops",
};

function parseDashboardTab(value: unknown): DashboardTab | undefined {
  if (
    value === "overview" ||
    value === "forecast" ||
    value === "margins" ||
    value === "gateway" ||
    value === "ops"
  ) {
    return value;
  }
  return undefined;
}

const SAMPLE_TEAM_DATA = [
  { team: "AI Platform", spend: 44_000, yield: 88 },
  { team: "Product Copilot", spend: 34_000, yield: 81 },
  { team: "Data & RAG", spend: 22_000, yield: 92 },
  { team: "Support Agents", spend: 16_000, yield: 84 },
];

const SAMPLE_MODEL_DATA = [
  { model: "GPT-6.3 Astra", spend: 31_000 },
  { model: "GPT-6 Luna", spend: 19_500 },
  { model: "Claude Sonnet 5.6", spend: 38_500 },
  { model: "Gemini Helium", spend: 27_000 },
];

const SAMPLE_MONTHLY_TREND = [
  { label: "Jul", baseline: 84_000, optimized: 84_000, yieldRate: 68 },
  { label: "Aug", baseline: 94_000, optimized: 79_000, yieldRate: 73 },
  { label: "Sep", baseline: 102_000, optimized: 76_000, yieldRate: 78 },
  { label: "Oct", baseline: 112_000, optimized: 74_000, yieldRate: 82 },
  { label: "Nov", baseline: 121_000, optimized: 72_500, yieldRate: 85 },
  { label: "Dec", baseline: 128_000, optimized: 70_400, yieldRate: 87 },
];

const SAMPLE_ANOMALIES: [string, string, string][] = [
  [
    "MCP coding agent",
    "+34% uncached input",
    "Dynamic timestamp injected into system prefix invalidated Claude Sonnet 5.6 5-min cache.",
  ],
  [
    "Support triage loop",
    "112K context cliff",
    "Long thread crossed Claude Haiku 5.5 100K cliff, repricing full prompt 5× until compacted.",
  ],
  [
    "RAG research synth",
    "$6.4k grounding fees",
    "Built-in search grounding fired on cached internal FAQ queries instead of local vector lookup.",
  ],
];

export const Route = createFileRoute("/dashboard")({
  validateSearch: (search: Record<string, unknown>): { tab?: DashboardTab } => ({
    tab: parseDashboardTab(search.tab),
  }),
  component: DashboardPage,
  head: () => ({
    meta: [
      { title: "Operational Dashboard — Live Local Telemetry & Dec 2026 Demo | TokenOps Atlas" },
      {
        name: "description",
        content:
          "Inspect live local TokenOps telemetry imported from OpenAI, Anthropic, LiteLLM, or OTel logs — or explore the December 2026 sample dashboard.",
      },
      {
        property: "og:title",
        content: "Operational Dashboard — Live Local Telemetry & Dec 2026 Demo | TokenOps Atlas",
      },
      {
        property: "og:description",
        content:
          "Visibility, allocation, cache efficiency, and anomaly detection powered by your browser-local runs or Dec 2026 benchmarks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function DashboardPage() {
  const navigate = useNavigate({ from: Route.fullPath });
  const { tab: searchTab } = Route.useSearch();
  const { profile, updateProfile, formatMoney } = useWorkspace();
  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [mode, setMode] = useState<"live" | "sample">("sample");
  const [userPickedMode, setUserPickedMode] = useState(false);
  const [syncedWorkspace, setSyncedWorkspace] = useState(false);
  const [activeTab, setActiveTab] = useState<DashboardTab>(searchTab ?? "overview");

  useEffect(() => {
    if (searchTab) setActiveTab(searchTab);
  }, [searchTab]);

  // Automatically select matching tab when navigating via deep-link hash (e.g. #tenant-margin-heatmap)
  useEffect(() => {
    const syncFromHash = () => {
      const hashId = window.location.hash.replace(/^#/, "");
      const mapped = DASHBOARD_HASH_TO_TAB[hashId];
      if (mapped) {
        setActiveTab(mapped);
        window.setTimeout(() => {
          document.getElementById(hashId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, []);

  const selectTab = (next: DashboardTab) => {
    setActiveTab(next);
    void navigate({
      search: next === "overview" ? {} : { tab: next },
      replace: true,
      resetScroll: false,
    });
  };

  const loadRuns = useCallback(async () => {
    try {
      const loaded = await listTokenRuns();
      setRuns(loaded);
      if (loaded.length > 0 && !userPickedMode) {
        setMode("live");
      }
    } catch {
      // IndexedDB unavailable; remain in sample mode.
    }
  }, [userPickedMode]);

  useEffect(() => {
    void loadRuns();
    window.addEventListener(TOKEN_TRACKER_CHANGED, loadRuns);
    return () => window.removeEventListener(TOKEN_TRACKER_CHANGED, loadRuns);
  }, [loadRuns]);

  const fxScale = useMemo(
    () => convertFromUsd(1, profile.currency, profile.customFxRate),
    [profile.currency, profile.customFxRate],
  );
  const discountFactor = 1 - profile.enterpriseDiscountPct / 100;
  const isLive = mode === "live" && runs.length > 0;

  const liveSummary = useMemo(() => summarizeTokenRuns(runs), [runs]);

  const liveCacheHitRatePct = useMemo(() => {
    const totalIn = runs.reduce((sum, r) => sum + r.actual.input, 0);
    const totalCached = runs.reduce((sum, r) => sum + r.actual.cachedInput, 0);
    return totalIn > 0 ? (totalCached / totalIn) * 100 : 0;
  }, [runs]);

  const kpis = useMemo(() => {
    if (isLive) {
      return [
        {
          label: `Baseline spend (${liveSummary.runs} runs)`,
          value: formatMoney(liveSummary.baselineCostUsd, { maximumFractionDigits: 2 }),
        },
        {
          label: "Actual net spend",
          value: formatMoney(liveSummary.actualCostUsd, { maximumFractionDigits: 2 }),
        },
        {
          label: "Measured savings",
          value: `${formatMoney(liveSummary.savingsUsd, { maximumFractionDigits: 2 })}${
            liveSummary.savingsPercent !== null
              ? ` (${liveSummary.savingsPercent.toFixed(1)}%)`
              : ""
          }`,
        },
        {
          label: "Observed cache hit rate",
          value: `${liveCacheHitRatePct.toFixed(1)}%`,
        },
      ];
    }
    const latest = SAMPLE_MONTHLY_TREND[SAMPLE_MONTHLY_TREND.length - 1];
    return [
      {
        label: "Baseline monthly spend",
        value: formatMoney(latest.baseline, { applyDiscount: true }),
      },
      {
        label: "Optimized run-rate",
        value: formatMoney(latest.optimized, { applyDiscount: true }),
      },
      {
        label: "Monthly savings",
        value: formatMoney(latest.baseline - latest.optimized, { applyDiscount: true }),
      },
      { label: "Token yield rate", value: `${latest.yieldRate}%` },
    ];
  }, [isLive, liveSummary, liveCacheHitRatePct, formatMoney]);

  const trendData = useMemo(() => {
    if (isLive) {
      return [...runs]
        .sort(
          (a, b) => a.runDate.localeCompare(b.runDate) || a.createdAt.localeCompare(b.createdAt),
        )
        .slice(-18)
        .map((run) => {
          const cachePct =
            run.actual.input > 0
              ? Math.round((run.actual.cachedInput / run.actual.input) * 100)
              : 0;
          return {
            label: `${run.runDate.slice(5)} · ${run.workload.slice(0, 12)}`,
            baseline: Number((run.baselineCostUsd * fxScale).toFixed(3)),
            optimized: Number((run.actualCostUsd * fxScale).toFixed(3)),
            yieldRate: cachePct,
          };
        });
    }
    return SAMPLE_MONTHLY_TREND.map((row) => ({
      label: row.label,
      baseline: Math.round(row.baseline * discountFactor * fxScale),
      optimized: Math.round(row.optimized * discountFactor * fxScale),
      yieldRate: row.yieldRate,
    }));
  }, [isLive, runs, fxScale, discountFactor]);

  const workloadChartData = useMemo(() => {
    if (isLive) {
      const map = new Map<string, number>();
      for (const run of runs) {
        const key = run.workload || "Unassigned";
        map.set(key, (map.get(key) ?? 0) + run.actualCostUsd * fxScale);
      }
      return [...map.entries()]
        .map(([team, spend]) => ({ team, spend: Number(spend.toFixed(3)) }))
        .sort((a, b) => b.spend - a.spend)
        .slice(0, 8);
    }
    return SAMPLE_TEAM_DATA.map((row) => ({
      team: row.team,
      spend: Math.round(row.spend * discountFactor * fxScale),
    }));
  }, [isLive, runs, fxScale, discountFactor]);

  const modelChartData = useMemo(() => {
    if (isLive) {
      const map = new Map<string, number>();
      for (const run of runs) {
        const key = run.model || "Unknown model";
        map.set(key, (map.get(key) ?? 0) + run.actualCostUsd * fxScale);
      }
      return [...map.entries()]
        .map(([model, spend]) => ({ model, spend: Number(spend.toFixed(3)) }))
        .sort((a, b) => b.spend - a.spend)
        .slice(0, 8);
    }
    return SAMPLE_MODEL_DATA.map((row) => ({
      model: row.model,
      spend: Math.round(row.spend * discountFactor * fxScale),
    }));
  }, [isLive, runs, fxScale, discountFactor]);

  const activeAnomalies = useMemo<[string, string, string][]>(() => {
    if (!isLive) return SAMPLE_ANOMALIES;
    const detected: [string, string, string][] = [];
    for (const run of runs) {
      if (run.actualCostUsd > run.baselineCostUsd) {
        detected.push([
          `${run.workload} (${run.model})`,
          `+${formatMoney(run.actualCostUsd - run.baselineCostUsd, { maximumFractionDigits: 3 })} regression`,
          run.findings || "Actual cost exceeded baseline; check retries or output length.",
        ]);
      } else if (run.actual.input >= 20_000 && run.actual.cachedInput / run.actual.input < 0.25) {
        const hitPct = Math.round((run.actual.cachedInput / run.actual.input) * 100);
        detected.push([
          `${run.workload} (${run.model})`,
          `${hitPct}% cache hit rate`,
          `Large input (${run.actual.input.toLocaleString()} tok) with low prefix reuse — inspect prompt head in Governance Linter.`,
        ]);
      }
      if (detected.length >= 4) break;
    }
    if (detected.length === 0) {
      return [
        [
          "All local runs healthy",
          `${liveCacheHitRatePct.toFixed(0)}% avg cache hit`,
          `No cost regressions detected across ${runs.length} logged runs on this device.`,
        ],
      ];
    }
    return detected;
  }, [isLive, runs, liveCacheHitRatePct, formatMoney]);

  const syncLiveToWorkspace = () => {
    if (!isLive) return;
    const annualizedMonthly = Math.max(100, Math.round(liveSummary.actualCostUsd));
    updateProfile({
      monthlyAiSpendUsd: annualizedMonthly,
      cacheHitRatePct: Math.round(liveCacheHitRatePct),
      spendBand: spendToBand(annualizedMonthly),
    });
    setSyncedWorkspace(true);
    setTimeout(() => setSyncedWorkspace(false), 2000);
  };

  const t = useChartTheme();
  const axisTick = { fill: t.axis, fontFamily: t.mono, fontSize: 12 };
  const isMobile = useIsMobile();
  const barLayout = isMobile ? "vertical" : "horizontal";

  return (
    <section className="dashboard stack">
      <div className="page-heading">
        <p className="eyebrow">Operational telemetry</p>
        <h1>Operational Dashboard</h1>
        <p>
          Visibility, allocation, cache efficiency, and anomaly detection — switch between your
          device-local imported runs and December 2026 benchmark sample data.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <div className="filter-tabs" role="tablist" aria-label="Dashboard data source">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "live"}
              className={`filter-tab whitespace-nowrap ${mode === "live" ? "active" : ""}`}
              onClick={() => {
                setUserPickedMode(true);
                setMode("live");
              }}
            >
              <Database size={13} className="mr-1.5 inline" aria-hidden="true" />
              Live Local Runs ({runs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "sample"}
              className={`filter-tab whitespace-nowrap ${mode === "sample" ? "active" : ""}`}
              onClick={() => {
                setUserPickedMode(true);
                setMode("sample");
              }}
            >
              Dec 2026 Sample Demo
            </button>
          </div>

          {isLive && (
            <button
              type="button"
              onClick={syncLiveToWorkspace}
              className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            >
              {syncedWorkspace ? (
                <Check size={14} aria-hidden="true" />
              ) : (
                <RefreshCw size={14} aria-hidden="true" />
              )}
              <span>{syncedWorkspace ? "Synced to Workspace" : "Sync metrics to Workspace"}</span>
            </button>
          )}

          <button
            type="button"
            onClick={dispatchOpenScenarioCompare}
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            <GitCompareArrows size={13} aria-hidden="true" />
            <span>Compare Scenarios</span>
          </button>

          <span className="text-xs text-muted-foreground">
            Currency: <strong className="font-mono text-foreground">{profile.currency}</strong>
            {profile.enterpriseDiscountPct > 0 && (
              <>
                {" "}
                · Discount:{" "}
                <strong className="font-mono text-saving">-{profile.enterpriseDiscountPct}%</strong>
              </>
            )}
          </span>
        </div>
        <LastReviewed page="/dashboard" />
      </div>

      {mode === "live" && runs.length === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-money/50 bg-card p-5">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              No local usage runs imported yet
            </h2>
            <p className="mt-1 m-0 text-sm text-muted-foreground">
              Drop an OpenAI CSV, Anthropic CSV, LiteLLM JSON, or OTel GenAI trace into the Agent
              Run Tracker — your real charts and anomalies will render here immediately, 100%
              on-device.
            </p>
          </div>
          <Link to="/token-tracker" className="secondary-action whitespace-nowrap">
            <Upload size={15} aria-hidden="true" />
            <span>Import CSV / JSON in Tracker</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Sticky Hub Sub-Navigation (Mobile Dropdown + Scroll Strip, Desktop Tabs) */}
      <div
        className="sticky top-[var(--to-header-h)] z-20 -mx-4 border-y border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
        role="navigation"
        aria-label="Dashboard sections"
      >
        <div className="flex items-center justify-between gap-2 md:hidden">
          <label className="sr-only" htmlFor="dashboard-mobile-jumper">
            Jump to dashboard section
          </label>
          <select
            id="dashboard-mobile-jumper"
            value={activeTab}
            onChange={(e) => selectTab(e.target.value as DashboardTab)}
            className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground"
          >
            {DASHBOARD_TABS.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </div>

        <div
          className="hidden flex-wrap items-center gap-1.5 md:flex"
          role="tablist"
          aria-label="Dashboard modules"
        >
          {DASHBOARD_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const TabIcon =
              tab.id === "overview"
                ? BarChart3
                : tab.id === "gateway"
                  ? ShieldAlert
                  : tab.id === "forecast"
                    ? Activity
                    : tab.id === "margins"
                      ? Coins
                      : FileText;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-1 hover:text-foreground"
                }`}
              >
                <TabIcon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 md:hidden">
          {DASHBOARD_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectTab(tab.id)}
                className={`min-h-9 shrink-0 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap ${
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground"
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        {kpis.map((kpi) => (
          <article className="rounded-xl border border-border bg-card p-3 sm:p-4" key={kpi.label}>
            <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
              {kpi.label}
            </span>
            <strong className="mt-1 block font-mono text-lg font-semibold text-foreground sm:text-2xl">
              {kpi.value}
            </strong>
          </article>
        ))}
      </div>

      {activeTab === "overview" && (
        <div className="stack">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-saving/40 bg-saving/10 px-4 py-3 text-xs">
            <div className="flex items-center gap-2 text-foreground">
              <Activity size={15} className="shrink-0 text-saving" aria-hidden="true" />
              <span>
                <strong>Live Token Stream &amp; Circuit Breaker Feed</strong> is ready in the
                Gateway tab — simulate retry storms and tune minute-level caps.
              </span>
            </div>
            <button
              type="button"
              onClick={() => selectTab("gateway")}
              className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground whitespace-nowrap hover:bg-primary/90"
            >
              <span>Open Live Stream</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
          </div>

          <FinOpsHealthAndCfoBrief runs={runs} isLive={isLive} />

          <div className="dashboard-grid">
            <article className="dash-panel wide">
              <h2>
                {isLive
                  ? `Live run spend vs. uncached baseline (${profile.currency})`
                  : `Spend trend and token yield (${profile.currency})`}
              </h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={trendData}>
                    <CartesianGrid stroke={t.grid} vertical={false} />
                    <XAxis dataKey="label" stroke={t.axis} tick={axisTick} />
                    <YAxis yAxisId="cost" stroke={t.axis} tick={axisTick} />
                    <YAxis
                      yAxisId="yield"
                      orientation="right"
                      domain={[0, 100]}
                      stroke={t.axis}
                      tick={axisTick}
                    />
                    <Tooltip contentStyle={t.tooltip} />
                    <Legend />
                    <Area
                      yAxisId="cost"
                      type="monotone"
                      dataKey="baseline"
                      name={isLive ? "Uncached baseline" : "Baseline spend"}
                      stroke={t.baseline}
                      fill={t.baselineFill}
                    />
                    <Area
                      yAxisId="cost"
                      type="monotone"
                      dataKey="optimized"
                      name={isLive ? "Actual net spend" : "Optimized spend"}
                      stroke={t.saving}
                      fill={t.savingFill}
                    />
                    <Line
                      yAxisId="yield"
                      type="monotone"
                      dataKey="yieldRate"
                      name={isLive ? "Cache hit %" : "Yield rate %"}
                      stroke={t.money}
                      strokeWidth={2.5}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="dash-panel">
              <h2>
                {isLive
                  ? `Spend by workload (${profile.currency})`
                  : `Spend by team (${profile.currency})`}
              </h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={270}>
                  <BarChart data={workloadChartData} layout={barLayout}>
                    <CartesianGrid stroke={t.grid} vertical={isMobile} horizontal={!isMobile} />
                    {isMobile ? (
                      <XAxis type="number" stroke={t.axis} tick={axisTick} />
                    ) : (
                      <XAxis dataKey="team" stroke={t.axis} tick={axisTick} />
                    )}
                    {isMobile ? (
                      <YAxis
                        type="category"
                        dataKey="team"
                        width={132}
                        stroke={t.axis}
                        tick={axisTick}
                      />
                    ) : (
                      <YAxis stroke={t.axis} tick={axisTick} />
                    )}
                    <Tooltip contentStyle={t.tooltip} />
                    <Bar dataKey="spend" name={`Spend (${profile.currency})`}>
                      {workloadChartData.map((entry, index) => (
                        <Cell key={entry.team} fill={t.series[index % t.series.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="dash-panel">
              <h2>Spend by model ({profile.currency})</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height={270}>
                  <BarChart data={modelChartData} layout={barLayout}>
                    <CartesianGrid stroke={t.grid} vertical={isMobile} horizontal={!isMobile} />
                    {isMobile ? (
                      <XAxis type="number" stroke={t.axis} tick={axisTick} />
                    ) : (
                      <XAxis dataKey="model" stroke={t.axis} tick={axisTick} />
                    )}
                    {isMobile ? (
                      <YAxis
                        type="category"
                        dataKey="model"
                        width={132}
                        stroke={t.axis}
                        tick={axisTick}
                      />
                    ) : (
                      <YAxis stroke={t.axis} tick={axisTick} />
                    )}
                    <Tooltip contentStyle={t.tooltip} />
                    <Bar dataKey="spend" name={`Spend (${profile.currency})`}>
                      {modelChartData.map((entry, index) => (
                        <Cell key={entry.model} fill={t.series[index % t.series.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>
          </div>

          <section className="anomaly-board">
            <h2>
              {isLive
                ? "Detected local telemetry anomalies"
                : "Top Dec 2026 cost anomalies (sample)"}
            </h2>
            {activeAnomalies.map(([feature, signal, cause]) => (
              <div className="anomaly-row" key={`${feature}-${signal}`}>
                <strong>{feature}</strong>
                <span>{signal}</span>
                <p>{cause}</p>
              </div>
            ))}
          </section>

          <div className="rounded-xl border border-money/40 bg-card p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="eyebrow mb-1">Interactive companion · Ops Studio</p>
                <h2 className="mb-1 text-lg font-semibold text-foreground">
                  Explore the 40-module Commercial TokenOps Workbench
                </h2>
                <p className="m-0 text-sm text-muted-foreground">
                  Switch company scenarios, filter by Platform / FinOps / Security presets, simulate
                  routing and PTU commitments, and run automated waste audits.
                </p>
              </div>
              <Link
                to="/studio"
                search={{ section: "overview" }}
                className="secondary-action self-start whitespace-nowrap sm:self-center"
              >
                <Cpu size={16} aria-hidden="true" />
                <span>Open Ops Studio</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-border pt-3 text-xs">
              {[
                { section: "overview" as const, label: "Margin Ledger" },
                { section: "whatifsimulator" as const, label: "What-If Simulator" },
                { section: "livetracing" as const, label: "Live Tracing & APM" },
                { section: "anomalydetection" as const, label: "AI Anomaly Detection" },
                { section: "executivesummary" as const, label: "Executive Summary" },
              ].map((item) => (
                <Link
                  key={item.section}
                  to="/studio"
                  search={{ section: item.section }}
                  className="font-medium text-money-text underline-offset-4 hover:underline"
                >
                  {item.label} →
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "gateway" && (
        <div className="stack">
          <LiveTokenStreamPanel />
          <AgenticGatewaySimulatorPanel />
          <LiveAgentAnomalySuite />
        </div>
      )}

      {activeTab === "forecast" && (
        <div className="stack">
          <ProbabilisticForecastPanel
            startingMonthlySpendUsd={
              isLive ? Math.max(1, liveSummary.actualCostUsd) : profile.monthlyAiSpendUsd
            }
          />
          <VarianceBridgeWaterfallPanel
            actualSpendHintUsd={
              isLive ? Math.max(1, liveSummary.actualCostUsd) : profile.monthlyAiSpendUsd
            }
          />
          <CloudCommitOptimizerPanel
            fallbackMonthlySpendUsd={
              isLive ? Math.max(1, liveSummary.actualCostUsd) : profile.monthlyAiSpendUsd
            }
          />
          <ForecastAndAlertsPanel
            liveMonthlySpendUsd={
              isLive ? Math.max(1, liveSummary.actualCostUsd) : profile.monthlyAiSpendUsd
            }
            longContextBreachCount={
              isLive ? runs.filter((r) => r.actual.input >= 100_000).length : 1
            }
            liveCacheHitRatePct={isLive ? liveCacheHitRatePct : undefined}
            isLiveTelemetry={isLive}
          />
        </div>
      )}

      {activeTab === "margins" && (
        <div className="stack">
          <TenantMarginHeatmapPanel />
          <TeamBudgetsPanel
            runs={runs}
            fallbackMonthlySpendUsd={isLive ? liveSummary.actualCostUsd : profile.monthlyAiSpendUsd}
          />
        </div>
      )}

      {activeTab === "ops" && (
        <div className="stack">
          <MonthEndClosePackPanel runs={runs} />
          <GreenOpsEmissionsPanel
            liveMonthlyTokens={isLive ? liveSummary.actualTokens : undefined}
            liveCacheHitRatePct={isLive ? liveCacheHitRatePct : undefined}
            isLiveTelemetry={isLive}
          />
        </div>
      )}
    </section>
  );
}

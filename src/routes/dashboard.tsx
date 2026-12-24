import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, Cpu, Database, RefreshCw, Upload } from "lucide-react";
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
import { FinOpsHealthAndCfoBrief } from "@/components/dashboard/FinOpsHealthAndCfoBrief";
import { MonthEndClosePackPanel } from "@/components/finops/MonthEndClosePackPanel";
import { convertFromUsd, spendToBand } from "@/lib/workspace-context";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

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
  const { profile, updateProfile, formatMoney } = useWorkspace();
  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [mode, setMode] = useState<"live" | "sample">("sample");
  const [userPickedMode, setUserPickedMode] = useState(false);
  const [syncedWorkspace, setSyncedWorkspace] = useState(false);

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

      <div className="dashboard-kpis tabular-nums">
        {kpis.map((kpi) => (
          <article className="dash-card" key={kpi.label}>
            <span>{kpi.label}</span>
            <strong>{kpi.value}</strong>
          </article>
        ))}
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
          {isLive ? "Detected local telemetry anomalies" : "Top Dec 2026 cost anomalies (sample)"}
        </h2>
        {activeAnomalies.map(([feature, signal, cause]) => (
          <div className="anomaly-row" key={`${feature}-${signal}`}>
            <strong>{feature}</strong>
            <span>{signal}</span>
            <p>{cause}</p>
          </div>
        ))}
      </section>

      <LiveAgentAnomalySuite />

      <TeamBudgetsPanel
        runs={runs}
        fallbackMonthlySpendUsd={isLive ? liveSummary.actualCostUsd : profile.monthlyAiSpendUsd}
      />

      <ForecastAndAlertsPanel
        liveMonthlySpendUsd={
          isLive ? Math.max(1, liveSummary.actualCostUsd) : profile.monthlyAiSpendUsd
        }
        longContextBreachCount={isLive ? runs.filter((r) => r.actual.input >= 100_000).length : 1}
        liveCacheHitRatePct={isLive ? liveCacheHitRatePct : undefined}
        isLiveTelemetry={isLive}
      />

      <GreenOpsEmissionsPanel
        liveMonthlyTokens={isLive ? liveSummary.actualTokens : undefined}
        liveCacheHitRatePct={isLive ? liveCacheHitRatePct : undefined}
        isLiveTelemetry={isLive}
      />

      <MonthEndClosePackPanel runs={runs} />
    </section>
  );
}

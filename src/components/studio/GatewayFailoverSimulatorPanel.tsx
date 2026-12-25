import { useMemo, useState } from "react";
import { AlertTriangle, Briefcase, Check, Code2, Copy, RotateCcw, ShieldCheck } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DEFAULT_GATEWAY_ENDPOINTS,
  PRICING_REVIEWED_DATE,
  buildLiteLlmFailoverYaml,
  getHostedStudioModels,
  simulateGatewayFailover,
  type EndpointHealth,
  type GatewayEndpointConfig,
  type RoutingStrategy,
} from "@/lib/studio-labs-economics";

const HEALTH_CYCLE: Record<EndpointHealth, EndpointHealth> = {
  healthy: "degraded",
  degraded: "outage",
  outage: "healthy",
};

const STRATEGY_OPTIONS: readonly { id: RoutingStrategy; label: string }[] = [
  { id: "cost-first", label: "Cost-First" },
  { id: "balanced", label: "Balanced" },
  { id: "latency-first", label: "Latency-First" },
];

export function GatewayFailoverSimulatorPanel() {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const hostedModels = useMemo(() => getHostedStudioModels(), []);

  const [endpoints, setEndpoints] = useState<GatewayEndpointConfig[]>(() =>
    DEFAULT_GATEWAY_ENDPOINTS.map((e) => ({ ...e })),
  );
  const [monthlyRequestsK, setMonthlyRequestsK] = useState(500);
  const [avgInputTokens, setAvgInputTokens] = useState(1800);
  const [avgOutputTokens, setAvgOutputTokens] = useState(450);
  const [maxLatencyThresholdMs, setMaxLatencyThresholdMs] = useState(500);
  const [circuitBreakerLoadPct, setCircuitBreakerLoadPct] = useState(85);
  const [strategy, setStrategy] = useState<RoutingStrategy>("cost-first");
  const [showYaml, setShowYaml] = useState(false);
  const [copiedYaml, setCopiedYaml] = useState(false);
  const [addedTray, setAddedTray] = useState(false);

  const simInput = useMemo(
    () => ({
      endpoints,
      monthlyRequests: monthlyRequestsK * 1_000,
      avgInputTokens,
      avgOutputTokens,
      cacheHitRatePct: profile.cacheHitRatePct,
      maxLatencyThresholdMs,
      circuitBreakerLoadPct,
      strategy,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    }),
    [
      endpoints,
      monthlyRequestsK,
      avgInputTokens,
      avgOutputTokens,
      profile.cacheHitRatePct,
      maxLatencyThresholdMs,
      circuitBreakerLoadPct,
      strategy,
      profile.enterpriseDiscountPct,
    ],
  );

  const result = useMemo(() => simulateGatewayFailover(simInput), [simInput]);
  const yamlConfig = useMemo(() => buildLiteLlmFailoverYaml(simInput, result), [simInput, result]);

  const cycleHealth = (id: string) => {
    setEndpoints((prev) =>
      prev.map((ep) => (ep.id === id ? { ...ep, health: HEALTH_CYCLE[ep.health] } : ep)),
    );
  };

  const updateModel = (id: string, modelId: string) => {
    setEndpoints((prev) => prev.map((ep) => (ep.id === id ? { ...ep, modelId } : ep)));
  };

  const handleCopyYaml = async () => {
    try {
      await navigator.clipboard.writeText(yamlConfig);
      setCopiedYaml(true);
      window.setTimeout(() => setCopiedYaml(false), 1800);
    } catch {
      setShowYaml(true);
    }
  };

  const handlePushToTray = () => {
    const impact = Math.max(0, Math.round(result.monthlySavingsUsd));
    addBusinessCaseItem({
      id: `gateway-failover-${strategy}-${monthlyRequestsK}k`,
      title: `Multi-Provider Gateway Failover (${strategy} routing)`,
      sourceTool: "Ops Studio Gateway Failover",
      sourcePath: "/studio?view=failover",
      monthlyImpactUsd: impact,
      implementationCostUsd: 4_500,
      category: impact > 0 ? "savings" : "risk-avoidance",
      notes: `Success rate ${result.successRatePct}% · avg ${result.weightedAvgLatencyMs}ms (p95 ${result.p95LatencyMs}ms) · ${monthlyRequestsK}k req/mo on Dec 2026 pricing (EDP -${profile.enterpriseDiscountPct}%).`,
    });
    setAddedTray(true);
    window.setTimeout(() => setAddedTray(false), 1800);
  };

  const chartData = result.endpoints.map((ep) => ({
    name: ep.displayName.replace(/^(Claude|Gemini|GPT-)\s*/i, (m) => m),
    sharePct: ep.routedSharePct,
    monthlyCostUsd: Math.round(ep.monthlyCostUsd),
    health: ep.health,
  }));

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="m-0 text-xs text-muted-foreground">
              <span>Ops Studio</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Gateway Resilience &amp; Failover</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono">Pricing verified {PRICING_REVIEWED_DATE}</span>
            </p>
            <h2 className="mt-1 m-0 text-xl font-bold tracking-tight text-foreground">
              Multi-Provider Gateway Routing &amp; Failover Simulator
            </h2>
            <p className="mt-1 m-0 max-w-2xl text-sm text-muted-foreground">
              Simulate deterministic circuit-breaker failover and routing across verified December
              2026 hosted models, using your active workspace cache rate ({profile.cacheHitRatePct}
              %) and EDP discount (-{profile.enterpriseDiscountPct}%).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowYaml((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showYaml ? "Hide LiteLLM YAML" : "Preview LiteLLM YAML"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyYaml()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              {copiedYaml ? (
                <Check className="h-3.5 w-3.5 text-saving" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedYaml ? "Copied YAML" : "Copy YAML"}</span>
            </button>
            <button
              type="button"
              onClick={handlePushToTray}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary/90"
            >
              {addedTray ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{addedTray ? "Pushed to Tray" : "Push to Case Tray"}</span>
            </button>
          </div>
        </div>

        {/* 2x2 Mobile / 4-col Desktop Tabular KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Routed Success SLA</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.successRatePct >= 99.5 ? "text-saving" : "text-risk"
              }`}
            >
              {result.successRatePct.toFixed(1)}%
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {result.droppedRequests === 0
                ? `${result.failoverSharePct}% failover diverted`
                : `${result.droppedRequests.toLocaleString()} req dropped`}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Weighted Latency (p50 / p95)</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {result.weightedAvgLatencyMs}ms
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              p95 {result.p95LatencyMs}ms · SLA {maxLatencyThresholdMs}ms
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Monthly Routed Spend</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {formatMoney(result.monthlyRoutedCostUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              vs {formatMoney(result.singlePrimaryBaselineUsd, { maximumFractionDigits: 0 })}{" "}
              single-primary
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Net Monthly Arbitrage</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
              }`}
            >
              {result.monthlySavingsUsd >= 0 ? "+" : ""}
              {formatMoney(result.monthlySavingsUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {result.slaMet ? "Latency & uptime SLA met" : "Adjust pool or SLA cap"}
            </div>
          </div>
        </div>

        {/* Interactive Policy Controls */}
        <div className="mt-5 grid gap-4 border-t border-border pt-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Monthly Traffic</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {monthlyRequestsK.toLocaleString()}k req
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={5000}
              step={50}
              value={monthlyRequestsK}
              onChange={(e) => setMonthlyRequestsK(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Avg Prompt (In / Out)</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {avgInputTokens} / {avgOutputTokens}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={100}
                max={200000}
                step={100}
                aria-label="Average input tokens"
                value={avgInputTokens}
                onChange={(e) => setAvgInputTokens(Math.max(100, Number(e.target.value) || 100))}
                className="min-h-9 rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground"
              />
              <input
                type="number"
                min={50}
                max={32000}
                step={50}
                aria-label="Average output tokens"
                value={avgOutputTokens}
                onChange={(e) => setAvgOutputTokens(Math.max(50, Number(e.target.value) || 50))}
                className="min-h-9 rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Max Latency / Breaker Load</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {maxLatencyThresholdMs}ms · {circuitBreakerLoadPct}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="range"
                min={200}
                max={900}
                step={25}
                aria-label="Max latency threshold ms"
                value={maxLatencyThresholdMs}
                onChange={(e) => setMaxLatencyThresholdMs(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
              <input
                type="range"
                min={60}
                max={95}
                step={5}
                aria-label="Circuit breaker load percent"
                value={circuitBreakerLoadPct}
                onChange={(e) => setCircuitBreakerLoadPct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs text-muted-foreground">Routing Policy</span>
            <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-1 p-1">
              {STRATEGY_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStrategy(opt.id)}
                  className={`min-h-8 flex-1 rounded-md px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    strategy === opt.id
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Chart + Endpoint Table */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="m-0 text-sm font-semibold text-foreground">
                Routed Traffic Distribution (%)
              </h3>
              <p className="m-0 text-xs text-muted-foreground">
                Live share diverted by strategy &amp; breaker state
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEndpoints(DEFAULT_GATEWAY_ENDPOINTS.map((e) => ({ ...e })))}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 8, right: 16 }}>
                <CartesianGrid stroke={t.grid} horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={118}
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={t.tooltip}
                  formatter={(value: number) => [`${value}%`, "Routed share"]}
                />
                <Bar dataKey="sharePct" radius={[0, 4, 4, 0]}>
                  {chartData.map((entry, idx) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.health === "outage"
                          ? t.risk
                          : entry.health === "degraded"
                            ? t.money
                            : t.series[idx % t.series.length]
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-sm font-semibold text-foreground">
                Upstream Provider Endpoints
              </h3>
              <p className="m-0 text-xs text-muted-foreground">
                Click any health button to inject degraded latency or full provider outage
              </p>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              {result.endpoints.length} endpoints · Dec 2026 rates
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2.5 pr-3 font-medium">Model (pricing.json)</th>
                  <th className="py-2.5 px-2 font-medium">Region</th>
                  <th className="py-2.5 px-2 text-right font-medium">Eff. Latency</th>
                  <th className="py-2.5 px-2 text-right font-medium">Blended / 1M</th>
                  <th className="py-2.5 px-2 text-right font-medium">Share</th>
                  <th className="py-2.5 pl-2 text-right font-medium">Health State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {result.endpoints.map((ep) => (
                  <tr key={ep.id} className="hover:bg-surface-1/70 transition-colors">
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`Select model for ${ep.region}`}
                        value={ep.modelId}
                        onChange={(e) => updateModel(ep.id, e.target.value)}
                        className="min-h-8 max-w-[190px] rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground"
                      >
                        {hostedModels.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName} (${m.inputPerMtok}/${m.outputPerMtok})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2 font-mono text-muted-foreground whitespace-nowrap">
                      {ep.region}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                      {ep.health === "outage" ? "—" : `${ep.effectiveLatencyMs}ms`}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                      {formatMoney(ep.blendedPerMtokUsd, { maximumFractionDigits: 2 })}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-foreground whitespace-nowrap">
                      {ep.routedSharePct.toFixed(0)}%
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => cycleHealth(ep.id)}
                        className={`inline-flex min-h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                          ep.health === "healthy"
                            ? "border-saving/40 bg-saving-fill text-saving"
                            : ep.health === "degraded"
                              ? "border-money/40 bg-surface-1 text-money-text"
                              : "border-risk/40 bg-surface-1 text-risk"
                        }`}
                      >
                        {ep.health === "healthy" ? (
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {ep.health === "healthy"
                            ? "Healthy"
                            : ep.health === "degraded"
                              ? "Degraded"
                              : "Outage"}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showYaml && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Generated LiteLLM Proxy Failover Policy (YAML)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyYaml()}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-foreground hover:border-primary/50"
            >
              {copiedYaml ? (
                <Check className="h-3.5 w-3.5 text-saving" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedYaml ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-surface-1 p-3.5 font-mono text-xs text-foreground">
            {yamlConfig}
          </pre>
        </div>
      )}
    </section>
  );
}

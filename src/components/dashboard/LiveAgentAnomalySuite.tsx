import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  StepForward,
  Trash2,
} from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DEFAULT_CIRCUIT_BREAKER_RULES,
  buildWebhookPayloadPreview,
  type CircuitAction,
  type CircuitBreakerRule,
  type CircuitMetricKey,
  type WebhookTargetFormat,
} from "@/lib/circuit-breaker-rules";
import {
  SWARM_FAULT_PRESETS,
  buildInitialSwarmTrace,
  simulateSwarmTick,
  type SwarmFaultPreset,
  type SwarmTickRecord,
} from "@/lib/multi-agent-stream";
import { saveTokenRun } from "@/lib/token-tracker-storage";
import { convertFromUsd } from "@/lib/workspace-context";
import { hostedModelOptions } from "@/tokenops/data";

const METRIC_LABELS: Record<CircuitMetricKey, string> = {
  tokens_per_min: "Token velocity (tok/m)",
  cost_per_min_usd: "Spend burn ($/m)",
  cache_hit_pct: "Cache hit rate (%)",
  agent_loop_turns: "Agent loop turns",
  context_tokens: "Peak context tokens",
};

const ACTION_LABELS: Record<CircuitAction, string> = {
  webhook_alert: "Webhook Alert Only",
  throttle_50: "Throttle Traffic 50%",
  fallback_utility_model: "Fallback Utility Tier",
  halt_circuit: "Halt Circuit (429)",
};

const WEBHOOK_TABS: readonly { id: WebhookTargetFormat; label: string; ext: string }[] = [
  { id: "slack", label: "Slack Block Kit", ext: "json" },
  { id: "pagerduty", label: "PagerDuty Events v2", ext: "json" },
  { id: "generic_json", label: "Generic Webhook JSON", ext: "json" },
  { id: "envoy_yaml", label: "Envoy AI Gateway YAML", ext: "yaml" },
];

type RuleStatusFilter = "all" | "tripped" | "warning" | "nominal" | "disabled";

export function LiveAgentAnomalySuite() {
  const { profile, updateProfile, formatMoney, formatRate } = useWorkspace();
  const chart = useChartTheme();

  const pricedModels = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);
  const [modelId, setModelId] = useState(
    () => pricedModels.find((m) => m.inputPrice >= 2)?.id ?? pricedModels[0]?.id ?? "",
  );
  const [faultPreset, setFaultPreset] = useState<SwarmFaultPreset>("runaway-loop");
  const [concurrentWorkflows, setConcurrentWorkflows] = useState(18);
  const [streaming, setStreaming] = useState(false);

  const [ruleStatusFilter, setRuleStatusFilter] = useState<RuleStatusFilter>("all");
  const [ruleQuery, setRuleQuery] = useState("");
  const [webhookFormat, setWebhookFormat] = useState<WebhookTargetFormat>("slack");
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [savedNotice, setSavedNotice] = useState("");

  // Add-rule draft state
  const [newRuleName, setNewRuleName] = useState("");
  const [newRuleMetric, setNewRuleMetric] = useState<CircuitMetricKey>("cost_per_min_usd");
  const [newRuleThreshold, setNewRuleThreshold] = useState(3.5);
  const [newRuleAction, setNewRuleAction] = useState<CircuitAction>("fallback_utility_model");
  const [newRuleTarget, setNewRuleTarget] = useState("#ai-finops-alerts");

  const activeModel = useMemo(
    () => pricedModels.find((m) => m.id === modelId) ?? pricedModels[0],
    [pricedModels, modelId],
  );

  const simConfig = useMemo(
    () => ({
      orgName: profile.orgName,
      modelName: activeModel?.name ?? "Claude Sonnet 4.6",
      inputPricePerMtok: activeModel?.inputPrice ?? 3,
      cachedInputPricePerMtok: activeModel?.cachedInputPrice ?? 0.3,
      outputPricePerMtok: activeModel?.outputPrice ?? 15,
      longContextThreshold: activeModel?.longContextThreshold ?? null,
      longContextInputPrice: activeModel?.longContextInputPrice ?? null,
      longContextOutputPrice: activeModel?.longContextOutputPrice ?? null,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
      concurrentWorkflows,
      faultPreset,
    }),
    [profile.orgName, profile.enterpriseDiscountPct, activeModel, concurrentWorkflows, faultPreset],
  );

  const [ticks, setTicks] = useState<SwarmTickRecord[]>(() =>
    buildInitialSwarmTrace(12, simConfig, profile.circuitBreakerRules),
  );

  // Re-seed trace whenever user switches preset, model, concurrency, or rules
  useEffect(() => {
    setTicks(buildInitialSwarmTrace(12, simConfig, profile.circuitBreakerRules));
  }, [simConfig, profile.circuitBreakerRules]);

  // Client-side live tick loop when streaming is active
  useEffect(() => {
    if (!streaming) return;
    const timer = window.setInterval(() => {
      setTicks((prev) => {
        const nextTickNumber = (prev[prev.length - 1]?.tick ?? 0) + 1;
        const nextRecord = simulateSwarmTick(
          nextTickNumber,
          simConfig,
          profile.circuitBreakerRules,
        );
        return [...prev.slice(-19), nextRecord];
      });
    }, 1200);
    return () => window.clearInterval(timer);
  }, [streaming, simConfig, profile.circuitBreakerRules]);

  const stepOneTick = () => {
    setTicks((prev) => {
      const nextTickNumber = (prev[prev.length - 1]?.tick ?? 0) + 1;
      const nextRecord = simulateSwarmTick(nextTickNumber, simConfig, profile.circuitBreakerRules);
      return [...prev.slice(-19), nextRecord];
    });
  };

  const resetTrace = () => {
    setStreaming(false);
    setTicks(buildInitialSwarmTrace(12, simConfig, profile.circuitBreakerRules));
  };

  const latest = ticks[ticks.length - 1];
  const totalUnguardedUsd = ticks.reduce((s, t) => s + t.unguardedCostPerMinUsd, 0);
  const totalGuardedUsd = ticks.reduce((s, t) => s + t.guardedCostPerMinUsd, 0);
  const totalSavedUsd = Math.max(0, totalUnguardedUsd - totalGuardedUsd);

  const chartData = useMemo(
    () =>
      ticks.map((pt) => ({
        label: pt.label,
        unguarded: Number(
          convertFromUsd(pt.unguardedCostPerMinUsd, profile.currency, profile.customFxRate).toFixed(
            2,
          ),
        ),
        guarded: Number(
          convertFromUsd(pt.guardedCostPerMinUsd, profile.currency, profile.customFxRate).toFixed(
            2,
          ),
        ),
      })),
    [ticks, profile.currency, profile.customFxRate],
  );

  const filteredRuleEvals = useMemo(() => {
    if (!latest) return [];
    const q = ruleQuery.trim().toLowerCase();
    return latest.evaluation.evaluations.filter((ev) => {
      if (ruleStatusFilter !== "all" && ev.status !== ruleStatusFilter) return false;
      if (!q) return true;
      return (
        ev.rule.name.toLowerCase().includes(q) ||
        ev.rule.webhookTargetLabel.toLowerCase().includes(q) ||
        METRIC_LABELS[ev.rule.metric].toLowerCase().includes(q) ||
        ACTION_LABELS[ev.rule.action].toLowerCase().includes(q)
      );
    });
  }, [latest, ruleStatusFilter, ruleQuery]);

  const webhookPreview = useMemo(() => {
    if (!latest) return "";
    return buildWebhookPayloadPreview(
      webhookFormat,
      {
        orgName: profile.orgName,
        modelName: simConfig.modelName,
        scenarioLabel: SWARM_FAULT_PRESETS.find((p) => p.id === faultPreset)?.label ?? faultPreset,
        tickIndex: latest.tick,
        tokensPerMin: latest.unguardedTokensPerMin,
        costPerMinUsd: latest.unguardedCostPerMinUsd,
        cacheHitPct: latest.cacheHitPct,
        maxAgentLoopTurns: latest.maxAgentLoopTurns,
        peakContextTokens: latest.peakContextTokens,
      },
      latest.evaluation,
    );
  }, [latest, webhookFormat, profile.orgName, simConfig.modelName, faultPreset]);

  const updateRule = (id: string, patch: Partial<CircuitBreakerRule>) => {
    const next = profile.circuitBreakerRules.map((r) => (r.id === id ? { ...r, ...patch } : r));
    updateProfile({ circuitBreakerRules: next });
  };

  const deleteRule = (id: string) => {
    updateProfile({
      circuitBreakerRules: profile.circuitBreakerRules.filter((r) => r.id !== id),
    });
  };

  const addRule = () => {
    const trimmed = newRuleName.trim();
    if (!trimmed) return;
    const operator = newRuleMetric === "cache_hit_pct" ? "lt" : "gt";
    const nextRule: CircuitBreakerRule = {
      id: `cb-${Date.now().toString(36)}`,
      name: trimmed.slice(0, 96),
      metric: newRuleMetric,
      operator,
      threshold: Math.max(0, Number.isFinite(newRuleThreshold) ? newRuleThreshold : 1),
      action: newRuleAction,
      webhookFormat,
      webhookTargetLabel: newRuleTarget.trim().slice(0, 80) || "#ai-finops-alerts",
      enabled: true,
    };
    updateProfile({
      circuitBreakerRules: [...profile.circuitBreakerRules, nextRule],
    });
    setNewRuleName("");
  };

  const resetDefaultRules = () => {
    updateProfile({
      circuitBreakerRules: DEFAULT_CIRCUIT_BREAKER_RULES.map((r) => ({ ...r })),
    });
  };

  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookPreview);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      // Clipboard may be restricted
    }
  };

  const downloadWebhook = () => {
    const meta = WEBHOOK_TABS.find((t) => t.id === webhookFormat) ?? WEBHOOK_TABS[0];
    const mime = meta.ext === "yaml" ? "text/yaml;charset=utf-8" : "application/json;charset=utf-8";
    const blob = new Blob([webhookPreview], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-circuit-breaker-${webhookFormat}.${meta.ext}`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const logSnapshotToTracker = async () => {
    if (!latest) return;
    const now = new Date().toISOString();
    const sumIn = latest.roles.reduce((s, r) => s + r.inputTokens, 0);
    const sumCached = latest.roles.reduce((s, r) => s + r.cachedTokens, 0);
    const sumOut = latest.roles.reduce((s, r) => s + r.outputTokens, 0);
    const ratio =
      latest.unguardedTokensPerMin > 0
        ? latest.guardedTokensPerMin / latest.unguardedTokensPerMin
        : 1;
    try {
      await saveTokenRun({
        id: `swarm-${Date.now().toString(36)}`,
        name: `Swarm Sim · ${SWARM_FAULT_PRESETS.find((p) => p.id === faultPreset)?.label ?? faultPreset}`,
        workload: "multi-agent-swarm",
        runDate: now.slice(0, 10),
        model: simConfig.modelName,
        actual: {
          input: Math.round(sumIn * ratio),
          cachedInput: Math.round(sumCached * ratio),
          output: Math.round(sumOut * ratio),
        },
        baseline: {
          input: sumIn,
          cachedInput: sumCached,
          output: sumOut,
        },
        actualCostUsd: Number(latest.guardedCostPerMinUsd.toFixed(4)),
        baselineCostUsd: Number(latest.unguardedCostPerMinUsd.toFixed(4)),
        baselineMode: "per-run",
        controls:
          latest.evaluation.trippedRules.length > 0
            ? `Circuit breaker: ${latest.evaluation.highestAction} (${latest.evaluation.trippedRules.length} rules tripped)`
            : "Circuit breaker active (nominal)",
        findings: `Simulated ${concurrentWorkflows} concurrent 4-agent workflows (${latest.maxAgentLoopTurns} max turns, ${latest.cacheHitPct.toFixed(1)}% cache hit).`,
        source: "manual",
        createdAt: now,
        updatedAt: now,
      });
      setSavedNotice("Saved guarded swarm snapshot to local Token Tracker.");
      window.setTimeout(() => setSavedNotice(""), 3000);
    } catch {
      setSavedNotice("Unable to access browser IndexedDB storage.");
    }
  };

  if (!latest) return null;

  const trippedCount = latest.evaluation.trippedRules.length;
  const activePresetMeta = SWARM_FAULT_PRESETS.find((p) => p.id === faultPreset);

  return (
    <section id="live-anomaly-suite" aria-labelledby="live-anomaly-suite-heading" className="stack">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1">Real-Time Swarm Simulation &amp; Protection</p>
          <h2 id="live-anomaly-suite-heading" className="m-0 text-2xl font-semibold">
            Multi-agent token simulator &amp; circuit-breaker rules
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Inject live multi-agent fault patterns, observe per-agent token burn from verified{" "}
            <code className="font-mono">data/pricing.json</code> rates, and test automated
            circuit-breaker webhook rules persisted in your browser-local Unified Backup.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setStreaming((prev) => !prev)}
            className="primary-action whitespace-nowrap !py-2 !px-3.5 text-xs"
          >
            {streaming ? (
              <>
                <Pause size={14} aria-hidden="true" />
                <span>Pause Stream</span>
              </>
            ) : (
              <>
                <Play size={14} aria-hidden="true" />
                <span>Start Live Stream</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={stepOneTick}
            className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
          >
            <StepForward size={14} aria-hidden="true" />
            <span>Step +1m</span>
          </button>
          <button
            type="button"
            onClick={resetTrace}
            className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset Trace</span>
          </button>
          <button
            type="button"
            onClick={() => void logSnapshotToTracker()}
            className="secondary-action whitespace-nowrap !py-2 !px-3 text-xs"
          >
            <Save size={14} aria-hidden="true" />
            <span>Log to Tracker</span>
          </button>
        </div>
      </div>

      {savedNotice && (
        <p className="m-0 text-xs font-medium text-saving" role="status">
          {savedNotice}
        </p>
      )}

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div
            className="filter-tabs"
            role="tablist"
            aria-label="Select multi-agent fault simulation scenario"
          >
            {SWARM_FAULT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={faultPreset === preset.id}
                onClick={() => setFaultPreset(preset.id)}
                className={`filter-tab whitespace-nowrap ${faultPreset === preset.id ? "active" : ""}`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
            <label className="flex items-center gap-2 text-muted-foreground">
              <span>Model</span>
              <select
                value={activeModel?.id ?? ""}
                onChange={(e) => setModelId(e.target.value)}
                className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs text-foreground"
              >
                {pricedModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({formatRate(m.inputPrice)}/{formatRate(m.outputPrice)})
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-muted-foreground">
              <span>Swarms ({concurrentWorkflows})</span>
              <input
                type="range"
                min={2}
                max={60}
                value={concurrentWorkflows}
                onChange={(e) => setConcurrentWorkflows(Number(e.target.value))}
                className="w-28 accent-primary"
              />
            </label>
          </div>
        </div>

        {activePresetMeta && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{activePresetMeta.summary}</span>
            <span className="font-mono tabular-nums">
              Tick {latest.label} · Enforcement:{" "}
              <strong
                className={
                  latest.evaluation.circuitHalted
                    ? "text-risk"
                    : trippedCount > 0
                      ? "text-money-text"
                      : "text-saving"
                }
              >
                {latest.evaluation.highestAction === "none"
                  ? "NOMINAL"
                  : ACTION_LABELS[latest.evaluation.highestAction]}
              </strong>
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 border-y border-border py-4 tabular-nums sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted-foreground">Unguarded burn rate</div>
            <div className="mt-1 font-mono text-xl font-semibold text-risk">
              {formatMoney(latest.unguardedCostPerMinUsd, { maximumFractionDigits: 2 })}/m
            </div>
            <div className="text-xs text-muted-foreground">
              {latest.unguardedTokensPerMin.toLocaleString("en-US")} tok/m
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Breaker-guarded burn</div>
            <div className="mt-1 font-mono text-xl font-semibold text-saving">
              {formatMoney(latest.guardedCostPerMinUsd, { maximumFractionDigits: 2 })}/m
            </div>
            <div className="text-xs text-muted-foreground">
              {latest.guardedTokensPerMin.toLocaleString("en-US")} tok/m
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Avoided burn (window)</div>
            <div className="mt-1 font-mono text-xl font-semibold text-money-text">
              {formatMoney(totalSavedUsd, { maximumFractionDigits: 2 })}
            </div>
            <div className="text-xs text-muted-foreground">{ticks.length}-minute rolling trace</div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Active breaker status</div>
            <div
              className={`mt-1 flex items-center gap-1.5 font-mono text-xl font-semibold ${
                trippedCount > 0 ? "text-risk" : "text-saving"
              }`}
            >
              {trippedCount > 0 ? (
                <ShieldAlert size={18} aria-hidden="true" />
              ) : (
                <Activity size={18} aria-hidden="true" />
              )}
              <span>
                {trippedCount} / {profile.circuitBreakerRules.filter((r) => r.enabled).length}{" "}
                tripped
              </span>
            </div>
            <div className="text-xs text-muted-foreground">
              Cache {latest.cacheHitPct.toFixed(0)}% · Max {latest.maxAgentLoopTurns} turns
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h3 className="m-0 text-sm font-semibold text-foreground">
              Per-minute swarm burn: Unguarded vs. Circuit-Breaker Guarded ({profile.currency})
            </h3>
            <div className="mt-3 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData}>
                  <CartesianGrid stroke={chart.grid} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={chart.axis}
                    tick={{ fill: chart.axis, fontSize: 11 }}
                  />
                  <YAxis stroke={chart.axis} tick={{ fill: chart.axis, fontSize: 11 }} />
                  <Tooltip contentStyle={chart.tooltip} />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Area
                    type="monotone"
                    dataKey="unguarded"
                    name={`Unguarded (${profile.currency}/m)`}
                    stroke={chart.risk}
                    fill={chart.risk}
                    fillOpacity={0.14}
                  />
                  <Line
                    type="monotone"
                    dataKey="guarded"
                    name={`Circuit-Guarded (${profile.currency}/m)`}
                    stroke={chart.saving}
                    strokeWidth={2.5}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5">
            <h3 className="m-0 text-sm font-semibold text-foreground">
              4-Agent DAG token attribution (current tick)
            </h3>
            <div className="mt-3 overflow-x-auto rounded-lg border border-border">
              <table className="w-full border-collapse text-left text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-border bg-surface-1 text-muted-foreground">
                    <th className="px-3 py-2.5 font-semibold text-foreground">Agent Role</th>
                    <th className="px-3 py-2.5 text-right font-semibold text-foreground">Input</th>
                    <th className="px-3 py-2.5 text-right font-semibold text-foreground">Output</th>
                    <th className="px-3 py-2.5 text-right font-semibold text-foreground">
                      Burn / m
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {latest.roles.map((role) => (
                    <tr key={role.role} className="border-b border-border last:border-b-0">
                      <td className="px-3 py-2.5">
                        <strong className="block text-foreground">{role.role}</strong>
                        <span className="text-muted-foreground">{role.turns} turns</span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">
                        {Math.round(role.inputTokens / 1000).toLocaleString("en-US")}K
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-foreground">
                        {Math.round(role.outputTokens / 1000).toLocaleString("en-US")}K
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-money-text">
                        {formatMoney(role.costUsd, { maximumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div id="circuit-breaker-rules" className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <div>
              <h3 className="m-0 text-base font-semibold text-foreground">
                Automated circuit-breaker &amp; webhook rules
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Saved locally on this device and included in Unified JSON Backup &amp; Restore.
              </p>
            </div>
            <button
              type="button"
              onClick={resetDefaultRules}
              className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Restore defaults</span>
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="filter-tabs" role="tablist" aria-label="Filter circuit breaker rules">
              {(
                [
                  { id: "all", label: `All (${latest.evaluation.evaluations.length})` },
                  { id: "tripped", label: `Tripped (${latest.evaluation.trippedRules.length})` },
                  { id: "warning", label: `Warning (${latest.evaluation.warningRules.length})` },
                  { id: "nominal", label: "Nominal" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={ruleStatusFilter === tab.id}
                  onClick={() => setRuleStatusFilter(tab.id)}
                  className={`filter-tab whitespace-nowrap ${ruleStatusFilter === tab.id ? "active" : ""}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="relative min-w-[180px] flex-1 sm:max-w-[220px]">
              <Search
                size={13}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={ruleQuery}
                onChange={(e) => setRuleQuery(e.target.value)}
                placeholder="Filter rules..."
                aria-label="Filter circuit breaker rules"
                className="w-full rounded-md border border-border bg-surface-1 py-1.5 pr-2.5 pl-8 text-xs text-foreground"
              />
            </div>
          </div>

          <div className="mt-3 overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-1 text-muted-foreground">
                  <th className="p-2.5 font-semibold text-foreground">On</th>
                  <th className="p-2.5 font-semibold text-foreground">Rule &amp; Metric</th>
                  <th className="p-2.5 font-semibold text-foreground">Threshold</th>
                  <th className="p-2.5 font-semibold text-foreground">Action &amp; Route</th>
                  <th className="p-2.5 font-semibold text-foreground">Status</th>
                  <th className="p-2.5 text-right font-semibold text-foreground">Remove</th>
                </tr>
              </thead>
              <tbody>
                {filteredRuleEvals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-4 text-center text-muted-foreground">
                      No rules match your current filter.
                    </td>
                  </tr>
                ) : (
                  filteredRuleEvals.map((ev) => (
                    <tr
                      key={ev.rule.id}
                      className="border-b border-border align-middle last:border-b-0"
                    >
                      <td className="p-2.5">
                        <input
                          type="checkbox"
                          checked={ev.rule.enabled}
                          onChange={(e) => updateRule(ev.rule.id, { enabled: e.target.checked })}
                          aria-label={`Toggle ${ev.rule.name}`}
                          className="h-4 w-4 accent-primary"
                        />
                      </td>
                      <td className="p-2.5">
                        <strong className="block text-foreground">{ev.rule.name}</strong>
                        <span className="text-muted-foreground">
                          {METRIC_LABELS[ev.rule.metric]} · now {ev.observedDisplay}
                        </span>
                      </td>
                      <td className="p-2.5">
                        <div className="flex items-center gap-1 font-mono">
                          <span className="text-muted-foreground">
                            {ev.rule.operator === "gt" ? ">" : "<"}
                          </span>
                          <input
                            type="number"
                            step={ev.rule.metric === "cost_per_min_usd" ? 0.5 : 1}
                            value={ev.rule.threshold}
                            onChange={(e) =>
                              updateRule(ev.rule.id, {
                                threshold: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            aria-label={`Threshold for ${ev.rule.name}`}
                            className="w-24 rounded border border-border bg-surface-1 px-2 py-1 font-mono text-xs text-foreground"
                          />
                        </div>
                      </td>
                      <td className="p-2.5">
                        <select
                          value={ev.rule.action}
                          onChange={(e) =>
                            updateRule(ev.rule.id, { action: e.target.value as CircuitAction })
                          }
                          aria-label={`Action for ${ev.rule.name}`}
                          className="w-full rounded border border-border bg-surface-1 px-2 py-1 text-xs text-foreground"
                        >
                          {Object.entries(ACTION_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                        <span className="mt-1 block text-muted-foreground">
                          {ev.rule.webhookTargetLabel}
                        </span>
                      </td>
                      <td className="p-2.5">
                        {ev.status === "tripped" ? (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-risk">
                            <AlertTriangle size={13} aria-hidden="true" />
                            <span>TRIPPED</span>
                          </span>
                        ) : ev.status === "warning" ? (
                          <span className="font-mono font-semibold text-money-text">WARNING</span>
                        ) : ev.status === "disabled" ? (
                          <span className="font-mono text-muted-foreground">OFF</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-saving">
                            <CheckCircle2 size={13} aria-hidden="true" />
                            <span>OK</span>
                          </span>
                        )}
                      </td>
                      <td className="p-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => deleteRule(ev.rule.id)}
                          aria-label={`Delete ${ev.rule.name}`}
                          className="secondary-action !p-1.5 text-risk"
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 grid gap-2 border-t border-border pt-4 text-xs sm:grid-cols-12">
            <input
              type="text"
              value={newRuleName}
              onChange={(e) => setNewRuleName(e.target.value)}
              placeholder="New breaker rule name (e.g. Support swarm cap)"
              aria-label="New circuit breaker rule name"
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-foreground sm:col-span-4"
            />
            <select
              value={newRuleMetric}
              onChange={(e) => setNewRuleMetric(e.target.value as CircuitMetricKey)}
              aria-label="New rule metric"
              className="rounded-md border border-border bg-surface-1 px-2 py-2 text-foreground sm:col-span-3"
            >
              {Object.entries(METRIC_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="number"
              step={0.5}
              value={newRuleThreshold}
              onChange={(e) => setNewRuleThreshold(Number(e.target.value) || 0)}
              aria-label="New rule threshold"
              className="rounded-md border border-border bg-surface-1 px-2 py-2 font-mono text-foreground sm:col-span-2"
            />
            <select
              value={newRuleAction}
              onChange={(e) => setNewRuleAction(e.target.value as CircuitAction)}
              aria-label="New rule action"
              className="rounded-md border border-border bg-surface-1 px-2 py-2 text-foreground sm:col-span-3"
            >
              {Object.entries(ACTION_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newRuleTarget}
              onChange={(e) => setNewRuleTarget(e.target.value)}
              placeholder="Target channel / service (e.g. #ai-finops)"
              aria-label="Webhook target label"
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-foreground sm:col-span-8"
            />
            <button
              type="button"
              onClick={addRule}
              disabled={!newRuleName.trim()}
              className="primary-action justify-center whitespace-nowrap !py-2 !px-3 text-xs sm:col-span-4"
            >
              <Plus size={14} aria-hidden="true" />
              <span>Add Breaker Rule</span>
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <h3 className="m-0 text-base font-semibold text-foreground">
                Webhook &amp; gateway enforcement payload
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Live preview generated locally — no external requests sent.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyWebhook()}
                className="secondary-action whitespace-nowrap !py-1.5 !px-2.5 text-xs"
              >
                {copiedWebhook ? (
                  <>
                    <Check size={13} className="text-saving" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={downloadWebhook}
                className="primary-action whitespace-nowrap !py-1.5 !px-2.5 text-xs"
              >
                <Download size={13} aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          <div className="filter-tabs" role="tablist" aria-label="Webhook payload format">
            {WEBHOOK_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={webhookFormat === tab.id}
                onClick={() => setWebhookFormat(tab.id)}
                className={`filter-tab whitespace-nowrap ${webhookFormat === tab.id ? "active" : ""}`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <pre className="m-0 max-h-[380px] flex-1 overflow-auto rounded-lg border border-border bg-surface-1 p-3.5 font-mono text-xs leading-5 text-foreground">
            <code>{webhookPreview}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}

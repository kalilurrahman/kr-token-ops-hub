import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Briefcase, Check, Cpu, Link2, RotateCcw, X } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DEFAULT_AGENTIC_GATEWAY_INPUT,
  simulateAgenticGateway,
  type AgenticGatewayInput,
} from "@/lib/agentic-gateway";
import {
  TOOL_HANDOFF_EVENT,
  consumeGatewaySimHandoff,
  saveDeployConfigHandoff,
  type GatewaySimHandoffPayload,
} from "@/lib/tool-handoff";
import { buildShareableToolUrl, readScenarioFromWindow } from "@/lib/url-scenario-state";

export function AgenticGatewaySimulatorPanel() {
  const navigate = useNavigate();
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<AgenticGatewayInput>({
    ...DEFAULT_AGENTIC_GATEWAY_INPUT,
  });
  const [added, setAdded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [handoffNote, setHandoffNote] = useState<string | null>(null);

  useEffect(() => {
    const shared = readScenarioFromWindow("gw", (raw) => {
      const patch: Partial<AgenticGatewayInput> = {};
      if (typeof raw.tc === "number" && Number.isFinite(raw.tc))
        patch.tenantsCount = Math.min(100, Math.max(1, Math.round(raw.tc)));
      if (typeof raw.rpm === "number" && Number.isFinite(raw.rpm))
        patch.avgRequestsPerMinutePerTenant = Math.max(1, raw.rpm);
      if (typeof raw.sp === "number" && Number.isFinite(raw.sp))
        patch.spikeArrivalMultiplier = Math.min(10, Math.max(1, raw.sp));
      if (typeof raw.cb === "number" && Number.isFinite(raw.cb))
        patch.circuitBreakerThresholdUsdPerMinute = Math.max(0.1, raw.cb);
      if (typeof raw.fb === "boolean") patch.autoFallbackEnabled = raw.fb;
      return Object.keys(patch).length > 0 ? patch : null;
    });
    if (shared) {
      setInput((prev) => ({ ...prev, ...shared }));
      setHandoffNote("Loaded shared Gateway Simulator parameters from URL.");
    }
  }, []);

  const handleCopyShareLink = async () => {
    const currentParams = new URLSearchParams(window.location.search);
    const tabParam =
      currentParams.get("tab") ??
      (window.location.pathname === "/dashboard" ? "gateway" : undefined);
    const url = buildShareableToolUrl({
      origin: window.location.origin,
      pathname: window.location.pathname,
      query: tabParam ? { tab: tabParam } : undefined,
      hash: "agentic-gateway",
      paramKey: "gw",
      payload: {
        tc: input.tenantsCount,
        rpm: input.avgRequestsPerMinutePerTenant,
        sp: input.spikeArrivalMultiplier,
        cb: input.circuitBreakerThresholdUsdPerMinute,
        fb: input.autoFallbackEnabled,
      },
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  useEffect(() => {
    const apply = (payload: GatewaySimHandoffPayload | null) => {
      if (!payload) return;
      setInput((prev) => ({
        ...prev,
        ...(payload.avgInputTokensPerReq !== undefined
          ? { avgInputTokensPerReq: payload.avgInputTokensPerReq }
          : {}),
        ...(payload.avgOutputTokensPerReq !== undefined
          ? { avgOutputTokensPerReq: payload.avgOutputTokensPerReq }
          : {}),
        ...(payload.circuitBreakerThresholdUsdPerMinute !== undefined
          ? { circuitBreakerThresholdUsdPerMinute: payload.circuitBreakerThresholdUsdPerMinute }
          : {}),
        ...(payload.tenantsCount !== undefined ? { tenantsCount: payload.tenantsCount } : {}),
      }));
      setHandoffNote(`Loaded token & breaker profile from ${payload.sourceLabel}.`);
    };
    apply(consumeGatewaySimHandoff());
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<{ target?: string }>).detail;
      if (detail?.target === "gateway-sim") apply(consumeGatewaySimHandoff());
    };
    window.addEventListener(TOOL_HANDOFF_EVENT, listener);
    return () => window.removeEventListener(TOOL_HANDOFF_EVENT, listener);
  }, []);

  const result = useMemo(() => simulateAgenticGateway(input), [input]);

  const chartData = useMemo(
    () =>
      result.tenants.slice(0, 8).map((tenant) => ({
        tenant: tenant.name.split(" ")[0],
        Baseline: Math.round(tenant.monthlySpendUsd),
        Optimized: Math.round(tenant.monthlySpendUsd - tenant.savingsUsd),
      })),
    [result.tenants],
  );

  const updateNum = (key: keyof AgenticGatewayInput, value: string, min = 0, max?: number) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const bounded = max !== undefined ? Math.min(max, Math.max(min, n)) : Math.max(min, n);
    setInput((prev) => ({ ...prev, [key]: bounded }));
  };

  const handleAddToTray = () => {
    if (result.monthlySavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "agentic-gateway-circuit-breaker",
      title: "Agentic Multi-Tenant Gateway & Real-Time Circuit Breaker",
      sourceTool: "Agentic Gateway Simulator",
      sourcePath: "/dashboard#agentic-gateway",
      monthlyImpactUsd: Math.round(result.monthlySavingsUsd),
      implementationCostUsd: 3_500,
      category: "risk-avoidance",
      notes: `Mitigates ${result.trippedBreakerCount} noisy-neighbor surge events across ${input.tenantsCount} tenants with ${input.autoFallbackEnabled ? "auto-fallback" : "throttling"}.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  const handleExportGatewayYaml = () => {
    saveDeployConfigHandoff({
      subTab: "gateway",
      sourceLabel: `Agentic Gateway Simulator (${input.tenantsCount} tenants)`,
      breakerUsdPerMin: input.circuitBreakerThresholdUsdPerMinute,
      maxRpmPerTenant: Math.round(
        input.avgRequestsPerMinutePerTenant * input.spikeArrivalMultiplier,
      ),
      monthlyHardCapUsd: Math.max(1_000, result.optimizedMonthlySpendUsd),
      autoFallbackOnTrip: input.autoFallbackEnabled,
    });
    void navigate({ to: "/governance", search: { tab: "deploy" } });
  };

  return (
    <section
      id="agentic-gateway"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="agentic-gateway-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Cpu size={13} aria-hidden="true" />
            <span>Agentic Gateway &amp; Circuit Breaker Simulator</span>
          </div>
          <h2 id="agentic-gateway-heading" className="mt-1 text-xl font-semibold text-foreground">
            Multi-Tenant LLM Gateway with Real-Time Budget Circuit Breaking
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Simulate request arrival surges across autonomous tenants, monitor minute-level cost
            velocity, and enforce automated fallback or rate limiting when circuit breakers trip.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {copiedLink ? (
              <Check size={13} className="text-saving" aria-hidden="true" />
            ) : (
              <Link2 size={13} aria-hidden="true" />
            )}
            <span>{copiedLink ? "Link Copied" : "Share Link"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInput({ ...DEFAULT_AGENTIC_GATEWAY_INPUT });
              setHandoffNote(null);
            }}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={result.monthlySavingsUsd <= 0}
            onClick={handleAddToTray}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={13} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Risk Avoidance to Tray"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportGatewayYaml}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Export Gateway YAML</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      {handoffNote && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-saving/40 bg-saving/10 px-3.5 py-2 text-xs text-saving"
        >
          <span>{handoffNote}</span>
          <button
            type="button"
            onClick={() => setHandoffNote(null)}
            className="inline-flex items-center gap-1 rounded px-2 py-1 hover:bg-saving/15"
          >
            <X size={12} aria-hidden="true" />
            <span>Dismiss</span>
          </button>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Baseline Monthly Spend</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-risk">
            {formatMoney(result.totalMonthlySpendUsd)}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Across {input.tenantsCount} tenants
          </div>
        </div>
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
          <div className="text-xs text-saving">Circuit-Breaker Optimized / mo</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-saving">
            {formatMoney(result.optimizedMonthlySpendUsd)}
          </div>
          <div className="mt-0.5 text-xs text-saving">
            -{result.savingsPct.toFixed(1)}% spend mitigation (
            {formatMoney(result.monthlySavingsUsd)}/mo)
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Surge Breaker Trips / mo</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {result.trippedBreakerCount} tenants
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Exceeded ${input.circuitBreakerThresholdUsdPerMinute.toFixed(2)}/min limit
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Automated Fallback Active</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-money-text">
            {result.fallbackActiveCount} tenants
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Routed to cheap model tier during spikes
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Active Tenants Count
            <input
              type="number"
              min={1}
              max={100}
              value={input.tenantsCount}
              onChange={(e) => updateNum("tenantsCount", e.target.value, 1, 100)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Avg Requests / Min / Tenant
            <input
              type="number"
              min={1}
              value={input.avgRequestsPerMinutePerTenant}
              onChange={(e) => updateNum("avgRequestsPerMinutePerTenant", e.target.value, 1)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Spike Arrival Multiplier
            <input
              type="number"
              step={0.1}
              min={1}
              max={10}
              value={input.spikeArrivalMultiplier}
              onChange={(e) => updateNum("spikeArrivalMultiplier", e.target.value, 1, 10)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Breaker Threshold ($/min)
            <input
              type="number"
              step={0.1}
              min={0.1}
              value={input.circuitBreakerThresholdUsdPerMinute}
              onChange={(e) =>
                updateNum("circuitBreakerThresholdUsdPerMinute", e.target.value, 0.1)
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="sm:col-span-2 inline-flex cursor-pointer items-center gap-2 text-xs text-foreground pt-1">
            <input
              type="checkbox"
              className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
              checked={input.autoFallbackEnabled}
              onChange={(e) =>
                setInput((prev) => ({ ...prev, autoFallbackEnabled: e.target.checked }))
              }
            />
            <span>Enable Automated Fallback to Cheap Model Tier on Breaker Trip</span>
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="h-[250px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="tenant" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="Baseline" name="Baseline Spend ($)" fill={t.baseline} />
                <Bar dataKey="Optimized" name="Breaker Optimized ($)" fill={t.saving} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Tenant ID &amp; Name</th>
              <th className="px-3 py-2 font-medium">Req / Min</th>
              <th className="px-3 py-2 font-medium">Baseline / mo</th>
              <th className="px-3 py-2 font-medium">Gateway Status</th>
              <th className="px-3 py-2 font-medium">Monthly Savings</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {result.tenants.map((row) => (
              <tr key={row.tenantId} className="hover:bg-surface-1/60">
                <td className="px-3 py-2 font-medium text-foreground">
                  {row.name}{" "}
                  <span className="text-[10px] text-muted-foreground">({row.tenantId})</span>
                </td>
                <td className="px-3 py-2 font-mono">{row.rpm} RPM</td>
                <td className="px-3 py-2 font-mono">{formatMoney(row.monthlySpendUsd)}</td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-block rounded border px-2 py-0.5 font-mono text-[11px] font-medium uppercase ${
                      row.status === "fallback"
                        ? "border-saving/40 bg-saving/10 text-saving"
                        : row.status === "throttled"
                          ? "border-money/40 bg-money-fill text-money-text"
                          : "border-border bg-surface-1 text-muted-foreground"
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
                <td className="px-3 py-2 font-mono text-saving">{formatMoney(row.savingsUsd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

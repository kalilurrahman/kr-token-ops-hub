import { useMemo, useState } from "react";
import { Briefcase, Check, ShieldAlert } from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DEFAULT_GATEWAY_RESILIENCE_INPUT,
  simulateGatewayResilience,
  type GatewayResilienceInput,
} from "@/lib/gateway-resilience";

export function GatewayResilienceCalculator() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<GatewayResilienceInput>({
    ...DEFAULT_GATEWAY_RESILIENCE_INPUT,
  });
  const [added, setAdded] = useState(false);

  const result = useMemo(() => simulateGatewayResilience(input), [input]);

  const updateNum = (key: keyof GatewayResilienceInput, value: string) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    setInput((prev) => ({ ...prev, [key]: Math.max(0, n) }));
  };

  const handleAddToTray = () => {
    if (result.monthlySavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "gateway-circuit-breaker-failover",
      title: "Add Gateway Circuit-Breaker & Tiered Fallback",
      sourceTool: "Gateway Resilience Simulator",
      sourcePath: "/calculator#gateway-resilience",
      monthlyImpactUsd: Math.round(result.monthlySavingsUsd),
      implementationCostUsd: 3_000,
      category: "risk-avoidance",
      notes: `Eliminates ${input.primaryErrorRatePct}% 429 retry storms and saves ${result.savingsPct.toFixed(1)}% incl. SLO penalties.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="gateway-resilience"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="gateway-resilience-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <ShieldAlert size={13} aria-hidden="true" />
            <span>Calculator #35 · Reliability &amp; SRE FinOps</span>
          </div>
          <h2
            id="gateway-resilience-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            AI Gateway Failover, 429 Retry-Storm &amp; Latency SLO Simulator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare naive retry-until-timeout against circuit-breaker + fast tiered fallback across
            timeout-billed input waste, cross-region failover surcharges, and p95 latency SLO
            penalties.
          </p>
        </div>

        <button
          type="button"
          disabled={result.monthlySavingsUsd <= 0}
          onClick={handleAddToTray}
          className="secondary-action whitespace-nowrap text-xs"
        >
          {added ? (
            <Check size={13} className="text-saving" aria-hidden="true" />
          ) : (
            <Briefcase size={13} aria-hidden="true" />
          )}
          <span>{added ? "Added to Tray" : "Add Risk Avoidance to Tray"}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            Primary HTTP 429 / 5xx Error Rate ({input.primaryErrorRatePct}%)
            <input
              type="range"
              min={0}
              max={30}
              step={1}
              value={input.primaryErrorRatePct}
              onChange={(e) => updateNum("primaryErrorRatePct", e.target.value)}
              className="accent-primary"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Requests
            <input
              type="number"
              value={input.monthlyRequests}
              onChange={(e) => updateNum("monthlyRequests", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Naive Max Retries
            <input
              type="number"
              min={1}
              max={8}
              value={input.naiveMaxRetries}
              onChange={(e) => updateNum("naiveMaxRetries", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Failover Surcharge (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.failoverSurchargePct}
              onChange={(e) => updateNum("failoverSurchargePct", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Timeout Billed Input (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.timeoutBilledPct}
              onChange={(e) => updateNum("timeoutBilledPct", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Latency SLO Target (s)
            <input
              type="number"
              step={0.5}
              value={input.sloTargetSec}
              onChange={(e) => updateNum("sloTargetSec", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            SLO Penalty ($/1K breach)
            <input
              type="number"
              value={input.sloPenaltyPer1kUsd}
              onChange={(e) => updateNum("sloPenaltyPer1kUsd", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-lg border border-risk/40 bg-risk/10 p-3.5">
              <div className="text-xs text-risk">Naive Retry-All / mo</div>
              <div className="mt-1 font-mono text-xl font-semibold text-risk">
                {formatMoney(result.naiveMonthlyTotalUsd + result.naiveSloPenaltyUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                p95 {result.naiveP95LatencySec.toFixed(1)}s ·{" "}
                {result.naiveEffectiveMultiplier.toFixed(2)}× calls
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Failover + Breaker / mo</div>
              <div className="mt-1 font-mono text-xl font-semibold text-foreground">
                {formatMoney(result.resilientMonthlyTotalUsd + result.resilientSloPenaltyUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                p95 {result.resilientP95LatencySec.toFixed(1)}s ·{" "}
                {result.resilientEffectiveMultiplier.toFixed(2)}× calls
              </div>
            </div>
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
              <div className="text-xs text-saving">Monthly Savings</div>
              <div className="mt-1 font-mono text-xl font-semibold text-saving">
                {formatMoney(result.monthlySavingsUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {result.savingsPct.toFixed(1)}% storm reduction
              </div>
            </div>
          </div>

          <div className="h-[235px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.sensitivityCurve}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis
                  dataKey="errorRatePct"
                  stroke={t.axis}
                  tick={{ fill: t.axis, fontSize: 12 }}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="naiveMonthlyUsd"
                  name="Naive Retry-All ($)"
                  stroke={t.baseline}
                  strokeWidth={2.5}
                />
                <Line
                  type="monotone"
                  dataKey="resilientMonthlyUsd"
                  name="Circuit-Breaker + Fallback ($)"
                  stroke={t.saving}
                  strokeWidth={2.5}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}

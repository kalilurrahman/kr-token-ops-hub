import { useMemo, useState } from "react";
import { Briefcase, Check, Code2, RotateCcw } from "lucide-react";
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
  DEFAULT_CODING_AGENT_ROI_INPUT,
  evaluateCodingAgentRoi,
  type CodingAgentRoiInput,
} from "@/lib/coding-agent-economics";

const STRATEGY_LABELS: Record<"flat-seats" | "api-byok" | "hybrid", string> = {
  "flat-seats": "Flat Seat Licenses",
  "api-byok": "Cached & Routed API BYOK",
  hybrid: "Hybrid Seat + BYOK",
};

export function CodingAgentRoiCalculator() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<CodingAgentRoiInput>({
    ...DEFAULT_CODING_AGENT_ROI_INPUT,
  });
  const [added, setAdded] = useState(false);

  const result = useMemo(() => evaluateCodingAgentRoi(input), [input]);

  const chartData = useMemo(
    () => [
      {
        strategy: "Flat Seats",
        MonthlyUsd: Math.round(result.flatSeatsMonthlyUsd),
      },
      {
        strategy: "Unoptimized BYOK",
        MonthlyUsd: Math.round(result.rawByokMonthlyUsd),
      },
      {
        strategy: "Cached + Routed BYOK",
        MonthlyUsd: Math.round(result.optimizedByokMonthlyUsd),
      },
      {
        strategy: "Hybrid Seat + BYOK",
        MonthlyUsd: Math.round(result.hybridMonthlyUsd),
      },
    ],
    [result],
  );

  const updateNum = (key: keyof CodingAgentRoiInput, value: string, max?: number) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const bounded = max !== undefined ? Math.min(max, Math.max(0, n)) : Math.max(0, n);
    setInput((prev) => ({ ...prev, [key]: bounded }));
  };

  const handleAddToTray = () => {
    if (result.monthlySavingsVsFlatUsd <= 0) return;
    addBusinessCaseItem({
      id: "coding-agent-seat-vs-byok-roi",
      title: `Adopt ${STRATEGY_LABELS[result.winningStrategy]} Across ${result.totalDevs} Engineers`,
      sourceTool: "Coding Agent Seat vs. BYOK Calculator",
      sourcePath: "/calculator#coding-agent-roi",
      monthlyImpactUsd: Math.round(result.monthlySavingsVsFlatUsd),
      implementationCostUsd: 2_500,
      category: "savings",
      notes: `Prompt cache ${input.cacheHitRatePct}% & cheap-tier routing ${input.cheapTierRoutingSharePct}% vs. $${input.seatPriceUsd}/seat baseline.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="coding-agent-roi"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="coding-agent-roi-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Code2 size={13} aria-hidden="true" />
            <span>Calculator #37 · Engineering Coding Agent FinOps</span>
          </div>
          <h2 id="coding-agent-roi-heading" className="mt-1 text-xl font-semibold text-foreground">
            Coding Agent Seat vs. API BYOK ROI Calculator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare flat per-developer coding seat licenses against pure API BYOK and cohort-hybrid
            licensing across heavy CLI/MCP builders, daily IDE users, and occasional reviewers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInput({ ...DEFAULT_CODING_AGENT_ROI_INPUT })}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={result.monthlySavingsVsFlatUsd <= 0}
            onClick={handleAddToTray}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={13} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Savings to Tray"}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Heavy CLI/MCP Devs
            <input
              type="number"
              min={0}
              value={input.heavyAgentDevs}
              onChange={(e) => updateNum("heavyAgentDevs", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Daily IDE Copilot Devs
            <input
              type="number"
              min={0}
              value={input.standardIdeDevs}
              onChange={(e) => updateNum("standardIdeDevs", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Occasional / PR Reviewers
            <input
              type="number"
              min={0}
              value={input.occasionalDevs}
              onChange={(e) => updateNum("occasionalDevs", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Flat Seat Price ($/dev/mo)
            <input
              type="number"
              min={0}
              value={input.seatPriceUsd}
              onChange={(e) => updateNum("seatPriceUsd", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Heavy Seat Overage ($/dev/mo)
            <input
              type="number"
              min={0}
              value={input.heavySeatOverageUsdPerMonth}
              onChange={(e) => updateNum("heavySeatOverageUsdPerMonth", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            BYOK Prompt Cache Hit (%)
            <input
              type="number"
              min={0}
              max={95}
              value={input.cacheHitRatePct}
              onChange={(e) => updateNum("cacheHitRatePct", e.target.value, 95)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Cheap-Tier Routing Share (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.cheapTierRoutingSharePct}
              onChange={(e) => updateNum("cheapTierRoutingSharePct", e.target.value, 100)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Hybrid Standard Seats (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.hybridSeatDevsSharePct}
              onChange={(e) => updateNum("hybridSeatDevsSharePct", e.target.value, 100)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
              <div className="text-xs text-saving">Recommended Licensing</div>
              <div className="mt-1 font-mono text-base font-semibold text-saving">
                {STRATEGY_LABELS[result.winningStrategy]}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatMoney(result.winningMonthlyUsd)}/mo across {result.totalDevs} devs
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Monthly Savings vs. Seats</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.monthlySavingsVsFlatUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatMoney(result.annualSavingsVsFlatUsd)}/yr annualized
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Unoptimized vs. Cached BYOK</div>
              <div className="mt-1 font-mono text-lg font-semibold text-money-text">
                {formatMoney(result.rawByokMonthlyUsd)} →{" "}
                {formatMoney(result.optimizedByokMonthlyUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Cache + mini-model routing impact
              </div>
            </div>
          </div>

          <div className="h-[210px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="strategy" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="MonthlyUsd" name="Monthly Org Spend (USD)" fill={t.series[0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Engineering Cohort</th>
              <th className="px-3 py-2 font-medium">Devs</th>
              <th className="px-3 py-2 font-medium">Flat Seats / mo</th>
              <th className="px-3 py-2 font-medium">Raw BYOK / mo</th>
              <th className="px-3 py-2 font-medium">Cached BYOK / mo</th>
              <th className="px-3 py-2 font-medium">Optimal Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {result.cohorts.map((row) => (
              <tr key={row.cohort} className="hover:bg-surface-1/60">
                <td className="px-3 py-2 font-medium text-foreground">{row.cohort}</td>
                <td className="px-3 py-2 font-mono">{row.devs}</td>
                <td className="px-3 py-2 font-mono">{formatMoney(row.seatMonthlyUsd)}</td>
                <td className="px-3 py-2 font-mono text-risk">
                  {formatMoney(row.rawByokMonthlyUsd)}
                </td>
                <td className="px-3 py-2 font-mono text-saving">
                  {formatMoney(row.optimizedByokMonthlyUsd)}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`inline-block rounded border px-2 py-0.5 font-mono text-[11px] font-medium ${
                      row.recommendedMode === "API BYOK"
                        ? "border-saving/40 bg-saving/10 text-saving"
                        : "border-primary/40 bg-primary/10 text-primary"
                    }`}
                  >
                    {row.recommendedMode}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { useMemo, useState } from "react";
import { Briefcase, Check, FlaskConical } from "lucide-react";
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
  DEFAULT_EVAL_COST_INPUT,
  calculateEvalSuiteCost,
  type EvalCostInput,
} from "@/lib/eval-cost";

export function EvalSuiteCostCalculator() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<EvalCostInput>({ ...DEFAULT_EVAL_COST_INPUT });
  const [added, setAdded] = useState(false);

  const result = useMemo(() => calculateEvalSuiteCost(input), [input]);

  const chartData = useMemo(
    () => [
      {
        label: "Full Frontier / Every PR",
        SystemUnderTest: Math.round(result.baselineSutMonthlyUsd),
        JudgeSpend: Math.round(result.baselineJudgeMonthlyUsd),
      },
      {
        label: "Sampled PR + Cascaded Judge",
        SystemUnderTest: Math.round(result.optimizedSutMonthlyUsd),
        JudgeSpend: Math.round(result.optimizedJudgeMonthlyUsd),
      },
    ],
    [result],
  );

  const updateNum = (key: keyof EvalCostInput, value: string) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    setInput((prev) => ({ ...prev, [key]: Math.max(0, n) }));
  };

  const handleAddToTray = () => {
    if (result.monthlySavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "ci-eval-suite-optimization",
      title: "Sample PR Evals + Cascade LLM-as-a-Judge",
      sourceTool: "CI Eval Suite Cost Estimator",
      sourcePath: "/calculator#eval-suite-cost",
      monthlyImpactUsd: Math.round(result.monthlySavingsUsd),
      implementationCostUsd: 2_000,
      category: "savings",
      notes: `${input.prSampleRatePct}% PR sampling + ${input.cascadedJudgeEnabled ? `${input.escalationRatePct}% escalation cascade` : "single judge"} (${result.savingsPct.toFixed(0)}% cut).`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="eval-suite-cost"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="eval-suite-cost-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <FlaskConical size={13} aria-hidden="true" />
            <span>Calculator #32 · Quality Engineering FinOps</span>
          </div>
          <h2 id="eval-suite-cost-heading" className="mt-1 text-xl font-semibold text-foreground">
            LLM-as-a-Judge &amp; CI Eval Suite Spend Estimator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Quantify hidden evaluation tax from running full golden sets with frontier judges on
            every pull request, and model savings from PR sampling plus two-tier judge cascading.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddToTray}
          disabled={result.monthlySavingsUsd <= 0}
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

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Golden-Set Test Cases
            <input
              type="number"
              value={input.goldenSetCases}
              onChange={(e) => updateNum("goldenSetCases", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            PR Runs / Month
            <input
              type="number"
              value={input.prRunsPerMonth}
              onChange={(e) => updateNum("prRunsPerMonth", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Nightly Full Sweeps / Month
            <input
              type="number"
              value={input.nightlyRunsPerMonth}
              onChange={(e) => updateNum("nightlyRunsPerMonth", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Avg Case Input Tokens
            <input
              type="number"
              value={input.avgCaseInputTokens}
              onChange={(e) => updateNum("avgCaseInputTokens", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            PR Sampling Rate ({input.prSampleRatePct}%)
            <input
              type="range"
              min={5}
              max={100}
              step={5}
              value={input.prSampleRatePct}
              onChange={(e) => updateNum("prSampleRatePct", e.target.value)}
              className="accent-primary"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Judge Escalation Rate ({input.escalationRatePct}%)
            <input
              type="range"
              min={0}
              max={100}
              step={2}
              disabled={!input.cascadedJudgeEnabled}
              value={input.escalationRatePct}
              onChange={(e) => updateNum("escalationRatePct", e.target.value)}
              className="accent-primary"
            />
          </label>
          <label className="flex items-center gap-2 text-xs text-foreground sm:col-span-2">
            <input
              type="checkbox"
              checked={input.cascadedJudgeEnabled}
              onChange={(e) =>
                setInput((prev) => ({ ...prev, cascadedJudgeEnabled: e.target.checked }))
              }
              className="h-4 w-4 accent-primary"
            />
            <span>Enable cheap screener judge before frontier tie-breaker</span>
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Unoptimized Monthly</div>
              <div className="mt-1 font-mono text-xl font-semibold text-risk">
                {formatMoney(result.baselineMonthlyTotalUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatMoney(result.costPerFullSuiteRunUsd, { maximumFractionDigits: 2 })}/full run
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Optimized Monthly</div>
              <div className="mt-1 font-mono text-xl font-semibold text-saving">
                {formatMoney(result.optimizedMonthlyTotalUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatMoney(result.costPerSampledPrRunUsd, { maximumFractionDigits: 2 })}/PR run
              </div>
            </div>
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
              <div className="text-xs text-saving">Monthly Eval Savings</div>
              <div className="mt-1 font-mono text-xl font-semibold text-saving">
                {formatMoney(result.monthlySavingsUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {result.savingsPct.toFixed(1)}% cut · {formatMoney(result.annualSavingsUsd)}/yr
              </div>
            </div>
          </div>

          <div className="h-[230px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="label" stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="SystemUnderTest" name="Target Model ($)" stackId="a" fill={t.money} />
                <Bar dataKey="JudgeSpend" name="LLM Judge ($)" stackId="a" fill={t.saving} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}

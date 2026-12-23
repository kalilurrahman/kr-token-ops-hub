import { useMemo, useState } from "react";
import {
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
import { calculateCascadeRoutingEconomics } from "@/lib/cascade-routing-economics";
import { useChartTheme } from "@/lib/chart-theme";
import { hostedModelOptions } from "@/tokenops/data";

export function CascadeRoutingCalculator() {
  const { profile, formatMoney, formatRate } = useWorkspace();
  const chart = useChartTheme();

  const pricedModels = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);
  const cheapDefault = useMemo(
    () =>
      pricedModels.find((m) => m.tier === "Cheap")?.id ??
      pricedModels[pricedModels.length - 1]?.id ??
      "",
    [pricedModels],
  );
  const frontierDefault = useMemo(
    () => pricedModels.find((m) => m.tier === "Frontier")?.id ?? pricedModels[0]?.id ?? "",
    [pricedModels],
  );

  const [primaryModelId, setPrimaryModelId] = useState(cheapDefault);
  const [frontierModelId, setFrontierModelId] = useState(frontierDefault);
  const [monthlyRequests, setMonthlyRequests] = useState(1_200_000);
  const [avgInputTokens, setAvgInputTokens] = useState(1_800);
  const [avgOutputTokens, setAvgOutputTokens] = useState(420);
  const [cacheHitRatePct, setCacheHitRatePct] = useState<number>(profile.cacheHitRatePct);
  const [confidenceThresholdPct, setConfidenceThresholdPct] = useState(85);
  const [escalationRatePct, setEscalationRatePct] = useState(18);
  const [judgeEnabled, setJudgeEnabled] = useState(true);
  const [judgeTokensPerCall, setJudgeTokensPerCall] = useState(160);

  const primaryModel = useMemo(
    () => pricedModels.find((m) => m.id === primaryModelId) ?? pricedModels[0],
    [pricedModels, primaryModelId],
  );
  const frontierModel = useMemo(
    () => pricedModels.find((m) => m.id === frontierModelId) ?? pricedModels[0],
    [pricedModels, frontierModelId],
  );

  const result = useMemo(() => {
    if (!primaryModel || !frontierModel) return null;
    return calculateCascadeRoutingEconomics({
      primaryModelName: primaryModel.name,
      primaryInputPerMtok: primaryModel.inputPrice,
      primaryCachedInputPerMtok: primaryModel.cachedInputPrice,
      primaryOutputPerMtok: primaryModel.outputPrice,
      frontierModelName: frontierModel.name,
      frontierInputPerMtok: frontierModel.inputPrice,
      frontierCachedInputPerMtok: frontierModel.cachedInputPrice,
      frontierOutputPerMtok: frontierModel.outputPrice,
      monthlyRequests,
      avgInputTokens,
      avgOutputTokens,
      cacheHitRatePct,
      confidenceThresholdPct,
      escalationRatePct,
      judgeEnabled,
      judgeTokensPerCall,
      judgePricePerMtok: primaryModel.inputPrice,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    primaryModel,
    frontierModel,
    monthlyRequests,
    avgInputTokens,
    avgOutputTokens,
    cacheHitRatePct,
    confidenceThresholdPct,
    escalationRatePct,
    judgeEnabled,
    judgeTokensPerCall,
    profile.enterpriseDiscountPct,
  ]);

  if (!primaryModel || !frontierModel || !result) return null;

  return (
    <article id="cascade-tuner" className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Speculative &amp; Confidence Cascade</p>
          <h2 className="text-xl font-semibold text-foreground">
            Confidence-Threshold Cascade Routing Tuner
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Route 100% of traffic through a fast primary model first and escalate only
            low-confidence answers to a frontier tier. Accounts for double-execution cost plus
            optional judge overhead against your{" "}
            {profile.enterpriseDiscountPct > 0 ? `-${profile.enterpriseDiscountPct}% EDP ` : ""}
            rates.
          </p>
        </div>
        <span
          className={`text-xs font-semibold ${result.isCostEffective ? "text-saving" : "text-risk"}`}
        >
          {result.isCostEffective
            ? `Saves ${result.savingsPct.toFixed(1)}% vs always-frontier`
            : "Above break-even escalation ceiling"}
        </span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-5">
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Primary cheap / fast tier ({formatRate(primaryModel.inputPrice)}/
            {formatRate(primaryModel.outputPrice)} per 1M)
            <select
              value={primaryModel.id}
              onChange={(e) => setPrimaryModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {pricedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.provider}) — {m.tier}
                </option>
              ))}
            </select>
          </label>

          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Escalation frontier tier ({formatRate(frontierModel.inputPrice)}/
            {formatRate(frontierModel.outputPrice)} per 1M)
            <select
              value={frontierModel.id}
              onChange={(e) => setFrontierModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {pricedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.provider}) — {m.tier}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Monthly requests
            <input
              type="number"
              min={1_000}
              step={50_000}
              value={monthlyRequests}
              onChange={(e) => setMonthlyRequests(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Cache hit rate (%)
            <input
              type="number"
              min={0}
              max={100}
              value={cacheHitRatePct}
              onChange={(e) =>
                setCacheHitRatePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Avg input tokens
            <input
              type="number"
              min={50}
              step={100}
              value={avgInputTokens}
              onChange={(e) => setAvgInputTokens(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Avg output tokens
            <input
              type="number"
              min={10}
              step={50}
              value={avgOutputTokens}
              onChange={(e) => setAvgOutputTokens(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Confidence threshold ({confidenceThresholdPct}%)
            <input
              type="range"
              min={55}
              max={99}
              value={confidenceThresholdPct}
              onChange={(e) => setConfidenceThresholdPct(Number(e.target.value))}
              className="accent-money-text"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Escalation share ({escalationRatePct}%)
            <input
              type="range"
              min={0}
              max={100}
              value={escalationRatePct}
              onChange={(e) => setEscalationRatePct(Number(e.target.value))}
              className="accent-money-text"
            />
          </label>

          <label className="col-span-2 flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs text-foreground">
            <span>Include lightweight verifier / logprob judge tax</span>
            <input
              type="checkbox"
              checked={judgeEnabled}
              onChange={(e) => setJudgeEnabled(e.target.checked)}
            />
          </label>

          {judgeEnabled && (
            <label className="col-span-2 grid gap-1 text-muted-foreground">
              Judge overhead tokens / request
              <input
                type="number"
                min={10}
                max={2000}
                step={20}
                value={judgeTokensPerCall}
                onChange={(e) => setJudgeTokensPerCall(Math.max(0, Number(e.target.value) || 0))}
                className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
              />
            </label>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 tabular-nums sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Cascaded monthly</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.cascadedMonthlyUsd)}
              </div>
              <div className="text-xs text-muted-foreground">
                {result.impliedCoveragePct}% resolved on primary
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Always-frontier baseline</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.alwaysFrontierMonthlyUsd)}
              </div>
              <div className="text-xs text-muted-foreground">0% primary offload</div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Net monthly savings</div>
              <div
                className={`mt-1 font-mono text-lg font-semibold ${result.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"}`}
              >
                {result.monthlySavingsUsd >= 0 ? "" : "-"}
                {formatMoney(Math.abs(result.monthlySavingsUsd))}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatMoney(Math.abs(result.annualSavingsUsd))}/yr
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Break-even ceiling</div>
              <div className="mt-1 font-mono text-lg font-semibold text-money-text">
                {result.breakEvenEscalationPct.toFixed(1)}%
              </div>
              <div className="text-xs text-muted-foreground">Max escalation before loss</div>
            </div>
          </div>

          <div className="h-64 w-full rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={result.curve}>
                <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" />
                <XAxis dataKey="label" tick={{ fill: chart.axis, fontSize: 11 }} />
                <YAxis tick={{ fill: chart.axis, fontSize: 11 }} />
                <Tooltip contentStyle={chart.tooltip} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Line
                  type="monotone"
                  dataKey="alwaysFrontierMonthlyUsd"
                  name="Always Frontier ($/mo)"
                  stroke={chart.risk}
                  strokeDasharray="4 4"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="cascadedMonthlyUsd"
                  name="Cascade Total ($/mo)"
                  stroke={chart.saving}
                  strokeWidth={2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </article>
  );
}

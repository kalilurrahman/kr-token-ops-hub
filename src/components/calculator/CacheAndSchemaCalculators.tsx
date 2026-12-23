import { useMemo, useState } from "react";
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
import {
  calculateSemanticCacheEconomics,
  calculateStructuredOutputEconomics,
} from "@/lib/cache-schema-economics";
import { useChartTheme } from "@/lib/chart-theme";
import { hostedModelOptions } from "@/tokenops/data";

export function SemanticCacheSimulator() {
  const { profile, formatMoney } = useWorkspace();
  const chart = useChartTheme();
  const [modelId, setModelId] = useState<string>(() => hostedModelOptions[0]?.id ?? "");
  const [monthlyQueries, setMonthlyQueries] = useState(1_200_000);
  const [exactHitRatePct, setExactHitRatePct] = useState(20);
  const [semanticHitRatePct, setSemanticHitRatePct] = useState(42);
  const [reworkPct, setReworkPct] = useState(4);
  const [vectorInfraUsd, setVectorInfraUsd] = useState(280);

  const model = hostedModelOptions.find((m) => m.id === modelId) ?? hostedModelOptions[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateSemanticCacheEconomics({
      monthlyQueries,
      avgInputTokens: 1800,
      avgOutputTokens: 380,
      inputPerMtok: model.inputPrice,
      cachedInputPerMtok: model.cachedInputPrice,
      outputPerMtok: model.outputPrice,
      exactHitRatePct,
      semanticHitRatePct,
      embeddingPerMtok: 0.02,
      vectorInfraMonthlyUsd: vectorInfraUsd,
      falsePositiveReworkPct: reworkPct,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    exactHitRatePct,
    model,
    monthlyQueries,
    profile.enterpriseDiscountPct,
    reworkPct,
    semanticHitRatePct,
    vectorInfraUsd,
  ]);

  if (!model || !result) return null;

  const chartData = [
    { name: "No Cache", spend: Number(result.uncachedMonthlyUsd.toFixed(0)), tone: "risk" },
    {
      name: "Exact Prefix Only",
      spend: Number(result.exactOnlyMonthlyUsd.toFixed(0)),
      tone: "money",
    },
    {
      name: "Exact + Semantic",
      spend: Number(result.twoTierSemanticMonthlyUsd.toFixed(0)),
      tone: "saving",
    },
  ];

  return (
    <article id="semantic-cache" className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Two-Tier Response Reuse</p>
          <h2 className="text-xl font-semibold text-foreground">
            Semantic Caching vs. Exact-Match Hit-Rate Simulator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Models exact prefix cache vs. two-tier semantic vector cache net of embedding lookups,
            vector DB hosting, and false-positive rework rate.
          </p>
        </div>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Model
          <select
            value={model.id}
            onChange={(e) => setModelId(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs text-foreground"
          >
            {hostedModelOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.provider})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-5">
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Monthly queries
            <input
              type="number"
              min={10_000}
              step={100_000}
              value={monthlyQueries}
              onChange={(e) => setMonthlyQueries(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Exact hit rate (%)
            <input
              type="number"
              min={0}
              max={95}
              value={exactHitRatePct}
              onChange={(e) =>
                setExactHitRatePct(Math.max(0, Math.min(95, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Semantic hit rate (%)
            <input
              type="number"
              min={0}
              max={95}
              value={semanticHitRatePct}
              onChange={(e) =>
                setSemanticHitRatePct(Math.max(0, Math.min(95, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            False-positive rework (%)
            <input
              type="number"
              min={0}
              max={40}
              value={reworkPct}
              onChange={(e) => setReworkPct(Math.max(0, Math.min(40, Number(e.target.value) || 0)))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Vector DB infra ($/mo)
            <input
              type="number"
              min={0}
              step={50}
              value={vectorInfraUsd}
              onChange={(e) => setVectorInfraUsd(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-3 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 tabular-nums sm:grid-cols-3">
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Two-tier net / mo</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-saving">
                {formatMoney(result.twoTierSemanticMonthlyUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Net gain vs exact-only</div>
              <div
                className={`mt-0.5 font-mono text-sm font-semibold ${
                  result.cachePaysOff ? "text-saving" : "text-risk"
                }`}
              >
                {formatMoney(result.semanticNetSavingsVsExactUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2.5">
              <div className="text-[11px] text-muted-foreground">Infra + rework drag</div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-money-text">
                {formatMoney(result.embeddingAndInfraUsd + result.reworkWasteUsd)}
              </div>
            </div>
          </div>

          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 6, right: 12, left: 0, bottom: 2 }}>
                <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  stroke={chart.axis}
                  tick={{ fill: chart.axis, fontSize: 11 }}
                />
                <YAxis
                  stroke={chart.axis}
                  tick={{ fill: chart.axis, fontSize: 11 }}
                  tickFormatter={(v: number) => `$${v.toLocaleString()}`}
                />
                <Tooltip
                  contentStyle={chart.tooltip}
                  formatter={(v: unknown) => [`$${Number(v).toLocaleString()} / mo`, "Spend"]}
                />
                <Bar dataKey="spend" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={
                        entry.tone === "saving"
                          ? chart.saving
                          : entry.tone === "risk"
                            ? chart.risk
                            : chart.money
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </article>
  );
}

export function StructuredOutputCalculator() {
  const { profile, formatMoney } = useWorkspace();
  const [modelId, setModelId] = useState<string>(() => hostedModelOptions[0]?.id ?? "");
  const [monthlyCalls, setMonthlyCalls] = useState(2_000_000);
  const [schemaTokens, setSchemaTokens] = useState(450);
  const [jsonRetryPct, setJsonRetryPct] = useState(12);
  const [strictRetryPct, setStrictRetryPct] = useState(1);

  const model = hostedModelOptions.find((m) => m.id === modelId) ?? hostedModelOptions[0];

  const result = useMemo(() => {
    if (!model) return null;
    return calculateStructuredOutputEconomics({
      monthlyCalls,
      basePromptTokens: 1200,
      schemaTokens,
      outputTokens: 320,
      inputPerMtok: model.inputPrice,
      cachedInputPerMtok: model.cachedInputPrice,
      outputPerMtok: model.outputPrice,
      jsonModeRetryPct: jsonRetryPct,
      strictSchemaRetryPct: strictRetryPct,
      cacheHitRatePct: profile.cacheHitRatePct,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    jsonRetryPct,
    model,
    monthlyCalls,
    profile.cacheHitRatePct,
    profile.enterpriseDiscountPct,
    schemaTokens,
    strictRetryPct,
  ]);

  if (!model || !result) return null;

  return (
    <article id="structured-output" className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Schema Overhead vs. Retry Storms</p>
          <h2 className="text-xl font-semibold text-foreground">
            Structured-Output JSON Schema &amp; Retry Calculator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Weighs strict JSON schema prompt token overhead (at Workspace {profile.cacheHitRatePct}%
            cache hit) against avoided malformed-JSON retry loops.
          </p>
        </div>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Model
          <select
            value={model.id}
            onChange={(e) => setModelId(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs text-foreground"
          >
            {hostedModelOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.provider})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-6">
          <label className="grid gap-1 text-muted-foreground">
            Monthly API calls
            <input
              type="number"
              min={1000}
              step={100_000}
              value={monthlyCalls}
              onChange={(e) => setMonthlyCalls(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            JSON schema size (tok)
            <input
              type="number"
              min={50}
              step={50}
              value={schemaTokens}
              onChange={(e) => setSchemaTokens(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            JSON mode retry rate (%)
            <input
              type="number"
              min={0}
              max={60}
              value={jsonRetryPct}
              onChange={(e) =>
                setJsonRetryPct(Math.max(0, Math.min(60, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Strict schema retry (%)
            <input
              type="number"
              min={0}
              max={30}
              value={strictRetryPct}
              onChange={(e) =>
                setStrictRetryPct(Math.max(0, Math.min(30, Number(e.target.value) || 0)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 tabular-nums lg:col-span-6">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Unconstrained JSON / mo</div>
            <div className="mt-1 font-mono text-lg font-semibold text-foreground">
              {formatMoney(result.jsonModeMonthlyUsd)}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Strict Schema / mo</div>
            <div className="mt-1 font-mono text-lg font-semibold text-saving">
              {formatMoney(result.strictSchemaMonthlyUsd)}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Net monthly savings</div>
            <div
              className={`mt-1 font-mono text-base font-semibold ${
                result.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
              }`}
            >
              {formatMoney(result.monthlySavingsUsd)}
            </div>
            <div className="text-[11px] text-muted-foreground">
              Winner: {result.recommendedMode === "strict-schema" ? "Strict Schema" : "JSON Mode"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Retry saved vs schema tax</div>
            <div className="mt-1 font-mono text-xs font-semibold text-money-text">
              Saved {formatMoney(result.retryWasteSavedUsd)} · Tax{" "}
              {formatMoney(result.schemaTokenTaxUsd)}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

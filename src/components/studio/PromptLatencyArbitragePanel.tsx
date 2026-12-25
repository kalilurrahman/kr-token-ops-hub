import { useMemo, useState } from "react";
import { Briefcase, Check, Code2, Copy } from "lucide-react";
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
  CLOUD_REGION_PROFILES,
  PRICING_REVIEWED_DATE,
  buildRegionalPolicyJson,
  calculateRegionalArbitrage,
  getHostedStudioModels,
} from "@/lib/studio-labs-economics";

export function PromptLatencyArbitragePanel() {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const hostedModels = useMemo(() => getHostedStudioModels(), []);

  const [modelId, setModelId] = useState("anthropic/claude-sonnet-5-6");
  const [monthlyTokensMillions, setMonthlyTokensMillions] = useState(180);
  const [inputSharePct, setInputSharePct] = useState(75);
  const [primaryRegion, setPrimaryRegion] = useState("us-east-1");
  const [targetRegion, setTargetRegion] = useState("eu-west-3-batch");
  const [showJson, setShowJson] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [addedTray, setAddedTray] = useState(false);

  const input = useMemo(
    () => ({
      modelId,
      monthlyTokensMillions,
      inputSharePct,
      cacheHitRatePct: profile.cacheHitRatePct,
      primaryRegion,
      targetRegion,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    }),
    [
      modelId,
      monthlyTokensMillions,
      inputSharePct,
      profile.cacheHitRatePct,
      primaryRegion,
      targetRegion,
      profile.enterpriseDiscountPct,
    ],
  );

  const result = useMemo(() => calculateRegionalArbitrage(input), [input]);
  const policyJson = useMemo(() => buildRegionalPolicyJson(input, result), [input, result]);

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(policyJson);
      setCopiedJson(true);
      window.setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setShowJson(true);
    }
  };

  const handlePushToTray = () => {
    const impact = Math.max(0, Math.round(result.monthlySavingsUsd));
    addBusinessCaseItem({
      id: `latency-arbitrage-${result.model.id}-${result.target.region}`,
      title: `Regional Arbitrage: ${result.model.displayName} (${result.primary.region} → ${result.target.region})`,
      sourceTool: "Ops Studio Latency Arbitrage",
      sourcePath: "/studio?view=latency",
      monthlyImpactUsd: impact,
      implementationCostUsd: 2_800,
      category: "savings",
      notes: `${monthlyTokensMillions}M tok/mo · ${result.savingsPct}% cost delta · latency ${result.latencyDeltaMs >= 0 ? "+" : ""}${result.latencyDeltaMs}ms · ${result.carbonSavedKg}kg CO2e/mo avoided.`,
    });
    setAddedTray(true);
    window.setTimeout(() => setAddedTray(false), 1800);
  };

  const chartData = result.allRegions.map((r) => ({
    region: r.region,
    monthlySpendUsd: Math.round(r.monthlySpendUsd),
    ttftMs: r.ttftMs,
    isTarget: r.region === result.target.region,
    isPrimary: r.region === result.primary.region,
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
              <span>Latency &amp; Regional Cost Arbitrage</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono">Pricing verified {PRICING_REVIEWED_DATE}</span>
            </p>
            <h2 className="mt-1 m-0 text-xl font-bold tracking-tight text-foreground">
              Prompt Latency, Carbon &amp; Regional Cost Arbitrage Analyzer
            </h2>
            <p className="mt-1 m-0 max-w-2xl text-sm text-muted-foreground">
              Compare verified December 2026 model rates across regional residency surcharges,
              off-peak batch dispatch, TTFT latency trade-offs, and renewable grid carbon intensity.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJson((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showJson ? "Hide Policy JSON" : "Preview Policy JSON"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              {copiedJson ? (
                <Check className="h-3.5 w-3.5 text-saving" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedJson ? "Copied JSON" : "Copy Policy"}</span>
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

        {/* 2x2 Mobile / 4-col Desktop KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Primary ({result.primary.region})</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {formatMoney(result.primary.monthlySpendUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {result.primary.ttftMs}ms TTFT · {result.primary.tierLabel}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Target ({result.target.region})</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {formatMoney(result.target.monthlySpendUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {result.target.ttftMs}ms TTFT · {result.target.tierLabel}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Monthly Arbitrage Delta</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
              }`}
            >
              {result.monthlySavingsUsd >= 0 ? "+" : ""}
              {formatMoney(result.monthlySavingsUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {result.savingsPct >= 0
                ? `-${result.savingsPct}%`
                : `+${Math.abs(result.savingsPct)}%`}{" "}
              spend ·{" "}
              {result.latencyDeltaMs >= 0 ? `+${result.latencyDeltaMs}` : result.latencyDeltaMs}
              ms TTFT
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Carbon Intensity Delta</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.carbonSavedKg >= 0 ? "text-saving" : "text-money-text"
              }`}
            >
              {result.carbonSavedKg >= 0
                ? `-${result.carbonSavedKg}`
                : `+${Math.abs(result.carbonSavedKg)}`}
              kg
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              CO2e/mo · {result.target.renewableEnergyPct}% renewable grid
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-5 grid gap-4 border-t border-border pt-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-xs text-muted-foreground">
              Hosted Model (Dec 2026)
            </label>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground"
            >
              {hostedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.providerLabel} · {m.displayName} (${m.inputPerMtok}/${m.outputPerMtok})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-muted-foreground">Monthly Volume &amp; Input Split</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {monthlyTokensMillions}M · {inputSharePct}% in
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="range"
                min={10}
                max={1000}
                step={10}
                aria-label="Monthly tokens in millions"
                value={monthlyTokensMillions}
                onChange={(e) => setMonthlyTokensMillions(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
              <input
                type="range"
                min={40}
                max={95}
                step={5}
                aria-label="Input token share percent"
                value={inputSharePct}
                onChange={(e) => setInputSharePct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-muted-foreground">Primary Region</label>
            <select
              value={primaryRegion}
              onChange={(e) => setPrimaryRegion(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground"
            >
              {CLOUD_REGION_PROFILES.map((r) => (
                <option key={r.region} value={r.region}>
                  {r.location} ({r.ttftMs}ms)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-muted-foreground">Arbitrage Target</label>
            <select
              value={targetRegion}
              onChange={(e) => setTargetRegion(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground"
            >
              {CLOUD_REGION_PROFILES.map((r) => (
                <option key={r.region} value={r.region}>
                  {r.location} ({r.tierLabel})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Chart + Global Matrix */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-5">
          <h3 className="m-0 text-sm font-semibold text-foreground">
            Monthly Spend by Cloud Region
          </h3>
          <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
            {result.model.displayName} · includes -{profile.enterpriseDiscountPct}% EDP &amp;{" "}
            {profile.cacheHitRatePct}% cache hit
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ left: 6, right: 12, bottom: 8 }}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis
                  dataKey="region"
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 10 }}
                />
                <YAxis
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                  tickFormatter={(v) => formatMoney(v, { maximumFractionDigits: 0 })}
                />
                <Tooltip
                  contentStyle={t.tooltip}
                  formatter={(value: number) => [
                    formatMoney(value, { maximumFractionDigits: 0 }),
                    "Monthly spend",
                  ]}
                />
                <Bar dataKey="monthlySpendUsd" radius={[4, 4, 0, 0]}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.region}
                      fill={entry.isTarget ? t.saving : entry.isPrimary ? t.money : t.baseline}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          <h3 className="m-0 text-sm font-semibold text-foreground">
            Global Region Arbitrage Matrix
          </h3>
          <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
            Effective per-1M token rates derived from {result.model.displayName} (verified{" "}
            {result.model.verifiedDate})
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2.5 pr-3 font-medium">Region</th>
                  <th className="py-2.5 px-2 text-right font-medium">TTFT</th>
                  <th className="py-2.5 px-2 text-right font-medium">Eff. In / Out</th>
                  <th className="py-2.5 px-2 text-right font-medium">Monthly Spend</th>
                  <th className="py-2.5 px-2 text-right font-medium">Renewable</th>
                  <th className="py-2.5 pl-2 font-medium">Compliance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {result.allRegions.map((row) => {
                  const isTarget = row.region === result.target.region;
                  return (
                    <tr
                      key={row.region}
                      className={`transition-colors hover:bg-surface-1/70 ${
                        isTarget ? "bg-saving-fill/40" : ""
                      }`}
                    >
                      <td className="py-2.5 pr-3">
                        <div className="font-mono font-semibold text-foreground">{row.region}</div>
                        <div className="text-[11px] text-muted-foreground">{row.location}</div>
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-foreground whitespace-nowrap">
                        {row.ttftMs}ms
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-muted-foreground whitespace-nowrap">
                        {formatMoney(row.effectiveInputPerMtokUsd, { maximumFractionDigits: 2 })} /{" "}
                        {formatMoney(row.effectiveOutputPerMtokUsd, { maximumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-foreground whitespace-nowrap">
                        {formatMoney(row.monthlySpendUsd, { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-saving whitespace-nowrap">
                        {row.renewableEnergyPct}%
                      </td>
                      <td className="py-2.5 pl-2 text-muted-foreground whitespace-nowrap">
                        {row.complianceCert}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {showJson && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Regional Dispatch Policy (JSON)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyJson()}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-foreground hover:border-primary/50"
            >
              {copiedJson ? (
                <Check className="h-3.5 w-3.5 text-saving" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedJson ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-surface-1 p-3.5 font-mono text-xs text-foreground">
            {policyJson}
          </pre>
        </div>
      )}
    </section>
  );
}

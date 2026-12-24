import { useMemo, useState } from "react";
import { Briefcase, Check, Layers, RotateCcw } from "lucide-react";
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
  DEFAULT_SAAS_TIERS,
  calculateSaasTierEconomics,
  type OveragePolicy,
  type SaasTierConfig,
} from "@/lib/saas-tier-economics";

export function SaasTierDesignerCalculator() {
  const { profile, allPricedModels, formatMoney, formatRate, addBusinessCaseItem } = useWorkspace();
  const chartTheme = useChartTheme();

  const [selectedModelId, setSelectedModelId] = useState<string>(
    () => allPricedModels[0]?.id ?? "",
  );
  const [outputSharePct, setOutputSharePct] = useState(22);
  const [cacheHitRatePct, setCacheHitRatePct] = useState(profile.cacheHitRatePct);
  const [creditPackPricePerMtok, setCreditPackPricePerMtok] = useState(8);
  const [infraCogsPerSeat, setInfraCogsPerSeat] = useState(1.25);
  const [tiers, setTiers] = useState<SaasTierConfig[]>(() =>
    DEFAULT_SAAS_TIERS.map((t) => ({ ...t })),
  );
  const [addedToTray, setAddedToTray] = useState(false);

  const selectedModel = useMemo(
    () => allPricedModels.find((m) => m.id === selectedModelId) ?? allPricedModels[0],
    [allPricedModels, selectedModelId],
  );

  const result = useMemo(
    () =>
      calculateSaasTierEconomics({
        tiers,
        inputPricePerMtok: selectedModel?.inputPrice ?? 2.5,
        outputPricePerMtok: selectedModel?.outputPrice ?? 10,
        cachedInputPricePerMtok:
          selectedModel?.cachedInputPrice ?? (selectedModel?.inputPrice ?? 2.5) * 0.25,
        outputSharePct,
        cacheHitRatePct,
        creditPackPricePerMtokUsd: creditPackPricePerMtok,
        infraCogsPerSeatUsd: infraCogsPerSeat,
        enterpriseDiscountPct: selectedModel?.isCustomSku ? 0 : profile.enterpriseDiscountPct,
      }),
    [
      tiers,
      selectedModel,
      outputSharePct,
      cacheHitRatePct,
      creditPackPricePerMtok,
      infraCogsPerSeat,
      profile.enterpriseDiscountPct,
    ],
  );

  // Compare against an unguarded portfolio (no credit-pack top-ups & uncapped power users)
  const unguardedResult = useMemo(
    () =>
      calculateSaasTierEconomics({
        tiers: tiers.map((t) => ({ ...t, overagePolicy: "metered-topup" as const })),
        inputPricePerMtok: selectedModel?.inputPrice ?? 2.5,
        outputPricePerMtok: selectedModel?.outputPrice ?? 10,
        cachedInputPricePerMtok:
          selectedModel?.cachedInputPrice ?? (selectedModel?.inputPrice ?? 2.5) * 0.25,
        outputSharePct,
        cacheHitRatePct,
        creditPackPricePerMtokUsd: 0,
        infraCogsPerSeatUsd: infraCogsPerSeat,
        enterpriseDiscountPct: selectedModel?.isCustomSku ? 0 : profile.enterpriseDiscountPct,
      }),
    [
      tiers,
      selectedModel,
      outputSharePct,
      cacheHitRatePct,
      infraCogsPerSeat,
      profile.enterpriseDiscountPct,
    ],
  );

  const marginLiftMonthlyUsd = Math.max(
    0,
    result.totalGrossProfitUsd - unguardedResult.totalGrossProfitUsd,
  );

  const chartData = useMemo(
    () =>
      result.tiers.map((t) => ({
        name: t.name,
        Revenue: Math.round(t.totalRevenueUsd),
        AiCogs: Math.round(t.aiCogsUsd),
        GrossProfit: Math.round(t.grossProfitUsd),
      })),
    [result.tiers],
  );

  const updateTier = (id: string, patch: Partial<SaasTierConfig>) => {
    setTiers((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    setAddedToTray(false);
  };

  const handleAddToTray = () => {
    const impact = marginLiftMonthlyUsd > 0 ? marginLiftMonthlyUsd : result.totalTopUpRevenueUsd;
    if (impact <= 0) return;
    addBusinessCaseItem({
      id: "saas-tier-margin-lift",
      title: `SaaS Packaging Guardrails & Credit Packs (${selectedModel?.name ?? "AI SKU"})`,
      sourceTool: "SaaS Tier Designer",
      sourcePath: "/calculator?cat=platform&focus=saas-tier-designer",
      monthlyImpactUsd: Math.round(impact),
      implementationCostUsd: 6000,
      category: "margin-lift",
      notes: `Blended SaaS gross margin ${result.blendedGrossMarginPct.toFixed(1)}% across ${result.totalSeats.toLocaleString()} seats (${formatMoney(result.totalTopUpRevenueUsd)}/mo top-up revenue).`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="saas-tier-designer"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="saas-tier-designer-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Layers size={13} aria-hidden="true" />
            <span>Calculator #31 · AI SaaS Unit Economics</span>
          </div>
          <h3
            id="saas-tier-designer-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            SaaS Tier, Credit-Pack &amp; Gross-Margin Designer
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            Model seat pricing, included token allowances, heavy-tail power-user skew, and overage
            policies (hard-cap, utility soft-throttle, or metered credit-pack top-ups) to protect
            SaaS gross margins above 70%.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setTiers(DEFAULT_SAAS_TIERS.map((t) => ({ ...t })));
              setAddedToTray(false);
            }}
            className="secondary-action text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset tiers</span>
          </button>
          <button
            type="button"
            onClick={handleAddToTray}
            disabled={marginLiftMonthlyUsd <= 0 && result.totalTopUpRevenueUsd <= 0}
            className="primary-action button-action text-xs disabled:opacity-50"
          >
            {addedToTray ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{addedToTray ? "In Business Case" : "Add Margin Lift to Tray"}</span>
          </button>
        </div>
      </div>

      {/* Model & Unit Economics Controls */}
      <div className="mt-4 grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground lg:col-span-2">
          Serving Model (Hosted + Custom SKUs)
          <select
            value={selectedModel?.id ?? ""}
            onChange={(e) => {
              setSelectedModelId(e.target.value);
              setAddedToTray(false);
            }}
            className="rounded-lg border border-border bg-card px-2.5 py-2 text-xs text-foreground"
          >
            {allPricedModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.isCustomSku ? `[Custom SKU] ${m.name}` : `${m.provider} · ${m.name}`} (
                {formatRate(m.inputPrice, !m.isCustomSku)} /{" "}
                {formatRate(m.outputPrice, !m.isCustomSku)})
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Credit Pack ($ / Mtok)
          <input
            type="number"
            min={0}
            step={0.5}
            value={creditPackPricePerMtok}
            onChange={(e) => setCreditPackPricePerMtok(Math.max(0, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Cache Hit Rate (%)
          <input
            type="number"
            min={0}
            max={95}
            value={cacheHitRatePct}
            onChange={(e) => setCacheHitRatePct(Math.min(95, Math.max(0, Number(e.target.value))))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Output Share (%) / Infra ($)
          <div className="grid grid-cols-2 gap-1.5">
            <input
              type="number"
              min={5}
              max={80}
              value={outputSharePct}
              aria-label="Output token share percentage"
              onChange={(e) => setOutputSharePct(Math.min(80, Math.max(5, Number(e.target.value))))}
              className="rounded-lg border border-border bg-card px-2 py-1.5 font-mono text-sm text-foreground"
            />
            <input
              type="number"
              min={0}
              step={0.25}
              value={infraCogsPerSeat}
              aria-label="Non-AI infra COGS per seat USD"
              onChange={(e) => setInfraCogsPerSeat(Math.max(0, Number(e.target.value)))}
              className="rounded-lg border border-border bg-card px-2 py-1.5 font-mono text-sm text-foreground"
            />
          </div>
        </label>
      </div>

      {/* Portfolio KPI Cards */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Blended Gross Margin
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-bold ${
              result.blendedGrossMarginPct >= 70
                ? "text-saving"
                : result.blendedGrossMarginPct >= 50
                  ? "text-money-text"
                  : "text-risk"
            }`}
          >
            {result.blendedGrossMarginPct.toFixed(1)}%
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {formatMoney(result.totalGrossProfitUsd)}/mo gross profit
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Monthly Revenue + Top-Ups
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {formatMoney(result.totalRevenueUsd)}
          </div>
          <div className="mt-1 font-mono text-xs text-saving">
            +{formatMoney(result.totalTopUpRevenueUsd)}/mo credit-pack revenue
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Total AI Token COGS
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {formatMoney(result.totalAiCogsUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            Blended {formatRate(result.blendedAiCostPerMtokUsd, false)} / Mtok
          </div>
        </div>

        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="font-mono text-xs text-saving uppercase">Packaging Margin Lift</div>
          <div className="mt-1 font-mono text-2xl font-bold text-saving">
            +{formatMoney(marginLiftMonthlyUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            vs uncapped flat-rate tiers
          </div>
        </div>
      </div>

      {/* Stacked Revenue vs COGS Chart */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="mb-2 text-xs font-semibold text-foreground">
          Monthly Economics by SaaS Tier (Revenue vs AI COGS vs Gross Profit)
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
              <CartesianGrid stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="name"
                stroke={chartTheme.axis}
                tick={{ fontFamily: chartTheme.mono, fontSize: 11 }}
              />
              <YAxis
                stroke={chartTheme.axis}
                tick={{ fontFamily: chartTheme.mono, fontSize: 11 }}
                tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
              />
              <Tooltip
                contentStyle={chartTheme.tooltip}
                formatter={(value: number) => formatMoney(value)}
              />
              <Legend wrapperStyle={{ fontFamily: chartTheme.mono, fontSize: 11 }} />
              <Bar dataKey="Revenue" fill={chartTheme.money} radius={[4, 4, 0, 0]} />
              <Bar
                dataKey="AiCogs"
                name="AI Token COGS"
                fill={chartTheme.risk}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="GrossProfit"
                name="Gross Profit"
                fill={chartTheme.saving}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive 4-Tier Table */}
      <div className="mt-5 overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2.5">Tier</th>
              <th className="px-3 py-2.5 text-right">Seats</th>
              <th className="px-3 py-2.5 text-right">Seat $/mo</th>
              <th className="px-3 py-2.5 text-right">Included Mtok</th>
              <th className="px-3 py-2.5 text-right">Power Skew</th>
              <th className="px-3 py-2.5">Overage Policy</th>
              <th className="px-3 py-2.5 text-right">AI COGS/Seat</th>
              <th className="px-3 py-2.5 text-right">75% GM Floor</th>
              <th className="px-3 py-2.5 text-right">Gross Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {tiers.map((tier) => {
              const res = result.tiers.find((r) => r.id === tier.id);
              return (
                <tr key={tier.id} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2.5 font-semibold text-foreground">{tier.name}</td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={tier.seats}
                      aria-label={`${tier.name} seats`}
                      onChange={(e) =>
                        updateTier(tier.id, { seats: Math.max(0, Number(e.target.value)) })
                      }
                      className="w-20 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0}
                      step={5}
                      value={tier.seatPriceMonthlyUsd}
                      aria-label={`${tier.name} monthly seat price`}
                      onChange={(e) =>
                        updateTier(tier.id, {
                          seatPriceMonthlyUsd: Math.max(0, Number(e.target.value)),
                        })
                      }
                      className="w-20 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={0.05}
                      step={0.25}
                      value={tier.includedMtokPerSeat}
                      aria-label={`${tier.name} included Mtok per seat`}
                      onChange={(e) =>
                        updateTier(tier.id, {
                          includedMtokPerSeat: Math.max(0.05, Number(e.target.value)),
                        })
                      }
                      className="w-20 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={1}
                      max={20}
                      step={0.5}
                      value={tier.powerUserMultiplier}
                      aria-label={`${tier.name} power user multiplier`}
                      onChange={(e) =>
                        updateTier(tier.id, {
                          powerUserMultiplier: Math.max(1, Number(e.target.value)),
                        })
                      }
                      className="w-16 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5">
                    <select
                      value={tier.overagePolicy}
                      aria-label={`${tier.name} overage policy`}
                      onChange={(e) =>
                        updateTier(tier.id, { overagePolicy: e.target.value as OveragePolicy })
                      }
                      className="rounded border border-border bg-surface-1 px-2 py-1 text-xs text-foreground"
                    >
                      <option value="hard-cap">Hard Cap</option>
                      <option value="soft-throttle">Soft Throttle (-70%)</option>
                      <option value="metered-topup">Metered Top-Up</option>
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-foreground">
                    {formatMoney(res?.aiCogsPerSeatUsd ?? 0, { maximumFractionDigits: 2 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                    {formatMoney(res?.breakEvenSeatPriceUsd ?? 0, { maximumFractionDigits: 0 })}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold">
                    {tier.seatPriceMonthlyUsd === 0 ? (
                      <span className="rounded border border-border bg-surface-1 px-1.5 py-0.5 text-muted-foreground">
                        Acquisition
                      </span>
                    ) : (
                      <span
                        className={`rounded border px-1.5 py-0.5 ${
                          res?.marginStatus === "healthy"
                            ? "border-saving/40 bg-saving/10 text-saving"
                            : res?.marginStatus === "watch"
                              ? "border-money/40 bg-money-fill text-money-text"
                              : "border-risk/40 bg-risk/10 text-risk"
                        }`}
                      >
                        {(res?.grossMarginPct ?? 0).toFixed(1)}%
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

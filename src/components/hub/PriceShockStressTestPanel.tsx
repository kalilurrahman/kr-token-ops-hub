import { useEffect, useMemo, useState } from "react";
import { Briefcase, Check, Link2, RotateCcw, TrendingUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  decodeShockParams,
  DEFAULT_PRICE_SHOCK_INPUT,
  encodeShockParams,
  simulatePriceShock,
  type PriceShockInput,
} from "@/lib/price-shock-simulator";

export function PriceShockStressTestPanel({
  initialShock,
  onShockUrlChange,
}: {
  initialShock?: string;
  onShockUrlChange?: (encoded: string) => void;
}) {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const [input, setInput] = useState<PriceShockInput>(() => {
    const parsed = decodeShockParams(initialShock);
    if (parsed) return { ...DEFAULT_PRICE_SHOCK_INPUT, ...parsed };
    return {
      ...DEFAULT_PRICE_SHOCK_INPUT,
      monthlySpendUsd: Math.max(
        0,
        profile.monthlyAiSpendUsd || DEFAULT_PRICE_SHOCK_INPUT.monthlySpendUsd,
      ),
      monthlyBudgetUsd: Math.max(
        0,
        profile.monthlyAiBudgetUsd || DEFAULT_PRICE_SHOCK_INPUT.monthlyBudgetUsd,
      ),
      currentCacheHitPct: profile.cacheHitRatePct || DEFAULT_PRICE_SHOCK_INPUT.currentCacheHitPct,
    };
  });
  const [copiedLink, setCopiedLink] = useState(false);
  const [addedToTray, setAddedToTray] = useState(false);

  useEffect(() => {
    const parsed = decodeShockParams(initialShock);
    if (parsed) {
      setInput((prev) => ({ ...prev, ...parsed }));
    }
  }, [initialShock]);

  const result = useMemo(() => simulatePriceShock(input), [input]);

  const updateField = <K extends keyof PriceShockInput>(key: K, value: PriceShockInput[K]) => {
    setInput((prev) => {
      const next = { ...prev, [key]: value };
      onShockUrlChange?.(encodeShockParams(next));
      return next;
    });
    setAddedToTray(false);
  };

  const resetDefaults = () => {
    const next: PriceShockInput = {
      ...DEFAULT_PRICE_SHOCK_INPUT,
      monthlySpendUsd: Math.max(
        0,
        profile.monthlyAiSpendUsd || DEFAULT_PRICE_SHOCK_INPUT.monthlySpendUsd,
      ),
      monthlyBudgetUsd: Math.max(
        0,
        profile.monthlyAiBudgetUsd || DEFAULT_PRICE_SHOCK_INPUT.monthlyBudgetUsd,
      ),
      currentCacheHitPct: profile.cacheHitRatePct || DEFAULT_PRICE_SHOCK_INPUT.currentCacheHitPct,
    };
    setInput(next);
    onShockUrlChange?.(encodeShockParams(next));
    setAddedToTray(false);
  };

  const copyShareUrl = async () => {
    const encoded = encodeShockParams(input);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", "stress");
    url.searchParams.set("shock", encoded);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1600);
    } catch {
      setCopiedLink(false);
    }
  };

  const pushMitigationToTray = () => {
    const monthlyImpact = Math.max(
      0,
      Math.min(result.recommendedMitigationMonthlyUsd, Math.max(0, result.deltaMonthlyUsd)),
    );
    addBusinessCaseItem({
      title: `Price-shock mitigation (${input.vendorPriceHikePct}% hike / ${input.deprecationDeltaPct}% dep.)`,
      sourceTool: "Hub Price-Shock Simulator",
      sourcePath: `/hub?tab=stress&shock=${encodeShockParams(input)}`,
      monthlyImpactUsd: Math.round(monthlyImpact || result.recommendedMitigationMonthlyUsd),
      implementationCostUsd: Math.round(input.migrationCostUsd),
      category: "risk-avoidance",
      notes: `Stressed run-rate ${Math.round(result.stressedMonthlyUsd).toLocaleString()}/mo vs baseline ${Math.round(result.baselineMonthlyUsd).toLocaleString()}/mo (+${result.deltaPct.toFixed(1)}%).`,
    });
    setAddedToTray(true);
  };

  const chartData = result.scenarios.map((row) => ({
    name: row.label.replace(" (+12%)", "").replace(" (+28%)", "").replace(" (+65%)", ""),
    monthlyUsd: Math.round(row.monthlyUsd),
    budgetUsd: Math.round(result.budgetCapUsd),
  }));

  const sliders: {
    key: keyof PriceShockInput;
    label: string;
    min: number;
    max: number;
    suffix: string;
  }[] = [
    { key: "vendorPriceHikePct", label: "Vendor price hike", min: 0, max: 100, suffix: "%" },
    { key: "fxShiftPct", label: "FX / tariff shift", min: -15, max: 40, suffix: "%" },
    { key: "trafficSurgePct", label: "Traffic surge", min: -20, max: 150, suffix: "%" },
    {
      key: "deprecationDeltaPct",
      label: "Deprecation unit-cost delta",
      min: 0,
      max: 80,
      suffix: "%",
    },
  ];

  return (
    <section className="grid gap-4">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1">Downside &amp; Resilience Modeling</p>
            <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground">
              <TrendingUp className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Vendor Price-Hike, FX &amp; Deprecation Stress Test</span>
            </h2>
            <p className="mt-1 m-0 text-xs text-muted-foreground">
              Stress-test your monthly AI run-rate against API hikes, currency shifts, traffic
              spikes, and forced model migrations.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={pushMitigationToTray}
            >
              {addedToTray ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Briefcase className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{addedToTray ? "Added to Tray" : "Push Mitigation to Tray"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={() => void copyShareUrl()}
            >
              {copiedLink ? (
                <Check className="h-4 w-4 text-saving" aria-hidden="true" />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{copiedLink ? "Link Copied" : "Share URL"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={resetDefaults}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              <span>Reset</span>
            </Button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Stressed Monthly</div>
            <div className="mt-1 font-mono text-lg font-bold text-foreground">
              {formatMoney(result.stressedMonthlyUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {result.deltaPct >= 0 ? "+" : ""}
              {result.deltaPct.toFixed(1)}% vs baseline
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Budget Overrun / mo</div>
            <div
              className={`mt-1 font-mono text-lg font-bold ${
                result.stressedOverrunUsd > 0 ? "text-risk" : "text-saving"
              }`}
            >
              {result.stressedOverrunUsd > 0
                ? formatMoney(result.stressedOverrunUsd, { maximumFractionDigits: 0 })
                : "Within cap"}
            </div>
            <div className="text-[11px] text-muted-foreground">Risk tier: {result.riskTier}</div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Year-1 Exposure</div>
            <div className="mt-1 font-mono text-lg font-bold text-foreground">
              {formatMoney(result.totalFirstYearExposureUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="text-[11px] text-muted-foreground">Includes migration cost</div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Mitigation Ceiling</div>
            <div className="mt-1 font-mono text-lg font-bold text-saving">
              {formatMoney(result.recommendedMitigationMonthlyUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="text-[11px] text-muted-foreground">Combined levers / mo</div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Monthly spend (USD)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={input.monthlySpendUsd}
                  onChange={(e) =>
                    updateField("monthlySpendUsd", Math.max(0, Number(e.target.value)))
                  }
                  className="min-h-10 rounded-lg border border-border bg-card px-2.5 font-mono text-xs text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Budget cap (USD)</span>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={input.monthlyBudgetUsd}
                  onChange={(e) =>
                    updateField("monthlyBudgetUsd", Math.max(0, Number(e.target.value)))
                  }
                  className="min-h-10 rounded-lg border border-border bg-card px-2.5 font-mono text-xs text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Migration cost (USD)</span>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={input.migrationCostUsd}
                  onChange={(e) =>
                    updateField("migrationCostUsd", Math.max(0, Number(e.target.value)))
                  }
                  className="min-h-10 rounded-lg border border-border bg-card px-2.5 font-mono text-xs text-foreground"
                />
              </label>
            </div>

            {sliders.map((slider) => {
              const val = input[slider.key];
              return (
                <label key={slider.key} className="grid gap-1.5 text-xs">
                  <div className="flex items-center justify-between tabular-nums">
                    <span className="font-medium text-foreground">{slider.label}</span>
                    <span className="font-mono font-semibold text-primary">
                      {val > 0 && slider.min < 0 ? "+" : ""}
                      {val}
                      {slider.suffix}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={slider.min}
                    max={slider.max}
                    value={val}
                    onChange={(e) => updateField(slider.key, Number(e.target.value))}
                    className="h-2 w-full cursor-pointer accent-primary"
                  />
                </label>
              );
            })}
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-4">
            <h3 className="m-0 text-sm font-semibold text-foreground">
              Monthly Scenario Comparison
            </h3>
            <p className="mt-0.5 m-0 text-xs text-muted-foreground">
              Stressed spend vs. budget cap across standard shock bands.
            </p>
            <div className="mt-3 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    tickFormatter={(v) => `$${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "hsl(var(--card))",
                      borderColor: "hsl(var(--border))",
                      fontSize: "12px",
                    }}
                    formatter={(value) => [
                      formatMoney(Number(value), { maximumFractionDigits: 0 }),
                      "Monthly",
                    ]}
                  />
                  <Bar
                    dataKey="monthlyUsd"
                    name="Monthly spend"
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="budgetUsd"
                    name="Budget cap"
                    fill="hsl(var(--saving))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <h3 className="m-0 text-sm font-semibold text-foreground">Break-Even Mitigation Levers</h3>
        <p className="mt-1 m-0 text-xs text-muted-foreground">
          Estimated monthly offsets from engineering levers against the configured shock.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3 tabular-nums">
          {result.mitigations.map((lever) => (
            <div key={lever.id} className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="flex items-start justify-between gap-2">
                <strong className="text-sm text-foreground">{lever.label}</strong>
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold ${
                    lever.coversShock ? "text-saving" : "text-money-text"
                  }`}
                >
                  {lever.coversShock ? "Covers shock" : "Partial"}
                </span>
              </div>
              <p className="mt-1 m-0 text-xs text-muted-foreground">{lever.description}</p>
              <div className="mt-2.5 flex items-baseline justify-between border-t border-border pt-2 font-mono text-xs">
                <span className="text-muted-foreground">
                  Up to -{lever.achievablePct.toFixed(0)}%
                </span>
                <strong className="text-saving">
                  {formatMoney(lever.estimatedMonthlySavedUsd, { maximumFractionDigits: 0 })}/mo
                </strong>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

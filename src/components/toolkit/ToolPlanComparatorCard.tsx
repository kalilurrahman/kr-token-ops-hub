import { useMemo, useState } from "react";
import { Briefcase, Calculator, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { hostedModelOptions } from "@/tokenops/data";

export function ToolPlanComparatorCard({ toolName }: { toolName: string }) {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const [seats, setSeats] = useState(25);
  const [seatPriceUsd, setSeatPriceUsd] = useState(39);
  const [monthlyCallsPerSeat, setMonthlyCallsPerSeat] = useState(1_200);
  const [modelId, setModelId] = useState(() => hostedModelOptions[0]?.id ?? "");
  const [cacheHitPct, setCacheHitPct] = useState(profile.cacheHitRatePct || 65);
  const [addedToTray, setAddedToTray] = useState(false);

  const selectedModel = useMemo(
    () =>
      hostedModelOptions.find((m) => m.id === modelId) ??
      hostedModelOptions.find((m) => (m.inputPrice ?? 0) > 0) ??
      hostedModelOptions[0],
    [modelId],
  );

  const calc = useMemo(() => {
    const totalCalls = Math.max(0, seats) * Math.max(0, monthlyCallsPerSeat);
    // Average agentic/coding prompt: 8,000 input tokens (75% prefix), 600 output tokens
    const totalInTokensM = (totalCalls * 8_000) / 1_000_000;
    const totalOutTokensM = (totalCalls * 600) / 1_000_000;

    const inRate = selectedModel?.inputPrice ?? 1.5;
    const outRate = selectedModel?.outputPrice ?? 6;
    const cachedRate = selectedModel?.cachedInputPrice ?? inRate * 0.25;
    const discountFactor = 1 - Math.min(0.6, Math.max(0, profile.enterpriseDiscountPct) / 100);

    const flatSeatMonthlyUsd = Math.max(0, seats) * Math.max(0, seatPriceUsd);
    const uncachedApiMonthlyUsd =
      (totalInTokensM * inRate + totalOutTokensM * outRate) * discountFactor;

    const hitFrac = Math.min(0.95, Math.max(0, cacheHitPct) / 100) * 0.75;
    const cachedApiMonthlyUsd =
      (totalInTokensM * (1 - hitFrac) * inRate +
        totalInTokensM * hitFrac * cachedRate +
        totalOutTokensM * outRate) *
      discountFactor;

    const cheapestUsd = Math.min(flatSeatMonthlyUsd, uncachedApiMonthlyUsd, cachedApiMonthlyUsd);
    const recommendedPlan =
      cheapestUsd === flatSeatMonthlyUsd
        ? "Flat Seat Plan"
        : cheapestUsd === cachedApiMonthlyUsd
          ? "Cached BYOK API"
          : "Uncached BYOK API";
    const monthlySavedVsWorstUsd =
      Math.max(flatSeatMonthlyUsd, uncachedApiMonthlyUsd) - cheapestUsd;

    return {
      flatSeatMonthlyUsd,
      uncachedApiMonthlyUsd,
      cachedApiMonthlyUsd,
      recommendedPlan,
      monthlySavedVsWorstUsd,
    };
  }, [
    seats,
    seatPriceUsd,
    monthlyCallsPerSeat,
    selectedModel,
    cacheHitPct,
    profile.enterpriseDiscountPct,
  ]);

  const pushToTray = () => {
    addBusinessCaseItem({
      title: `${toolName}: Switch to ${calc.recommendedPlan} (${seats} seats)`,
      sourceTool: "Tool Guides Plan Comparator",
      sourcePath: "/tool-guides#plan-comparator",
      monthlyImpactUsd: Math.round(calc.monthlySavedVsWorstUsd),
      implementationCostUsd: 1_500,
      category: "savings",
      notes: `${monthlyCallsPerSeat.toLocaleString()} calls/seat/mo on ${selectedModel?.name ?? "selected model"} with ${cacheHitPct}% cache hit rate.`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="plan-comparator"
      aria-labelledby="plan-comparator-heading"
      className="mt-8 rounded-xl border border-border bg-card p-5 print-keep"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Seat vs. BYOK API Economics</p>
          <h2
            id="plan-comparator-heading"
            className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground"
          >
            <Calculator className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Interactive Tool-Plan Cost Comparator — {toolName}</span>
          </h2>
          <p className="mt-1 m-0 text-xs text-muted-foreground">
            Compare flat per-seat subscriptions against uncached and prefix-cached BYOK API billing.
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          className="min-h-10 whitespace-nowrap no-print"
          onClick={pushToTray}
        >
          {addedToTray ? (
            <Check className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Briefcase className="h-4 w-4" aria-hidden="true" />
          )}
          <span>{addedToTray ? "Added to Tray" : "Push Savings to Tray"}</span>
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-muted-foreground">Active seats</span>
          <input
            type="number"
            min={1}
            value={seats}
            onChange={(e) => {
              setSeats(Math.max(1, Number(e.target.value)));
              setAddedToTray(false);
            }}
            className="min-h-10 rounded-lg border border-border bg-surface-1 px-2.5 font-mono text-xs text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-muted-foreground">Seat plan ($/seat/mo)</span>
          <input
            type="number"
            min={0}
            value={seatPriceUsd}
            onChange={(e) => {
              setSeatPriceUsd(Math.max(0, Number(e.target.value)));
              setAddedToTray(false);
            }}
            className="min-h-10 rounded-lg border border-border bg-surface-1 px-2.5 font-mono text-xs text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-muted-foreground">Calls / seat / mo</span>
          <input
            type="number"
            min={50}
            step={100}
            value={monthlyCallsPerSeat}
            onChange={(e) => {
              setMonthlyCallsPerSeat(Math.max(0, Number(e.target.value)));
              setAddedToTray(false);
            }}
            className="min-h-10 rounded-lg border border-border bg-surface-1 px-2.5 font-mono text-xs text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-muted-foreground">BYOK model</span>
          <select
            aria-label="Select BYOK model"
            value={selectedModel?.id ?? ""}
            onChange={(e) => {
              setModelId(e.target.value);
              setAddedToTray(false);
            }}
            className="min-h-10 rounded-lg border border-border bg-surface-1 px-2.5 text-xs text-foreground"
          >
            {hostedModelOptions
              .filter((m) => (m.inputPrice ?? 0) > 0)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs">
          <span className="font-medium text-muted-foreground">Cache hit rate ({cacheHitPct}%)</span>
          <input
            type="range"
            min={0}
            max={95}
            value={cacheHitPct}
            onChange={(e) => {
              setCacheHitPct(Number(e.target.value));
              setAddedToTray(false);
            }}
            className="my-auto h-2 w-full cursor-pointer accent-primary"
          />
        </label>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Flat Seat Plan / mo</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {formatMoney(calc.flatSeatMonthlyUsd, { maximumFractionDigits: 0 })}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Uncached BYOK / mo</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {formatMoney(calc.uncachedApiMonthlyUsd, {
              applyDiscount: false,
              maximumFractionDigits: 0,
            })}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Cached BYOK / mo</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-saving">
            {formatMoney(calc.cachedApiMonthlyUsd, {
              applyDiscount: false,
              maximumFractionDigits: 0,
            })}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Optimal Mode</div>
          <div className="mt-0.5 text-sm font-bold text-money-text">{calc.recommendedPlan}</div>
          <div className="text-[11px] text-saving">
            Saves {formatMoney(calc.monthlySavedVsWorstUsd, { maximumFractionDigits: 0 })}/mo
          </div>
        </div>
      </div>
    </section>
  );
}

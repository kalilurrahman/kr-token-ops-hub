import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Check, Link2, Sparkles } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Route } from "@/routes/calculator";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DIURNAL_CURVES,
  PTU_PROVIDER_PRESETS,
  calculatePtuCapacityPlan,
  type DiurnalPatternId,
  type PtuProviderPresetId,
} from "@/lib/ptu-capacity-economics";
import { ptuParamsFromSearch, ptuShareUrl } from "@/lib/calculator-scenario";

export function PtuCapacityPlanner() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const { profile, allPricedModels, formatMoney, formatRate } = useWorkspace();
  const chart = useChartTheme();

  const pricedModels = useMemo(
    () => allPricedModels.filter((m) => m.outputPrice > 0),
    [allPricedModels],
  );
  const defaultModelId =
    pricedModels.find((m) => m.name.toLowerCase().includes("sol"))?.id ??
    pricedModels.find((m) => (m.inputPrice ?? 0) >= 1.5)?.id ??
    pricedModels[0]?.id ??
    "";

  const [initial] = useState(() => ptuParamsFromSearch(search, defaultModelId));
  const [providerId, setProviderId] = useState<PtuProviderPresetId>(initial.providerId);
  const [modelId, setModelId] = useState<string>(initial.modelId || defaultModelId);
  const [peakTpm, setPeakTpm] = useState<number>(initial.peakTpm);
  const [committedUnits, setCommittedUnits] = useState<number>(initial.committedUnits);
  const [outputSharePct, setOutputSharePct] = useState<number>(initial.outputSharePct);
  const [diurnalPattern, setDiurnalPattern] = useState<DiurnalPatternId>(initial.diurnalPattern);
  const [weekendTrafficPct, setWeekendTrafficPct] = useState<number>(initial.weekendTrafficPct);
  const [allowPaygoSpillover, setAllowPaygoSpillover] = useState<boolean>(
    initial.allowPaygoSpillover,
  );
  const [copiedLink, setCopiedLink] = useState(false);

  const providerPreset = useMemo(
    () => PTU_PROVIDER_PRESETS.find((p) => p.id === providerId) ?? PTU_PROVIDER_PRESETS[0],
    [providerId],
  );
  const activeModel = useMemo(
    () => pricedModels.find((m) => m.id === modelId) ?? pricedModels[0],
    [pricedModels, modelId],
  );

  const plan = useMemo(() => {
    if (!activeModel) return null;
    return calculatePtuCapacityPlan({
      providerId,
      peakTpm,
      outputSharePct,
      paygoInputPerMtok: activeModel.inputPrice,
      paygoOutputPerMtok: activeModel.outputPrice,
      committedUnits,
      monthlyUsdPerUnit: providerPreset.monthlyUsdPerUnit,
      tpmPerUnit: providerPreset.tpmPerUnit,
      diurnalPattern,
      weekendTrafficPct,
      allowPaygoSpillover,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    activeModel,
    providerId,
    peakTpm,
    outputSharePct,
    committedUnits,
    providerPreset,
    diurnalPattern,
    weekendTrafficPct,
    allowPaygoSpillover,
    profile.enterpriseDiscountPct,
  ]);

  const copyPtuShareLink = async () => {
    const shareParams = {
      providerId,
      peakTpm,
      committedUnits,
      outputSharePct,
      diurnalPattern,
      weekendTrafficPct,
      allowPaygoSpillover,
      modelId: activeModel?.id ?? "",
    };
    const url = ptuShareUrl(window.location.origin, shareParams);
    void navigate({
      search: (prev) => ({
        ...prev,
        cat: "infra",
        focus: "ptu-capacity",
        ptuProv: shareParams.providerId,
        ptuPeak: Math.round(shareParams.peakTpm),
        ptuUnits: Math.round(shareParams.committedUnits),
        ptuOut: Math.round(shareParams.outputSharePct),
        ptuCurve: shareParams.diurnalPattern,
        ptuWknd: Math.round(shareParams.weekendTrafficPct),
        ptuBurst: shareParams.allowPaygoSpillover ? 1 : 0,
        ...(shareParams.modelId ? { ptuModel: shareParams.modelId } : {}),
      }),
      replace: true,
      resetScroll: false,
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (!activeModel || !plan) return null;

  return (
    <article id="ptu-capacity" className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Committed Capacity &amp; Diurnal Bursting</p>
          <h2 className="text-xl font-semibold text-foreground">
            PTU / GSU vs. PayGo Diurnal Capacity &amp; Spillover Planner
          </h2>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Model 24-hour weekday and weekend demand against committed Provisioned Throughput Units
            ({providerPreset.unitName}s). Compare 100% PayGo, 100% Peak PTU, and Hybrid PTU Baseline
            + PayGo Spillover with live 429 throttle risk detection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCommittedUnits(plan.recommendedUnits)}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Apply Optimal ({plan.recommendedUnits} {providerPreset.unitName}s)
            </span>
          </button>
          <button
            type="button"
            onClick={() => void copyPtuShareLink()}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            {copiedLink ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>{copiedLink ? "PTU Link Copied" : "Share PTU Link"}</span>
          </button>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Reservation Program</span>
          <select
            value={providerId}
            onChange={(e) => setProviderId(e.target.value as PtuProviderPresetId)}
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs text-foreground"
          >
            {PTU_PROVIDER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} (${p.monthlyUsdPerUnit}/{p.unitName}/mo)
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">PayGo Benchmark Model</span>
          <select
            value={activeModel.id}
            onChange={(e) => setModelId(e.target.value)}
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs text-foreground"
          >
            {pricedModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({formatRate(m.inputPrice)}/{formatRate(m.outputPrice)})
              </option>
            ))}
          </select>
        </label>

        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Diurnal Traffic Profile</span>
          <select
            value={diurnalPattern}
            onChange={(e) => setDiurnalPattern(e.target.value as DiurnalPatternId)}
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs text-foreground"
          >
            {(Object.entries(DIURNAL_CURVES) as [DiurnalPatternId, { label: string }][]).map(
              ([id, cfg]) => (
                <option key={id} value={id}>
                  {cfg.label}
                </option>
              ),
            )}
          </select>
        </label>

        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Peak Weekday Demand (TPM)</span>
          <input
            type="number"
            min={5_000}
            step={25_000}
            value={peakTpm}
            onChange={(e) => setPeakTpm(Math.max(5_000, Number(e.target.value) || 5_000))}
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>

        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">
            Committed {providerPreset.unitName}s ({plan.ptuCeilingTpm.toLocaleString()} TPM cap)
          </span>
          <input
            type="number"
            min={0}
            max={plan.fullPeakPtuUnits * 2}
            value={committedUnits}
            onChange={(e) => setCommittedUnits(Math.max(0, Number(e.target.value) || 0))}
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>

        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Output Token Share (%)</span>
          <input
            type="number"
            min={5}
            max={80}
            value={outputSharePct}
            onChange={(e) =>
              setOutputSharePct(Math.min(80, Math.max(5, Number(e.target.value) || 20)))
            }
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>

        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Weekend Load (% of Weekday)</span>
          <input
            type="number"
            min={10}
            max={100}
            value={weekendTrafficPct}
            onChange={(e) =>
              setWeekendTrafficPct(Math.min(100, Math.max(10, Number(e.target.value) || 35)))
            }
            className="mt-1 w-full rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>

        <div className="flex flex-col justify-end">
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-1 px-3 py-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={allowPaygoSpillover}
              onChange={(e) => setAllowPaygoSpillover(e.target.checked)}
              className="h-3.5 w-3.5"
            />
            <span>Burst excess peak to PayGo</span>
          </label>
        </div>
      </div>

      {/* KPI Comparison Cards */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <p className="text-xs text-muted-foreground">100% PayGo Monthly</p>
          <p className="mt-1 text-lg font-bold text-foreground">
            {formatMoney(plan.paygoOnlyMonthlyUsd, { applyDiscount: false })}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {(plan.monthlyTotalTokens / 1_000_000_000).toFixed(2)}B total tokens / mo
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <p className="text-xs text-muted-foreground">
            Hybrid ({committedUnits} {providerPreset.unitName}s + Spillover)
          </p>
          <p className="mt-1 text-lg font-bold text-saving">
            {formatMoney(plan.hybridTotalMonthlyUsd, { applyDiscount: false })}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Fixed {formatMoney(plan.ptuFixedMonthlyUsd, { applyDiscount: false })} + Burst{" "}
            {formatMoney(plan.spilloverMonthlyUsd, { applyDiscount: false })}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <p className="text-xs text-muted-foreground">Net Delta vs. PayGo</p>
          <p
            className={`mt-1 text-lg font-bold ${
              plan.netMonthlySavingsVsPaygoUsd >= 0 ? "text-saving" : "text-risk"
            }`}
          >
            {plan.netMonthlySavingsVsPaygoUsd >= 0 ? "Save " : "+"}
            {formatMoney(Math.abs(plan.netMonthlySavingsVsPaygoUsd), { applyDiscount: false })}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {plan.netSavingsPct >= 0 ? "-" : "+"}
            {Math.abs(plan.netSavingsPct).toFixed(1)}% vs 100% PayGo · 100% Peak PTU:{" "}
            {formatMoney(plan.fullPeakPtuMonthlyUsd, { applyDiscount: false })}
          </p>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <p className="text-xs text-muted-foreground">Utilization vs. Break-Even</p>
          <p className="mt-1 text-lg font-bold text-foreground">
            {plan.effectiveUtilizationPct.toFixed(1)}%{" "}
            <span className="text-xs font-normal text-muted-foreground">
              (BE: {plan.breakEvenUtilizationPct.toFixed(0)}%)
            </span>
          </p>
          <p
            className={`mt-0.5 text-xs font-medium ${
              plan.throttleRiskLevel === "high" || plan.throttleRiskLevel === "moderate"
                ? "text-risk"
                : "text-saving"
            }`}
          >
            {allowPaygoSpillover
              ? `${plan.throttledHoursPerWeekday}h/day auto-burst to PayGo`
              : plan.throttledHoursPerWeekday > 0
                ? `${plan.throttledHoursPerWeekday}h/day 429 throttle risk (${plan.throttleRiskLevel})`
                : "Zero 429 throttle hours"}
          </p>
        </div>
      </div>

      {!allowPaygoSpillover && plan.throttledHoursPerWeekday > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-risk/50 bg-risk/10 px-3.5 py-2.5 text-xs text-risk">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            PayGo spillover is off: demand exceeds your {plan.ptuCeilingTpm.toLocaleString()} TPM
            commitment for <strong>{plan.throttledHoursPerWeekday} hours/weekday</strong>, risking
            HTTP 429 queue stalls. Enable PayGo spillover or raise units to {plan.fullPeakPtuUnits}{" "}
            {providerPreset.unitName}s.
          </span>
        </div>
      )}

      {/* 24-Hour Diurnal Chart */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            24-Hour Weekday Demand Curve vs. Committed {providerPreset.unitName} Ceiling (TPM)
          </h3>
          <span className="text-xs text-muted-foreground">
            {DIURNAL_CURVES[diurnalPattern].description}
          </span>
        </div>
        <div className="mt-3 h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={plan.hourlyProfile}>
              <CartesianGrid stroke={chart.grid} vertical={false} />
              <XAxis
                dataKey="hour"
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11, fontFamily: chart.mono }}
                interval={2}
              />
              <YAxis
                stroke={chart.axis}
                tick={{ fill: chart.axis, fontSize: 11, fontFamily: chart.mono }}
              />
              <Tooltip contentStyle={chart.tooltip} />
              <Legend />
              <Area
                type="monotone"
                dataKey="ptuServedTpm"
                stackId="1"
                name={`Served by ${providerPreset.unitName}s (TPM)`}
                stroke={chart.saving}
                fill={chart.savingFill}
              />
              <Area
                type="monotone"
                dataKey="spilloverTpm"
                stackId="1"
                name={
                  allowPaygoSpillover ? "PayGo Burst Spillover (TPM)" : "Unserved 429 Risk (TPM)"
                }
                stroke={chart.baseline}
                fill={chart.baselineFill}
              />
              <Line
                type="stepAfter"
                dataKey="ptuCeilingTpm"
                name={`${providerPreset.unitName} Ceiling (${plan.ptuCeilingTpm.toLocaleString()} TPM)`}
                stroke={chart.money}
                strokeWidth={2}
                dot={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <p className="mt-3 text-xs text-muted-foreground">{providerPreset.note}</p>
    </article>
  );
}

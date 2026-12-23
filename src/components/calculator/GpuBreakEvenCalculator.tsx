import { useMemo, useState } from "react";
import {
  Bar,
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
import { useChartTheme } from "@/lib/chart-theme";
import { GPU_HARDWARE_PRESETS, calculateGpuApiBreakEven } from "@/lib/gpu-tco-economics";
import { hostedModelOptions, openModelOptions } from "@/tokenops/data";

export function GpuBreakEvenCalculator() {
  const { profile, formatMoney } = useWorkspace();
  const t = useChartTheme();

  const [openModelId, setOpenModelId] = useState(openModelOptions[0]?.id ?? "openai/gpt-oss-120b");
  const [hostedModelId, setHostedModelId] = useState(
    hostedModelOptions[1]?.id ?? hostedModelOptions[0]?.id ?? "",
  );
  const [presetId, setPresetId] = useState(GPU_HARDWARE_PRESETS[0].id);
  const [gpusPerReplica, setGpusPerReplica] = useState(
    GPU_HARDWARE_PRESETS[0].recommendedGpusPerReplica,
  );
  const [replicas, setReplicas] = useState(1);
  const [gpuHourlyRateUsd, setGpuHourlyRateUsd] = useState(GPU_HARDWARE_PRESETS[0].hourlyRateUsd);
  const [utilizationPct, setUtilizationPct] = useState(55);
  const [throughputPerGpu, setThroughputPerGpu] = useState(
    GPU_HARDWARE_PRESETS[0].typicalTokPerSecPerGpu,
  );
  const [monthlyOpsUsd, setMonthlyOpsUsd] = useState(4200);
  const [monthlyVolumeMillions, setMonthlyVolumeMillions] = useState(900);
  const [inputSharePct, setInputSharePct] = useState(75);

  const hostedModel = useMemo(
    () => hostedModelOptions.find((m) => m.id === hostedModelId) ?? hostedModelOptions[0],
    [hostedModelId],
  );
  const selectedOpenModel = useMemo(
    () => openModelOptions.find((m) => m.id === openModelId) ?? openModelOptions[0],
    [openModelId],
  );

  const applyGpuPreset = (nextId: string) => {
    setPresetId(nextId);
    const preset = GPU_HARDWARE_PRESETS.find((p) => p.id === nextId);
    if (!preset) return;
    setGpuHourlyRateUsd(preset.hourlyRateUsd);
    setThroughputPerGpu(preset.typicalTokPerSecPerGpu);
    setGpusPerReplica(preset.recommendedGpusPerReplica);
  };

  const result = useMemo(
    () =>
      calculateGpuApiBreakEven({
        gpusPerReplica,
        replicas,
        gpuHourlyRateUsd,
        sustainedUtilizationPct: utilizationPct,
        throughputTokPerSecPerGpu: throughputPerGpu,
        monthlyOpsOverheadUsd: monthlyOpsUsd,
        monthlyTokenVolumeMillions: monthlyVolumeMillions,
        inputSharePct,
        hostedInputUsdPerMtok: hostedModel?.inputPrice ?? 2,
        hostedOutputUsdPerMtok: hostedModel?.outputPrice ?? 10,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
      }),
    [
      gpusPerReplica,
      replicas,
      gpuHourlyRateUsd,
      utilizationPct,
      throughputPerGpu,
      monthlyOpsUsd,
      monthlyVolumeMillions,
      inputSharePct,
      hostedModel,
      profile.enterpriseDiscountPct,
    ],
  );

  const verdictLabel = result.overCapacity
    ? "Over capacity — add replicas"
    : result.verdict === "self-hosted-wins"
      ? "Self-hosted GPU wins"
      : result.verdict === "near-parity"
        ? "Near TCO parity"
        : "Hosted API cheaper";

  const verdictClass =
    result.overCapacity || result.verdict === "hosted-wins"
      ? "text-risk"
      : result.verdict === "near-parity"
        ? "text-money-text"
        : "text-saving";

  return (
    <article id="gpu-tco" className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Open-Weight GPU Fleet vs. API</p>
          <h2 className="text-xl font-semibold text-foreground">
            Self-Hosted GPU Cluster vs. Hosted API Break-Even
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Open-weight models carry <code className="font-mono">null</code> universal token prices.
            Simulate fixed GPU compute + ML Ops overhead + utilization curve against any verified
            hosted API rate
            {profile.enterpriseDiscountPct > 0
              ? ` with your -${profile.enterpriseDiscountPct}% EDP discount`
              : ""}
            .
          </p>
        </div>
        <div className={`text-xs font-semibold ${verdictClass}`}>{verdictLabel}</div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-5">
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Open-weight target model ({selectedOpenModel?.license ?? "Open weight"})
            <select
              value={openModelId}
              onChange={(e) => setOpenModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {openModelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.provider} · {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Hosted API comparison baseline
            <select
              value={hostedModelId}
              onChange={(e) => setHostedModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {hostedModelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.provider})
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            GPU node preset
            <select
              value={presetId}
              onChange={(e) => applyGpuPreset(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {GPU_HARDWARE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label} (${preset.hourlyRateUsd.toFixed(2)}/hr)
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-muted-foreground">
            GPUs / replica
            <input
              type="number"
              min={1}
              max={16}
              value={gpusPerReplica}
              onChange={(e) => setGpusPerReplica(Math.max(1, Number(e.target.value) || 1))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Replicas (HA)
            <input
              type="number"
              min={1}
              max={64}
              value={replicas}
              onChange={(e) => setReplicas(Math.max(1, Number(e.target.value) || 1))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            GPU rate ($/hr)
            <input
              type="number"
              min={0.5}
              step={0.05}
              value={gpuHourlyRateUsd}
              onChange={(e) => setGpuHourlyRateUsd(Math.max(0.1, Number(e.target.value) || 1))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Throughput (tok/s/GPU)
            <input
              type="number"
              min={10}
              step={5}
              value={throughputPerGpu}
              onChange={(e) => setThroughputPerGpu(Math.max(5, Number(e.target.value) || 10))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Utilization (%)
            <input
              type="number"
              min={10}
              max={95}
              value={utilizationPct}
              onChange={(e) =>
                setUtilizationPct(Math.min(95, Math.max(10, Number(e.target.value) || 50)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Monthly ML Ops ($)
            <input
              type="number"
              min={0}
              step={500}
              value={monthlyOpsUsd}
              onChange={(e) => setMonthlyOpsUsd(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Volume (M tokens/mo)
            <input
              type="number"
              min={10}
              step={50}
              value={monthlyVolumeMillions}
              onChange={(e) => setMonthlyVolumeMillions(Math.max(1, Number(e.target.value) || 10))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-muted-foreground">
            Input share (%)
            <input
              type="number"
              min={10}
              max={95}
              value={inputSharePct}
              onChange={(e) =>
                setInputSharePct(Math.min(95, Math.max(10, Number(e.target.value) || 75)))
              }
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-surface-1 p-4 tabular-nums sm:grid-cols-4">
            <div>
              <div className="text-xs text-muted-foreground">Self-hosted TCO / mo</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.totalMonthlySelfHostedUsd, { applyDiscount: false })}
              </div>
              <div className="text-xs text-muted-foreground">
                {result.totalGpus} GPUs + ${monthlyOpsUsd.toLocaleString()} ops
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Hosted API / mo</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.monthlyHostedApiUsd, { applyDiscount: false })}
              </div>
              <div className="text-xs text-muted-foreground">
                @${result.hostedBlendedPerMtokUsd.toFixed(2)}/1M blended
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Effective GPU $/1M</div>
              <div className="mt-1 font-mono text-lg font-semibold text-money-text">
                ${result.selfHostedEffectivePerMtokUsd.toFixed(2)}
              </div>
              <div className="text-xs text-muted-foreground">
                {result.fleetUtilizationNeededPct.toFixed(1)}% fleet load
              </div>
            </div>
            <div>
              <div className="text-xs text-muted-foreground">Break-even volume</div>
              <div className="mt-1 font-mono text-lg font-semibold text-saving">
                {result.breakEvenMillionTokensPerMonth
                  ? `${Math.round(result.breakEvenMillionTokensPerMonth).toLocaleString()}M`
                  : "—"}
              </div>
              <div className="text-xs text-muted-foreground">
                {result.monthlySavingsUsd >= 0
                  ? `Saves ${formatMoney(result.monthlySavingsUsd, { applyDiscount: false })}/mo`
                  : `Delta +${formatMoney(Math.abs(result.monthlySavingsUsd), { applyDiscount: false })}/mo`}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-1 p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Effective $/1M tokens across cluster utilization vs. hosted API flat line
            </p>
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={result.utilizationCurve}>
                  <CartesianGrid stroke={t.grid} vertical={false} />
                  <XAxis
                    dataKey="utilizationPct"
                    tickFormatter={(v) => `${v}%`}
                    stroke={t.axis}
                    tick={{ fontSize: 11 }}
                  />
                  <YAxis tickFormatter={(v) => `$${v}`} stroke={t.axis} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={t.tooltip}
                    formatter={(v: unknown) => [`$${Number(v).toFixed(2)} / 1M`, ""]}
                    labelFormatter={(l) => `${l}% sustained GPU utilization`}
                  />
                  <Legend wrapperStyle={{ fontSize: "11px" }} />
                  <Bar
                    dataKey="selfHostedPerMtokUsd"
                    name="Self-Hosted GPU $/1M"
                    fill={t.money}
                    radius={[4, 4, 0, 0]}
                  />
                  <Line
                    type="monotone"
                    dataKey="hostedBlendedPerMtokUsd"
                    name="Hosted API $/1M"
                    stroke={t.saving}
                    strokeWidth={2.5}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

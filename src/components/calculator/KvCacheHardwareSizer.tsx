import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Cpu } from "lucide-react";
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
  DEFAULT_KV_CACHE_INPUT,
  GPU_HARDWARE_PRESETS,
  MODEL_ARCH_PRESETS,
  QUANT_BYTES_PER_PARAM,
  calculateKvCacheSizing,
  type KvCacheSizerInput,
  type QuantizationMode,
} from "@/lib/kv-cache-sizer";

export function KvCacheHardwareSizer() {
  const { formatMoney } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<KvCacheSizerInput>({ ...DEFAULT_KV_CACHE_INPUT });

  const result = useMemo(() => calculateKvCacheSizing(input), [input]);

  const chartData = useMemo(
    () => [
      {
        label: "VRAM Footprint (GB)",
        Weights: Number(result.modelWeightsVramGb.toFixed(1)),
        KvCache: Number(result.totalKvCacheRequiredGb.toFixed(1)),
        Overhead: Number(result.activationOverheadGb.toFixed(1)),
      },
      {
        label: `Cluster (${input.gpuCount}× ${result.gpu.vramPerGpuGb}GB)`,
        Capacity: result.totalClusterVramGb,
      },
    ],
    [result, input.gpuCount],
  );

  const handleGpuChange = (gpuId: string) => {
    const preset = GPU_HARDWARE_PRESETS.find((g) => g.id === gpuId);
    setInput((prev) => ({
      ...prev,
      gpuId,
      hourlyUsdPerGpu: preset?.defaultHourlyUsd ?? prev.hourlyUsdPerGpu,
    }));
  };

  const handleArchChange = (modelArchId: string) => {
    const preset = MODEL_ARCH_PRESETS.find((a) => a.id === modelArchId);
    setInput((prev) => ({
      ...prev,
      modelArchId,
      expectedTokPerSecPerGpu:
        preset?.defaultThroughputTokPerSecPerGpu ?? prev.expectedTokPerSecPerGpu,
    }));
  };

  return (
    <section
      id="kv-cache-sizer"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="kv-cache-sizer-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Cpu size={13} aria-hidden="true" />
            <span>Calculator #34 · Self-Hosted Inference Sizing</span>
          </div>
          <h2 id="kv-cache-sizer-heading" className="mt-1 text-xl font-semibold text-foreground">
            KV-Cache VRAM, Quantization &amp; Concurrency Hardware Sizer
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Size exact model weights, GQA/MLA KV-cache memory per sequence, activation overhead, and
            max concurrency across H100, H200, B200, MI300X, and A100 clusters. Implied token cost
            is derived strictly from your throughput and utilization inputs (never assumed zero).
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            GPU Hardware
            <select
              value={input.gpuId}
              onChange={(e) => handleGpuChange(e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
            >
              {GPU_HARDWARE_PRESETS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label} — ${g.defaultHourlyUsd.toFixed(2)}/hr
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            Model Architecture
            <select
              value={input.modelArchId}
              onChange={(e) => handleArchChange(e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
            >
              {MODEL_ARCH_PRESETS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            Quantization Format
            <select
              value={input.quantization}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  quantization: e.target.value as QuantizationMode,
                }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
            >
              {(Object.keys(QUANT_BYTES_PER_PARAM) as QuantizationMode[]).map((k) => (
                <option key={k} value={k}>
                  {QUANT_BYTES_PER_PARAM[k].label}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            GPU Count
            <input
              type="number"
              min={1}
              max={64}
              value={input.gpuCount}
              onChange={(e) =>
                setInput((prev) => ({ ...prev, gpuCount: Math.max(1, Number(e.target.value)) }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            GPU Rate ($/hr each)
            <input
              type="number"
              min={0}
              step={0.05}
              value={input.hourlyUsdPerGpu}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  hourlyUsdPerGpu: Math.max(0, Number(e.target.value)),
                }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Context Length (tokens)
            <input
              type="number"
              min={256}
              step={1024}
              value={input.targetContextTokens}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  targetContextTokens: Math.max(256, Number(e.target.value)),
                }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Target Concurrency (seqs)
            <input
              type="number"
              min={1}
              value={input.targetConcurrency}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  targetConcurrency: Math.max(1, Number(e.target.value)),
                }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Throughput (tok/s/GPU)
            <input
              type="number"
              min={0}
              value={input.expectedTokPerSecPerGpu}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  expectedTokPerSecPerGpu: Math.max(0, Number(e.target.value)),
                }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Avg Utilization (%)
            <input
              type="number"
              min={0}
              max={100}
              value={input.utilizationPct}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  utilizationPct: Math.min(100, Math.max(0, Number(e.target.value))),
                }))
              }
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 tabular-nums">
            <div
              className={`rounded-lg border p-3.5 ${
                result.fitsInCluster ? "border-saving/40 bg-saving/10" : "border-risk/40 bg-risk/10"
              }`}
            >
              <div className="flex items-center gap-1 text-xs">
                {result.fitsInCluster ? (
                  <CheckCircle2 size={13} className="text-saving" aria-hidden="true" />
                ) : (
                  <AlertTriangle size={13} className="text-risk" aria-hidden="true" />
                )}
                <span className={result.fitsInCluster ? "text-saving" : "text-risk"}>
                  {result.fitsInCluster ? "Fits in Cluster" : "OOM — Add GPUs"}
                </span>
              </div>
              <div
                className={`mt-1 font-mono text-xl font-semibold ${
                  result.fitsInCluster ? "text-saving" : "text-risk"
                }`}
              >
                {result.totalVramRequiredGb.toFixed(1)} / {result.totalClusterVramGb} GB
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Min recommended: {result.recommendedMinGpus}× GPU
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Max Supported Concurrency</div>
              <div className="mt-1 font-mono text-xl font-semibold text-foreground">
                {result.maxSupportedConcurrency} seqs
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                KV/seq: {result.kvCachePerSeqGb.toFixed(2)} GB @{" "}
                {Math.round(input.targetContextTokens / 1000)}K ctx
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Implied Token Cost</div>
              <div className="mt-1 font-mono text-xl font-semibold text-money-text">
                {result.impliedUsdPerMillionTokens !== null
                  ? `$${result.impliedUsdPerMillionTokens.toFixed(3)}/M`
                  : "N/A (supply TPS/util)"}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Cluster: {formatMoney(result.monthlyClusterCostUsd)}/mo
              </div>
            </div>
          </div>

          <div className="h-[245px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="label" stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="Weights" name="Model Weights (GB)" stackId="req" fill={t.money} />
                <Bar dataKey="KvCache" name="KV Cache (GB)" stackId="req" fill={t.saving} />
                <Bar
                  dataKey="Overhead"
                  name="Activation Overhead (GB)"
                  stackId="req"
                  fill={t.baseline}
                />
                <Bar dataKey="Capacity" name="Cluster VRAM (GB)" fill={t.series[0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  );
}

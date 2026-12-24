import { useMemo, useState } from "react";
import { Briefcase, Check, Film, RotateCcw } from "lucide-react";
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
  calculateMediaGenerationCost,
  type MediaGenerationInput,
} from "@/lib/media-generation-cost";
import { multimodalCatalogue } from "@/tokenops/data";

function buildDefaultMediaInput(): MediaGenerationInput {
  const imageRate = multimodalCatalogue.find((e) => e.id === "media/image-generation");
  const videoRate = multimodalCatalogue.find((e) => e.id === "media/video-generation");
  const ttsRate = multimodalCatalogue.find((e) => e.id === "pipeline/stt-llm-tts-cascade");

  return {
    monthlyFinalImages: 15_000,
    imageDraftTakesPerFinal: 4,
    imageStandardRateUsd: imageRate?.primaryRateUsd ?? 0.015,
    imageHighDetailRateUsd: imageRate?.secondaryRateUsd ?? 0.04,
    monthlyFinalClips: 800,
    avgClipSeconds: 6,
    videoDraftTakesPerFinal: 3,
    videoFast720pRatePerSecUsd: videoRate?.primaryRateUsd ?? 0.15,
    videoHq1080pRatePerSecUsd: videoRate?.secondaryRateUsd ?? 0.5,
    monthlyTtsRequests: 120_000,
    avgCharsPerTts: 280,
    ttsRatePer1kCharsUsd: ttsRate?.secondaryRateUsd ?? 0.02,
    ttsCacheHitRatePct: 60,
  };
}

export function MediaGenerationCostCalculator() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [input, setInput] = useState<MediaGenerationInput>(() => buildDefaultMediaInput());
  const [added, setAdded] = useState(false);

  const result = useMemo(() => calculateMediaGenerationCost(input), [input]);

  const chartData = useMemo(
    () =>
      result.modalities.map((m) => ({
        modality: m.modality.replace(" Generation", "").replace(" Audio", ""),
        BaselineUsd: Math.round(m.baselineUsd),
        OptimizedUsd: Math.round(m.optimizedUsd),
      })),
    [result.modalities],
  );

  const updateNum = (key: keyof MediaGenerationInput, value: string, min = 0, max?: number) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const bounded = max !== undefined ? Math.min(max, Math.max(min, n)) : Math.max(min, n);
    setInput((prev) => ({ ...prev, [key]: bounded }));
  };

  const handleAddToTray = () => {
    if (result.monthlySavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "multimodal-preview-tts-cache",
      title: "Stage Preview Renders & CDN-Cache Neural TTS Audio",
      sourceTool: "Image, Video & TTS Cost Estimator",
      sourcePath: "/calculator#media-generation-cost",
      monthlyImpactUsd: Math.round(result.monthlySavingsUsd),
      implementationCostUsd: 1_800,
      category: "savings",
      notes: `${result.savingsPct.toFixed(1)}% multimodal savings via low-res preview takes + ${input.ttsCacheHitRatePct}% TTS audio caching.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="media-generation-cost"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="media-generation-cost-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Film size={13} aria-hidden="true" />
            <span>Calculator #38 · Generative Media FinOps</span>
          </div>
          <h2
            id="media-generation-cost-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Image, Video &amp; Neural TTS Media Generation Cost Estimator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Derives verified unit rates from the Atlas pricing catalog to model draft preview
            staging (standard image / 720p storyboard video) and CDN caching for Neural TTS speech.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInput(buildDefaultMediaInput())}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset Catalog Rates</span>
          </button>
          <button
            type="button"
            disabled={result.monthlySavingsUsd <= 0}
            onClick={handleAddToTray}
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
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Final Images
            <input
              type="number"
              min={0}
              value={input.monthlyFinalImages}
              onChange={(e) => updateNum("monthlyFinalImages", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Draft Takes / Final Image
            <input
              type="number"
              min={1}
              max={20}
              value={input.imageDraftTakesPerFinal}
              onChange={(e) => updateNum("imageDraftTakesPerFinal", e.target.value, 1, 20)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Final Video Clips
            <input
              type="number"
              min={0}
              value={input.monthlyFinalClips}
              onChange={(e) => updateNum("monthlyFinalClips", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Clip Duration (sec) &amp; Takes ({input.videoDraftTakesPerFinal}x)
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={1}
                max={60}
                value={input.avgClipSeconds}
                onChange={(e) => updateNum("avgClipSeconds", e.target.value, 1, 60)}
                aria-label="Average clip duration seconds"
                className="rounded-md border border-border bg-card px-2 py-1.5 font-mono text-sm text-foreground"
              />
              <input
                type="number"
                min={1}
                max={12}
                value={input.videoDraftTakesPerFinal}
                onChange={(e) => updateNum("videoDraftTakesPerFinal", e.target.value, 1, 12)}
                aria-label="Video draft takes per final"
                className="rounded-md border border-border bg-card px-2 py-1.5 font-mono text-sm text-foreground"
              />
            </div>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly TTS Requests
            <input
              type="number"
              min={0}
              value={input.monthlyTtsRequests}
              onChange={(e) => updateNum("monthlyTtsRequests", e.target.value)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            TTS CDN Cache Hit (%)
            <input
              type="number"
              min={0}
              max={95}
              value={input.ttsCacheHitRatePct}
              onChange={(e) => updateNum("ttsCacheHitRatePct", e.target.value, 0, 95)}
              className="rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Image Preview / HD Rate ($)
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                step={0.005}
                value={input.imageStandardRateUsd}
                onChange={(e) => updateNum("imageStandardRateUsd", e.target.value)}
                aria-label="Standard preview image rate USD"
                className="rounded-md border border-border bg-card px-2 py-1.5 font-mono text-xs text-foreground"
              />
              <input
                type="number"
                step={0.005}
                value={input.imageHighDetailRateUsd}
                onChange={(e) => updateNum("imageHighDetailRateUsd", e.target.value)}
                aria-label="High detail image rate USD"
                className="rounded-md border border-border bg-card px-2 py-1.5 font-mono text-xs text-foreground"
              />
            </div>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Video 720p / 1080p Rate ($/s)
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                step={0.01}
                value={input.videoFast720pRatePerSecUsd}
                onChange={(e) => updateNum("videoFast720pRatePerSecUsd", e.target.value)}
                aria-label="Video 720p fast rate per second"
                className="rounded-md border border-border bg-card px-2 py-1.5 font-mono text-xs text-foreground"
              />
              <input
                type="number"
                step={0.01}
                value={input.videoHq1080pRatePerSecUsd}
                onChange={(e) => updateNum("videoHq1080pRatePerSecUsd", e.target.value)}
                aria-label="Video 1080p HQ rate per second"
                className="rounded-md border border-border bg-card px-2 py-1.5 font-mono text-xs text-foreground"
              />
            </div>
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Unstaged Baseline / mo</div>
              <div className="mt-1 font-mono text-lg font-semibold text-risk">
                {formatMoney(result.baselineMonthlyUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                HD/1080p drafts + zero TTS cache
              </div>
            </div>
            <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
              <div className="text-xs text-saving">Staged + Cached / mo</div>
              <div className="mt-1 font-mono text-lg font-semibold text-saving">
                {formatMoney(result.optimizedMonthlyUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                -{result.savingsPct.toFixed(1)}% blended spend reduction
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <div className="text-xs text-muted-foreground">Annualized Media Savings</div>
              <div className="mt-1 font-mono text-lg font-semibold text-saving">
                {formatMoney(result.annualSavingsUsd)}
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                {formatMoney(result.monthlySavingsUsd)}/mo saved
              </div>
            </div>
          </div>

          <div className="h-[210px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="modality" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="BaselineUsd" name="Unstaged Baseline ($)" fill={t.baseline} />
                <Bar dataKey="OptimizedUsd" name="Staged + Cached ($)" fill={t.saving} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Modality</th>
              <th className="px-3 py-2 font-medium">Baseline / mo</th>
              <th className="px-3 py-2 font-medium">Optimized / mo</th>
              <th className="px-3 py-2 font-medium">Monthly Savings</th>
              <th className="px-3 py-2 font-medium">Control Mechanism</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {result.modalities.map((row) => (
              <tr key={row.modality} className="hover:bg-surface-1/60">
                <td className="px-3 py-2 font-medium text-foreground">{row.modality}</td>
                <td className="px-3 py-2 font-mono text-risk">{formatMoney(row.baselineUsd)}</td>
                <td className="px-3 py-2 font-mono text-foreground">
                  {formatMoney(row.optimizedUsd)}
                </td>
                <td className="px-3 py-2 font-mono text-saving">{formatMoney(row.savingsUsd)}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.optimizationNote}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

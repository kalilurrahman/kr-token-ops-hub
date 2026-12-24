import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Briefcase, Check, History, Link2, RotateCcw } from "lucide-react";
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
import { SAMPLE_COUNTERFACTUAL_RUNS, replayHistoricalRuns } from "@/lib/counterfactual-replay";
import { saveDeployConfigHandoff } from "@/lib/tool-handoff";
import { buildShareableToolUrl, readScenarioFromWindow } from "@/lib/url-scenario-state";
import { hostedModelOptions } from "@/tokenops/data";
import type { TokenRun } from "@/types/token-tracker.types";

interface CounterfactualReplayPanelProps {
  runs: readonly TokenRun[];
}

export function CounterfactualReplayPanel({ runs }: CounterfactualReplayPanelProps) {
  const navigate = useNavigate();
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const modelChoices = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);

  const [useSampleData, setUseSampleData] = useState(runs.length === 0);
  const effectiveRuns = useSampleData || runs.length === 0 ? SAMPLE_COUNTERFACTUAL_RUNS : runs;

  const [targetModelId, setTargetModelId] = useState<string>(
    () =>
      modelChoices.find((m) => m.id.includes("mini") || m.id.includes("flash"))?.id ??
      modelChoices[0]?.id ??
      "",
  );
  const [targetCacheHitPct, setTargetCacheHitPct] = useState<number>(
    Math.max(50, profile.cacheHitRatePct),
  );
  const [batchSharePct, setBatchSharePct] = useState<number>(35);
  const [outputCapReductionPct, setOutputCapReductionPct] = useState<number>(20);
  const [runsPerMonthMultiplier, setRunsPerMonthMultiplier] = useState<number>(30);
  const [added, setAdded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const shared = readScenarioFromWindow("cf", (raw) => {
      const m = typeof raw.m === "string" ? raw.m : undefined;
      const c = typeof raw.c === "number" && Number.isFinite(raw.c) ? raw.c : undefined;
      const b = typeof raw.b === "number" && Number.isFinite(raw.b) ? raw.b : undefined;
      const o = typeof raw.o === "number" && Number.isFinite(raw.o) ? raw.o : undefined;
      const r = typeof raw.r === "number" && Number.isFinite(raw.r) ? raw.r : undefined;
      return { m, c, b, o, r };
    });
    if (!shared) return;
    if (shared.m && modelChoices.some((mc) => mc.id === shared.m)) setTargetModelId(shared.m);
    if (shared.c !== undefined) setTargetCacheHitPct(Math.min(95, Math.max(0, shared.c)));
    if (shared.b !== undefined) setBatchSharePct(Math.min(100, Math.max(0, shared.b)));
    if (shared.o !== undefined) setOutputCapReductionPct(Math.min(60, Math.max(0, shared.o)));
    if (shared.r !== undefined) setRunsPerMonthMultiplier(Math.min(500, Math.max(1, shared.r)));
  }, [modelChoices]);

  const handleCopyShareLink = async () => {
    const url = buildShareableToolUrl({
      origin: window.location.origin,
      pathname: "/token-tracker",
      hash: "counterfactual-replay",
      paramKey: "cf",
      payload: {
        m: targetModelId,
        c: targetCacheHitPct,
        b: batchSharePct,
        o: outputCapReductionPct,
        r: runsPerMonthMultiplier,
      },
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const selectedModel = useMemo(
    () => modelChoices.find((m) => m.id === targetModelId) ?? modelChoices[0],
    [modelChoices, targetModelId],
  );

  const replay = useMemo(
    () =>
      replayHistoricalRuns(effectiveRuns, {
        targetModelId: selectedModel?.id ?? "",
        targetModelName: selectedModel?.name ?? "Hosted Model",
        targetInputPricePerMtok: selectedModel?.inputPrice ?? null,
        targetOutputPricePerMtok: selectedModel?.outputPrice ?? null,
        targetCachedInputPricePerMtok: selectedModel?.cachedInputPrice ?? null,
        targetCacheHitPct,
        batchSharePct,
        batchDiscountPct: 50,
        outputCapReductionPct,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
        runsPerMonthMultiplier,
      }),
    [
      effectiveRuns,
      selectedModel,
      targetCacheHitPct,
      batchSharePct,
      outputCapReductionPct,
      profile.enterpriseDiscountPct,
      runsPerMonthMultiplier,
    ],
  );

  const chartData = useMemo(
    () =>
      replay.byWorkload.slice(0, 6).map((row) => ({
        workload: row.workload.length > 16 ? `${row.workload.slice(0, 15)}…` : row.workload,
        Original: Number(row.originalCostUsd.toFixed(2)),
        Counterfactual: Number(row.counterfactualCostUsd.toFixed(2)),
      })),
    [replay.byWorkload],
  );

  const handleReset = () => {
    setTargetCacheHitPct(Math.max(50, profile.cacheHitRatePct));
    setBatchSharePct(35);
    setOutputCapReductionPct(20);
    setRunsPerMonthMultiplier(30);
  };

  const handleAddToTray = () => {
    if (replay.projectedMonthlySavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "tracker-counterfactual-replay",
      title: `Historical Counterfactual Migration to ${selectedModel?.name ?? "Target Tier"}`,
      sourceTool: "Counterfactual Run Replay",
      sourcePath: "/token-tracker#counterfactual-replay",
      monthlyImpactUsd: Math.round(replay.projectedMonthlySavingsUsd),
      implementationCostUsd: 2_200,
      category: "savings",
      notes: `Replayed ${replay.runCount} runs (${replay.savingsPct.toFixed(1)}% cost reduction) with ${targetCacheHitPct}% cache hit, ${batchSharePct}% batch offload, and ${outputCapReductionPct}% output cap.`,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  const handleExportToGatewayConfig = () => {
    saveDeployConfigHandoff({
      subTab: "gateway",
      sourceLabel: `Tracker Counterfactual Replay (${selectedModel?.name ?? "Target Model"})`,
      fallbackModelId: selectedModel?.id,
      targetCacheHitPct,
      autoFallbackOnTrip: true,
    });
    void navigate({ to: "/governance", search: { tab: "deploy" } });
  };

  return (
    <section
      id="counterfactual-replay"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="counterfactual-replay-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-primary">Historical Counterfactual Replay</p>
          <h2
            id="counterfactual-replay-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            What Last Month’s Runs Would Have Cost on Alternate Models
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Replay your logged device-local runs against live pricing tiers, prompt caching, 24h
            Batch API offloading, and output token caps to verify savings before migrating.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {runs.length > 0 && (
            <button
              type="button"
              onClick={() => setUseSampleData((prev) => !prev)}
              className="secondary-action min-h-11 whitespace-nowrap text-xs"
            >
              <History size={14} aria-hidden="true" />
              <span>
                {useSampleData ? `Switch to My ${runs.length} Logged Runs` : "Preview Sample Fleet"}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {copiedLink ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Link2 size={14} aria-hidden="true" />
            )}
            <span>{copiedLink ? "Link Copied" : "Share Link"}</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={replay.projectedMonthlySavingsUsd <= 0}
            onClick={handleAddToTray}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Savings to Tray"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportToGatewayConfig}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Export Route YAML</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Data source:{" "}
        <strong className="text-foreground">
          {useSampleData || runs.length === 0
            ? `Sample multi-workload fleet (${SAMPLE_COUNTERFACTUAL_RUNS.length} runs)`
            : `Your local IndexedDB runs (${runs.length} runs)`}
        </strong>{" "}
        · EDP discount applied:{" "}
        <strong className="font-mono text-foreground">{profile.enterpriseDiscountPct}%</strong>
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Original Logged Spend</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatMoney(replay.totalOriginalCostUsd)}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Across {replay.runCount} replayed runs
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Counterfactual Spend</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-money-text">
            {formatMoney(replay.totalCounterfactualCostUsd)}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            On {selectedModel?.name ?? "selected model"}
          </div>
        </div>
        <div
          className={`rounded-lg border p-3.5 ${
            replay.totalSavingsUsd >= 0
              ? "border-saving/40 bg-saving/10"
              : "border-risk/40 bg-risk/10"
          }`}
        >
          <div className={`text-xs ${replay.totalSavingsUsd >= 0 ? "text-saving" : "text-risk"}`}>
            {replay.totalSavingsUsd >= 0 ? "Batch Delta Saved" : "Cost Regression"}
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold ${
              replay.totalSavingsUsd >= 0 ? "text-saving" : "text-risk"
            }`}
          >
            {replay.totalSavingsUsd >= 0 ? "-" : "+"}
            {formatMoney(Math.abs(replay.totalSavingsUsd))}
          </div>
          <div
            className={`mt-0.5 text-xs ${replay.totalSavingsUsd >= 0 ? "text-saving" : "text-risk"}`}
          >
            {replay.savingsPct >= 0
              ? `-${replay.savingsPct.toFixed(1)}%`
              : `+${Math.abs(replay.savingsPct).toFixed(1)}%`}{" "}
            vs. actual
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Projected Monthly Impact</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold ${
              replay.projectedMonthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
            }`}
          >
            {replay.projectedMonthlySavingsUsd >= 0 ? "" : "-"}
            {formatMoney(Math.abs(replay.projectedMonthlySavingsUsd))}/mo
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            At {runsPerMonthMultiplier}× cadence · {replay.regressionCount} regressions
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid content-start gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground sm:col-span-2">
            Target Counterfactual Model (pricing.json)
            <select
              value={targetModelId}
              onChange={(e) => setTargetModelId(e.target.value)}
              className="min-h-11 rounded-md border border-border bg-card px-2.5 text-sm text-foreground"
            >
              {modelChoices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} — ${m.inputPrice}/${m.outputPrice} per Mtok
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Prompt Cache Hit (%)
            <input
              type="number"
              min={0}
              max={95}
              value={targetCacheHitPct}
              onChange={(e) =>
                setTargetCacheHitPct(Math.min(95, Math.max(0, Number(e.target.value) || 0)))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            24h Batch API Share (%)
            <input
              type="number"
              min={0}
              max={100}
              value={batchSharePct}
              onChange={(e) =>
                setBatchSharePct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Output Token Cap Cut (%)
            <input
              type="number"
              min={0}
              max={60}
              value={outputCapReductionPct}
              onChange={(e) =>
                setOutputCapReductionPct(Math.min(60, Math.max(0, Number(e.target.value) || 0)))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Cadence Multiplier
            <input
              type="number"
              min={1}
              max={500}
              value={runsPerMonthMultiplier}
              onChange={(e) =>
                setRunsPerMonthMultiplier(Math.min(500, Math.max(1, Number(e.target.value) || 1)))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="h-[260px] rounded-lg border border-border bg-surface-1 p-3 lg:col-span-7">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid stroke={t.grid} vertical={false} />
              <XAxis dataKey="workload" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
              <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
              <Tooltip contentStyle={t.tooltip} />
              <Legend />
              <Bar dataKey="Original" name="Original Spend ($)" fill={t.baseline} />
              <Bar dataKey="Counterfactual" name="Replayed Spend ($)" fill={t.saving} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[600px] border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-medium">Run &amp; Workload</th>
              <th className="px-3 py-2.5 font-medium">Original Model</th>
              <th className="px-3 py-2.5 text-right font-medium">Original</th>
              <th className="px-3 py-2.5 text-right font-medium">Replayed</th>
              <th className="px-3 py-2.5 text-right font-medium">Delta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border tabular-nums">
            {replay.runs.map((row) => (
              <tr key={row.id} className="hover:bg-surface-1/60">
                <td className="px-3 py-2.5">
                  <div className="font-medium text-foreground">{row.name}</div>
                  <div className="text-muted-foreground">
                    {row.workload} · {row.runDate}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-muted-foreground">{row.originalModel}</td>
                <td className="px-3 py-2.5 text-right font-mono">
                  {formatMoney(row.originalCostUsd)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">
                  {formatMoney(row.counterfactualCostUsd)}
                </td>
                <td
                  className={`px-3 py-2.5 text-right font-mono font-semibold ${
                    row.isRegression ? "text-risk" : "text-saving"
                  }`}
                >
                  {row.isRegression ? "Regression +" : "Saved "}
                  {formatMoney(Math.abs(row.deltaUsd))} ({Math.abs(row.savingsPct).toFixed(0)}%)
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

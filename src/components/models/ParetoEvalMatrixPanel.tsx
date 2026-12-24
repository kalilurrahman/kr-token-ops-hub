import { useMemo, useState } from "react";
import { Briefcase, Check, Copy, Download, RotateCcw, Sparkles } from "lucide-react";
import {
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { useWorkspace, type PricedModelOption } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  EVAL_SUITE_PRESETS,
  buildMigrationSignoffMarkdown,
  evaluateParetoMatrix,
  type EvalCandidateInput,
  type EvalSuitePreset,
  type EvalSuitePresetId,
} from "@/lib/pareto-eval-matrix";

function pickSeedCandidates(
  allModels: readonly PricedModelOption[],
  preset: EvalSuitePreset,
): EvalCandidateInput[] {
  const customModels = allModels.filter((m) => m.isCustomSku);
  const hosted = allModels.filter((m) => !m.isCustomSku);

  // Pick a balanced spread across providers & tiers (frontier, balanced, fast)
  const sortedByCost = [...hosted].sort(
    (a, b) => b.inputPrice * 0.8 + b.outputPrice * 0.2 - (a.inputPrice * 0.8 + a.outputPrice * 0.2),
  );
  const frontier = sortedByCost.slice(0, 2);
  const midStart = Math.max(2, Math.floor(sortedByCost.length * 0.35));
  const balanced = sortedByCost.slice(midStart, midStart + 3);
  const fast = sortedByCost.slice(-3);

  const uniqueMap = new Map<string, PricedModelOption>();
  for (const m of [...customModels, ...frontier, ...balanced, ...fast]) {
    if (!uniqueMap.has(m.id)) uniqueMap.set(m.id, m);
  }

  return Array.from(uniqueMap.values()).map((m, idx) => {
    const tierKey: keyof EvalSuitePreset["defaultScoresByTier"] = m.isCustomSku
      ? "custom"
      : m.inputPrice >= 4
        ? "frontier"
        : m.inputPrice >= 0.8
          ? "balanced"
          : "fast";
    const base = preset.defaultScoresByTier[tierKey];
    // Deterministic slight spread so models separate cleanly on the scatter plot
    const jitter = ((idx % 3) - 1) * 0.8;
    return {
      id: m.id,
      modelName: m.name,
      provider: m.provider,
      isCustomSku: m.isCustomSku,
      inputPricePerMtok: m.inputPrice,
      outputPricePerMtok: m.outputPrice,
      cachedInputPricePerMtok: m.cachedInputPrice,
      passRatePct: Math.min(99.5, Math.max(60, Number((base.passRatePct + jitter).toFixed(1)))),
      p95LatencyMs: Math.max(250, Math.round(base.p95LatencyMs + idx * 65)),
    };
  });
}

export function ParetoEvalMatrixPanel() {
  const { profile, allPricedModels, formatMoney, addBusinessCaseItem } = useWorkspace();
  const chartTheme = useChartTheme();

  const [presetId, setPresetId] = useState<EvalSuitePresetId>("support-triage");
  const activePreset = EVAL_SUITE_PRESETS.find((p) => p.id === presetId) ?? EVAL_SUITE_PRESETS[0];

  const [avgInputTokens, setAvgInputTokens] = useState(activePreset.avgInputTokens);
  const [avgOutputTokens, setAvgOutputTokens] = useState(activePreset.avgOutputTokens);
  const [cacheHitRatePct, setCacheHitRatePct] = useState(activePreset.cacheHitRatePct);
  const [monthlyVolume, setMonthlyVolume] = useState(activePreset.monthlyVolume);
  const [minPassRatePct, setMinPassRatePct] = useState(activePreset.minAcceptablePassRatePct);
  const [retryOnFailure, setRetryOnFailure] = useState(true);
  const [scoreOverrides, setScoreOverrides] = useState<
    Record<string, { passRatePct?: number; p95LatencyMs?: number }>
  >({});
  const [baselineModelId, setBaselineModelId] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [addedToTray, setAddedToTray] = useState(false);

  const handleSelectPreset = (nextId: EvalSuitePresetId) => {
    const next = EVAL_SUITE_PRESETS.find((p) => p.id === nextId) ?? EVAL_SUITE_PRESETS[0];
    setPresetId(nextId);
    setAvgInputTokens(next.avgInputTokens);
    setAvgOutputTokens(next.avgOutputTokens);
    setCacheHitRatePct(next.cacheHitRatePct);
    setMonthlyVolume(next.monthlyVolume);
    setMinPassRatePct(next.minAcceptablePassRatePct);
    setScoreOverrides({});
    setAddedToTray(false);
  };

  const candidates = useMemo(() => {
    const seeded = pickSeedCandidates(allPricedModels, activePreset);
    return seeded.map((c) => {
      const ov = scoreOverrides[c.id];
      return {
        ...c,
        passRatePct: ov?.passRatePct ?? c.passRatePct,
        p95LatencyMs: ov?.p95LatencyMs ?? c.p95LatencyMs,
      };
    });
  }, [allPricedModels, activePreset, scoreOverrides]);

  const evalResult = useMemo(
    () =>
      evaluateParetoMatrix(candidates, {
        avgInputTokens,
        avgOutputTokens,
        cacheHitRatePct,
        monthlyVolume,
        minAcceptablePassRatePct: minPassRatePct,
        retryOnFailure,
        baselineModelId: baselineModelId || undefined,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
      }),
    [
      candidates,
      avgInputTokens,
      avgOutputTokens,
      cacheHitRatePct,
      monthlyVolume,
      minPassRatePct,
      retryOnFailure,
      baselineModelId,
      profile.enterpriseDiscountPct,
    ],
  );

  const chartPoints = useMemo(
    () =>
      evalResult.candidates.map((c) => ({
        id: c.id,
        name: c.modelName,
        provider: c.provider,
        cost: Number(c.costPer1kAcceptedUsd.toFixed(3)),
        passRate: Number(c.passRatePct.toFixed(1)),
        latency: c.p95LatencyMs,
        isPareto: c.isParetoOptimal,
        meetsBar: c.meetsQualityBar,
        isCustomSku: Boolean(c.isCustomSku),
      })),
    [evalResult.candidates],
  );

  const handleCopySignoff = async () => {
    const md = buildMigrationSignoffMarkdown({
      orgName: profile.orgName,
      suiteLabel: activePreset.label,
      result: evalResult,
      minPassRatePct,
      monthlyVolume,
      formatMoney,
    });
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  };

  const handleDownloadSignoff = () => {
    const md = buildMigrationSignoffMarkdown({
      orgName: profile.orgName,
      suiteLabel: activePreset.label,
      result: evalResult,
      minPassRatePct,
      monthlyVolume,
      formatMoney,
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `migration-eval-signoff-${presetId}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddToTray = () => {
    if (!evalResult.recommendedMigration || !evalResult.baselineCandidate) return;
    addBusinessCaseItem({
      id: `pareto-${presetId}`,
      title: `Migrate ${activePreset.label}: ${evalResult.baselineCandidate.modelName} → ${evalResult.recommendedMigration.modelName}`,
      sourceTool: "Pareto Eval Matrix",
      sourcePath: "/models?tab=eval",
      monthlyImpactUsd: Math.round(evalResult.maxMonthlySavingsUsd),
      implementationCostUsd: 3500,
      category: "savings",
      notes: `Pass rate ${evalResult.recommendedMigration.passRatePct.toFixed(1)}% (gate ≥ ${minPassRatePct}%), P95 ${evalResult.recommendedMigration.p95LatencyMs}ms.`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="pareto-eval"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="pareto-eval-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            Quality-Adjusted Model Migration · Pareto Frontier
          </div>
          <h2 id="pareto-eval-heading" className="mt-1 text-xl font-semibold text-foreground">
            Cost-vs-Quality Pareto Eval Matrix
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare hosted models and your Custom Private SKUs on{" "}
            <strong className="text-foreground">Cost per 1K Accepted Outcomes</strong> (factoring in
            retry inflation on failed evals). Edit any candidate&apos;s pass rate or P95 latency
            from your golden eval harness to locate the optimal migration target.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopySignoff()}
            className="secondary-action text-xs"
          >
            {copied ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copied ? "Copied Sign-Off" : "Copy Sign-Off (.md)"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadSignoff}
            className="secondary-action text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export (.md)</span>
          </button>
          <button
            type="button"
            onClick={handleAddToTray}
            disabled={evalResult.maxMonthlySavingsUsd <= 0}
            className="primary-action button-action text-xs disabled:opacity-50"
          >
            {addedToTray ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{addedToTray ? "In Business Case" : "Add to Business Case"}</span>
          </button>
        </div>
      </div>

      {/* Eval Suite Presets */}
      <div className="mt-4 flex flex-wrap gap-2">
        {EVAL_SUITE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => handleSelectPreset(preset.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              preset.id === presetId
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {/* Workload & Quality Gate Controls */}
      <div className="mt-4 grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-6">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Avg Input Tokens
          <input
            type="number"
            min={100}
            step={100}
            value={avgInputTokens}
            onChange={(e) => setAvgInputTokens(Math.max(100, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Avg Output Tokens
          <input
            type="number"
            min={50}
            step={50}
            value={avgOutputTokens}
            onChange={(e) => setAvgOutputTokens(Math.max(50, Number(e.target.value)))}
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
          Monthly Calls
          <input
            type="number"
            min={1000}
            step={5000}
            value={monthlyVolume}
            onChange={(e) => setMonthlyVolume(Math.max(1000, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Quality Gate (%)
          <input
            type="number"
            min={50}
            max={99}
            value={minPassRatePct}
            onChange={(e) => setMinPassRatePct(Math.min(99, Math.max(50, Number(e.target.value))))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Current Baseline Model
          <select
            value={evalResult.baselineCandidate?.id ?? ""}
            onChange={(e) => setBaselineModelId(e.target.value)}
            className="rounded-lg border border-border bg-card px-2 py-1.5 text-xs text-foreground"
          >
            {evalResult.candidates.map((c) => (
              <option key={c.id} value={c.id}>
                {c.modelName}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
          <input
            type="checkbox"
            checked={retryOnFailure}
            onChange={(e) => setRetryOnFailure(e.target.checked)}
            className="h-4 w-4"
          />
          <span>
            Include quality-adjusted retry multiplier (e.g., 85% pass rate = 1.18× expected calls
            per accepted outcome)
          </span>
        </label>
        {Object.keys(scoreOverrides).length > 0 && (
          <button
            type="button"
            onClick={() => setScoreOverrides({})}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw size={12} aria-hidden="true" />
            <span>Reset eval scores</span>
          </button>
        )}
      </div>

      {/* Executive KPI Summary Cards */}
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="flex items-center gap-1.5 font-mono text-xs text-saving uppercase">
            <Sparkles size={13} aria-hidden="true" />
            Recommended Migration Target
          </div>
          <div className="mt-1 text-lg font-semibold text-foreground">
            {evalResult.recommendedMigration?.modelName ?? "—"}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {evalResult.recommendedMigration
              ? `${evalResult.recommendedMigration.passRatePct.toFixed(1)}% pass · ${formatMoney(evalResult.recommendedMigration.costPer1kAcceptedUsd)} / 1K accepted`
              : "Adjust quality gate"}
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Monthly Savings vs Baseline
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-saving">
            {formatMoney(evalResult.maxMonthlySavingsUsd)}/mo
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {formatMoney(evalResult.maxMonthlySavingsUsd * 12)}/yr annualized
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Pareto Frontier Models
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {evalResult.paretoFrontierIds.length} / {evalResult.candidates.length}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {profile.customModels.length > 0
              ? `Includes ${profile.customModels.length} custom private SKU${profile.customModels.length === 1 ? "" : "s"}`
              : "Non-dominated cost-quality trade-offs"}
          </div>
        </div>
      </div>

      {/* Pareto Scatter Chart */}
      <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-foreground">
            Pareto Frontier: Cost per 1K Accepted Outcomes (X) vs Eval Pass Rate % (Y)
          </div>
          <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground">
            <span className="text-saving">● Pareto Optimal</span>
            <span className="text-money-text">● Dominated (Meets Gate)</span>
            <span className="text-risk">● Below Quality Gate</span>
          </div>
        </div>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 12, right: 20, bottom: 16, left: 4 }}>
              <CartesianGrid stroke={chartTheme.grid} strokeDasharray="3 3" />
              <XAxis
                type="number"
                dataKey="cost"
                name="Cost / 1K Accepted"
                stroke={chartTheme.axis}
                tick={{ fontFamily: chartTheme.mono, fontSize: 11 }}
                tickFormatter={(v: number) => `$${v}`}
                label={{
                  value: "Cost per 1K Accepted Outcomes (USD)",
                  position: "insideBottom",
                  offset: -10,
                  fill: chartTheme.axis,
                  fontSize: 11,
                }}
              />
              <YAxis
                type="number"
                dataKey="passRate"
                name="Pass Rate"
                domain={[70, 100]}
                stroke={chartTheme.axis}
                tick={{ fontFamily: chartTheme.mono, fontSize: 11 }}
                tickFormatter={(v: number) => `${v}%`}
              />
              <ZAxis type="number" dataKey="latency" range={[70, 220]} name="P95 Latency (ms)" />
              <ReferenceLine
                y={minPassRatePct}
                stroke={chartTheme.risk}
                strokeDasharray="4 4"
                label={{
                  value: `Gate ${minPassRatePct}%`,
                  position: "right",
                  fill: chartTheme.risk,
                  fontSize: 11,
                }}
              />
              <Tooltip
                contentStyle={chartTheme.tooltip}
                cursor={{ strokeDasharray: "3 3" }}
                formatter={(value: number, name: string) => {
                  if (name === "Cost / 1K Accepted") return [formatMoney(value), name];
                  if (name === "Pass Rate") return [`${value}%`, name];
                  return [`${value} ms`, name];
                }}
                labelFormatter={(_, payload) =>
                  payload?.[0]?.payload?.name ? String(payload[0].payload.name) : ""
                }
              />
              <Scatter data={chartPoints} name="Candidate Models">
                {chartPoints.map((pt) => (
                  <Cell
                    key={pt.id}
                    fill={
                      !pt.meetsBar
                        ? chartTheme.risk
                        : pt.isPareto
                          ? chartTheme.saving
                          : chartTheme.money
                    }
                  />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Interactive Editable Matrix Table */}
      <div className="mt-5 overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
            <tr>
              <th className="px-3 py-2.5">Candidate Model</th>
              <th className="px-3 py-2.5 text-right">Pass Rate (%)</th>
              <th className="px-3 py-2.5 text-right">P95 Latency (ms)</th>
              <th className="px-3 py-2.5 text-right">Cost / 1K Accepted</th>
              <th className="px-3 py-2.5 text-right">Monthly Spend</th>
              <th className="px-3 py-2.5 text-right">vs Baseline</th>
              <th className="px-3 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border bg-card">
            {evalResult.candidates.map((c) => {
              const isRec = evalResult.recommendedMigration?.id === c.id;
              return (
                <tr key={c.id} className={isRec ? "bg-saving/5" : "hover:bg-surface-1/60"}>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-1.5 font-semibold text-foreground">
                      <span>{c.modelName}</span>
                      {c.isCustomSku && (
                        <span className="rounded border border-primary/40 bg-primary/10 px-1.5 py-0.5 font-mono text-xs text-primary">
                          Custom SKU
                        </span>
                      )}
                      {isRec && (
                        <span className="rounded border border-saving/40 bg-saving/10 px-1.5 py-0.5 font-mono text-xs text-saving">
                          Best Pick
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-muted-foreground">{c.provider}</div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={10}
                      max={100}
                      step={0.5}
                      value={c.passRatePct}
                      aria-label={`Pass rate for ${c.modelName}`}
                      onChange={(e) =>
                        setScoreOverrides((prev) => ({
                          ...prev,
                          [c.id]: { ...prev[c.id], passRatePct: Number(e.target.value) },
                        }))
                      }
                      className="w-20 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <input
                      type="number"
                      min={100}
                      max={30000}
                      step={50}
                      value={c.p95LatencyMs}
                      aria-label={`P95 latency for ${c.modelName}`}
                      onChange={(e) =>
                        setScoreOverrides((prev) => ({
                          ...prev,
                          [c.id]: { ...prev[c.id], p95LatencyMs: Number(e.target.value) },
                        }))
                      }
                      className="w-24 rounded border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
                    />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                    {formatMoney(c.costPer1kAcceptedUsd)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-foreground">
                    {formatMoney(c.monthlySpendUsd)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right font-mono font-semibold ${
                      c.savingsVsBaselineMonthlyUsd > 0
                        ? "text-saving"
                        : c.savingsVsBaselineMonthlyUsd < 0
                          ? "text-risk"
                          : "text-muted-foreground"
                    }`}
                  >
                    {c.savingsVsBaselineMonthlyUsd === 0
                      ? "Baseline"
                      : `${c.savingsVsBaselineMonthlyUsd > 0 ? "-" : "+"}${formatMoney(Math.abs(c.savingsVsBaselineMonthlyUsd))}`}
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {!c.meetsQualityBar ? (
                      <span className="rounded border border-risk/40 bg-risk/10 px-1.5 py-0.5 text-risk">
                        Below Gate
                      </span>
                    ) : c.isParetoOptimal ? (
                      <span className="rounded border border-saving/40 bg-saving/10 px-1.5 py-0.5 text-saving">
                        Pareto Optimal
                      </span>
                    ) : (
                      <span className="rounded border border-border bg-surface-1 px-1.5 py-0.5 text-muted-foreground">
                        Dominated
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

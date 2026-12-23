import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, Copy, Database } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { Button } from "@/components/ui/button";
import { hostedModelOptions, pricingReviewedDate } from "@/tokenops/data";
import {
  calculateEdpBurndown,
  calculateModelMigrationDiff,
  calculatePtuBreakEven,
} from "@/lib/migration-edp-economics";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import { summarizeTokenRuns } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";
import { cn } from "@/lib/utils";

export function MigrationAndEdpPanel() {
  const { profile, formatMoney, formatRate } = useWorkspace();

  const defaultSource =
    hostedModelOptions.find((m) => (m.inputPrice ?? 0) >= 2)?.id ?? hostedModelOptions[0]?.id ?? "";
  const defaultTarget =
    hostedModelOptions.find((m) => m.id !== defaultSource && (m.inputPrice ?? 0) < 2)?.id ??
    hostedModelOptions[1]?.id ??
    defaultSource;

  const [sourceModelId, setSourceModelId] = useState(defaultSource);
  const [targetModelId, setTargetModelId] = useState(defaultTarget);
  const [monthlyRequests, setMonthlyRequests] = useState(2_000_000);
  const [avgInputTokens, setAvgInputTokens] = useState(2_400);
  const [avgOutputTokens, setAvgOutputTokens] = useState(550);
  const [cacheHitRatePct, setCacheHitRatePct] = useState(profile.cacheHitRatePct);
  const [longContextSharePct, setLongContextSharePct] = useState(12);
  const [thinkingMultiplier, setThinkingMultiplier] = useState(1.2);
  const [batchSharePct, setBatchSharePct] = useState(20);
  const [migrationCostUsd, setMigrationCostUsd] = useState(18_000);
  const [copiedMemo, setCopiedMemo] = useState(false);

  // EDP & PTU state (seeded from Workspace)
  const [annualCommitUsd, setAnnualCommitUsd] = useState(
    Math.max(120_000, Math.round(profile.monthlyAiSpendUsd * 12)),
  );
  const [monthsElapsed, setMonthsElapsed] = useState(6);
  const [actualSpendToDateUsd, setActualSpendToDateUsd] = useState(
    Math.round(profile.monthlyAiSpendUsd * 6),
  );
  const [projectedMonthlyBurnUsd, setProjectedMonthlyBurnUsd] = useState(
    Math.round(profile.monthlyAiSpendUsd),
  );
  const [rolloverAllowedPct, setRolloverAllowedPct] = useState(10);

  const [reservedMonthlyCostUsd, setReservedMonthlyCostUsd] = useState(
    Math.round(profile.monthlyAiSpendUsd * 0.55),
  );
  const [paygAtFullCapacityUsd, setPaygAtFullCapacityUsd] = useState(
    Math.round(profile.monthlyAiSpendUsd * 1.1),
  );
  const [currentUtilizationPct, setCurrentUtilizationPct] = useState(62);
  const [burstSpilloverPct, setBurstSpilloverPct] = useState(8);

  const [runs, setRuns] = useState<TokenRun[]>([]);

  useEffect(() => {
    const load = () => {
      void listTokenRuns()
        .then(setRuns)
        .catch(() => setRuns([]));
    };
    load();
    window.addEventListener(TOKEN_TRACKER_CHANGED, load);
    return () => window.removeEventListener(TOKEN_TRACKER_CHANGED, load);
  }, []);

  const trackerSummary = useMemo(() => summarizeTokenRuns(runs), [runs]);

  const migration = useMemo(
    () =>
      calculateModelMigrationDiff({
        sourceModelId,
        targetModelId,
        monthlyRequests,
        avgInputTokens,
        avgOutputTokens,
        cacheHitRatePct,
        longContextSharePct,
        thinkingTokenMultiplier: thinkingMultiplier,
        batchSharePct,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
        migrationOneTimeCostUsd: migrationCostUsd,
      }),
    [
      sourceModelId,
      targetModelId,
      monthlyRequests,
      avgInputTokens,
      avgOutputTokens,
      cacheHitRatePct,
      longContextSharePct,
      thinkingMultiplier,
      batchSharePct,
      profile.enterpriseDiscountPct,
      migrationCostUsd,
    ],
  );

  const edp = useMemo(
    () =>
      calculateEdpBurndown({
        annualCommitUsd,
        monthsElapsed,
        actualSpendToDateUsd,
        projectedMonthlyBurnUsd,
        rolloverAllowedPct,
      }),
    [
      annualCommitUsd,
      monthsElapsed,
      actualSpendToDateUsd,
      projectedMonthlyBurnUsd,
      rolloverAllowedPct,
    ],
  );

  const ptu = useMemo(
    () =>
      calculatePtuBreakEven({
        reservedMonthlyCostUsd,
        paygAtFullCapacityUsd,
        currentUtilizationPct,
        burstSpilloverPct,
      }),
    [reservedMonthlyCostUsd, paygAtFullCapacityUsd, currentUtilizationPct, burstSpilloverPct],
  );

  const seedFromTracker = () => {
    if (trackerSummary.runs > 0 && trackerSummary.actualCostUsd > 0) {
      const spend = Math.round(trackerSummary.actualCostUsd);
      setActualSpendToDateUsd(spend);
      setProjectedMonthlyBurnUsd(Math.max(1_000, Math.round(spend / Math.max(1, monthsElapsed))));
      setAnnualCommitUsd(Math.max(12_000, Math.round(profile.monthlyAiBudgetUsd * 12)));
    } else {
      setAnnualCommitUsd(Math.max(12_000, Math.round(profile.monthlyAiBudgetUsd * 12)));
      setActualSpendToDateUsd(Math.round(profile.monthlyAiSpendUsd * monthsElapsed));
      setProjectedMonthlyBurnUsd(Math.round(profile.monthlyAiSpendUsd));
    }
    setCacheHitRatePct(profile.cacheHitRatePct);
  };

  const copyMigrationMemo = async () => {
    const lines = [
      `# Model Migration Cost Diff — ${profile.orgName}`,
      `Date: ${pricingReviewedDate} | Currency: ${profile.currency} | EDP Discount: ${profile.enterpriseDiscountPct}%`,
      "",
      `- **From:** ${migration.source.model.provider} ${migration.source.model.name}`,
      `- **To:** ${migration.target.model.provider} ${migration.target.model.name}`,
      `- **Volume:** ${monthlyRequests.toLocaleString()} req/mo · ${avgInputTokens} in / ${avgOutputTokens} out tokens · ${cacheHitRatePct}% cache hit`,
      `- **Source Monthly Cost:** ${formatMoney(migration.source.monthlyTotalUsd)}`,
      `- **Target Monthly Cost:** ${formatMoney(migration.target.monthlyTotalUsd)}`,
      `- **Net Monthly Impact:** ${migration.monthlyDeltaUsd >= 0 ? "Save" : "Increase"} ${formatMoney(Math.abs(migration.monthlyDeltaUsd))} (${Math.abs(migration.savingsPct).toFixed(1)}%)`,
      `- **Annual Impact:** ${formatMoney(Math.abs(migration.annualDeltaUsd))}/yr`,
      migration.paybackMonths !== null
        ? `- **Migration Payback:** ${migration.paybackMonths.toFixed(1)} months (at ${formatMoney(migrationCostUsd)} one-time cost)`
        : `- **Migration Payback:** N/A`,
      "",
      ...(migration.warnings.length > 0
        ? ["## Policy & Risk Checks", ...migration.warnings.map((w) => `- ${w}`)]
        : ["## Policy & Risk Checks", "- No ZDR or context-window regressions detected."]),
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 1800);
  };

  const isSaving = migration.monthlyDeltaUsd >= 0;

  return (
    <div className="stack">
      {/* Live workspace & tracker sync bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground tabular-nums">
          <Database className="h-4 w-4 text-primary" />
          <span>
            Derived live from <strong className="text-foreground">pricing.json</strong> (
            {pricingReviewedDate})
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Workspace: {profile.currency}
            {profile.enterpriseDiscountPct > 0 ? ` · -${profile.enterpriseDiscountPct}% EDP` : ""}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Local Tracker:{" "}
            {trackerSummary.runs > 0
              ? `${trackerSummary.runs} runs (${formatMoney(trackerSummary.actualCostUsd)} logged)`
              : "No imported runs yet"}
          </span>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={seedFromTracker}>
          Seed from Workspace &amp; Tracker
        </Button>
      </div>

      {/* 1. Side-by-Side Model Migration Cost Diff */}
      <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1">Migration Simulator</p>
            <h2 className="m-0 text-xl font-semibold">Side-by-side model migration cost diff</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Compare exact monthly and annual spend, long-context cliffs, ZDR eligibility, and
              one-time migration payback between any two hosted models.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void copyMigrationMemo()}
          >
            {copiedMemo ? (
              <Check className="h-3.5 w-3.5 text-saving" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedMemo ? "Memo copied" : "Copy migration memo"}
          </Button>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-medium text-muted-foreground">
            Source model (current)
            <select
              value={sourceModelId}
              onChange={(e) => setSourceModelId(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-border bg-surface-1 px-3 text-sm text-foreground"
            >
              {hostedModelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.provider} — {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Target model (candidate)
            <select
              value={targetModelId}
              onChange={(e) => setTargetModelId(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-border bg-surface-1 px-3 text-sm text-foreground"
            >
              {hostedModelOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.provider} — {m.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Monthly requests
            <input
              type="number"
              min={0}
              step={50_000}
              value={monthlyRequests}
              onChange={(e) => setMonthlyRequests(Number(e.target.value) || 0)}
              className="mt-1 h-10 w-full rounded-lg border border-border bg-surface-1 px-3 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            One-time migration cost (USD)
            <input
              type="number"
              min={0}
              step={1_000}
              value={migrationCostUsd}
              onChange={(e) => setMigrationCostUsd(Number(e.target.value) || 0)}
              className="mt-1 h-10 w-full rounded-lg border border-border bg-surface-1 px-3 text-sm tabular-nums text-foreground"
            />
          </label>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block text-xs font-medium text-muted-foreground">
            Avg input tokens
            <input
              type="number"
              min={0}
              value={avgInputTokens}
              onChange={(e) => setAvgInputTokens(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Avg output tokens
            <input
              type="number"
              min={0}
              value={avgOutputTokens}
              onChange={(e) => setAvgOutputTokens(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Cache hit (%)
            <input
              type="number"
              min={0}
              max={100}
              value={cacheHitRatePct}
              onChange={(e) => setCacheHitRatePct(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            &gt;Cliff share (%)
            <input
              type="number"
              min={0}
              max={100}
              value={longContextSharePct}
              onChange={(e) => setLongContextSharePct(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Thinking multiplier
            <input
              type="number"
              min={1}
              max={10}
              step={0.1}
              value={thinkingMultiplier}
              onChange={(e) => setThinkingMultiplier(Number(e.target.value) || 1)}
              className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
            />
          </label>
          <label className="block text-xs font-medium text-muted-foreground">
            Async Batch (%)
            <input
              type="number"
              min={0}
              max={100}
              value={batchSharePct}
              onChange={(e) => setBatchSharePct(Number(e.target.value) || 0)}
              className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
            />
          </label>
        </div>

        {/* Comparison Summary Strip */}
        <div className="mt-6 grid gap-4 rounded-xl border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs font-medium text-muted-foreground">Source Monthly</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {formatMoney(migration.source.monthlyTotalUsd, { applyDiscount: false })}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatRate(migration.source.blendedPerMtokUsd, false)} / 1M blended
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Target Monthly</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {formatMoney(migration.target.monthlyTotalUsd, { applyDiscount: false })}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {formatRate(migration.target.blendedPerMtokUsd, false)} / 1M blended
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">
              {isSaving ? "Projected Monthly Savings" : "Projected Monthly Increase"}
            </p>
            <p
              className={cn(
                "mt-1 text-2xl font-bold tabular-nums",
                isSaving ? "text-saving" : "text-risk",
              )}
            >
              {isSaving ? "−" : "+"}
              {formatMoney(Math.abs(migration.monthlyDeltaUsd), { applyDiscount: false })}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {Math.abs(migration.savingsPct).toFixed(1)}% ·{" "}
              {formatMoney(Math.abs(migration.annualDeltaUsd), { applyDiscount: false })}/yr
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-muted-foreground">Migration Payback</p>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {migration.paybackMonths !== null ? `${migration.paybackMonths.toFixed(1)} mo` : "—"}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {migration.totalMonthlyTokensM.toFixed(1)}M total tokens/mo
            </p>
          </div>
        </div>

        {/* Breakdown Table */}
        <div className="mt-4 overflow-x-auto rounded-lg border border-border">
          <table className="w-full min-w-[600px] text-left text-sm">
            <thead className="bg-surface-2 text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Cost component (monthly)</th>
                <th className="p-3 font-medium">
                  {migration.source.model.name} ({migration.source.model.provider})
                </th>
                <th className="p-3 font-medium">
                  {migration.target.model.name} ({migration.target.model.provider})
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              <tr className="border-t border-border">
                <td className="p-3 text-muted-foreground">Uncached input</td>
                <td className="p-3">
                  {formatMoney(migration.source.uncachedInputUsd, { applyDiscount: false })}
                </td>
                <td className="p-3">
                  {formatMoney(migration.target.uncachedInputUsd, { applyDiscount: false })}
                </td>
              </tr>
              <tr className="border-t border-border">
                <td className="p-3 text-muted-foreground">Cached input read</td>
                <td className="p-3">
                  {formatMoney(migration.source.cachedInputUsd, { applyDiscount: false })}
                </td>
                <td className="p-3">
                  {formatMoney(migration.target.cachedInputUsd, { applyDiscount: false })}
                </td>
              </tr>
              <tr className="border-t border-border">
                <td className="p-3 text-muted-foreground">Output &amp; thinking</td>
                <td className="p-3">
                  {formatMoney(migration.source.outputUsd, { applyDiscount: false })}
                </td>
                <td className="p-3">
                  {formatMoney(migration.target.outputUsd, { applyDiscount: false })}
                </td>
              </tr>
              <tr className="border-t border-border">
                <td className="p-3 text-muted-foreground">Long-context cliff surcharge</td>
                <td className="p-3">
                  {formatMoney(migration.source.longContextSurchargeUsd, { applyDiscount: false })}
                </td>
                <td className="p-3">
                  {formatMoney(migration.target.longContextSurchargeUsd, { applyDiscount: false })}
                </td>
              </tr>
              <tr className="border-t border-border">
                <td className="p-3 text-muted-foreground">Async Batch discount</td>
                <td className="p-3 text-saving">
                  −{formatMoney(migration.source.batchDiscountUsd, { applyDiscount: false })}
                </td>
                <td className="p-3 text-saving">
                  −{formatMoney(migration.target.batchDiscountUsd, { applyDiscount: false })}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {migration.warnings.length > 0 && (
          <div className="mt-4 space-y-2 rounded-lg border border-money/40 bg-money-fill p-3.5 text-xs text-money-text">
            {migration.warnings.map((w) => (
              <p key={w} className="m-0 flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{w}</span>
              </p>
            ))}
          </div>
        )}
      </section>

      {/* 2. EDP Committed-Spend Burndown + PTU/GSU Break-Even */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <p className="eyebrow mb-1">Committed Spend</p>
          <h2 className="m-0 text-lg font-semibold">EDP / Commit Burndown Tracker</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track annual cloud/provider commitment pace, rollover protection, and forfeiture risk.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted-foreground">
              Annual commit (USD)
              <input
                type="number"
                min={0}
                step={10_000}
                value={annualCommitUsd}
                onChange={(e) => setAnnualCommitUsd(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Months elapsed (0–12)
              <input
                type="number"
                min={0}
                max={12}
                value={monthsElapsed}
                onChange={(e) => setMonthsElapsed(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Actual spend to date (USD)
              <input
                type="number"
                min={0}
                step={5_000}
                value={actualSpendToDateUsd}
                onChange={(e) => setActualSpendToDateUsd(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Projected monthly burn (USD)
              <input
                type="number"
                min={0}
                step={1_000}
                value={projectedMonthlyBurnUsd}
                onChange={(e) => setProjectedMonthlyBurnUsd(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground sm:col-span-2">
              Allowed rollover (%)
              <input
                type="number"
                min={0}
                max={50}
                value={rolloverAllowedPct}
                onChange={(e) => setRolloverAllowedPct(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
          </div>

          <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Burndown pace</span>
              <span
                className={cn(
                  "text-xs font-semibold",
                  edp.status === "On track"
                    ? "text-saving"
                    : edp.status === "Under-burn risk"
                      ? "text-money-text"
                      : "text-risk",
                )}
              >
                {edp.status}
              </span>
            </div>
            <svg
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-surface-3"
              role="img"
              aria-label={`Burndown pace ${edp.pacePct.toFixed(0)}%, linear target ${edp.expectedPacePct.toFixed(0)}%`}
            >
              <rect
                x={0}
                y={0}
                width={Math.min(100, Math.max(0, edp.pacePct))}
                height={10}
                rx={5}
                className="fill-primary"
              />
              <line
                x1={Math.min(99, Math.max(1, edp.expectedPacePct))}
                x2={Math.min(99, Math.max(1, edp.expectedPacePct))}
                y1={0}
                y2={10}
                stroke="currentColor"
                strokeWidth={2}
                className="text-foreground"
              />
            </svg>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div>
                <span className="text-muted-foreground">Projected year-end</span>
                <div className="text-sm font-semibold">
                  {formatMoney(edp.projectedYearEndUsd, { applyDiscount: false })}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Required monthly burn</span>
                <div className="text-sm font-semibold">
                  {formatMoney(edp.requiredMonthlyBurnUsd, { applyDiscount: false })}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Forfeiture at risk</span>
                <div
                  className={cn(
                    "text-sm font-semibold",
                    edp.forfeitedAtRiskUsd > 0 ? "text-risk" : "text-saving",
                  )}
                >
                  {formatMoney(edp.forfeitedAtRiskUsd, { applyDiscount: false })}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Projected overage</span>
                <div className="text-sm font-semibold">
                  {formatMoney(edp.projectedOverageUsd, { applyDiscount: false })}
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <p className="eyebrow mb-1">Reserved Capacity</p>
          <h2 className="m-0 text-lg font-semibold">PTU / GSU Break-Even Calculator</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare dedicated Provisioned Throughput Units against Pay-As-You-Go plus spillover.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-muted-foreground">
              Reserved monthly cost (USD)
              <input
                type="number"
                min={0}
                step={2_000}
                value={reservedMonthlyCostUsd}
                onChange={(e) => setReservedMonthlyCostUsd(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              PAYG at 100% capacity (USD)
              <input
                type="number"
                min={0}
                step={2_000}
                value={paygAtFullCapacityUsd}
                onChange={(e) => setPaygAtFullCapacityUsd(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Steady utilization (%)
              <input
                type="number"
                min={0}
                max={100}
                value={currentUtilizationPct}
                onChange={(e) => setCurrentUtilizationPct(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Burst spillover (%)
              <input
                type="number"
                min={0}
                max={100}
                value={burstSpilloverPct}
                onChange={(e) => setBurstSpilloverPct(Number(e.target.value) || 0)}
                className="mt-1 h-9 w-full rounded-lg border border-border bg-surface-1 px-2.5 text-sm tabular-nums text-foreground"
              />
            </label>
          </div>

          <div className="mt-5 rounded-lg border border-border bg-surface-1 p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Recommendation</span>
              <span
                className={cn(
                  "text-xs font-semibold",
                  ptu.monthlyNetSavingsUsd > 0 ? "text-saving" : "text-money-text",
                )}
              >
                {ptu.recommendation}
              </span>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs tabular-nums">
              <div>
                <span className="text-muted-foreground">Break-even utilization</span>
                <div className="text-sm font-semibold">
                  {ptu.breakEvenUtilizationPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Monthly net delta</span>
                <div
                  className={cn(
                    "text-sm font-semibold",
                    ptu.monthlyNetSavingsUsd >= 0 ? "text-saving" : "text-risk",
                  )}
                >
                  {ptu.monthlyNetSavingsUsd >= 0 ? "Save " : "Extra "}
                  {formatMoney(Math.abs(ptu.monthlyNetSavingsUsd), { applyDiscount: false })}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Effective PAYG + burst</span>
                <div className="text-sm font-semibold">
                  {formatMoney(ptu.effectivePaygMonthlyUsd, { applyDiscount: false })}
                </div>
              </div>
              <div>
                <span className="text-muted-foreground">Reserved + burst</span>
                <div className="text-sm font-semibold">
                  {formatMoney(ptu.effectiveReservedPlusBurstUsd, { applyDiscount: false })}
                </div>
              </div>
            </div>
            <div className="mt-3 border-t border-border pt-2.5 text-xs text-muted-foreground">
              <a
                href="/calculator#saas-margin-stress"
                className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
              >
                Stress-test SaaS gross margin next <ArrowRight className="h-3 w-3" />
              </a>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  GitPullRequest,
  ShieldAlert,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  PR_COST_DIFF_PRESETS,
  evaluatePrCostDiff,
  type PrCostDiffPreset,
} from "@/lib/pr-cost-diff";
import { saveDeployConfigHandoff } from "@/lib/tool-handoff";
import { hostedModelOptions } from "@/tokenops/data";

export function PrCostDiffPanel() {
  const navigate = useNavigate();
  const { profile, formatMoney, formatRate } = useWorkspace();
  const modelChoices = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);

  const defaultPreset = PR_COST_DIFF_PRESETS[0];
  const [prTitle, setPrTitle] = useState(defaultPreset.prTitle);
  const [modelId, setModelId] = useState<string>(
    () => modelChoices.find((m) => (m.inputPrice ?? 0) >= 2)?.id ?? modelChoices[0]?.id ?? "",
  );
  const [basePrompt, setBasePrompt] = useState(defaultPreset.basePrompt);
  const [baseSchemaJson, setBaseSchemaJson] = useState(defaultPreset.baseSchemaJson);
  const [prPrompt, setPrPrompt] = useState(defaultPreset.prPrompt);
  const [prSchemaJson, setPrSchemaJson] = useState(defaultPreset.prSchemaJson);
  const [monthlyRequests, setMonthlyRequests] = useState(500_000);
  const [turnsPerRun, setTurnsPerRun] = useState(4);
  const [cacheHitRatePct, setCacheHitRatePct] = useState<number>(profile.cacheHitRatePct);
  const [monthlyDeltaBudgetUsd, setMonthlyDeltaBudgetUsd] = useState(250);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const selectedModel = useMemo(
    () => modelChoices.find((m) => m.id === modelId) ?? modelChoices[0],
    [modelChoices, modelId],
  );

  const diff = useMemo(
    () =>
      evaluatePrCostDiff({
        prTitle,
        modelName: selectedModel?.name ?? "Hosted Model",
        inputPricePerMtok: selectedModel?.inputPrice ?? 0,
        cachedInputPricePerMtok: selectedModel?.cachedInputPrice ?? null,
        basePrompt,
        baseSchemaJson,
        prPrompt,
        prSchemaJson,
        monthlyRequests,
        turnsPerRun,
        cacheHitRatePct,
        monthlyDeltaBudgetUsd,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
      }),
    [
      prTitle,
      selectedModel,
      basePrompt,
      baseSchemaJson,
      prPrompt,
      prSchemaJson,
      monthlyRequests,
      turnsPerRun,
      cacheHitRatePct,
      monthlyDeltaBudgetUsd,
      profile.enterpriseDiscountPct,
    ],
  );

  const applyPreset = (preset: PrCostDiffPreset) => {
    setPrTitle(preset.prTitle);
    setBasePrompt(preset.basePrompt);
    setBaseSchemaJson(preset.baseSchemaJson);
    setPrPrompt(preset.prPrompt);
    setPrSchemaJson(preset.prSchemaJson);
  };

  const promotePrToBase = () => {
    setBasePrompt(prPrompt);
    setBaseSchemaJson(prSchemaJson);
  };

  const copyPrComment = async () => {
    try {
      await navigator.clipboard.writeText(diff.prCommentMarkdown);
      setCopiedMarkdown(true);
      window.setTimeout(() => setCopiedMarkdown(false), 1800);
    } catch {
      // Clipboard may be restricted in headless contexts
    }
  };

  const downloadMarkdown = () => {
    const blob = new Blob([diff.prCommentMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "tokenops-pr-cost-gate-comment.md";
    link.click();
    URL.revokeObjectURL(url);
  };

  const verdictLabel =
    diff.verdict === "fail"
      ? "GATE FAILED — BLOCK MERGE"
      : diff.verdict === "warn"
        ? "WARNING — REVIEW REQUIRED"
        : "GATE PASSED — SAFE TO MERGE";

  const verdictColorClass =
    diff.verdict === "fail"
      ? "text-risk"
      : diff.verdict === "warn"
        ? "text-money-text"
        : "text-saving";

  const formatSignedMoney = (usd: number) => {
    if (Math.abs(usd) < 0.005) return formatMoney(0);
    return `${usd > 0 ? "+" : "-"}${formatMoney(Math.abs(usd))}`;
  };

  return (
    <div className="stack">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <GitPullRequest size={16} className="text-money-text" aria-hidden="true" />
          <span>
            Simulate CI/CD pull-request prompt &amp; MCP schema token deltas locally before merging.
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {PR_COST_DIFF_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={promotePrToBase}
            className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
          >
            <ArrowRightLeft size={13} aria-hidden="true" />
            <span>Promote PR to Base</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveDeployConfigHandoff({
                subTab: "ci-gate",
                sourceLabel: `PR Cost Diff Gate (${selectedModel?.name ?? "Model"})`,
                primaryModelId: selectedModel?.id,
                ciMaxMonthlyDeltaUsd: monthlyDeltaBudgetUsd,
                ciMonthlyRequests: monthlyRequests,
                targetCacheHitPct: cacheHitRatePct,
              });
              void navigate({ to: "/governance", search: { tab: "deploy" } });
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Generate CI Workflow</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-2 lg:grid-cols-5">
        <label className="grid gap-1 text-xs text-muted-foreground lg:col-span-2">
          Pull Request title / label
          <input
            type="text"
            value={prTitle}
            onChange={(e) => setPrTitle(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
            placeholder="feat(agent): tighten tool descriptions"
          />
        </label>

        <label className="grid gap-1 text-xs text-muted-foreground">
          Hosted model ({profile.enterpriseDiscountPct}% EDP)
          <select
            value={selectedModel?.id ?? ""}
            onChange={(e) => setModelId(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            {modelChoices.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({formatRate(m.inputPrice)}/1M in)
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1 text-xs text-muted-foreground">
          Monthly requests × turns ({turnsPerRun})
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={100}
              step={10000}
              value={monthlyRequests}
              onChange={(e) => setMonthlyRequests(Math.max(0, Number(e.target.value)))}
              aria-label="Monthly requests"
              className="rounded-lg border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
            <input
              type="number"
              min={1}
              max={50}
              value={turnsPerRun}
              onChange={(e) => setTurnsPerRun(Math.max(1, Number(e.target.value)))}
              aria-label="Turns per run"
              className="rounded-lg border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </div>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="grid gap-1 text-xs text-muted-foreground">
            Cache hit (%)
            <input
              type="number"
              min={0}
              max={100}
              value={cacheHitRatePct}
              onChange={(e) =>
                setCacheHitRatePct(Math.min(100, Math.max(0, Number(e.target.value))))
              }
              className="rounded-lg border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Max delta ($/mo)
            <input
              type="number"
              min={0}
              step={25}
              value={monthlyDeltaBudgetUsd}
              onChange={(e) => setMonthlyDeltaBudgetUsd(Math.max(0, Number(e.target.value)))}
              className="rounded-lg border border-border bg-surface-1 px-2.5 py-2 font-mono text-sm text-foreground"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5 tabular-nums">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className={`flex items-center gap-2 text-sm font-bold ${verdictColorClass}`}>
              {diff.verdict === "fail" ? (
                <ShieldAlert size={18} aria-hidden="true" />
              ) : diff.verdict === "warn" ? (
                <AlertTriangle size={18} aria-hidden="true" />
              ) : (
                <CheckCircle2 size={18} aria-hidden="true" />
              )}
              <span>{verdictLabel}</span>
            </div>
            <ul className="mt-2 grid gap-1 pl-4 text-xs text-muted-foreground">
              {diff.verdictReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={copyPrComment}
              className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            >
              {copiedMarkdown ? (
                <>
                  <Check size={13} className="text-saving" aria-hidden="true" />
                  <span>Copied PR comment</span>
                </>
              ) : (
                <>
                  <Copy size={13} aria-hidden="true" />
                  <span>Copy GitHub PR comment</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={downloadMarkdown}
              className="primary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
            >
              <Download size={13} aria-hidden="true" />
              <span>Export .md report</span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Static prefix delta</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${diff.prefixTokenDelta > 0 ? "text-risk" : "text-saving"}`}
            >
              {diff.prefixTokenDelta >= 0 ? "+" : ""}
              {diff.prefixTokenDelta.toLocaleString()} tok
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {diff.base.lint.totalPrefixTokens.toLocaleString()} →{" "}
              {diff.pr.lint.totalPrefixTokens.toLocaleString()} tok (
              {diff.prefixDeltaPct >= 0 ? "+" : ""}
              {diff.prefixDeltaPct.toFixed(1)}%)
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Cache-aware monthly delta</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${diff.monthlyCostDeltaUsd > 0 ? "text-risk" : "text-saving"}`}
            >
              {formatSignedMoney(diff.monthlyCostDeltaUsd)}/mo
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              {formatMoney(diff.base.cacheAwareMonthlyUsd)} →{" "}
              {formatMoney(diff.pr.cacheAwareMonthlyUsd)}/mo
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Annualized run-rate delta</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${diff.annualCostDeltaUsd > 0 ? "text-risk" : "text-saving"}`}
            >
              {formatSignedMoney(diff.annualCostDeltaUsd)}/yr
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Ceiling: {formatMoney(monthlyDeltaBudgetUsd)}/mo
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-xs text-muted-foreground">Prefix cache status</div>
            <div
              className={`mt-1 text-base font-semibold ${diff.pr.lint.cachePrefixStable ? "text-saving" : "text-risk"}`}
            >
              {diff.cacheRegressionDetected
                ? "REGRESSION (0% hit)"
                : diff.pr.lint.cachePrefixStable
                  ? `Stable (${diff.pr.effectiveCacheHitPct}% hit)`
                  : "Unstable prefix"}
            </div>
            <div className="mt-0.5 text-xs text-muted-foreground">
              Tools: {diff.base.lint.toolCount} → {diff.pr.lint.toolCount}
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Before — Base Branch</h2>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {diff.base.lint.totalPrefixTokens.toLocaleString()} tok ·{" "}
              {formatMoney(diff.base.cacheAwareMonthlyUsd)}/mo
            </span>
          </div>
          <label className="mt-3 grid gap-1 text-xs text-muted-foreground">
            Base system prompt ({diff.base.lint.promptTokens.toLocaleString()} tok)
            <textarea
              rows={7}
              value={basePrompt}
              onChange={(e) => setBasePrompt(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
            />
          </label>
          <label className="mt-3 grid gap-1 text-xs text-muted-foreground">
            Base MCP / tool schemas ({diff.base.lint.schemaTokens.toLocaleString()} tok)
            <textarea
              rows={8}
              value={baseSchemaJson}
              onChange={(e) => setBaseSchemaJson(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
            />
          </label>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">After — PR Branch</h2>
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {diff.pr.lint.totalPrefixTokens.toLocaleString()} tok ·{" "}
              {formatMoney(diff.pr.cacheAwareMonthlyUsd)}/mo
            </span>
          </div>
          <label className="mt-3 grid gap-1 text-xs text-muted-foreground">
            PR system prompt ({diff.pr.lint.promptTokens.toLocaleString()} tok ·{" "}
            {diff.promptTokenDelta >= 0 ? "+" : ""}
            {diff.promptTokenDelta})
            <textarea
              rows={7}
              value={prPrompt}
              onChange={(e) => setPrPrompt(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
            />
          </label>
          <label className="mt-3 grid gap-1 text-xs text-muted-foreground">
            PR MCP / tool schemas ({diff.pr.lint.schemaTokens.toLocaleString()} tok ·{" "}
            {diff.schemaTokenDelta >= 0 ? "+" : ""}
            {diff.schemaTokenDelta})
            <textarea
              rows={8}
              value={prSchemaJson}
              onChange={(e) => setPrSchemaJson(e.target.value)}
              className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
            />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-foreground">GitHub PR Comment Preview</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Ready to paste directly into GitHub pull-request reviews or CI step summaries.
            </p>
          </div>
        </div>
        <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-surface-1 p-4 font-mono text-xs leading-5 text-foreground">
          {diff.prCommentMarkdown}
        </pre>
      </div>
    </div>
  );
}

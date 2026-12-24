import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Check,
  FileDiff,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { PROMPT_DIFF_PRESETS, evaluatePromptDiffCost } from "@/lib/prompt-diff-cost";
import { saveDeployConfigHandoff } from "@/lib/tool-handoff";
import { hostedModelOptions } from "@/tokenops/data";

export function PromptDiffCostPanel() {
  const navigate = useNavigate();
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const modelChoices = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);

  const [presetId, setPresetId] = useState(PROMPT_DIFF_PRESETS[0].id);
  const [beforePrompt, setBeforePrompt] = useState(PROMPT_DIFF_PRESETS[0].beforePrompt);
  const [afterPrompt, setAfterPrompt] = useState(PROMPT_DIFF_PRESETS[0].afterPrompt);
  const [beforeOutputTokens, setBeforeOutputTokens] = useState(
    PROMPT_DIFF_PRESETS[0].beforeOutputTokens,
  );
  const [afterOutputTokens, setAfterOutputTokens] = useState(
    PROMPT_DIFF_PRESETS[0].afterOutputTokens,
  );
  const [requestsPerMonth, setRequestsPerMonth] = useState(400_000);
  const [cacheHitPct, setCacheHitPct] = useState(Math.max(50, profile.cacheHitRatePct));
  const [modelId, setModelId] = useState(
    () =>
      modelChoices.find((m) => m.id.includes("sonnet") || m.id.includes("gpt-5"))?.id ??
      modelChoices[0]?.id ??
      "",
  );
  const [added, setAdded] = useState(false);

  const selectedModel = useMemo(
    () => modelChoices.find((m) => m.id === modelId) ?? modelChoices[0],
    [modelChoices, modelId],
  );

  const applyPreset = (id: string) => {
    const preset = PROMPT_DIFF_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setPresetId(preset.id);
    setBeforePrompt(preset.beforePrompt);
    setAfterPrompt(preset.afterPrompt);
    setBeforeOutputTokens(preset.beforeOutputTokens);
    setAfterOutputTokens(preset.afterOutputTokens);
  };

  const diff = useMemo(
    () =>
      evaluatePromptDiffCost({
        beforePrompt,
        afterPrompt,
        beforeOutputTokens,
        afterOutputTokens,
        requestsPerMonth,
        cacheHitPct,
        inputPricePerMtok: selectedModel?.inputPrice ?? 3.0,
        cachedInputPricePerMtok:
          selectedModel?.cachedInputPrice ?? (selectedModel?.inputPrice ?? 3.0) * 0.1,
        outputPricePerMtok: selectedModel?.outputPrice ?? 15.0,
        enterpriseDiscountPct: profile.enterpriseDiscountPct,
      }),
    [
      beforePrompt,
      afterPrompt,
      beforeOutputTokens,
      afterOutputTokens,
      requestsPerMonth,
      cacheHitPct,
      selectedModel,
      profile.enterpriseDiscountPct,
    ],
  );

  const handleAddToTray = () => {
    if (diff.monthlySavingsUsd <= 0) return;
    const presetLabel =
      PROMPT_DIFF_PRESETS.find((p) => p.id === presetId)?.label ?? "Prompt Refactor";
    addBusinessCaseItem({
      id: `prompt-diff-${presetId}`,
      title: `Prompt & Prefix Refactor (${presetLabel})`,
      sourceTool: "Before/After Prompt Diff Lab",
      sourcePath: "/optimize?tab=prompt-diff#prompt-diff",
      monthlyImpactUsd: Math.round(diff.monthlySavingsUsd),
      implementationCostUsd: 1_200,
      category: "savings",
      notes: `Cuts ${Math.abs(diff.inputTokenDelta)} input tok & ${Math.abs(diff.outputTokenDelta)} output tok across ${requestsPerMonth.toLocaleString()} req/mo on ${selectedModel?.name ?? "hosted model"}.`,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  const handleExportPrCostGate = () => {
    saveDeployConfigHandoff({
      subTab: "ci-gate",
      sourceLabel: `Before/After Prompt Diff (${selectedModel?.name ?? "Model"})`,
      primaryModelId: selectedModel?.id,
      ciMonthlyRequests: requestsPerMonth,
      ciMaxDeltaPct: 12,
      ciMaxMonthlyDeltaUsd: Math.max(250, Math.round(Math.abs(diff.monthlySavingsUsd) * 0.25)),
    });
    void navigate({ to: "/governance", search: { tab: "deploy" } });
  };

  return (
    <section
      id="prompt-diff"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="prompt-diff-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-saving uppercase">
            <FileDiff size={13} aria-hidden="true" />
            <span>Before vs. After Prompt Diff Cost Estimator</span>
          </div>
          <h2 id="prompt-diff-heading" className="mt-1 text-xl font-semibold text-foreground">
            Measure Exact Token, Cache-Prefix &amp; Monthly Dollar Delta Before Merging
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Paste your current production system prompt against a refactored candidate to catch
            hidden timestamp cache-breakers and price the exact monthly savings on live catalog
            rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applyPreset(presetId)}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={diff.monthlySavingsUsd <= 0}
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
            onClick={handleExportPrCostGate}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Build PR Cost-Gate</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Presets + Workload Parameters */}
      <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Prompt diff presets">
          {PROMPT_DIFF_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={`min-h-10 rounded-md border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                presetId === preset.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground lg:col-span-2">
            Pricing Model (pricing.json)
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="min-h-11 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground"
            >
              {modelChoices.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} (${m.inputPrice}/${m.outputPrice} per Mtok)
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Requests / Month
            <input
              type="number"
              min={100}
              step={25000}
              value={requestsPerMonth}
              onChange={(e) => setRequestsPerMonth(Math.max(100, Number(e.target.value) || 100))}
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Target Cache Hit (%)
            <input
              type="number"
              min={0}
              max={95}
              value={cacheHitPct}
              onChange={(e) =>
                setCacheHitPct(Math.min(95, Math.max(0, Number(e.target.value) || 0)))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Before Out
              <input
                type="number"
                min={0}
                value={beforeOutputTokens}
                onChange={(e) => setBeforeOutputTokens(Math.max(0, Number(e.target.value) || 0))}
                className="min-h-11 rounded-md border border-border bg-card px-2 font-mono text-xs text-foreground"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              After Out
              <input
                type="number"
                min={0}
                value={afterOutputTokens}
                onChange={(e) => setAfterOutputTokens(Math.max(0, Number(e.target.value) || 0))}
                className="min-h-11 rounded-md border border-border bg-card px-2 font-mono text-xs text-foreground"
              />
            </label>
          </div>
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Input Token Delta</div>
          <div
            className={`mt-1 font-mono text-lg font-semibold sm:text-xl ${
              diff.inputTokenDelta <= 0 ? "text-saving" : "text-risk"
            }`}
          >
            {diff.inputTokenDelta > 0 ? "+" : ""}
            {diff.inputTokenDelta} tok
          </div>
          <div className="text-[11px] text-muted-foreground">
            {diff.beforeInputTokens} → {diff.afterInputTokens} ({diff.inputTokenDeltaPct.toFixed(0)}
            %)
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Prefix Cache Hygiene</div>
          <div
            className={`mt-1 text-base font-semibold sm:text-lg ${
              diff.afterHasDynamicPrefixBreaker ? "text-risk" : "text-saving"
            }`}
          >
            {diff.afterHasDynamicPrefixBreaker
              ? "Cache Broken"
              : diff.beforeHasDynamicPrefixBreaker
                ? "Fixed Breaker"
                : "Cache Stable"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {diff.commonPrefixTokens} shared head tok
          </div>
        </div>
        <div
          className={`rounded-lg border p-3 ${
            diff.monthlySavingsUsd >= 0
              ? "border-saving/40 bg-saving/10"
              : "border-risk/40 bg-risk/10"
          }`}
        >
          <div
            className={`text-[11px] font-medium ${
              diff.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
            }`}
          >
            {diff.monthlySavingsUsd >= 0 ? "Monthly Savings" : "Monthly Regression"}
          </div>
          <div
            className={`mt-1 font-mono text-lg font-semibold sm:text-xl ${
              diff.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"
            }`}
          >
            {diff.monthlySavingsUsd >= 0 ? "-" : "+"}
            {formatMoney(Math.abs(diff.monthlySavingsUsd))}
          </div>
          <div
            className={`text-[11px] ${diff.monthlySavingsUsd >= 0 ? "text-saving" : "text-risk"}`}
          >
            {Math.abs(diff.savingsPct).toFixed(1)}% vs. baseline
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Annualized Delta</div>
          <div
            className={`mt-1 font-mono text-lg font-semibold sm:text-xl ${
              diff.annualSavingsUsd >= 0 ? "text-money-text" : "text-risk"
            }`}
          >
            {diff.annualSavingsUsd >= 0 ? "" : "-"}
            {formatMoney(Math.abs(diff.annualSavingsUsd))}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {formatMoney(diff.beforeMonthlyUsd)} → {formatMoney(diff.afterMonthlyUsd)}/mo
          </div>
        </div>
      </div>

      {/* Side-by-side Prompt Editors */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="prompt-diff-before" className="font-semibold text-foreground">
              Before (Current Production Prompt)
            </label>
            <span className="font-mono text-muted-foreground tabular-nums">
              ~{diff.beforeInputTokens} input tok
            </span>
          </div>
          <textarea
            id="prompt-diff-before"
            rows={8}
            value={beforePrompt}
            onChange={(e) => setBeforePrompt(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-relaxed text-foreground"
          />
          {diff.beforeHasDynamicPrefixBreaker && (
            <div className="flex items-center gap-1.5 text-xs font-medium text-risk">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>
                Dynamic token (timestamp/request_id/uuid) detected in first 400 chars — invalidates
                prefix cache.
              </span>
            </div>
          )}
        </div>

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between text-xs">
            <label htmlFor="prompt-diff-after" className="font-semibold text-foreground">
              After (Refactored Candidate Prompt)
            </label>
            <span className="font-mono text-saving tabular-nums">
              ~{diff.afterInputTokens} input tok
            </span>
          </div>
          <textarea
            id="prompt-diff-after"
            rows={8}
            value={afterPrompt}
            onChange={(e) => setAfterPrompt(e.target.value)}
            className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-relaxed text-foreground"
          />
          {diff.afterHasDynamicPrefixBreaker ? (
            <div className="flex items-center gap-1.5 text-xs font-medium text-risk">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>
                Warning: dynamic token still present in prompt head — move volatile fields to the
                tail.
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-medium text-saving">
              <ShieldCheck size={13} aria-hidden="true" />
              <span>Static prompt head clean for prefix cache reuse ({cacheHitPct}% target).</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

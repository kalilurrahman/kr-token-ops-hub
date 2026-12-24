import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Eye, ShieldCheck, Sparkles, SplitSquareHorizontal } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { hostedModelOptions } from "@/tokenops/data";
import {
  analyzeContextBudget,
  compareTokenizerFamilies,
  tokenizeForVisualization,
  type ContextCliffModelSpec,
} from "@/lib/prompt-tokenizer";
import { createPromptHandoffSearch } from "@/lib/prompt-handoff";

const DEFAULT_SAMPLE_PROMPT = `You are a Principal TokenOps FinOps Analyst reviewing production LLM gateway traces.
Rules:
1. Always cite turn numbers, cache_read_input_tokens, and reasoning_tokens from the attached JSON trace.
2. Flag any prompt prefix containing volatile timestamps (e.g. "2026-12-23T20:15:00Z") that breaks 5-minute or 1-hour prompt caching.
3. Return strict JSON matching {"summary": string, "cliff_breached": boolean, "monthly_savings_usd": number}.`;

const TOKEN_SLOT_CLASSES: readonly string[] = [
  "bg-primary/15 border-primary/30 text-foreground",
  "bg-saving/15 border-saving/30 text-foreground",
  "bg-money/15 border-money/35 text-foreground",
  "bg-surface-1 border-border text-foreground",
];

const BUCKET_BAR_CLASSES: readonly string[] = [
  "fill-primary",
  "fill-money",
  "fill-saving",
  "fill-risk",
  "fill-muted-foreground",
];

export function PromptTokenizerLab() {
  const { profile, formatMoney, formatRate } = useWorkspace();
  const navigate = useNavigate();

  const cliffModels = useMemo<ContextCliffModelSpec[]>(() => {
    const priced = hostedModelOptions.filter((m) => m.inputPrice > 0 && m.outputPrice > 0);
    return priced.map((m) => ({
      id: m.id,
      label: m.name,
      provider: m.provider,
      contextWindow: m.contextTokens || 200_000,
      cliffThresholdTokens: m.longContextThreshold,
      baseInputPerMtok: m.inputPrice,
      baseOutputPerMtok: m.outputPrice,
      cliffInputPerMtok: m.longContextInputPrice,
      cliffOutputPerMtok: m.longContextOutputPrice,
      cliffNote:
        m.longContextThreshold !== null
          ? `Full request reprices above ${(m.longContextThreshold / 1_000).toFixed(0)}K input tokens.`
          : "Flat per-token pricing across the published context window.",
    }));
  }, []);

  const [promptText, setPromptText] = useState(DEFAULT_SAMPLE_PROMPT);
  const [selectedModelId, setSelectedModelId] = useState(
    () => cliffModels.find((m) => m.cliffThresholdTokens !== null)?.id ?? cliffModels[0]?.id ?? "",
  );
  const [toolSchemaTokens, setToolSchemaTokens] = useState(14_500);
  const [ragAndFewShotTokens, setRagAndFewShotTokens] = useState(72_000);
  const [userTurnTokens, setUserTurnTokens] = useState(2_400);
  const [expectedOutputTokens, setExpectedOutputTokens] = useState(3_500);
  const [monthlyTurns, setMonthlyTurns] = useState(250_000);

  const visual = useMemo(() => tokenizeForVisualization(promptText, 420), [promptText]);
  const familyComparisons = useMemo(() => compareTokenizerFamilies(promptText), [promptText]);

  const activeModel = useMemo(
    () => cliffModels.find((m) => m.id === selectedModelId) ?? cliffModels[0],
    [cliffModels, selectedModelId],
  );

  const budget = useMemo(() => {
    if (!activeModel) return null;
    return analyzeContextBudget(
      {
        systemPromptTokens: Math.max(visual.totalVisualTokens, 0),
        toolSchemaTokens,
        ragAndFewShotTokens,
        userPromptTokens: userTurnTokens,
        expectedOutputTokens,
      },
      activeModel,
      profile.enterpriseDiscountPct,
    );
  }, [
    activeModel,
    visual.totalVisualTokens,
    toolSchemaTokens,
    ragAndFewShotTokens,
    userTurnTokens,
    expectedOutputTokens,
    profile.enterpriseDiscountPct,
  ]);

  const handoffToCaveman = () => {
    void navigate({
      to: "/caveman",
      search: createPromptHandoffSearch(promptText),
    });
  };

  const handoffToLinter = () => {
    void navigate({
      to: "/governance",
      search: createPromptHandoffSearch(promptText),
    });
  };

  // Pre-compute cumulative X offsets for the SVG stacked context budget bar (zero inline styles!)
  const stackedSegments = useMemo(() => {
    if (!budget) return [];
    const totalScale = Math.max(
      budget.contextWindow,
      budget.totalContextTokens,
      budget.cliffThreshold ?? 0,
    );
    let cursor = 0;
    return budget.buckets.map((bucket, idx) => {
      const widthPct = totalScale > 0 ? (bucket.tokens / totalScale) * 100 : 0;
      const x = cursor;
      cursor += widthPct;
      return {
        ...bucket,
        x,
        width: widthPct,
        fillClass: BUCKET_BAR_CLASSES[idx % BUCKET_BAR_CLASSES.length],
      };
    });
  }, [budget]);

  const cliffMarkerX = useMemo(() => {
    if (!budget || budget.cliffThreshold === null) return null;
    const totalScale = Math.max(
      budget.contextWindow,
      budget.totalContextTokens,
      budget.cliffThreshold,
    );
    return Math.min(99, (budget.cliffThreshold / totalScale) * 100);
  }, [budget]);

  return (
    <section
      id="prompt-tokenizer"
      aria-labelledby="prompt-tokenizer-heading"
      className="mt-10 rounded-xl border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-1.5">
            <SplitSquareHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Prompt Tokenizer &amp; Context-Cliff Visualizer
          </p>
          <h2
            id="prompt-tokenizer-heading"
            className="text-2xl font-bold tracking-tight text-foreground"
          >
            Inspect token-by-token splits &amp; long-context repricing cliffs
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Compare how GPT-6, Claude 5, Gemini 4, and Llama 4 tokenize your prompt, inspect subword
            and JSON punctuation splits, and model total context fill against 100K / 200K / 272K
            full-request repricing cliffs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handoffToCaveman}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Compress in Caveman</span>
          </button>
          <button
            type="button"
            onClick={handoffToLinter}
            className="secondary-action !py-1.5 !px-3 text-xs"
          >
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Audit in Governance Linter</span>
          </button>
        </div>
      </div>

      {/* Prompt Input & Visual Token Breakdown */}
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <label htmlFor="tokenizer-prompt-input" className="font-medium text-foreground">
              System prompt / instruction text
            </label>
            <span className="font-mono tabular-nums">
              {promptText.length.toLocaleString()} chars · {visual.byteCount.toLocaleString()} bytes
              · {visual.totalVisualTokens.toLocaleString()} visual tokens
            </span>
          </div>
          <textarea
            id="tokenizer-prompt-input"
            rows={7}
            value={promptText}
            onChange={(e) => setPromptText(e.target.value)}
            placeholder="Paste a system prompt, JSON schema, or few-shot block..."
            className="mt-2 w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground"
          />

          {/* Cross-Family Comparison Strip */}
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 tabular-nums">
            {familyComparisons.map((fam) => (
              <div key={fam.family} className="rounded-lg border border-border bg-surface-1 p-2.5">
                <p className="text-xs font-semibold text-foreground">{fam.label}</p>
                <p className="mt-0.5 font-mono text-base font-bold text-primary">
                  {fam.tokenCount.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground">
                  {fam.charsPerToken > 0 ? `${fam.charsPerToken.toFixed(1)} ch/tok` : "—"}
                  {fam.family !== "gpt-6" && (
                    <span className="ml-1 font-mono">
                      ({fam.deltaVsGptPct >= 0 ? "+" : ""}
                      {fam.deltaVsGptPct.toFixed(0)}%)
                    </span>
                  )}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="flex items-center justify-between gap-2 border-b border-border pb-2 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-foreground">
              <Eye className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Color-Coded Token Span Inspector
            </span>
            <span className="font-mono text-muted-foreground tabular-nums">
              JSON syntax: {visual.jsonSharePct.toFixed(1)}%
            </span>
          </div>

          <div
            className="mt-2.5 max-h-[235px] flex-1 overflow-y-auto rounded-md border border-border bg-card p-3 font-mono text-xs leading-7"
            aria-label="Color-coded prompt tokens"
          >
            {visual.spans.length === 0 ? (
              <span className="text-muted-foreground">
                Type or paste a prompt to inspect tokens.
              </span>
            ) : (
              visual.spans.map((span) =>
                span.kind === "whitespace" && span.text.includes("\n") ? (
                  <span key={span.index}>
                    <span
                      title={`Token #${span.index + 1} · newline (${span.bytes}B)`}
                      className="mx-0.5 inline-block rounded border border-border bg-surface-1 px-1 text-muted-foreground"
                    >
                      ↵
                    </span>
                    <br />
                  </span>
                ) : (
                  <span
                    key={span.index}
                    title={`Token #${span.index + 1} · ${span.kind} · ${span.bytes} bytes`}
                    className={`mr-0.5 mb-0.5 inline-block rounded border px-1 py-0.25 ${TOKEN_SLOT_CLASSES[span.colorSlot]}`}
                  >
                    {span.text}
                  </span>
                ),
              )
            )}
            {visual.truncated && (
              <p className="mt-2 text-xs text-muted-foreground">
                Showing first 420 tokens of {visual.totalVisualTokens.toLocaleString()} total visual
                tokens.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Section Context Window Budget & Cliff Visualizer */}
      {activeModel && budget && (
        <div className="mt-6 rounded-xl border border-border bg-surface-1 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Context Window Budget &amp; Repricing Cliff Simulator
              </h3>
              <p className="text-xs text-muted-foreground">{activeModel.cliffNote}</p>
            </div>

            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>Target model:</span>
              <select
                value={selectedModelId}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="rounded-md border border-border bg-card px-2.5 py-1.5 font-medium text-foreground"
              >
                {cliffModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label} ({(m.contextWindow / 1000).toFixed(0)}K ctx
                    {m.cliffThresholdTokens
                      ? ` · ${(m.cliffThresholdTokens / 1000).toFixed(0)}K cliff`
                      : ""}
                    )
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border border-border bg-card p-2.5 text-xs">
              <span className="text-muted-foreground">System prompt (live)</span>
              <p className="mt-1 font-mono text-sm font-bold text-foreground tabular-nums">
                {visual.totalVisualTokens.toLocaleString()} tok
              </p>
            </div>
            <label className="rounded-lg border border-border bg-card p-2.5 text-xs">
              <span className="block text-muted-foreground">MCP / Tool schemas</span>
              <input
                type="number"
                min={0}
                step={500}
                value={toolSchemaTokens}
                onChange={(e) => setToolSchemaTokens(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded border border-border bg-surface-1 px-2 py-1 font-mono text-xs text-foreground"
              />
            </label>
            <label className="rounded-lg border border-border bg-card p-2.5 text-xs">
              <span className="block text-muted-foreground">RAG &amp; history tokens</span>
              <input
                type="number"
                min={0}
                step={2000}
                value={ragAndFewShotTokens}
                onChange={(e) => setRagAndFewShotTokens(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded border border-border bg-surface-1 px-2 py-1 font-mono text-xs text-foreground"
              />
            </label>
            <label className="rounded-lg border border-border bg-card p-2.5 text-xs">
              <span className="block text-muted-foreground">User turn + Output</span>
              <div className="mt-1 grid grid-cols-2 gap-1">
                <input
                  type="number"
                  min={0}
                  step={200}
                  value={userTurnTokens}
                  onChange={(e) => setUserTurnTokens(Math.max(0, Number(e.target.value) || 0))}
                  aria-label="User turn tokens"
                  className="w-full rounded border border-border bg-surface-1 px-1.5 py-1 font-mono text-xs text-foreground"
                />
                <input
                  type="number"
                  min={0}
                  step={200}
                  value={expectedOutputTokens}
                  onChange={(e) =>
                    setExpectedOutputTokens(Math.max(0, Number(e.target.value) || 0))
                  }
                  aria-label="Expected output tokens"
                  className="w-full rounded border border-border bg-surface-1 px-1.5 py-1 font-mono text-xs text-foreground"
                />
              </div>
            </label>
            <label className="rounded-lg border border-border bg-card p-2.5 text-xs">
              <span className="block text-muted-foreground">Monthly turns</span>
              <input
                type="number"
                min={1000}
                step={10000}
                value={monthlyTurns}
                onChange={(e) => setMonthlyTurns(Math.max(1000, Number(e.target.value) || 1000))}
                className="mt-1 w-full rounded border border-border bg-surface-1 px-2 py-1 font-mono text-xs text-foreground"
              />
            </label>
          </div>

          {/* Stacked Context Window SVG Bar with Repricing Cliff Marker */}
          <div className="mt-4">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
              <span className="font-medium text-foreground">
                Total context: {budget.totalContextTokens.toLocaleString()} /{" "}
                {budget.contextWindow.toLocaleString()} tok ({budget.utilizationPct.toFixed(1)}%)
              </span>
              {budget.cliffThreshold !== null && (
                <span
                  className={
                    budget.cliffTriggered ? "font-semibold text-risk" : "font-medium text-saving"
                  }
                >
                  {budget.cliffTriggered
                    ? `CLIFF CROSSED by ${Math.abs(budget.tokensToCliff ?? 0).toLocaleString()} input tokens!`
                    : `${(budget.tokensToCliff ?? 0).toLocaleString()} input tokens below ${(budget.cliffThreshold / 1000).toFixed(0)}K cliff`}
                </span>
              )}
            </div>

            <svg
              viewBox="0 0 100 10"
              preserveAspectRatio="none"
              className="h-5 w-full overflow-hidden rounded-md border border-border bg-card"
              role="img"
              aria-label={`Context budget bar at ${budget.utilizationPct.toFixed(1)} percent utilization`}
            >
              {stackedSegments.map((seg) => (
                <rect
                  key={seg.key}
                  x={seg.x}
                  y={0}
                  width={Math.max(0, seg.width)}
                  height={10}
                  className={seg.fillClass}
                />
              ))}
              {cliffMarkerX !== null && (
                <line
                  x1={cliffMarkerX}
                  y1={0}
                  x2={cliffMarkerX}
                  y2={10}
                  strokeWidth={0.8}
                  className="stroke-risk"
                />
              )}
            </svg>

            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
              {budget.buckets.map((b) => (
                <span key={b.key}>
                  <strong className="text-foreground">{b.label}:</strong>{" "}
                  {b.tokens.toLocaleString()} ({b.shareOfTotalPct.toFixed(0)}%)
                </span>
              ))}
            </div>
          </div>

          {budget.cliffTriggered && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-risk/50 bg-risk/10 px-4 py-3 text-xs text-risk">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div>
                  <strong className="block">Long-context repricing cliff triggered</strong>
                  <span>
                    Effective rates jumped to {formatRate(budget.effectiveInputRate)}/M in and{" "}
                    {formatRate(budget.effectiveOutputRate)}/M out — adding{" "}
                    <strong>
                      {formatMoney(budget.cliffPenaltyPerTurnUsd * monthlyTurns, {
                        applyDiscount: false,
                      })}
                      /mo
                    </strong>{" "}
                    in pure cliff penalty at {monthlyTurns.toLocaleString()} turns/mo. Compact RAG
                    chunks or prune MCP schemas to drop under{" "}
                    {((budget.cliffThreshold ?? 0) / 1000).toFixed(0)}K.
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3 tabular-nums">
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Cost / Turn (Effective)</p>
              <p className="mt-0.5 font-mono text-base font-bold text-foreground">
                {formatMoney(budget.effectiveTurnCostUsd, {
                  applyDiscount: false,
                  maximumFractionDigits: 4,
                })}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">
                Monthly Run-Rate ({monthlyTurns.toLocaleString()} turns)
              </p>
              <p className="mt-0.5 font-mono text-base font-bold text-foreground">
                {formatMoney(budget.effectiveTurnCostUsd * monthlyTurns, { applyDiscount: false })}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-card p-3">
              <p className="text-xs text-muted-foreground">Cliff Penalty / Month</p>
              <p
                className={`mt-0.5 font-mono text-base font-bold ${
                  budget.cliffPenaltyPerTurnUsd > 0 ? "text-risk" : "text-saving"
                }`}
              >
                {budget.cliffPenaltyPerTurnUsd > 0
                  ? `+${formatMoney(budget.cliffPenaltyPerTurnUsd * monthlyTurns, { applyDiscount: false })}`
                  : "$0 (below cliff)"}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

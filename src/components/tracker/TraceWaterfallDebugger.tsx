import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Check,
  FileCode2,
  Flame,
  Plus,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { createPromptHandoffSearch } from "@/lib/prompt-handoff";
import {
  TRACE_PRESETS,
  analyzeTraceWaterfall,
  parseTraceJsonPayload,
  type TraceWasteFlag,
} from "@/lib/trace-waterfall";
import { createEmptyTokenRun } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

const FLAG_META: Record<TraceWasteFlag, { label: string; className: string }> = {
  "cache-miss": {
    label: "Cache Miss",
    className: "border-money/40 bg-money-fill text-money-text",
  },
  "context-cliff": {
    label: "Context Cliff",
    className: "border-risk/40 bg-risk/10 text-risk",
  },
  "reasoning-spike": {
    label: "Thinking Spike",
    className: "border-money/40 bg-money-fill text-money-text",
  },
  "tool-bloat": {
    label: "Tool Bloat",
    className: "border-risk/40 bg-risk/10 text-risk",
  },
  "retry-loop": {
    label: "Retry Loop",
    className: "border-risk/40 bg-risk/10 text-risk",
  },
};

export function TraceWaterfallDebugger({
  onPrefillRun,
}: {
  onPrefillRun?: (run: TokenRun) => void;
}) {
  const { profile, allPricedModels, formatMoney, addBusinessCaseItem } = useWorkspace();

  const [mode, setMode] = useState<"preset" | "paste">("preset");
  const [presetId, setPresetId] = useState<string>(TRACE_PRESETS[0].id);
  const [rawJson, setRawJson] = useState<string>(() =>
    JSON.stringify(
      {
        traceId: "tr-otel-sample",
        resourceSpans: [
          {
            scopeSpans: [
              {
                spans: [
                  {
                    spanId: "span-1",
                    name: "llm.plan_ticket",
                    startTimeUnixNano: "1735000000000000000",
                    endTimeUnixNano: "1735000001800000000",
                    attributes: [
                      { key: "gen_ai.request.model", value: { stringValue: "Claude Sonnet 5.6" } },
                      { key: "gen_ai.usage.input_tokens", value: { intValue: 32000 } },
                      { key: "gen_ai.usage.cache_read_input_tokens", value: { intValue: 2000 } },
                      { key: "gen_ai.usage.output_tokens", value: { intValue: 1400 } },
                    ],
                  },
                  {
                    spanId: "span-2",
                    parentSpanId: "span-1",
                    name: "llm.retry_json_schema",
                    startTimeUnixNano: "1735000001900000000",
                    endTimeUnixNano: "1735000003400000000",
                    attributes: [
                      { key: "gen_ai.request.model", value: { stringValue: "Claude Sonnet 5.6" } },
                      { key: "gen_ai.usage.input_tokens", value: { intValue: 48000 } },
                      { key: "gen_ai.usage.cache_read_input_tokens", value: { intValue: 2000 } },
                      { key: "gen_ai.usage.output_tokens", value: { intValue: 950 } },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
      null,
      2,
    ),
  );
  const [selectedSpanId, setSelectedSpanId] = useState<string | null>(null);
  const [monthlyVolumeRuns, setMonthlyVolumeRuns] = useState(25_000);
  const [addedToTray, setAddedToTray] = useState(false);

  const parsedPayload = useMemo(() => {
    if (mode === "preset") {
      const preset = TRACE_PRESETS.find((p) => p.id === presetId) ?? TRACE_PRESETS[0];
      return {
        ok: true as const,
        traceId: preset.traceId,
        title: preset.label,
        format: "preset" as const,
        spans: preset.spans,
      };
    }
    return parseTraceJsonPayload(rawJson);
  }, [mode, presetId, rawJson]);

  const summary = useMemo(() => {
    if (!parsedPayload.ok) return null;
    return analyzeTraceWaterfall({
      traceId: parsedPayload.traceId,
      title: parsedPayload.title,
      format: parsedPayload.format,
      spans: parsedPayload.spans,
      modelRates: allPricedModels,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [parsedPayload, allPricedModels, profile.enterpriseDiscountPct]);

  const activeSpan = useMemo(() => {
    if (!summary) return null;
    return (
      summary.spans.find((s) => s.id === selectedSpanId) ??
      summary.topHotspot ??
      summary.spans[0] ??
      null
    );
  }, [summary, selectedSpanId]);

  const handleSaveToTracker = () => {
    if (!summary || !onPrefillRun) return;
    const base = createEmptyTokenRun();
    const optimizedInput = Math.max(
      100,
      Math.round(summary.totalInputTokens * (1 - summary.wasteSharePct / 140)),
    );
    onPrefillRun({
      ...base,
      name: `Trace: ${summary.title}`,
      workload: summary.traceId,
      model:
        activeSpan?.model && activeSpan.model !== "Tool Output"
          ? activeSpan.model
          : "Claude Sonnet 5.6",
      actual: {
        input: summary.totalInputTokens,
        cachedInput: summary.totalCachedTokens,
        output: summary.totalOutputTokens,
      },
      baseline: {
        input: Math.max(summary.totalInputTokens, optimizedInput),
        cachedInput: Math.min(
          summary.totalInputTokens,
          Math.round(summary.totalInputTokens * 0.65),
        ),
        output: Math.round(summary.totalOutputTokens * 0.8),
      },
      actualCostUsd: Number(summary.totalCostUsd.toFixed(4)),
      baselineCostUsd: Number(
        Math.max(0, summary.totalCostUsd - summary.estimatedAvoidableWasteUsd).toFixed(4),
      ),
      findings:
        summary.topHotspot?.recommendation ??
        "Imported from OTel/Langfuse Trace Waterfall Debugger.",
      controls: "Cache prefix freeze, retry cap, tool truncation",
    });
  };

  const handleAddToTray = () => {
    if (!summary || summary.estimatedAvoidableWasteUsd <= 0) return;
    const monthlySavings = Math.round(summary.estimatedAvoidableWasteUsd * monthlyVolumeRuns);
    addBusinessCaseItem({
      id: `trace-opt-${summary.traceId}`,
      title: `Eliminate Trace Waste (${summary.traceId})`,
      sourceTool: "Trace Waterfall Debugger",
      sourcePath: "/token-tracker#trace-debugger",
      monthlyImpactUsd: monthlySavings,
      implementationCostUsd: 3500,
      category: "savings",
      notes: `${formatMoney(summary.estimatedAvoidableWasteUsd, { maximumFractionDigits: 4 })}/trace waste across ${monthlyVolumeRuns.toLocaleString()} runs/mo.`,
    });
    setAddedToTray(true);
  };

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setRawJson(text);
    setMode("paste");
    setSelectedSpanId(null);
    setAddedToTray(false);
  };

  return (
    <section
      id="trace-debugger"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="trace-debugger-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Activity size={13} aria-hidden="true" />
            <span>OpenTelemetry GenAI &amp; Langfuse · 100% Browser-Local</span>
          </div>
          <h2 id="trace-debugger-heading" className="mt-1 text-xl font-semibold text-foreground">
            Trace Waterfall Cost Debugger
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Inspect multi-turn agent spans in a latency &amp; cost waterfall. Raw traces never leave
            your device — paste OTel <code className="font-mono text-xs">resourceSpans</code>,
            Langfuse <code className="font-mono text-xs">observations</code>, or load a preset to
            pinpoint cache misses, context cliffs, tool bloat, and retry loops.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="secondary-action cursor-pointer text-xs">
            <Upload size={13} aria-hidden="true" />
            <span>Import JSON</span>
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => void handleFileUpload(e.target.files?.[0])}
            />
          </label>
          {onPrefillRun && summary && (
            <button
              type="button"
              onClick={handleSaveToTracker}
              className="secondary-action text-xs"
            >
              <Plus size={13} aria-hidden="true" />
              <span>Save Run to Tracker</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleAddToTray}
            disabled={!summary || summary.estimatedAvoidableWasteUsd <= 0}
            className="primary-action button-action text-xs disabled:opacity-50"
          >
            {addedToTray ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{addedToTray ? "In Business Case" : "Add Waste Cut to Tray"}</span>
          </button>
        </div>
      </div>

      {/* Mode Switch + Presets */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {TRACE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setMode("preset");
                setPresetId(preset.id);
                setSelectedSpanId(null);
                setAddedToTray(false);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                mode === "preset" && presetId === preset.id
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setMode("paste");
              setSelectedSpanId(null);
              setAddedToTray(false);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              mode === "paste"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
            }`}
          >
            Paste OTel / Langfuse JSON
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>Monthly trace volume:</span>
          <input
            type="number"
            min={100}
            step={1000}
            value={monthlyVolumeRuns}
            onChange={(e) => {
              setMonthlyVolumeRuns(Math.max(100, Number(e.target.value)));
              setAddedToTray(false);
            }}
            className="w-24 rounded-lg border border-border bg-surface-1 px-2 py-1 text-right font-mono text-foreground"
          />
        </label>
      </div>

      {mode === "paste" && (
        <div className="mt-4">
          <textarea
            rows={7}
            value={rawJson}
            onChange={(e) => setRawJson(e.target.value)}
            aria-label="Paste OTel or Langfuse trace JSON"
            className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground"
            placeholder='{"resourceSpans": [...]} or {"observations": [...]}'
          />
          {!parsedPayload.ok && (
            <p role="alert" className="mt-2 m-0 text-xs text-risk">
              {parsedPayload.error}
            </p>
          )}
        </div>
      )}

      {summary && (
        <>
          {/* Summary KPI Strip */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface-1 p-4">
              <div className="font-mono text-xs text-muted-foreground uppercase">
                Trace Cost &amp; Latency
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground">
                {formatMoney(summary.totalCostUsd, { maximumFractionDigits: 4 })}
              </div>
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                {(summary.totalDurationMs / 1000).toFixed(2)}s · {summary.spans.length} spans (
                {summary.formatDetected})
              </div>
            </div>

            <div className="rounded-lg border border-risk/40 bg-risk/10 p-4">
              <div className="flex items-center gap-1 font-mono text-xs text-risk uppercase">
                <Flame size={12} aria-hidden="true" />
                Avoidable Waste / Trace
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-risk">
                {formatMoney(summary.estimatedAvoidableWasteUsd, { maximumFractionDigits: 4 })}
              </div>
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                {summary.wasteSharePct.toFixed(0)}% of trace spend
              </div>
            </div>

            <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
              <div className="font-mono text-xs text-saving uppercase">
                Monthly Savings Potential
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-saving">
                {formatMoney(summary.estimatedAvoidableWasteUsd * monthlyVolumeRuns)}/mo
              </div>
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                At {monthlyVolumeRuns.toLocaleString()} runs/month
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-4">
              <div className="font-mono text-xs text-muted-foreground uppercase">
                Cache Hit &amp; Thinking Share
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-foreground">
                {summary.cacheHitRatePct.toFixed(1)}%
              </div>
              <div className="mt-1 font-mono text-xs text-muted-foreground">
                {summary.totalReasoningTokens.toLocaleString()} reasoning /{" "}
                {summary.totalOutputTokens.toLocaleString()} out tok
              </div>
            </div>
          </div>

          {/* Waterfall Table + Inspector */}
          <div className="mt-5 grid gap-4 lg:grid-cols-12">
            <div className="overflow-x-auto rounded-lg border border-border lg:col-span-8">
              <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Span &amp; Model</th>
                    <th className="w-44 px-3 py-2.5">Latency Waterfall</th>
                    <th className="px-3 py-2.5 text-right">Tokens (In/Out)</th>
                    <th className="px-3 py-2.5 text-right">Cost</th>
                    <th className="px-3 py-2.5">Flags</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {summary.spans.map((span) => {
                    const isSelected = activeSpan?.id === span.id;
                    const barColorClass =
                      span.kind === "retry" || span.cliffTriggered
                        ? "text-risk"
                        : span.kind === "tool" || span.kind === "retrieval"
                          ? "text-money-text"
                          : span.flags.length > 0
                            ? "text-primary"
                            : "text-saving";
                    return (
                      <tr
                        key={span.id}
                        onClick={() => setSelectedSpanId(span.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? "bg-primary/10" : "hover:bg-surface-1/60"
                        }`}
                      >
                        <td className="px-3 py-2.5">
                          <div
                            className={span.depth === 2 ? "pl-6" : span.depth === 1 ? "pl-3" : ""}
                          >
                            <div className="font-mono font-semibold text-foreground">
                              {span.name}
                            </div>
                            <div className="font-mono text-muted-foreground">
                              {span.model} · {(span.durationMs / 1000).toFixed(2)}s
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <svg
                            viewBox="0 0 100 12"
                            preserveAspectRatio="none"
                            className={`h-3 w-full rounded bg-surface-1 ${barColorClass}`}
                            aria-hidden="true"
                          >
                            <rect
                              x={span.startOffsetPct}
                              y={2}
                              width={span.widthPct}
                              height={8}
                              rx={2}
                              className="fill-current"
                            />
                          </svg>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                          {span.inputTokens > 0
                            ? `${Math.round(span.inputTokens / 1000)}K / ${span.outputTokens.toLocaleString()}`
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                          {span.costUsd > 0
                            ? formatMoney(span.costUsd, { maximumFractionDigits: 4 })
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            {span.flags.length === 0 ? (
                              <span className="font-mono text-saving">OK</span>
                            ) : (
                              span.flags.map((flag) => (
                                <span
                                  key={flag}
                                  className={`rounded border px-1.5 py-0.5 font-mono text-xs ${FLAG_META[flag].className}`}
                                >
                                  {FLAG_META[flag].label}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Selected Span Detail Inspector */}
            <aside className="rounded-lg border border-border bg-surface-1 p-4 lg:col-span-4">
              {activeSpan ? (
                <div className="grid gap-3 text-xs">
                  <div className="border-b border-border pb-2">
                    <div className="font-mono text-xs text-primary uppercase">Span Inspector</div>
                    <div className="mt-1 break-all font-mono text-sm font-semibold text-foreground">
                      {activeSpan.name}
                    </div>
                    <div className="mt-0.5 font-mono text-muted-foreground">
                      {activeSpan.model} · {activeSpan.kind} · {activeSpan.durationMs}ms
                    </div>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 font-mono">
                    <div className="rounded border border-border bg-card p-2">
                      <dt className="text-muted-foreground">Input Tokens</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">
                        {activeSpan.inputTokens.toLocaleString()}
                      </dd>
                    </div>
                    <div className="rounded border border-border bg-card p-2">
                      <dt className="text-muted-foreground">Cached Read</dt>
                      <dd className="mt-0.5 font-semibold text-saving">
                        {activeSpan.cachedInputTokens.toLocaleString()}
                      </dd>
                    </div>
                    <div className="rounded border border-border bg-card p-2">
                      <dt className="text-muted-foreground">Output / Reason</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">
                        {activeSpan.outputTokens.toLocaleString()} /{" "}
                        {activeSpan.reasoningTokens.toLocaleString()}
                      </dd>
                    </div>
                    <div className="rounded border border-border bg-card p-2">
                      <dt className="text-muted-foreground">Share of Cost</dt>
                      <dd className="mt-0.5 font-semibold text-foreground">
                        {activeSpan.costSharePct.toFixed(1)}%
                      </dd>
                    </div>
                  </dl>

                  {activeSpan.recommendation && (
                    <div className="rounded-lg border border-money/40 bg-money-fill p-3 text-foreground">
                      <div className="flex items-center gap-1.5 font-semibold text-money-text">
                        <AlertTriangle size={13} aria-hidden="true" />
                        <span>Recommended Fix</span>
                      </div>
                      <p className="mt-1 m-0 leading-5 text-muted-foreground">
                        {activeSpan.recommendation}
                      </p>
                      {activeSpan.avoidableWasteUsd > 0 && (
                        <div className="mt-1.5 font-mono font-semibold text-saving">
                          Saves ~
                          {formatMoney(activeSpan.avoidableWasteUsd, { maximumFractionDigits: 4 })}
                          /trace ({formatMoney(activeSpan.avoidableWasteUsd * monthlyVolumeRuns)}
                          /mo)
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col gap-2 pt-1">
                    <Link
                      to="/governance"
                      search={
                        activeSpan.promptSnippet
                          ? {
                              tab: "linter",
                              ...createPromptHandoffSearch(activeSpan.promptSnippet),
                            }
                          : { tab: "linter" }
                      }
                      className="secondary-action justify-between text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <FileCode2 size={13} aria-hidden="true" />
                        Send to Prompt &amp; MCP Linter
                      </span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                    <Link
                      to="/governance"
                      search={{ tab: "rca" }}
                      className="secondary-action justify-between text-xs"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldAlert size={13} aria-hidden="true" />
                        Open Blameless Incident RCA
                      </span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-muted-foreground">
                  Select any span to inspect cost breakdown.
                </div>
              )}
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

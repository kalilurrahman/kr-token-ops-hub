import { useMemo, useState, type DragEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileJson2,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import {
  SAMPLE_USAGE_EXPORTS,
  analyzeRawTraceJson,
  detectAndParseUsageExport,
} from "@/lib/usage-importer";
import { saveTokenRun } from "@/lib/token-tracker-storage";
import { modelCatalogue } from "@/tokenops/data";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { TokenRun } from "@/types/token-tracker.types";

interface UsageImportPanelProps {
  onImported: (count: number, summaryMessage: string) => void;
  onPrefillRun: (run: TokenRun) => void;
}

export function UsageImportPanel({ onImported, onPrefillRun }: UsageImportPanelProps) {
  const { profile, formatMoney } = useWorkspace();
  const [tab, setTab] = useState<"import" | "trace">("import");
  const [rawImport, setRawImport] = useState("");
  const [rawTrace, setRawTrace] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const parsedImport = useMemo(
    () => detectAndParseUsageExport(rawImport, modelCatalogue, profile.enterpriseDiscountPct),
    [rawImport, profile.enterpriseDiscountPct],
  );

  const traceAnalysis = useMemo(
    () =>
      rawTrace.trim()
        ? analyzeRawTraceJson(rawTrace, modelCatalogue, profile.enterpriseDiscountPct)
        : null,
    [rawTrace, profile.enterpriseDiscountPct],
  );

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setRawImport(text);
    setTab("import");
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void handleFiles(event.dataTransfer.files);
  };

  const handleImportAll = async () => {
    if (parsedImport.runs.length === 0 || saving) return;
    setSaving(true);
    try {
      for (const run of parsedImport.runs) {
        await saveTokenRun(run);
      }
      onImported(
        parsedImport.runs.length,
        `Imported ${parsedImport.runs.length} run(s) from ${parsedImport.formatLabel} into local IndexedDB.`,
      );
      setRawImport("");
      setFileName(null);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTraceRun = async () => {
    if (!traceAnalysis?.suggestedRun || saving) return;
    setSaving(true);
    try {
      await saveTokenRun(traceAnalysis.suggestedRun);
      onImported(
        1,
        `Saved ${traceAnalysis.turnCount}-turn trace audit (${traceAnalysis.modelName}) to local tracker.`,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className="rounded-xl border border-border bg-card p-5"
      aria-label="Usage importer and raw trace analyzer"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Real data ingestion · 100% browser-local</p>
          <h2 className="text-lg font-semibold text-foreground">
            Import OpenAI, Anthropic, LiteLLM &amp; OTel logs — or inspect raw traces
          </h2>
          <p className="mt-1 m-0 text-xs text-muted-foreground">
            Drop CSV/JSON exports or paste multi-turn trace spans. Priced locally against verified
            Dec 2026 rates
            {profile.enterpriseDiscountPct > 0
              ? ` with your -${profile.enterpriseDiscountPct}% enterprise discount`
              : ""}{" "}
            ({profile.currency}).
          </p>
        </div>

        <div className="filter-tabs" role="tablist" aria-label="Import mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "import"}
            className={`filter-tab whitespace-nowrap ${tab === "import" ? "active" : ""}`}
            onClick={() => setTab("import")}
          >
            <FileSpreadsheet size={14} className="mr-1.5 inline" aria-hidden="true" />
            CSV / JSON Importer
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "trace"}
            className={`filter-tab whitespace-nowrap ${tab === "trace" ? "active" : ""}`}
            onClick={() => setTab("trace")}
          >
            <FileJson2 size={14} className="mr-1.5 inline" aria-hidden="true" />
            Raw Trace JSON Inspector
          </button>
        </div>
      </div>

      {tab === "import" ? (
        <div className="mt-4 grid gap-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-5 text-center transition-colors ${
              isDragging
                ? "border-money bg-money-fill"
                : "border-border bg-surface-1 hover:border-money/60"
            }`}
          >
            <Upload size={20} className="text-money" aria-hidden="true" />
            <div className="text-sm font-medium text-foreground">
              {fileName
                ? `Loaded ${fileName}`
                : "Drop OpenAI CSV, Anthropic CSV, LiteLLM JSON, or OTel GenAI spans here"}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
              <label className="cursor-pointer font-semibold text-money-text underline-offset-4 hover:underline">
                Choose file
                <input
                  type="file"
                  accept=".csv,.json,.jsonl,text/csv,application/json"
                  className="sr-only"
                  onChange={(e) => void handleFiles(e.target.files)}
                />
              </label>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  setFileName("sample-anthropic-usage.csv");
                  setRawImport(SAMPLE_USAGE_EXPORTS.anthropicCsv);
                }}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Load Anthropic CSV sample
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => {
                  setFileName("sample-litellm-spend.json");
                  setRawImport(SAMPLE_USAGE_EXPORTS.litellmJson);
                }}
                className="font-medium text-foreground underline-offset-4 hover:underline"
              >
                Load LiteLLM JSON sample
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={rawImport}
            onChange={(e) => setRawImport(e.target.value)}
            placeholder="Or paste CSV / JSON usage rows directly (input_tokens, cached_tokens, output_tokens, model, cost_usd)..."
            className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
            aria-label="Paste CSV or JSON usage export"
          />

          {parsedImport.warnings.length > 0 && rawImport.trim().length > 0 && (
            <p className="m-0 text-xs text-risk">{parsedImport.warnings.join(" ")}</p>
          )}

          {parsedImport.runs.length > 0 && (
            <div className="rounded-xl border border-border bg-surface-1 p-4 tabular-nums">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
                <div className="text-xs text-muted-foreground">
                  Detected <strong className="text-foreground">{parsedImport.formatLabel}</strong> ·{" "}
                  <strong className="text-foreground">{parsedImport.runs.length}</strong> runs · Net
                  cost{" "}
                  <strong className="font-mono text-foreground">
                    {formatMoney(parsedImport.totalActualCostUsd, { maximumFractionDigits: 2 })}
                  </strong>{" "}
                  (uncached baseline{" "}
                  <span className="font-mono">
                    {formatMoney(parsedImport.totalBaselineCostUsd, { maximumFractionDigits: 2 })}
                  </span>
                  )
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleImportAll()}
                    className="primary-action button-action whitespace-nowrap !py-1.5 !px-3.5 text-xs"
                  >
                    {saving
                      ? "Saving…"
                      : `Import ${parsedImport.runs.length} run${parsedImport.runs.length === 1 ? "" : "s"} to device`}
                  </button>
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-money-text"
                  >
                    Live Dashboard <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-3 font-semibold text-foreground">Date</th>
                      <th className="py-2 pr-3 font-semibold text-foreground">Workload</th>
                      <th className="py-2 pr-3 font-semibold text-foreground">Matched Model</th>
                      <th className="py-2 pr-3 font-semibold text-foreground">Input / Cached</th>
                      <th className="py-2 pr-3 font-semibold text-foreground">Output</th>
                      <th className="py-2 text-right font-semibold text-foreground">Net Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedImport.runs.slice(0, 8).map((run) => (
                      <tr key={run.id} className="border-b border-border last:border-b-0">
                        <td className="py-2 pr-3 font-mono text-muted-foreground">{run.runDate}</td>
                        <td className="py-2 pr-3 font-medium text-foreground">{run.workload}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{run.model}</td>
                        <td className="py-2 pr-3 font-mono text-muted-foreground">
                          {run.actual.input.toLocaleString()} /{" "}
                          <span className="text-saving">
                            {run.actual.cachedInput.toLocaleString()}
                          </span>
                        </td>
                        <td className="py-2 pr-3 font-mono text-muted-foreground">
                          {run.actual.output.toLocaleString()}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-foreground">
                          {formatMoney(run.actualCostUsd, { maximumFractionDigits: 3 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parsedImport.runs.length > 8 && (
                  <p className="mt-2 m-0 text-xs text-muted-foreground">
                    Showing first 8 of {parsedImport.runs.length} runs.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-12">
          <div className="flex flex-col gap-3 lg:col-span-6">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-muted-foreground">
                Multi-turn trace or OTel GenAI spans JSON
              </span>
              <button
                type="button"
                onClick={() => setRawTrace(SAMPLE_USAGE_EXPORTS.rawTraceJson)}
                className="font-semibold text-money-text underline-offset-4 hover:underline"
              >
                Load multi-turn waste trace sample
              </button>
            </div>
            <textarea
              rows={11}
              value={rawTrace}
              onChange={(e) => setRawTrace(e.target.value)}
              placeholder='Paste OTel resourceSpans, LiteLLM spans array, or {"spans": [...]}...'
              className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs leading-5 text-foreground"
              aria-label="Paste raw trace JSON"
            />
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface-1 p-4 tabular-nums lg:col-span-6">
            {!traceAnalysis ? (
              <div className="flex h-full flex-col justify-center gap-2 text-center text-xs text-muted-foreground">
                <FileJson2 size={22} className="mx-auto text-money" aria-hidden="true" />
                <p className="m-0 font-medium text-foreground">
                  Instant local cache-miss, reasoning-bloat &amp; context-cliff detector
                </p>
                <p className="m-0">
                  Paste any raw agent trace JSON or load the sample to diagnose hidden waste and log
                  the run directly into your private tracker.
                </p>
              </div>
            ) : !traceAnalysis.valid ? (
              <p className="m-0 text-xs text-risk">{traceAnalysis.error}</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 border-b border-border pb-3 sm:grid-cols-4">
                  <div>
                    <div className="text-xs text-muted-foreground">Turns · Model</div>
                    <div className="mt-0.5 text-sm font-semibold text-foreground">
                      {traceAnalysis.turnCount} · {traceAnalysis.modelName}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Cache hit rate</div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-semibold ${
                        traceAnalysis.cacheHitRatePct < 45 ? "text-risk" : "text-saving"
                      }`}
                    >
                      {traceAnalysis.cacheHitRatePct.toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Reasoning share</div>
                    <div
                      className={`mt-0.5 font-mono text-sm font-semibold ${
                        traceAnalysis.reasoningShareOfOutputPct >= 55
                          ? "text-money-text"
                          : "text-foreground"
                      }`}
                    >
                      {traceAnalysis.reasoningShareOfOutputPct.toFixed(0)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Detected waste</div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-risk">
                      {formatMoney(traceAnalysis.estimatedWastedUsd, { maximumFractionDigits: 3 })}
                    </div>
                  </div>
                </div>

                <div className="grid gap-2">
                  {traceAnalysis.diagnostics.map((d) => (
                    <div
                      key={d.code}
                      className="rounded-lg border border-border bg-card p-3 text-xs leading-5"
                    >
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span className="flex items-center gap-1.5">
                          {d.severity === "ok" ? (
                            <CheckCircle2 size={14} className="text-saving" aria-hidden="true" />
                          ) : (
                            <AlertTriangle
                              size={14}
                              className={d.severity === "critical" ? "text-risk" : "text-money"}
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={
                              d.severity === "critical"
                                ? "text-risk"
                                : d.severity === "ok"
                                  ? "text-saving"
                                  : "text-money-text"
                            }
                          >
                            {d.title}
                          </span>
                        </span>
                        {d.estimatedWasteUsd > 0 && (
                          <span className="font-mono text-risk">
                            ~{formatMoney(d.estimatedWasteUsd, { maximumFractionDigits: 3 })}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 m-0 text-muted-foreground">{d.detail}</p>
                    </div>
                  ))}
                </div>

                {traceAnalysis.estimatedWastedUsd > 0 && (
                  <div className="rounded-lg border border-border bg-card p-3 text-xs">
                    <div className="mb-2 flex items-center justify-between font-semibold text-foreground">
                      <span>Waste attribution breakdown</span>
                      <span className="font-mono text-risk">
                        {formatMoney(traceAnalysis.estimatedWastedUsd, {
                          maximumFractionDigits: 3,
                        })}{" "}
                        total waste
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-muted-foreground sm:grid-cols-4">
                      <div>
                        <div>Cache miss</div>
                        <strong className="font-mono text-foreground">
                          {formatMoney(traceAnalysis.wasteBreakdown.cacheMissUsd, {
                            maximumFractionDigits: 3,
                          })}
                        </strong>
                      </div>
                      <div>
                        <div>Reasoning bloat</div>
                        <strong className="font-mono text-foreground">
                          {formatMoney(traceAnalysis.wasteBreakdown.reasoningBloatUsd, {
                            maximumFractionDigits: 3,
                          })}
                        </strong>
                      </div>
                      <div>
                        <div>Context cliff</div>
                        <strong className="font-mono text-foreground">
                          {formatMoney(traceAnalysis.wasteBreakdown.contextCliffUsd, {
                            maximumFractionDigits: 3,
                          })}
                        </strong>
                      </div>
                      <div>
                        <div>Retries / loops</div>
                        <strong className="font-mono text-foreground">
                          {formatMoney(traceAnalysis.wasteBreakdown.retryLoopUsd, {
                            maximumFractionDigits: 3,
                          })}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}

                {traceAnalysis.steps.length > 0 && (
                  <div className="rounded-lg border border-border bg-card p-3 text-xs">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        Turn-by-turn span waterfall ({traceAnalysis.steps.length} steps)
                      </span>
                      <span className="text-muted-foreground">Uncached · Cached · Output</span>
                    </div>
                    <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                      {(() => {
                        const maxStepTokens = Math.max(
                          1,
                          ...traceAnalysis.steps.map((s) => s.inputTokens + s.outputTokens),
                        );
                        return traceAnalysis.steps.map((step) => {
                          const total = Math.max(1, step.inputTokens + step.outputTokens);
                          const scale = (total / maxStepTokens) * 100;
                          const uncachedW = (step.uncachedInputTokens / total) * scale;
                          const cachedW = (step.cachedTokens / total) * scale;
                          const outW = (step.outputTokens / total) * scale;
                          return (
                            <div
                              key={`${step.index}-${step.name}`}
                              className="grid items-center gap-2 border-b border-border/60 pb-1.5 last:border-b-0 sm:grid-cols-12"
                            >
                              <div className="truncate font-mono text-foreground sm:col-span-4">
                                <span className="text-muted-foreground">#{step.index} </span>
                                {step.name}
                              </div>
                              <div className="sm:col-span-4">
                                <svg
                                  viewBox="0 0 100 10"
                                  className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
                                  aria-label={`Step ${step.index} token composition`}
                                >
                                  <rect
                                    x={0}
                                    y={0}
                                    width={uncachedW}
                                    height={10}
                                    className="fill-risk"
                                  />
                                  <rect
                                    x={uncachedW}
                                    y={0}
                                    width={cachedW}
                                    height={10}
                                    className="fill-saving"
                                  />
                                  <rect
                                    x={uncachedW + cachedW}
                                    y={0}
                                    width={outW}
                                    height={10}
                                    className="fill-money"
                                  />
                                </svg>
                              </div>
                              <div className="flex flex-wrap items-center justify-end gap-1.5 font-mono text-muted-foreground sm:col-span-4">
                                <span>{total.toLocaleString()} tok</span>
                                <span className="text-foreground">
                                  {formatMoney(step.estimatedCostUsd, { maximumFractionDigits: 3 })}
                                </span>
                                {step.flags.length > 0 && (
                                  <span className="font-sans font-semibold text-risk">
                                    · {step.flags.join(", ")}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                )}

                {traceAnalysis.suggestedRun && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveTraceRun()}
                      className="primary-action button-action whitespace-nowrap !py-1.5 !px-3 text-xs"
                    >
                      Save trace run directly
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (traceAnalysis.suggestedRun) onPrefillRun(traceAnalysis.suggestedRun);
                      }}
                      className="secondary-action whitespace-nowrap !py-1.5 !px-3 text-xs"
                    >
                      Edit in run form
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

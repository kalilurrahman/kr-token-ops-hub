import { applyEnterpriseDiscount } from "@/lib/workspace-context";
import type { ModelCatalogueEntry } from "@/types/model-economics.types";
import type { TokenRun } from "@/types/token-tracker.types";

export type UsageImportFormat =
  | "openai-csv"
  | "anthropic-csv"
  | "litellm-json"
  | "otel-genai-json"
  | "generic-csv"
  | "generic-json";

export interface ParsedUsageImport {
  format: UsageImportFormat;
  formatLabel: string;
  runs: TokenRun[];
  warnings: string[];
  totalInputTokens: number;
  totalCachedTokens: number;
  totalOutputTokens: number;
  totalActualCostUsd: number;
  totalBaselineCostUsd: number;
}

export interface TraceDiagnostic {
  code:
    | "CACHE_MISS_STORM"
    | "REASONING_BLOAT"
    | "CONTEXT_CLIFF_BREACH"
    | "RETRY_OR_LOOP_STORM"
    | "HEALTHY_TRACE";
  severity: "critical" | "warning" | "ok";
  title: string;
  detail: string;
  estimatedWasteUsd: number;
}

export interface TraceSpanStep {
  index: number;
  name: string;
  model: string;
  inputTokens: number;
  uncachedInputTokens: number;
  cachedTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  cumulativeInputTokens: number;
  estimatedCostUsd: number;
  cliffCrossed: boolean;
  isErrorOrRetry: boolean;
  flags: string[];
}

export interface TraceWasteBreakdown {
  cacheMissUsd: number;
  reasoningBloatUsd: number;
  contextCliffUsd: number;
  retryLoopUsd: number;
}

export interface TraceAnalysisResult {
  valid: boolean;
  error: string | null;
  modelName: string;
  matchedModelId: string | null;
  turnCount: number;
  totalInputTokens: number;
  totalCachedTokens: number;
  totalCacheWriteTokens: number;
  totalOutputTokens: number;
  totalReasoningTokens: number;
  maxSingleTurnInputTokens: number;
  cacheHitRatePct: number;
  reasoningShareOfOutputPct: number;
  estimatedActualCostUsd: number;
  estimatedUncachedCostUsd: number;
  estimatedWastedUsd: number;
  wasteBreakdown: TraceWasteBreakdown;
  steps: TraceSpanStep[];
  diagnostics: TraceDiagnostic[];
  suggestedRun: TokenRun | null;
}

const toNumber = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) return Math.max(0, value);
  if (typeof value === "string") {
    const cleaned = value.replace(/[$,\s]/g, "");
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return 0;
};

const toIsoDate = (value: unknown): string => {
  if (typeof value === "string" && value.trim()) {
    const iso = value.trim().slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
    const ms = Date.parse(value);
    if (Number.isFinite(ms)) return new Date(ms).toISOString().slice(0, 10);
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value > 1e12 ? value : value * 1000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
};

/** Parses RFC-4180 CSV into header-keyed lowercase records. */
export function parseCsvRows(csvText: string): Record<string, string>[] {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const normalized = csvText.replace(/^\uFEFF/, "").trim();
  if (!normalized) return [];

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i += 1;
      row.push(cell.trim());
      if (row.some((v) => v !== "")) lines.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((v) => v !== "")) lines.push(row);

  if (lines.length < 2) return [];
  const headers = lines[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_.-]+/g, "_"));
  return lines.slice(1).map((values) => {
    const record: Record<string, string> = {};
    headers.forEach((header, idx) => {
      record[header] = values[idx] ?? "";
    });
    return record;
  });
}

/** Matches a raw provider model string to the closest verified entry in data/pricing.json. */
export function matchModelInCatalogue(
  rawModel: string,
  catalogue: readonly ModelCatalogueEntry[],
): ModelCatalogueEntry | null {
  const query = rawModel.trim().toLowerCase();
  if (!query) return null;

  const exact = catalogue.find(
    (m) =>
      m.id.toLowerCase() === query ||
      m.name.toLowerCase() === query ||
      m.id.split("/")[1]?.toLowerCase() === query,
  );
  if (exact) return exact;

  const compactQuery = query.replace(/[^a-z0-9]/g, "");
  const contains = catalogue.find((m) => {
    const slug = (m.id.split("/")[1] ?? m.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    const name = m.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    return (
      compactQuery.includes(slug) ||
      slug.includes(compactQuery) ||
      compactQuery.includes(name) ||
      name.includes(compactQuery)
    );
  });
  if (contains) return contains;

  // Family heuristics for legacy or dated snapshot IDs (e.g. claude-sonnet-4-5-20260929, gpt-6-astra-preview)
  if (query.includes("opus")) return catalogue.find((m) => m.id.includes("opus")) ?? null;
  if (query.includes("sonnet")) return catalogue.find((m) => m.id.includes("sonnet")) ?? null;
  if (query.includes("haiku")) return catalogue.find((m) => m.id.includes("haiku")) ?? null;
  if (query.includes("fable")) return catalogue.find((m) => m.id.includes("fable")) ?? null;
  if (query.includes("luna") || query.includes("mini") || query.includes("nano")) {
    return catalogue.find((m) => m.id === "openai/gpt-6-luna") ?? null;
  }
  if (query.includes("astra") || query.includes("gpt-6") || query.includes("gpt-5")) {
    return catalogue.find((m) => m.id === "openai/gpt-6-3-astra") ?? null;
  }
  if (query.includes("helium") || query.includes("flash")) {
    return catalogue.find((m) => m.id === "google/gemini-helium") ?? null;
  }
  if (query.includes("carbon") || query.includes("argon") || query.includes("gemini")) {
    return catalogue.find((m) => m.id === "google/gemini-4-carbon") ?? null;
  }
  return null;
}

function estimateRowCostUsd(
  model: ModelCatalogueEntry | null,
  inputTokens: number,
  cachedInputTokens: number,
  cacheWriteTokens: number,
  outputTokens: number,
  discountPct: number,
): { actualUsd: number; uncachedBaselineUsd: number } {
  const inputRate = model?.inputPrice ?? 2.0;
  const outputRate = model?.outputPrice ?? 10.0;
  const cachedRate = model?.cachedInputPrice ?? inputRate * 0.1;
  const writeRate = model?.cacheWriteShortPrice ?? inputRate;

  const billableCached = Math.min(inputTokens, cachedInputTokens);
  const billableWrite = Math.min(Math.max(0, inputTokens - billableCached), cacheWriteTokens);
  const uncachedInput = Math.max(0, inputTokens - billableCached - billableWrite);

  const rawActual =
    (uncachedInput / 1_000_000) * inputRate +
    (billableCached / 1_000_000) * cachedRate +
    (billableWrite / 1_000_000) * writeRate +
    (outputTokens / 1_000_000) * outputRate;

  const rawBaseline =
    (inputTokens / 1_000_000) * inputRate + (outputTokens / 1_000_000) * outputRate;

  return {
    actualUsd: applyEnterpriseDiscount(rawActual, discountPct),
    uncachedBaselineUsd: applyEnterpriseDiscount(rawBaseline, discountPct),
  };
}

function extractOtelAttributes(span: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...span };
  const attrs = span.attributes;
  if (Array.isArray(attrs)) {
    for (const item of attrs) {
      if (item && typeof item === "object" && "key" in item) {
        const key = String((item as { key: unknown }).key);
        const valObj = (item as { value?: Record<string, unknown> }).value;
        if (valObj && typeof valObj === "object") {
          out[key] =
            valObj.stringValue ?? valObj.intValue ?? valObj.doubleValue ?? valObj.boolValue;
        }
      }
    }
  } else if (attrs && typeof attrs === "object") {
    Object.assign(out, attrs);
  }
  return out;
}

function flattenJsonRecords(parsed: unknown): {
  records: Record<string, unknown>[];
  isOtel: boolean;
  isLiteLlm: boolean;
} {
  if (Array.isArray(parsed)) {
    const recs = parsed.filter((x): x is Record<string, unknown> =>
      Boolean(x && typeof x === "object"),
    );
    const isOtel = recs.some(
      (r) =>
        "gen_ai.request.model" in r ||
        "gen_ai.usage.input_tokens" in r ||
        Array.isArray(r.attributes),
    );
    const isLiteLlm = recs.some(
      (r) => "spend" in r || "custom_llm_provider" in r || "call_type" in r,
    );
    return { records: recs.map(extractOtelAttributes), isOtel, isLiteLlm };
  }

  if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.resourceSpans)) {
      const spans: Record<string, unknown>[] = [];
      for (const rs of obj.resourceSpans) {
        const scopeSpans = (rs as { scopeSpans?: unknown[] })?.scopeSpans ?? [];
        for (const ss of scopeSpans) {
          const list = (ss as { spans?: Record<string, unknown>[] })?.spans ?? [];
          for (const span of list) spans.push(extractOtelAttributes(span));
        }
      }
      return { records: spans, isOtel: true, isLiteLlm: false };
    }
    for (const key of ["data", "logs", "spans", "turns", "steps", "usage", "records"]) {
      if (Array.isArray(obj[key])) {
        return flattenJsonRecords(obj[key]);
      }
    }
    return {
      records: [extractOtelAttributes(obj)],
      isOtel: "gen_ai.request.model" in obj,
      isLiteLlm: "spend" in obj,
    };
  }
  return { records: [], isOtel: false, isLiteLlm: false };
}

function recordToTokenRun(
  rec: Record<string, unknown>,
  idx: number,
  catalogue: readonly ModelCatalogueEntry[],
  discountPct: number,
  formatLabel: string,
): TokenRun | null {
  const rawModel = String(
    rec.model ??
      rec["gen_ai.request.model"] ??
      rec.model_id ??
      rec.snapshot_id ??
      rec.model_name ??
      "",
  ).trim();

  const inputRaw = toNumber(
    rec.input_tokens ??
      rec.prompt_tokens ??
      rec.n_context_tokens_total ??
      rec["gen_ai.usage.input_tokens"] ??
      rec.input,
  );
  const cachedInput = toNumber(
    rec.cached_tokens ??
      rec.input_cached_tokens ??
      rec.cache_read_input_tokens ??
      rec["gen_ai.usage.cache_read.input_tokens"] ??
      rec.cached_input_tokens ??
      rec.cachedinput,
  );
  const cacheWrite = toNumber(
    rec.cache_creation_input_tokens ?? rec["gen_ai.usage.cache_creation.input_tokens"],
  );
  const outputRaw = toNumber(
    rec.output_tokens ??
      rec.completion_tokens ??
      rec.n_generated_tokens_total ??
      rec["gen_ai.usage.output_tokens"] ??
      rec.output,
  );
  const reasoningTokens = toNumber(
    rec.reasoning_tokens ?? rec["gen_ai.usage.reasoning_tokens"] ?? rec.thinking_tokens,
  );

  // Anthropic exports often report uncached input separately from cache_read + cache_creation.
  const totalInput =
    inputRaw < cachedInput ? inputRaw + cachedInput + cacheWrite : Math.max(inputRaw, cachedInput);
  const totalOutput = outputRaw + (outputRaw === 0 ? reasoningTokens : 0);

  if (totalInput === 0 && totalOutput === 0) return null;

  const matched = matchModelInCatalogue(rawModel, catalogue);
  const estimated = estimateRowCostUsd(
    matched,
    totalInput,
    cachedInput,
    cacheWrite,
    totalOutput,
    discountPct,
  );

  const explicitCost = toNumber(rec.cost_usd ?? rec.spend ?? rec.amount ?? rec.cost);
  const actualCostUsd =
    explicitCost > 0
      ? applyEnterpriseDiscount(explicitCost, discountPct)
      : Number(estimated.actualUsd.toFixed(6));
  const baselineCostUsd = Number(Math.max(actualCostUsd, estimated.uncachedBaselineUsd).toFixed(6));

  const metadata =
    rec.metadata && typeof rec.metadata === "object"
      ? (rec.metadata as Record<string, unknown>)
      : {};
  const workload = String(
    rec.workload ??
      rec["tokenops.feature.slug"] ??
      rec.feature ??
      rec.project ??
      rec.api_key_name ??
      metadata.user_api_key_alias ??
      rec.end_user ??
      "Imported usage",
  ).trim();

  const runDate = toIsoDate(
    rec.date ??
      rec.run_date ??
      rec.bucket_start ??
      rec.startTime ??
      rec.timestamp ??
      rec.created_at,
  );
  const name = String(
    rec.name ??
      rec.span_name ??
      rec.request_id ??
      `${workload} · ${matched?.name ?? (rawModel || "LLM run")} #${idx + 1}`,
  ).trim();

  const now = new Date().toISOString();
  const controlsList: string[] = [];
  if (cachedInput > 0) controlsList.push("Prompt caching");
  if (discountPct > 0) controlsList.push(`${discountPct}% EDP discount`);
  if (reasoningTokens > 0) controlsList.push(`Reasoning (${reasoningTokens.toLocaleString()} tok)`);

  return {
    id: `imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    workload,
    runDate,
    model: matched?.name ?? (rawModel || "Unknown model"),
    actual: {
      input: Math.round(totalInput),
      cachedInput: Math.round(cachedInput),
      output: Math.round(totalOutput),
    },
    baseline: {
      input: Math.round(totalInput),
      cachedInput: 0,
      output: Math.round(totalOutput),
    },
    actualCostUsd,
    baselineCostUsd,
    baselineMode: "per-run",
    controls: controlsList.join(", ") || `Imported (${formatLabel})`,
    findings:
      cachedInput > 0
        ? `Imported from ${formatLabel}; ${Math.round((cachedInput / Math.max(1, totalInput)) * 100)}% input served from cache.`
        : `Imported from ${formatLabel}; 0% cached input detected — check static prefix ordering.`,
    source: "trace-adviser",
    createdAt: now,
    updatedAt: now,
  };
}

export function detectAndParseUsageExport(
  rawText: string,
  catalogue: readonly ModelCatalogueEntry[],
  discountPct = 0,
): ParsedUsageImport {
  const trimmed = rawText.trim();
  const warnings: string[] = [];
  if (!trimmed) {
    return {
      format: "generic-csv",
      formatLabel: "Empty input",
      runs: [],
      warnings: ["Paste or drop a CSV or JSON usage export to inspect and import."],
      totalInputTokens: 0,
      totalCachedTokens: 0,
      totalOutputTokens: 0,
      totalActualCostUsd: 0,
      totalBaselineCostUsd: 0,
    };
  }

  let format: UsageImportFormat = "generic-csv";
  let formatLabel = "CSV Usage Export";
  let records: Record<string, unknown>[] = [];

  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const flattened = flattenJsonRecords(parsed);
      records = flattened.records;
      if (flattened.isOtel) {
        format = "otel-genai-json";
        formatLabel = "OpenTelemetry GenAI JSON";
      } else if (flattened.isLiteLlm) {
        format = "litellm-json";
        formatLabel = "LiteLLM Spend Logs JSON";
      } else {
        format = "generic-json";
        formatLabel = "JSON Usage Export";
      }
    } catch (err) {
      warnings.push(
        `Could not parse JSON: ${err instanceof Error ? err.message : "invalid syntax"}`,
      );
      return {
        format: "generic-json",
        formatLabel: "Invalid JSON",
        runs: [],
        warnings,
        totalInputTokens: 0,
        totalCachedTokens: 0,
        totalOutputTokens: 0,
        totalActualCostUsd: 0,
        totalBaselineCostUsd: 0,
      };
    }
  } else {
    records = parseCsvRows(trimmed);
    const first = records[0] ?? {};
    if ("cache_read_input_tokens" in first || "cache_creation_input_tokens" in first) {
      format = "anthropic-csv";
      formatLabel = "Anthropic Usage CSV";
    } else if (
      "n_context_tokens_total" in first ||
      "input_cached_tokens" in first ||
      "snapshot_id" in first
    ) {
      format = "openai-csv";
      formatLabel = "OpenAI Usage CSV";
    } else {
      format = "generic-csv";
      formatLabel = "Provider Usage CSV";
    }
  }

  const runs: TokenRun[] = [];
  records.forEach((rec, idx) => {
    const run = recordToTokenRun(rec, idx, catalogue, discountPct, formatLabel);
    if (run) runs.push(run);
  });

  if (records.length > 0 && runs.length === 0) {
    warnings.push(
      "Parsed rows but found no recognized token columns (expected input_tokens/prompt_tokens and output_tokens/completion_tokens).",
    );
  }

  const totalInputTokens = runs.reduce((sum, r) => sum + r.actual.input, 0);
  const totalCachedTokens = runs.reduce((sum, r) => sum + r.actual.cachedInput, 0);
  const totalOutputTokens = runs.reduce((sum, r) => sum + r.actual.output, 0);
  const totalActualCostUsd = runs.reduce((sum, r) => sum + r.actualCostUsd, 0);
  const totalBaselineCostUsd = runs.reduce((sum, r) => sum + r.baselineCostUsd, 0);

  return {
    format,
    formatLabel,
    runs,
    warnings,
    totalInputTokens,
    totalCachedTokens,
    totalOutputTokens,
    totalActualCostUsd,
    totalBaselineCostUsd,
  };
}

export function analyzeRawTraceJson(
  rawJson: string,
  catalogue: readonly ModelCatalogueEntry[],
  discountPct = 0,
): TraceAnalysisResult {
  const emptyError = (error: string): TraceAnalysisResult => ({
    valid: false,
    error,
    modelName: "Unknown",
    matchedModelId: null,
    turnCount: 0,
    totalInputTokens: 0,
    totalCachedTokens: 0,
    totalCacheWriteTokens: 0,
    totalOutputTokens: 0,
    totalReasoningTokens: 0,
    maxSingleTurnInputTokens: 0,
    cacheHitRatePct: 0,
    reasoningShareOfOutputPct: 0,
    estimatedActualCostUsd: 0,
    estimatedUncachedCostUsd: 0,
    estimatedWastedUsd: 0,
    wasteBreakdown: {
      cacheMissUsd: 0,
      reasoningBloatUsd: 0,
      contextCliffUsd: 0,
      retryLoopUsd: 0,
    },
    steps: [],
    diagnostics: [],
    suggestedRun: null,
  });

  if (!rawJson.trim()) return emptyError("Paste a multi-turn agent or OTel trace JSON payload.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return emptyError(err instanceof Error ? err.message : "Invalid JSON");
  }

  const { records } = flattenJsonRecords(parsed);
  if (records.length === 0) return emptyError("No trace turns or spans found in JSON.");

  let totalInput = 0;
  let totalCached = 0;
  let totalCacheWrite = 0;
  let totalOutput = 0;
  let totalReasoning = 0;
  let maxSingleTurnInput = 0;
  let retryOrErrorCount = 0;
  let firstModelRaw = "";
  let workload = "Agent trace";

  for (const rec of records) {
    const modelStr = String(rec.model ?? rec["gen_ai.request.model"] ?? rec.model_id ?? "").trim();
    if (!firstModelRaw && modelStr) firstModelRaw = modelStr;
  }
  const matched = matchModelInCatalogue(firstModelRaw, catalogue);
  const cliff = matched?.longContextThreshold ?? 100_000;
  const steps: TraceSpanStep[] = [];
  let cumulativeInput = 0;

  records.forEach((rec, index) => {
    const modelStr = String(rec.model ?? rec["gen_ai.request.model"] ?? rec.model_id ?? "").trim();
    const feat = String(rec["tokenops.feature.slug"] ?? rec.workload ?? rec.feature ?? "").trim();
    if (feat) workload = feat;

    const inputTok = toNumber(
      rec.input_tokens ?? rec.prompt_tokens ?? rec["gen_ai.usage.input_tokens"],
    );
    const cachedTok = toNumber(
      rec.cached_tokens ??
        rec.cache_read_input_tokens ??
        rec["gen_ai.usage.cache_read.input_tokens"],
    );
    const writeTok = toNumber(
      rec.cache_creation_input_tokens ?? rec["gen_ai.usage.cache_creation.input_tokens"],
    );
    const outputTok = toNumber(
      rec.output_tokens ?? rec.completion_tokens ?? rec["gen_ai.usage.output_tokens"],
    );
    const reasonTok = toNumber(
      rec.reasoning_tokens ?? rec["gen_ai.usage.reasoning_tokens"] ?? rec.thinking_tokens,
    );

    const turnInput = inputTok < cachedTok ? inputTok + cachedTok + writeTok : inputTok;
    const uncachedInput = Math.max(0, turnInput - cachedTok - writeTok);
    totalInput += turnInput;
    totalCached += cachedTok;
    totalCacheWrite += writeTok;
    totalOutput += outputTok;
    totalReasoning += reasonTok;
    cumulativeInput += turnInput;
    maxSingleTurnInput = Math.max(maxSingleTurnInput, turnInput);

    const isErrorOrRetry =
      rec.status === "error" ||
      rec.retry === true ||
      Boolean(rec.error) ||
      String(rec.finish_reason ?? "").toLowerCase() === "length";
    if (isErrorOrRetry) {
      retryOrErrorCount += 1;
    }

    const stepMatched = matchModelInCatalogue(modelStr, catalogue) ?? matched;
    const stepPricing = estimateRowCostUsd(
      stepMatched,
      turnInput,
      cachedTok,
      writeTok,
      outputTok,
      discountPct,
    );
    const cliffCrossed = turnInput > cliff;
    const flags: string[] = [];
    if (isErrorOrRetry) flags.push("retry/error");
    if (cliffCrossed) flags.push(`>${Math.round(cliff / 1000)}K cliff`);
    if (outputTok > 0 && reasonTok / outputTok >= 0.6) flags.push("reasoning bloat");
    if (index >= 1 && turnInput > 2000 && cachedTok / Math.max(1, turnInput) < 0.25) {
      flags.push("low cache");
    }

    steps.push({
      index: index + 1,
      name: String(rec.name ?? rec.span_name ?? `turn-${index + 1}`),
      model: stepMatched?.name ?? (modelStr || "Frontier Model"),
      inputTokens: Math.round(turnInput),
      uncachedInputTokens: Math.round(uncachedInput),
      cachedTokens: Math.round(cachedTok),
      cacheWriteTokens: Math.round(writeTok),
      outputTokens: Math.round(outputTok),
      reasoningTokens: Math.round(reasonTok),
      cumulativeInputTokens: Math.round(cumulativeInput),
      estimatedCostUsd: stepPricing.actualUsd,
      cliffCrossed,
      isErrorOrRetry,
      flags,
    });
  });

  const modelName = matched?.name ?? (firstModelRaw || "Frontier Model");
  const pricing = estimateRowCostUsd(
    matched,
    totalInput,
    totalCached,
    totalCacheWrite,
    totalOutput,
    discountPct,
  );

  const cacheHitRatePct = totalInput > 0 ? (totalCached / totalInput) * 100 : 0;
  const reasoningShareOfOutputPct =
    totalOutput > 0 ? Math.min(100, (totalReasoning / totalOutput) * 100) : 0;

  const diagnostics: TraceDiagnostic[] = [];
  let wastedUsd = 0;
  const wasteBreakdown: TraceWasteBreakdown = {
    cacheMissUsd: 0,
    reasoningBloatUsd: 0,
    contextCliffUsd: 0,
    retryLoopUsd: 0,
  };

  // 1. Multi-turn cache miss detection
  if (records.length >= 3 && cacheHitRatePct < 45 && totalInput >= 4_000) {
    const targetCacheRate = 0.75;
    const missedCacheTokens = Math.max(0, totalInput * targetCacheRate - totalCached);
    const inputRate = matched?.inputPrice ?? 2.0;
    const cachedRate = matched?.cachedInputPrice ?? inputRate * 0.1;
    const waste = applyEnterpriseDiscount(
      (missedCacheTokens / 1_000_000) * Math.max(0, inputRate - cachedRate),
      discountPct,
    );
    wastedUsd += waste;
    wasteBreakdown.cacheMissUsd = waste;
    diagnostics.push({
      code: "CACHE_MISS_STORM",
      severity: "critical",
      title: `Low multi-turn cache hit rate (${cacheHitRatePct.toFixed(1)}% across ${records.length} turns)`,
      detail:
        "Static system instructions or MCP tool schemas are likely shifting between turns (e.g. timestamps or unsorted JSON keys). Stabilizing the prefix can recover ~75% cache reads.",
      estimatedWasteUsd: waste,
    });
  }

  // 2. Reasoning token bloat
  if (totalReasoning > 0 && reasoningShareOfOutputPct >= 55) {
    const excessReasoning = totalReasoning * 0.5;
    const outputRate = matched?.outputPrice ?? 10.0;
    const waste = applyEnterpriseDiscount((excessReasoning / 1_000_000) * outputRate, discountPct);
    wastedUsd += waste;
    wasteBreakdown.reasoningBloatUsd = waste;
    diagnostics.push({
      code: "REASONING_BLOAT",
      severity: reasoningShareOfOutputPct >= 75 ? "critical" : "warning",
      title: `Reasoning tokens consume ${reasoningShareOfOutputPct.toFixed(0)}% of billed output (${totalReasoning.toLocaleString()} tok)`,
      detail:
        "Hidden thinking tokens are billed at full output rates. Lower thinking effort on tool-dispatch and formatting turns.",
      estimatedWasteUsd: waste,
    });
  }

  // 3. Long-context cliff crossing
  if (maxSingleTurnInput > cliff) {
    const cliffInputDelta = Math.max(
      0,
      (matched?.longContextInputPrice ?? (matched?.inputPrice ?? 2) * 2) -
        (matched?.inputPrice ?? 2),
    );
    const waste = applyEnterpriseDiscount(
      (maxSingleTurnInput / 1_000_000) * cliffInputDelta,
      discountPct,
    );
    wastedUsd += waste;
    wasteBreakdown.contextCliffUsd = waste;
    diagnostics.push({
      code: "CONTEXT_CLIFF_BREACH",
      severity: "critical",
      title: `Turn crossed ${Math.round(cliff / 1000)}K long-context cliff (peak ${maxSingleTurnInput.toLocaleString()} input tok)`,
      detail:
        "Crossing the long-context threshold reprices the entire request. Add history compaction or tool-output truncation at 75% of the threshold.",
      estimatedWasteUsd: waste,
    });
  }

  // 4. Retry / loop storm
  if (retryOrErrorCount >= 2 || records.length >= 12) {
    const share = Math.min(0.45, Math.max(retryOrErrorCount, 2) / Math.max(1, records.length));
    const waste = pricing.actualUsd * share;
    wastedUsd += waste;
    wasteBreakdown.retryLoopUsd = waste;
    diagnostics.push({
      code: "RETRY_OR_LOOP_STORM",
      severity: "warning",
      title: `Loop / retry amplification (${records.length} turns, ${retryOrErrorCount} error/retry turns)`,
      detail:
        "Repeated failed tool calls re-send full conversation history every step. Enforce max_turns and schema validation fallbacks.",
      estimatedWasteUsd: waste,
    });
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      code: "HEALTHY_TRACE",
      severity: "ok",
      title: "Trace economics look well-controlled",
      detail: `Observed ${cacheHitRatePct.toFixed(1)}% cache reuse across ${records.length} turns with no reasoning or long-context cliff breaches.`,
      estimatedWasteUsd: 0,
    });
  }

  const now = new Date().toISOString();
  const suggestedRun: TokenRun = {
    id: `trace-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: `${workload} (${records.length}-turn trace)`,
    workload,
    runDate: now.slice(0, 10),
    model: modelName,
    actual: {
      input: Math.round(totalInput),
      cachedInput: Math.round(totalCached),
      output: Math.round(totalOutput),
    },
    baseline: {
      input: Math.round(totalInput),
      cachedInput: 0,
      output: Math.round(totalOutput),
    },
    actualCostUsd: Number(pricing.actualUsd.toFixed(6)),
    baselineCostUsd: Number(Math.max(pricing.actualUsd, pricing.uncachedBaselineUsd).toFixed(6)),
    baselineMode: "per-run",
    controls: `Trace audit (${records.length} turns · ${cacheHitRatePct.toFixed(0)}% cache hit)`,
    findings: diagnostics.map((d) => d.title).join(" | "),
    source: "trace-adviser",
    createdAt: now,
    updatedAt: now,
  };

  return {
    valid: true,
    error: null,
    modelName,
    matchedModelId: matched?.id ?? null,
    turnCount: records.length,
    totalInputTokens: Math.round(totalInput),
    totalCachedTokens: Math.round(totalCached),
    totalCacheWriteTokens: Math.round(totalCacheWrite),
    totalOutputTokens: Math.round(totalOutput),
    totalReasoningTokens: Math.round(totalReasoning),
    maxSingleTurnInputTokens: Math.round(maxSingleTurnInput),
    cacheHitRatePct,
    reasoningShareOfOutputPct,
    estimatedActualCostUsd: pricing.actualUsd,
    estimatedUncachedCostUsd: pricing.uncachedBaselineUsd,
    estimatedWastedUsd: wastedUsd,
    wasteBreakdown,
    steps,
    diagnostics,
    suggestedRun,
  };
}

export const SAMPLE_USAGE_EXPORTS = {
  anthropicCsv: `date,model,workload,input_tokens,cache_read_input_tokens,cache_creation_input_tokens,output_tokens
2026-12-18,claude-sonnet-5-6,coding-agent,420000,1450000,180000,145000
2026-12-19,claude-haiku-5-5,support-triage,680000,1920000,90000,210000
2026-12-20,claude-sonnet-5-6,pr-reviewer,310000,1280000,120000,98000`,

  litellmJson: JSON.stringify(
    [
      {
        startTime: "2026-12-19T14:22:00Z",
        model: "gpt-6-3-astra",
        prompt_tokens: 940000,
        cache_read_input_tokens: 680000,
        completion_tokens: 112000,
        spend: 7.45,
        metadata: { user_api_key_alias: "copilot-synthesis" },
      },
      {
        startTime: "2026-12-20T09:10:00Z",
        model: "gpt-6-luna",
        prompt_tokens: 3400000,
        cache_read_input_tokens: 2100000,
        completion_tokens: 460000,
        spend: 0.38,
        metadata: { user_api_key_alias: "ticket-classifier" },
      },
      {
        startTime: "2026-12-21T16:40:00Z",
        model: "gemini-helium",
        prompt_tokens: 1850000,
        cache_read_input_tokens: 1320000,
        completion_tokens: 240000,
        spend: 2.69,
        metadata: { user_api_key_alias: "rag-rerank-synth" },
      },
    ],
    null,
    2,
  ),

  rawTraceJson: JSON.stringify(
    {
      trace_id: "tr_agent_8912a",
      workload: "mcp-coding-agent",
      spans: [
        {
          name: "turn-1-plan",
          attributes: {
            "gen_ai.request.model": "claude-sonnet-5-6",
            "gen_ai.usage.input_tokens": 38500,
            "gen_ai.usage.cache_read.input_tokens": 0,
            "gen_ai.usage.output_tokens": 4200,
            "gen_ai.usage.reasoning_tokens": 3300,
          },
        },
        {
          name: "turn-2-tool-call",
          attributes: {
            "gen_ai.request.model": "claude-sonnet-5-6",
            "gen_ai.usage.input_tokens": 52400,
            "gen_ai.usage.cache_read.input_tokens": 6200,
            "gen_ai.usage.output_tokens": 3800,
            "gen_ai.usage.reasoning_tokens": 2950,
          },
          status: "error",
        },
        {
          name: "turn-3-retry",
          attributes: {
            "gen_ai.request.model": "claude-sonnet-5-6",
            "gen_ai.usage.input_tokens": 74000,
            "gen_ai.usage.cache_read.input_tokens": 8000,
            "gen_ai.usage.output_tokens": 5100,
            "gen_ai.usage.reasoning_tokens": 4100,
          },
          retry: true,
        },
        {
          name: "turn-4-final-patch",
          attributes: {
            "gen_ai.request.model": "claude-sonnet-5-6",
            "gen_ai.usage.input_tokens": 112000,
            "gen_ai.usage.cache_read.input_tokens": 14000,
            "gen_ai.usage.output_tokens": 4600,
            "gen_ai.usage.reasoning_tokens": 3400,
          },
        },
      ],
    },
    null,
    2,
  ),
} as const;

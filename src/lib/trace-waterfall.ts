/**
 * Browser-safe OTel GenAI & Langfuse Trace Waterfall Cost Debugger.
 * Parses OpenTelemetry resourceSpans/spans, Langfuse observations, or simple JSON span arrays;
 * attributes token cost per span using catalogue/custom model rates; flags waste patterns;
 * and computes normalized timeline geometry for waterfall rendering.
 */

export type TraceSpanKind = "llm" | "tool" | "retrieval" | "agent" | "retry";

export type TraceWasteFlag =
  "cache-miss" | "context-cliff" | "reasoning-spike" | "tool-bloat" | "retry-loop";

export interface RawTraceSpan {
  id: string;
  parentId: string | null;
  name: string;
  kind: TraceSpanKind;
  model: string;
  startMs: number;
  durationMs: number;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  depth: number;
  promptSnippet?: string;
}

export interface PricedModelRate {
  name: string;
  inputPrice: number;
  cachedInputPrice: number | null;
  outputPrice: number;
  longContextThreshold?: number | null;
  longContextInputPrice?: number | null;
  longContextOutputPrice?: number | null;
}

export interface AnalyzedTraceSpan extends RawTraceSpan {
  costUsd: number;
  avoidableWasteUsd: number;
  costSharePct: number;
  startOffsetPct: number;
  widthPct: number;
  flags: TraceWasteFlag[];
  recommendation: string | null;
  cliffTriggered: boolean;
}

export interface TraceWaterfallSummary {
  traceId: string;
  title: string;
  formatDetected: "preset" | "otel" | "langfuse" | "generic";
  totalDurationMs: number;
  totalInputTokens: number;
  totalCachedTokens: number;
  totalOutputTokens: number;
  totalReasoningTokens: number;
  cacheHitRatePct: number;
  totalCostUsd: number;
  estimatedAvoidableWasteUsd: number;
  wasteSharePct: number;
  spans: AnalyzedTraceSpan[];
  topHotspot: AnalyzedTraceSpan | null;
}

export interface TracePreset {
  id: string;
  label: string;
  description: string;
  traceId: string;
  spans: RawTraceSpan[];
}

export const TRACE_PRESETS: readonly TracePreset[] = [
  {
    id: "mcp-coding-agent",
    label: "Runaway MCP Coding Agent (9 spans)",
    description:
      "Multi-turn coding agent with broken cache prefix, bloated GitHub MCP tool JSON, and 2 retry turns.",
    traceId: "tr-mcp-2026-1223",
    spans: [
      {
        id: "s1",
        parentId: null,
        name: "agent.pr_review_orchestrator",
        kind: "agent",
        model: "Claude Sonnet 5.6",
        startMs: 0,
        durationMs: 9_800,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        depth: 0,
      },
      {
        id: "s2",
        parentId: "s1",
        name: "llm.plan_diff_strategy",
        kind: "llm",
        model: "Claude Sonnet 5.6",
        startMs: 120,
        durationMs: 1_950,
        inputTokens: 28_400,
        cachedInputTokens: 1_200,
        outputTokens: 1_650,
        reasoningTokens: 980,
        depth: 1,
        promptSnippet:
          "[request_id=9f8a1b ts=2026-12-23T22:10:04Z] You are a senior security reviewer with 32 MCP tools attached...",
      },
      {
        id: "s3",
        parentId: "s1",
        name: "tool.github_get_pull_request_files",
        kind: "tool",
        model: "Tool Output",
        startMs: 2_100,
        durationMs: 620,
        inputTokens: 18_500,
        cachedInputTokens: 0,
        outputTokens: 420,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "s4",
        parentId: "s1",
        name: "llm.inspect_auth_middleware",
        kind: "llm",
        model: "Claude Sonnet 5.6",
        startMs: 2_760,
        durationMs: 2_250,
        inputTokens: 54_200,
        cachedInputTokens: 4_800,
        outputTokens: 2_840,
        reasoningTokens: 1_920,
        depth: 1,
      },
      {
        id: "s5",
        parentId: "s1",
        name: "tool.postgres_explain_schema",
        kind: "tool",
        model: "Tool Output",
        startMs: 5_040,
        durationMs: 410,
        inputTokens: 12_800,
        cachedInputTokens: 0,
        outputTokens: 220,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "s6",
        parentId: "s1",
        name: "llm.emit_json_findings (retry 1)",
        kind: "retry",
        model: "Claude Sonnet 5.6",
        startMs: 5_480,
        durationMs: 1_450,
        inputTokens: 69_000,
        cachedInputTokens: 4_800,
        outputTokens: 1_240,
        reasoningTokens: 410,
        depth: 2,
      },
      {
        id: "s7",
        parentId: "s1",
        name: "llm.emit_json_findings (retry 2)",
        kind: "retry",
        model: "Claude Sonnet 5.6",
        startMs: 6_980,
        durationMs: 1_320,
        inputTokens: 74_500,
        cachedInputTokens: 4_800,
        outputTokens: 980,
        reasoningTokens: 320,
        depth: 2,
      },
      {
        id: "s8",
        parentId: "s1",
        name: "llm.final_summary_long_context",
        kind: "llm",
        model: "Claude Opus 5.1",
        startMs: 8_340,
        durationMs: 1_460,
        inputTokens: 214_000,
        cachedInputTokens: 12_000,
        outputTokens: 1_850,
        reasoningTokens: 1_100,
        depth: 1,
      },
    ],
  },
  {
    id: "rag-reranker-pipeline",
    label: "Enterprise RAG + Reranker (6 spans)",
    description:
      "Healthy retrieval pipeline with one uncached synthesis step and heavy chunk payload.",
    traceId: "tr-rag-2026-8841",
    spans: [
      {
        id: "r1",
        parentId: null,
        name: "agent.policy_qa_pipeline",
        kind: "agent",
        model: "GPT-6.3 Astra",
        startMs: 0,
        durationMs: 3_400,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        depth: 0,
      },
      {
        id: "r2",
        parentId: "r1",
        name: "llm.query_rewrite",
        kind: "llm",
        model: "Gemini 3.8 Flash",
        startMs: 40,
        durationMs: 320,
        inputTokens: 1_200,
        cachedInputTokens: 900,
        outputTokens: 120,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "r3",
        parentId: "r1",
        name: "retrieval.vector_top25",
        kind: "retrieval",
        model: "Vector Search",
        startMs: 380,
        durationMs: 280,
        inputTokens: 14_600,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "r4",
        parentId: "r1",
        name: "retrieval.cross_encoder_rerank",
        kind: "retrieval",
        model: "Reranker",
        startMs: 680,
        durationMs: 210,
        inputTokens: 3_800,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "r5",
        parentId: "r1",
        name: "llm.grounded_synthesis",
        kind: "llm",
        model: "GPT-6.3 Astra",
        startMs: 910,
        durationMs: 2_180,
        inputTokens: 24_200,
        cachedInputTokens: 2_400,
        outputTokens: 840,
        reasoningTokens: 310,
        depth: 1,
      },
    ],
  },
  {
    id: "support-triage-swarm",
    label: "Support Triage Swarm (6 spans)",
    description: "Fast tiered router handling high-volume tickets with one frontier escalation.",
    traceId: "tr-triage-2026-4410",
    spans: [
      {
        id: "t1",
        parentId: null,
        name: "agent.ticket_triage",
        kind: "agent",
        model: "GPT-6 Luna",
        startMs: 0,
        durationMs: 4_100,
        inputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        reasoningTokens: 0,
        depth: 0,
      },
      {
        id: "t2",
        parentId: "t1",
        name: "llm.intent_classifier",
        kind: "llm",
        model: "Gemini 3.8 Flash",
        startMs: 30,
        durationMs: 260,
        inputTokens: 2_400,
        cachedInputTokens: 1_900,
        outputTokens: 90,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "t3",
        parentId: "t1",
        name: "tool.crm_fetch_account_history",
        kind: "tool",
        model: "Tool Output",
        startMs: 310,
        durationMs: 390,
        inputTokens: 4_200,
        cachedInputTokens: 0,
        outputTokens: 180,
        reasoningTokens: 0,
        depth: 1,
      },
      {
        id: "t4",
        parentId: "t1",
        name: "llm.draft_resolution_low_conf",
        kind: "llm",
        model: "GPT-6 Luna",
        startMs: 720,
        durationMs: 920,
        inputTokens: 7_200,
        cachedInputTokens: 1_500,
        outputTokens: 420,
        reasoningTokens: 180,
        depth: 1,
      },
      {
        id: "t5",
        parentId: "t1",
        name: "llm.escalate_billing_policy",
        kind: "llm",
        model: "Claude Sonnet 5.6",
        startMs: 1_680,
        durationMs: 2_280,
        inputTokens: 32_000,
        cachedInputTokens: 1_200,
        outputTokens: 1_120,
        reasoningTokens: 690,
        depth: 2,
      },
    ],
  },
];

function num(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function getAttr(
  attrs:
    | Record<string, unknown>
    | Array<{
        key?: string;
        value?: { intValue?: unknown; stringValue?: unknown; doubleValue?: unknown };
      }>,
  key: string,
): unknown {
  if (Array.isArray(attrs)) {
    const found = attrs.find((a) => a.key === key);
    return found?.value?.intValue ?? found?.value?.doubleValue ?? found?.value?.stringValue;
  }
  return attrs[key];
}

function inferKind(name: string, explicit?: unknown): TraceSpanKind {
  if (
    explicit === "llm" ||
    explicit === "tool" ||
    explicit === "retrieval" ||
    explicit === "agent" ||
    explicit === "retry"
  ) {
    return explicit;
  }
  const lower = name.toLowerCase();
  if (lower.includes("retry") || lower.includes("fallback")) return "retry";
  if (lower.includes("tool") || lower.includes("mcp") || lower.includes("function")) return "tool";
  if (lower.includes("retriev") || lower.includes("vector") || lower.includes("rerank"))
    return "retrieval";
  if (lower.includes("agent") || lower.includes("orchestr") || lower.includes("swarm"))
    return "agent";
  return "llm";
}

export function parseTraceJsonPayload(rawJson: string):
  | {
      ok: true;
      traceId: string;
      title: string;
      format: "otel" | "langfuse" | "generic";
      spans: RawTraceSpan[];
    }
  | {
      ok: false;
      error: string;
    } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      error: "Invalid JSON syntax. Paste an OTel, Langfuse, or span array JSON.",
    };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, error: "Expected a JSON object or array of trace spans." };
  }

  const root = parsed as Record<string, unknown>;

  // 1. OpenTelemetry resourceSpans format
  if (Array.isArray(root.resourceSpans)) {
    const otelSpans: RawTraceSpan[] = [];
    for (const rs of root.resourceSpans as Array<Record<string, unknown>>) {
      const scopeSpans = Array.isArray(rs.scopeSpans) ? rs.scopeSpans : [];
      for (const ss of scopeSpans as Array<Record<string, unknown>>) {
        const spans = Array.isArray(ss.spans) ? ss.spans : [];
        for (let i = 0; i < spans.length; i += 1) {
          const sp = spans[i] as Record<string, unknown>;
          const attrs = (sp.attributes ?? {}) as
            | Record<string, unknown>
            | Array<{
                key?: string;
                value?: { intValue?: unknown; stringValue?: unknown; doubleValue?: unknown };
              }>;
          const name = String(sp.name ?? `otel.span.${i + 1}`);
          const startNano = num(sp.startTimeUnixNano);
          const endNano = num(sp.endTimeUnixNano);
          const startMs = startNano > 1e12 ? startNano / 1e6 : num(sp.startMs ?? i * 400);
          const durationMs =
            endNano > startNano
              ? Math.max(10, (endNano - startNano) / 1e6)
              : num(sp.durationMs ?? 500);
          otelSpans.push({
            id: String(sp.spanId ?? `otel-${i + 1}`),
            parentId: sp.parentSpanId ? String(sp.parentSpanId) : null,
            name,
            kind: inferKind(name, getAttr(attrs, "tokenops.span.kind")),
            model: String(
              getAttr(attrs, "gen_ai.request.model") ??
                getAttr(attrs, "gen_ai.response.model") ??
                getAttr(attrs, "llm.model_name") ??
                "Unknown Model",
            ),
            startMs,
            durationMs,
            inputTokens: num(
              getAttr(attrs, "gen_ai.usage.input_tokens") ??
                getAttr(attrs, "gen_ai.usage.prompt_tokens"),
            ),
            cachedInputTokens: num(
              getAttr(attrs, "gen_ai.usage.cache_read_input_tokens") ??
                getAttr(attrs, "llm.usage.cached_tokens"),
            ),
            outputTokens: num(
              getAttr(attrs, "gen_ai.usage.output_tokens") ??
                getAttr(attrs, "gen_ai.usage.completion_tokens"),
            ),
            reasoningTokens: num(getAttr(attrs, "gen_ai.usage.reasoning_tokens")),
            depth: sp.parentSpanId ? 1 : 0,
          });
        }
      }
    }
    if (otelSpans.length === 0) {
      return { ok: false, error: "OTel resourceSpans contained zero spans." };
    }
    const minStart = Math.min(...otelSpans.map((s) => s.startMs));
    return {
      ok: true,
      traceId: String(root.traceId ?? "otel-import"),
      title: "Imported OTel GenAI Trace",
      format: "otel",
      spans: otelSpans.map((s) => ({ ...s, startMs: Math.max(0, s.startMs - minStart) })),
    };
  }

  // 2. Langfuse observations format
  if (Array.isArray(root.observations)) {
    const obsList = root.observations as Array<Record<string, unknown>>;
    if (obsList.length === 0) {
      return { ok: false, error: "Langfuse trace contains zero observations." };
    }
    const mapped: RawTraceSpan[] = obsList.map((obs, idx) => {
      const usage = (obs.usage ?? obs.usageDetails ?? {}) as Record<string, unknown>;
      const name = String(obs.name ?? `obs.${idx + 1}`);
      const startParsed = typeof obs.startTime === "string" ? Date.parse(obs.startTime) : NaN;
      const endParsed = typeof obs.endTime === "string" ? Date.parse(obs.endTime) : NaN;
      const startMs = Number.isFinite(startParsed) ? startParsed : num(obs.startMs ?? idx * 450);
      const durationMs =
        Number.isFinite(startParsed) && Number.isFinite(endParsed) && endParsed >= startParsed
          ? Math.max(10, endParsed - startParsed)
          : num(obs.latency ? num(obs.latency) * 1000 : (obs.durationMs ?? 550));
      return {
        id: String(obs.id ?? `lf-${idx + 1}`),
        parentId: obs.parentObservationId ? String(obs.parentObservationId) : null,
        name,
        kind: inferKind(name, obs.type === "GENERATION" ? "llm" : undefined),
        model: String(obs.model ?? "Unknown Model"),
        startMs,
        durationMs,
        inputTokens: num(usage.input ?? usage.promptTokens ?? usage.inputTokens),
        cachedInputTokens: num(usage.inputCached ?? usage.cachedTokens ?? 0),
        outputTokens: num(usage.output ?? usage.completionTokens ?? usage.outputTokens),
        reasoningTokens: num(usage.reasoning ?? usage.reasoningTokens ?? 0),
        depth: obs.parentObservationId ? 1 : 0,
      };
    });
    const minStart = Math.min(...mapped.map((s) => s.startMs));
    return {
      ok: true,
      traceId: String(root.id ?? "langfuse-import"),
      title: String(root.name ?? "Imported Langfuse Trace"),
      format: "langfuse",
      spans: mapped.map((s) => ({ ...s, startMs: Math.max(0, s.startMs - minStart) })),
    };
  }

  // 3. Generic array or { spans: [...] }
  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray(root.spans)
      ? (root.spans as unknown[])
      : null;
  if (!arr || arr.length === 0) {
    return {
      ok: false,
      error:
        "No spans found. Expected OTel resourceSpans, Langfuse observations, or a spans array.",
    };
  }

  const generic: RawTraceSpan[] = arr.map((item, idx) => {
    const sp = (item ?? {}) as Record<string, unknown>;
    const name = String(sp.name ?? `span.${idx + 1}`);
    return {
      id: String(sp.id ?? `sp-${idx + 1}`),
      parentId: sp.parentId ? String(sp.parentId) : null,
      name,
      kind: inferKind(name, sp.kind),
      model: String(sp.model ?? "Unknown Model"),
      startMs: num(sp.startMs ?? idx * 450),
      durationMs: Math.max(10, num(sp.durationMs ?? 500)),
      inputTokens: num(sp.inputTokens ?? sp.promptTokens ?? 0),
      cachedInputTokens: num(sp.cachedInputTokens ?? sp.cachedTokens ?? 0),
      outputTokens: num(sp.outputTokens ?? sp.completionTokens ?? 0),
      reasoningTokens: num(sp.reasoningTokens ?? 0),
      depth: num(sp.depth ?? (sp.parentId ? 1 : 0)),
      promptSnippet: typeof sp.promptSnippet === "string" ? sp.promptSnippet : undefined,
    };
  });

  const minStart = Math.min(...generic.map((s) => s.startMs));
  return {
    ok: true,
    traceId: String(root.traceId ?? "generic-trace"),
    title: String(root.title ?? "Imported JSON Trace"),
    format: "generic",
    spans: generic.map((s) => ({ ...s, startMs: Math.max(0, s.startMs - minStart) })),
  };
}

function matchModelRate(modelName: string, catalogue: readonly PricedModelRate[]): PricedModelRate {
  const lower = modelName.toLowerCase();
  const exact = catalogue.find((m) => m.name.toLowerCase() === lower);
  if (exact) return exact;
  const partial = catalogue.find(
    (m) => lower.includes(m.name.toLowerCase()) || m.name.toLowerCase().includes(lower),
  );
  if (partial) return partial;
  // Fallback conservative mid-tier rate for unknown models
  return {
    name: modelName,
    inputPrice: 2.5,
    cachedInputPrice: 0.25,
    outputPrice: 10.0,
    longContextThreshold: 200_000,
    longContextInputPrice: 5.0,
    longContextOutputPrice: 20.0,
  };
}

export function analyzeTraceWaterfall(args: {
  traceId: string;
  title: string;
  format: TraceWaterfallSummary["formatDetected"];
  spans: readonly RawTraceSpan[];
  modelRates: readonly PricedModelRate[];
  enterpriseDiscountPct?: number;
}): TraceWaterfallSummary {
  const discountFactor = 1 - Math.min(60, Math.max(0, args.enterpriseDiscountPct ?? 0)) / 100;
  const totalDurationMs = Math.max(
    1,
    ...args.spans.map((s) => s.startMs + Math.max(1, s.durationMs)),
  );

  const rawAnalyzed = args.spans.map((sp) => {
    const isNonBillable = sp.kind === "agent" || (sp.inputTokens === 0 && sp.outputTokens === 0);
    const rate = matchModelRate(sp.model, args.modelRates);

    const cliffThreshold = rate.longContextThreshold ?? 150_000;
    const cliffTriggered =
      sp.kind !== "tool" && sp.kind !== "retrieval" && sp.inputTokens >= cliffThreshold;
    const inRate =
      (cliffTriggered && rate.longContextInputPrice
        ? rate.longContextInputPrice
        : rate.inputPrice) * discountFactor;
    const outRate =
      (cliffTriggered && rate.longContextOutputPrice
        ? rate.longContextOutputPrice
        : rate.outputPrice) * discountFactor;
    const cachedRate = (rate.cachedInputPrice ?? rate.inputPrice * 0.15) * discountFactor;

    const clampedCached = Math.min(sp.inputTokens, Math.max(0, sp.cachedInputTokens));
    const uncachedInput = Math.max(0, sp.inputTokens - clampedCached);

    let costUsd = 0;
    if (!isNonBillable) {
      if (sp.kind === "tool" || sp.kind === "retrieval") {
        // Attribute negligible direct tool cost; downstream LLM token bloat is flagged separately
        costUsd = 0;
      } else {
        costUsd =
          (uncachedInput * inRate + clampedCached * cachedRate + sp.outputTokens * outRate) /
          1_000_000;
      }
    }

    const flags: TraceWasteFlag[] = [];
    let avoidableWasteUsd = 0;
    let recommendation: string | null = null;

    if (sp.kind === "retry") {
      flags.push("retry-loop");
      avoidableWasteUsd += costUsd * 0.85;
      recommendation = "Add deterministic JSON schema validation & max_retries=1 circuit breaker.";
    }
    if (cliffTriggered) {
      flags.push("context-cliff");
      const baseIn = rate.inputPrice * discountFactor;
      const baseOut = rate.outputPrice * discountFactor;
      const baseCost =
        (uncachedInput * baseIn + clampedCached * cachedRate + sp.outputTokens * baseOut) /
        1_000_000;
      avoidableWasteUsd += Math.max(0, costUsd - baseCost);
      recommendation = "Compact thread history below cliff threshold before dispatching call.";
    }
    if (
      sp.kind === "llm" &&
      sp.inputTokens >= 12_000 &&
      clampedCached / Math.max(1, sp.inputTokens) < 0.3
    ) {
      flags.push("cache-miss");
      const potentialCacheSavings =
        (uncachedInput * 0.65 * Math.max(0, inRate - cachedRate)) / 1_000_000;
      avoidableWasteUsd += potentialCacheSavings;
      if (!recommendation) {
        recommendation =
          "Freeze static system prefix & tool schemas to push cache hit rate above 65%.";
      }
    }
    if (sp.outputTokens >= 800 && sp.reasoningTokens / Math.max(1, sp.outputTokens) >= 0.5) {
      flags.push("reasoning-spike");
      avoidableWasteUsd += (sp.reasoningTokens * 0.45 * outRate) / 1_000_000;
      if (!recommendation) {
        recommendation =
          "Cap thinking effort to low/medium on deterministic review or extraction turns.";
      }
    }
    if ((sp.kind === "tool" || sp.kind === "retrieval") && sp.inputTokens >= 10_000) {
      flags.push("tool-bloat");
      // Downstream tool payload re-sent in subsequent turns adds avoidable context cost
      avoidableWasteUsd += (sp.inputTokens * 0.6 * (2.5 * discountFactor)) / 1_000_000;
      recommendation =
        "Truncate or summarize tool payload to top-K fields before appending to agent context.";
    }

    const startOffsetPct = Math.min(99, Math.max(0, (sp.startMs / totalDurationMs) * 100));
    const widthPct = Math.min(
      100 - startOffsetPct,
      Math.max(1.8, (Math.max(1, sp.durationMs) / totalDurationMs) * 100),
    );

    return {
      ...sp,
      costUsd,
      avoidableWasteUsd: Math.min(
        avoidableWasteUsd,
        costUsd > 0 ? costUsd * 0.92 : avoidableWasteUsd,
      ),
      startOffsetPct,
      widthPct,
      flags,
      recommendation,
      cliffTriggered,
    };
  });

  const totalCostUsd = rawAnalyzed.reduce((sum, s) => sum + s.costUsd, 0);
  const totalInputTokens = rawAnalyzed.reduce((sum, s) => sum + s.inputTokens, 0);
  const totalCachedTokens = rawAnalyzed.reduce((sum, s) => sum + s.cachedInputTokens, 0);
  const totalOutputTokens = rawAnalyzed.reduce((sum, s) => sum + s.outputTokens, 0);
  const totalReasoningTokens = rawAnalyzed.reduce((sum, s) => sum + s.reasoningTokens, 0);
  const estimatedAvoidableWasteUsd = rawAnalyzed.reduce((sum, s) => sum + s.avoidableWasteUsd, 0);

  const spans: AnalyzedTraceSpan[] = rawAnalyzed.map((s) => ({
    ...s,
    costSharePct: totalCostUsd > 0 ? (s.costUsd / totalCostUsd) * 100 : 0,
  }));

  const topHotspot =
    [...spans].sort(
      (a, b) => b.costUsd + b.avoidableWasteUsd - (a.costUsd + a.avoidableWasteUsd),
    )[0] ?? null;

  return {
    traceId: args.traceId,
    title: args.title,
    formatDetected: args.format,
    totalDurationMs,
    totalInputTokens,
    totalCachedTokens,
    totalOutputTokens,
    totalReasoningTokens,
    cacheHitRatePct: totalInputTokens > 0 ? (totalCachedTokens / totalInputTokens) * 100 : 0,
    totalCostUsd,
    estimatedAvoidableWasteUsd,
    wasteSharePct: totalCostUsd > 0 ? (estimatedAvoidableWasteUsd / totalCostUsd) * 100 : 0,
    spans,
    topHotspot,
  };
}

import assert from "node:assert/strict";
import test from "node:test";
import { TRACE_PRESETS, analyzeTraceWaterfall, parseTraceJsonPayload } from "./trace-waterfall";

const SAMPLE_RATES = [
  {
    name: "Claude Sonnet 5.6",
    inputPrice: 3,
    cachedInputPrice: 0.3,
    outputPrice: 15,
    longContextThreshold: 200_000,
    longContextInputPrice: 6,
    longContextOutputPrice: 22.5,
  },
  {
    name: "Claude Opus 5.1",
    inputPrice: 15,
    cachedInputPrice: 1.5,
    outputPrice: 75,
    longContextThreshold: 200_000,
    longContextInputPrice: 30,
    longContextOutputPrice: 112.5,
  },
];

test("parseTraceJsonPayload handles OTel resourceSpans and Langfuse observations", () => {
  const otelJson = JSON.stringify({
    traceId: "otel-1",
    resourceSpans: [
      {
        scopeSpans: [
          {
            spans: [
              {
                spanId: "a",
                name: "llm.generate",
                startTimeUnixNano: "1000000000000",
                endTimeUnixNano: "1001200000000",
                attributes: [
                  { key: "gen_ai.request.model", value: { stringValue: "Claude Sonnet 5.6" } },
                  { key: "gen_ai.usage.input_tokens", value: { intValue: 18000 } },
                  { key: "gen_ai.usage.cache_read_input_tokens", value: { intValue: 1000 } },
                  { key: "gen_ai.usage.output_tokens", value: { intValue: 900 } },
                ],
              },
            ],
          },
        ],
      },
    ],
  });

  const otelParsed = parseTraceJsonPayload(otelJson);
  assert.equal(otelParsed.ok, true);
  if (otelParsed.ok) {
    assert.equal(otelParsed.format, "otel");
    assert.equal(otelParsed.spans[0].inputTokens, 18_000);
    assert.equal(otelParsed.spans[0].cachedInputTokens, 1_000);
  }

  const lfJson = JSON.stringify({
    id: "lf-1",
    name: "RAG Run",
    observations: [
      {
        id: "obs-1",
        type: "GENERATION",
        name: "synth",
        model: "Claude Sonnet 5.6",
        startTime: "2026-12-23T10:00:00Z",
        endTime: "2026-12-23T10:00:02Z",
        usage: { input: 10000, output: 500, inputCached: 2000 },
      },
    ],
  });

  const lfParsed = parseTraceJsonPayload(lfJson);
  assert.equal(lfParsed.ok, true);
  if (lfParsed.ok) {
    assert.equal(lfParsed.format, "langfuse");
    assert.equal(lfParsed.spans[0].durationMs, 2000);
  }
});

test("analyzeTraceWaterfall flags cache-miss, context-cliff, tool-bloat, and retry loops", () => {
  const preset = TRACE_PRESETS[0];
  const summary = analyzeTraceWaterfall({
    traceId: preset.traceId,
    title: preset.label,
    format: "preset",
    spans: preset.spans,
    modelRates: SAMPLE_RATES,
  });

  assert.ok(summary.totalCostUsd > 0);
  assert.ok(summary.estimatedAvoidableWasteUsd > 0);
  assert.ok(summary.topHotspot !== null);

  const allFlags = new Set(summary.spans.flatMap((s) => s.flags));
  assert.equal(allFlags.has("cache-miss"), true);
  assert.equal(allFlags.has("retry-loop"), true);
  assert.equal(allFlags.has("context-cliff"), true);
  assert.equal(allFlags.has("tool-bloat"), true);
  assert.equal(allFlags.has("reasoning-spike"), true);
});

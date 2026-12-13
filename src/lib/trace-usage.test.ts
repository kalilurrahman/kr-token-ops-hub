import { test } from "node:test";
import { strict as assert } from "node:assert";
import { extractTraceUsage } from "./trace-usage";

test("uses an aggregate parent usage without double-counting child steps", () => {
  const trace = JSON.stringify({
    usage: { input_tokens: 1000, output_tokens: 100 },
    steps: [{ usage: { input_tokens: 600, output_tokens: 60 } }],
  });
  assert.deepEqual(extractTraceUsage(trace), { input: 1000, cachedInput: 0, output: 100 });
});

test("sums OpenAI-compatible JSONL events and cached prompt details", () => {
  const trace = [
    JSON.stringify({
      usage: {
        prompt_tokens: 800,
        completion_tokens: 80,
        prompt_tokens_details: { cached_tokens: 500 },
      },
    }),
    JSON.stringify({
      usage: {
        prompt_tokens: 400,
        completion_tokens: 40,
        prompt_tokens_details: { cached_tokens: 200 },
      },
    }),
  ].join("\n");
  assert.deepEqual(extractTraceUsage(trace), { input: 1200, cachedInput: 700, output: 120 });
});

test("extracts usage from nested Anthropic-style responses", () => {
  const trace = JSON.stringify({
    response: { usage: { input_tokens: 900, cache_read_input_tokens: 300, output_tokens: 90 } },
  });
  assert.deepEqual(extractTraceUsage(trace), { input: 900, cachedInput: 300, output: 90 });
});

test("returns null when a trace has no usage instead of inventing tokens", () => {
  assert.equal(extractTraceUsage("Agent called search and then stopped."), null);
});

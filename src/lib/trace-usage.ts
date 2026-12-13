import { EMPTY_USAGE } from "@/lib/token-tracker";
import type { TokenUsage } from "@/types/token-tracker.types";

type JsonRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function numberAt(record: JsonRecord, keys: readonly string[]): number | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) return value;
    if (typeof value === "string" && /^\d+(?:\.\d+)?$/.test(value)) return Number(value);
  }
  return null;
}

function directUsage(value: unknown): TokenUsage | null {
  if (!isRecord(value)) return null;
  const usage = isRecord(value.usage) ? value.usage : value;
  const input = numberAt(usage, ["input_tokens", "prompt_tokens", "inputTokens", "promptTokens"]);
  const output = numberAt(usage, [
    "output_tokens",
    "completion_tokens",
    "outputTokens",
    "completionTokens",
  ]);
  if (input === null && output === null) return null;
  const details = ["prompt_tokens_details", "input_token_details", "promptTokensDetails"]
    .map((key) => usage[key])
    .find(isRecord);
  const cachedInput =
    numberAt(usage, ["cached_input_tokens", "cachedInputTokens", "cache_read_input_tokens"]) ??
    (details ? numberAt(details, ["cached_tokens", "cachedTokens"]) : null) ??
    0;
  return { input: input ?? 0, cachedInput, output: output ?? 0 };
}

function addUsage(left: TokenUsage, right: TokenUsage): TokenUsage {
  return {
    input: left.input + right.input,
    cachedInput: left.cachedInput + right.cachedInput,
    output: left.output + right.output,
  };
}

function collectUsage(value: unknown): TokenUsage | null {
  const direct = directUsage(value);
  // A parent usage object is normally the aggregate of its child steps; do not count both.
  if (direct) return direct;
  if (Array.isArray(value)) {
    return value.reduce<TokenUsage | null>((total, item) => {
      const usage = collectUsage(item);
      return usage ? addUsage(total ?? EMPTY_USAGE, usage) : total;
    }, null);
  }
  if (!isRecord(value)) return null;
  return Object.values(value).reduce<TokenUsage | null>((total, item) => {
    const usage = collectUsage(item);
    return usage ? addUsage(total ?? EMPTY_USAGE, usage) : total;
  }, null);
}

function textUsage(trace: string): TokenUsage | null {
  const sum = (pattern: RegExp) => {
    let total = 0;
    let found = false;
    for (const match of trace.matchAll(pattern)) {
      total += Number(match[1]);
      found = true;
    }
    return found ? total : null;
  };
  const input = sum(
    /(?:input_tokens|prompt_tokens|inputTokens|promptTokens)["']?\s*[:=]\s*(\d+)/gi,
  );
  const output = sum(
    /(?:output_tokens|completion_tokens|outputTokens|completionTokens)["']?\s*[:=]\s*(\d+)/gi,
  );
  if (input === null && output === null) return null;
  const cachedInput =
    sum(
      /(?:cached_input_tokens|cachedInputTokens|cache_read_input_tokens|cached_tokens)["']?\s*[:=]\s*(\d+)/gi,
    ) ?? 0;
  return { input: input ?? 0, cachedInput, output: output ?? 0 };
}

/** Extract billed usage from common JSON, JSONL, OpenAI-compatible and text trace shapes. */
export function extractTraceUsage(trace: string): TokenUsage | null {
  const trimmed = trace.trim();
  if (!trimmed) return null;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    const usage = collectUsage(parsed);
    if (usage) return usage;
  } catch {
    const lines = trimmed.split(/\r?\n/).filter((line) => line.trim());
    const usage = lines.reduce<TokenUsage | null>((total, line) => {
      try {
        const parsedLine: unknown = JSON.parse(line);
        const lineUsage = collectUsage(parsedLine);
        return lineUsage ? addUsage(total ?? EMPTY_USAGE, lineUsage) : total;
      } catch {
        return total;
      }
    }, null);
    if (usage) return usage;
  }
  return textUsage(trimmed);
}

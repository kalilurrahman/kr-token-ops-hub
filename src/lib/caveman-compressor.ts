export type CompressionIntensity = "light" | "balanced" | "caveman";

export interface DiffSegment {
  text: string;
  removed: boolean;
}

export interface CavemanCompressionResult {
  original: string;
  compressed: string;
  originalTokens: number;
  compressedTokens: number;
  tokensSaved: number;
  savingsPct: number;
  appliedRules: string[];
  diffSegments: DiffSegment[];
}

export const CAVEMAN_PRESETS: Record<
  "systemPrompt" | "codeReview" | "supportTriage",
  { label: string; prompt: string; monthlyCalls: number }
> = {
  systemPrompt: {
    label: "Verbose System Prompt",
    monthlyCalls: 250_000,
    prompt:
      "You are a very helpful, polite, and knowledgeable senior software architecture assistant. Please kindly make sure that you carefully analyze the following customer requirements and in order to help our engineering team make better decisions, could you please provide a comprehensive and detailed summary. It is very important that you do not invent any API endpoints that are not explicitly mentioned in the provided specification. Thank you very much for your assistance, and please make sure to return the final output strictly as valid JSON with keys summary, risks, and next_steps.",
  },
  codeReview: {
    label: "PR Code Review Agent",
    monthlyCalls: 120_000,
    prompt:
      "I would really appreciate it if you could please review the pull request diff below as a staff security engineer. Basically, you should just check whether there are any SQL injection vulnerabilities, hardcoded secrets, or unvalidated user inputs. In addition to that, it is critical that you keep your explanation as concise as possible and include the exact line number and a one-sentence fix for every issue that you find. Please do not include any introductory greeting or closing remarks.",
  },
  supportTriage: {
    label: "Support Ticket Router",
    monthlyCalls: 1_000_000,
    prompt:
      "Please read the customer support message carefully and determine which internal queue it should be routed to in order to resolve the ticket quickly. Simply classify the message into exactly one of the following categories: billing, outage, security, or feature_request. It is necessary that you also output a confidence score between 0 and 1. Thank you for helping keep our response times fast!",
  },
};

export function estimateTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Blend word- and character-based heuristic for realistic English/code tokenization (~4 chars/tok)
  const charEstimate = Math.ceil(trimmed.length / 4);
  const wordEstimate = Math.ceil(trimmed.split(/\s+/).length * 1.3);
  return Math.round((charEstimate + wordEstimate) / 2);
}

const LIGHT_REPLACEMENTS: readonly [RegExp, string, string][] = [
  [
    /\b(please kindly|could you please|would you please|i would really appreciate it if you could|i would appreciate it if you could|i'd like you to)\b/gi,
    "",
    "Removed politeness wrappers",
  ],
  [
    /\b(thank you very much for your assistance|thank you for your help|thank you for helping|thanks in advance|thank you|thanks)\b[,.!]*/gi,
    "",
    "Removed sign-off pleasantries",
  ],
  [/\b(please|kindly|basically|simply|actually|really|very)\b/gi, "", "Stripped filler adverbs"],
  [/\bin order to\b/gi, "to", "Shortened 'in order to' → 'to'"],
  [/\bin addition to that\b[,.]?/gi, "Also", "Shortened transitions"],
  [
    /\bit is (very )?(important|critical|necessary|essential) that you\b/gi,
    "Must:",
    "Compressed modal imperatives",
  ],
  [/\bmake sure (that )?you\b/gi, "", "Dropped 'make sure you'"],
];

const BALANCED_REPLACEMENTS: readonly [RegExp, string, string][] = [
  [/\bdo not\b/gi, "don't", "Contracted negations"],
  [/\bwhether there are any\b/gi, "for", "Tightened clause phrasing"],
  [/\bfor every issue that you find\b/gi, "per issue", "Compressed relative clauses"],
  [/\bthat are not explicitly mentioned in\b/gi, "absent from", "Tightened negation phrases"],
  [/\bprovide a comprehensive and detailed summary\b/gi, "summarize", "Collapsed verbose verbs"],
  [
    /\bkeep your explanation as concise as possible\b/gi,
    "be concise",
    "Compressed style directives",
  ],
  [
    /\bdetermine which internal queue it should be routed to\b/gi,
    "route to queue",
    "Direct imperative",
  ],
  [
    /\bclassify the message into exactly one of the following categories\b/gi,
    "classify into 1 category",
    "Compact classification instruction",
  ],
  [/\breturn the final output strictly as\b/gi, "Output strict", "Compact output rule"],
];

const CAVEMAN_REPLACEMENTS: readonly [RegExp, string, string][] = [
  [
    /\byou are a (helpful|polite|knowledgeable|senior|expert)[^.]*\./gi,
    "Role: senior engineer.",
    "Telegram role header",
  ],
  [/\b(the|a|an)\s+(?=[a-z]{3,})/gi, "", "Dropped non-essential articles (telegram style)"],
  [/\bshould\b/gi, "must", "Tightened modals"],
  [/\bcarefully\b/gi, "", "Dropped redundant modifiers"],
  [/\bfollowing\b/gi, "", "Dropped 'following'"],
];

function buildRemovalDiff(original: string, compressed: string): DiffSegment[] {
  const compressedWords = new Set(
    compressed
      .toLowerCase()
      .replace(/[^a-z0-9_'-]+/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
  const tokens = original.split(/(\s+)/);
  return tokens.map((token) => {
    if (/^\s+$/.test(token)) return { text: token, removed: false };
    const normalized = token.toLowerCase().replace(/[^a-z0-9_'-]+/g, "");
    if (!normalized) return { text: token, removed: false };
    return {
      text: token,
      removed: !compressedWords.has(normalized),
    };
  });
}

export function compressCavemanPrompt(
  input: string,
  intensity: CompressionIntensity = "balanced",
): CavemanCompressionResult {
  const original = input;
  if (!original.trim()) {
    return {
      original,
      compressed: "",
      originalTokens: 0,
      compressedTokens: 0,
      tokensSaved: 0,
      savingsPct: 0,
      appliedRules: [],
      diffSegments: [],
    };
  }

  let current = original;
  const applied = new Set<string>();

  const pipeline: readonly [RegExp, string, string][] =
    intensity === "light"
      ? LIGHT_REPLACEMENTS
      : intensity === "balanced"
        ? [...LIGHT_REPLACEMENTS, ...BALANCED_REPLACEMENTS]
        : [...LIGHT_REPLACEMENTS, ...BALANCED_REPLACEMENTS, ...CAVEMAN_REPLACEMENTS];

  for (const [pattern, replacement, label] of pipeline) {
    const next = current.replace(pattern, replacement);
    if (next !== current) {
      applied.add(label);
      current = next;
    }
  }

  // Clean up double spaces and orphaned punctuation after removals
  current = current
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([.!?]\s*),+/g, "$1")
    .replace(/,\s*,+/g, ",")
    .replace(/^\s*[,.;:]\s*/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const originalTokens = estimateTokens(original);
  const compressedTokens = Math.min(originalTokens, estimateTokens(current));
  const tokensSaved = Math.max(0, originalTokens - compressedTokens);
  const savingsPct = originalTokens > 0 ? (tokensSaved / originalTokens) * 100 : 0;

  return {
    original,
    compressed: current,
    originalTokens,
    compressedTokens,
    tokensSaved,
    savingsPct,
    appliedRules: Array.from(applied),
    diffSegments: buildRemovalDiff(original, current),
  };
}

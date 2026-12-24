/**
 * Browser-safe visual prompt tokenizer and context-window cliff analyzer.
 * Splits text into BPE-like visual token spans for inspection, compares token counts
 * across major 2026 model families, and checks multi-bucket context budgets against
 * known long-context repricing cliffs (e.g., 100K Haiku, 200K Sonnet/Gemini, 272K GPT-6.3).
 */

export type TokenizerFamily = "gpt-6" | "claude-5" | "gemini-4" | "llama-4";

export type VisualTokenKind = "word" | "subword" | "number" | "punctuation" | "json" | "whitespace";

export interface VisualTokenSpan {
  index: number;
  text: string;
  kind: VisualTokenKind;
  bytes: number;
  colorSlot: 0 | 1 | 2 | 3;
}

export interface TokenizerFamilyEstimate {
  family: TokenizerFamily;
  label: string;
  encodingName: string;
  tokenCount: number;
  charsPerToken: number;
  deltaVsGptPct: number;
}

export interface ContextCliffModelSpec {
  id: string;
  label: string;
  provider: string;
  contextWindow: number;
  cliffThresholdTokens: number | null;
  baseInputPerMtok: number;
  baseOutputPerMtok: number;
  cliffInputPerMtok: number | null;
  cliffOutputPerMtok: number | null;
  cliffNote: string;
}

export interface ContextBudgetSections {
  systemPromptTokens: number;
  toolSchemaTokens: number;
  ragAndFewShotTokens: number;
  userPromptTokens: number;
  expectedOutputTokens: number;
}

export interface ContextBudgetAnalysis {
  totalInputTokens: number;
  totalContextTokens: number;
  contextWindow: number;
  utilizationPct: number;
  exceedsWindow: boolean;
  cliffThreshold: number | null;
  cliffTriggered: boolean;
  tokensToCliff: number | null;
  baseTurnCostUsd: number;
  effectiveTurnCostUsd: number;
  cliffPenaltyPerTurnUsd: number;
  effectiveInputRate: number;
  effectiveOutputRate: number;
  buckets: {
    key: "system" | "tools" | "rag" | "user" | "output";
    label: string;
    tokens: number;
    shareOfTotalPct: number;
    shareOfWindowPct: number;
  }[];
}

export const TOKENIZER_FAMILIES: readonly {
  id: TokenizerFamily;
  label: string;
  encodingName: string;
  proseFactor: number;
  jsonFactor: number;
  codeFactor: number;
}[] = [
  {
    id: "gpt-6",
    label: "OpenAI GPT-6",
    encodingName: "o200k-class (200K vocab)",
    proseFactor: 1.0,
    jsonFactor: 1.0,
    codeFactor: 1.0,
  },
  {
    id: "claude-5",
    label: "Anthropic Claude 5",
    encodingName: "Claude BPE (~65K vocab)",
    proseFactor: 1.08,
    jsonFactor: 1.14,
    codeFactor: 1.11,
  },
  {
    id: "gemini-4",
    label: "Google Gemini 4",
    encodingName: "SentencePiece (256K vocab)",
    proseFactor: 0.97,
    jsonFactor: 0.95,
    codeFactor: 0.96,
  },
  {
    id: "llama-4",
    label: "Meta Llama 4",
    encodingName: "Tiktoken-128K",
    proseFactor: 1.03,
    jsonFactor: 1.06,
    codeFactor: 1.04,
  },
];

const RAW_PIECE_RE =
  /(\r?\n|[ \t]+|[{}[\]":,]|0x[0-9a-fA-F]+|\d+(?:\.\d+)?|[A-Za-z]+(?:'[a-z]+)?|[^\sA-Za-z0-9{}[\]":,]+)/g;

/**
 * Splits a prompt into deterministic visual BPE-like chunks for color-coded UI inspection.
 * Long words (>9 chars) and snake/camel identifiers split into realistic subword pieces.
 */
export function tokenizeForVisualization(
  text: string,
  maxDisplayTokens = 450,
): {
  spans: VisualTokenSpan[];
  totalVisualTokens: number;
  truncated: boolean;
  byteCount: number;
  jsonSharePct: number;
} {
  if (!text) {
    return { spans: [], totalVisualTokens: 0, truncated: false, byteCount: 0, jsonSharePct: 0 };
  }

  const rawMatches = text.match(RAW_PIECE_RE) ?? [];
  const allTokens: { text: string; kind: VisualTokenKind }[] = [];
  let jsonChars = 0;

  for (const piece of rawMatches) {
    if (/^\r?\n$/.test(piece)) {
      allTokens.push({ text: piece, kind: "whitespace" });
      continue;
    }
    if (/^[ \t]+$/.test(piece)) {
      // Single leading space attaches to the next token in BPE, so only keep multi-space runs as separate tokens
      if (piece.length > 1) {
        allTokens.push({ text: piece, kind: "whitespace" });
      }
      continue;
    }
    if (/^[{}[\]":,]$/.test(piece)) {
      jsonChars += piece.length;
      allTokens.push({ text: piece, kind: "json" });
      continue;
    }
    if (/^\d/.test(piece)) {
      // BPE splits numbers in ~3-digit chunks
      for (let i = 0; i < piece.length; i += 3) {
        allTokens.push({ text: piece.slice(i, i + 3), kind: "number" });
      }
      continue;
    }
    if (/^[A-Za-z]+(?:'[a-z]+)?$/.test(piece)) {
      if (piece.length <= 9) {
        allTokens.push({ text: piece, kind: "word" });
      } else {
        // Split longer words into realistic stem + suffix subword chunks
        let cursor = 0;
        while (cursor < piece.length) {
          const chunkLen =
            cursor === 0 ? Math.min(6, piece.length) : Math.min(5, piece.length - cursor);
          allTokens.push({
            text: piece.slice(cursor, cursor + chunkLen),
            kind: cursor === 0 ? "word" : "subword",
          });
          cursor += chunkLen;
        }
      }
      continue;
    }
    allTokens.push({ text: piece, kind: "punctuation" });
  }

  const byteCount = new TextEncoder().encode(text).length;
  const jsonSharePct = text.length > 0 ? Math.min(100, (jsonChars / text.length) * 100) : 0;
  const truncated = allTokens.length > maxDisplayTokens;
  const slice = truncated ? allTokens.slice(0, maxDisplayTokens) : allTokens;

  const spans: VisualTokenSpan[] = slice.map((tok, index) => ({
    index,
    text: tok.text,
    kind: tok.kind,
    bytes: new TextEncoder().encode(tok.text).length,
    colorSlot: (index % 4) as 0 | 1 | 2 | 3,
  }));

  return {
    spans,
    totalVisualTokens: allTokens.length,
    truncated,
    byteCount,
    jsonSharePct,
  };
}

/**
 * Compare estimated token counts for the same prompt across GPT-6, Claude 5, Gemini 4, and Llama 4.
 */
export function compareTokenizerFamilies(text: string): TokenizerFamilyEstimate[] {
  const visual = tokenizeForVisualization(text, 0);
  const baseTokens = visual.totalVisualTokens;
  const jsonWeight = Math.min(1, visual.jsonSharePct / 25);
  const codeWeight = /[;()=>{}]|const |function |import /.test(text) ? 0.35 : 0;
  const proseWeight = Math.max(0, 1 - jsonWeight * 0.6 - codeWeight * 0.5);

  const gptTokens = Math.max(0, Math.round(baseTokens));

  return TOKENIZER_FAMILIES.map((fam) => {
    const weightedMultiplier =
      (fam.proseFactor * proseWeight +
        fam.jsonFactor * jsonWeight * 0.6 +
        fam.codeFactor * codeWeight * 0.5) /
      Math.max(0.01, proseWeight + jsonWeight * 0.6 + codeWeight * 0.5);
    const tokenCount =
      baseTokens === 0 ? 0 : Math.max(1, Math.round(baseTokens * weightedMultiplier));
    const charsPerToken = tokenCount > 0 ? text.length / tokenCount : 0;
    const deltaVsGptPct = gptTokens > 0 ? ((tokenCount - gptTokens) / gptTokens) * 100 : 0;
    return {
      family: fam.id,
      label: fam.label,
      encodingName: fam.encodingName,
      tokenCount,
      charsPerToken,
      deltaVsGptPct,
    };
  });
}

export function analyzeContextBudget(
  sections: ContextBudgetSections,
  model: ContextCliffModelSpec,
  enterpriseDiscountPct = 0,
): ContextBudgetAnalysis {
  const sys = Math.max(0, Math.round(sections.systemPromptTokens));
  const tools = Math.max(0, Math.round(sections.toolSchemaTokens));
  const rag = Math.max(0, Math.round(sections.ragAndFewShotTokens));
  const user = Math.max(0, Math.round(sections.userPromptTokens));
  const out = Math.max(0, Math.round(sections.expectedOutputTokens));

  const totalInputTokens = sys + tools + rag + user;
  const totalContextTokens = totalInputTokens + out;
  const contextWindow = Math.max(1, model.contextWindow);
  const utilizationPct = (totalContextTokens / contextWindow) * 100;
  const exceedsWindow = totalContextTokens > contextWindow;

  const cliffThreshold = model.cliffThresholdTokens;
  const cliffTriggered =
    cliffThreshold !== null &&
    model.cliffInputPerMtok !== null &&
    totalInputTokens > cliffThreshold;
  const tokensToCliff = cliffThreshold !== null ? cliffThreshold - totalInputTokens : null;

  const discountFactor = 1 - Math.min(60, Math.max(0, enterpriseDiscountPct)) / 100;
  const baseInputRate = model.baseInputPerMtok * discountFactor;
  const baseOutputRate = model.baseOutputPerMtok * discountFactor;
  const effectiveInputRate =
    cliffTriggered && model.cliffInputPerMtok !== null
      ? model.cliffInputPerMtok * discountFactor
      : baseInputRate;
  const effectiveOutputRate =
    cliffTriggered && model.cliffOutputPerMtok !== null
      ? model.cliffOutputPerMtok * discountFactor
      : baseOutputRate;

  const baseTurnCostUsd = (totalInputTokens * baseInputRate + out * baseOutputRate) / 1_000_000;
  const effectiveTurnCostUsd =
    (totalInputTokens * effectiveInputRate + out * effectiveOutputRate) / 1_000_000;
  const cliffPenaltyPerTurnUsd = Math.max(0, effectiveTurnCostUsd - baseTurnCostUsd);

  const denomTotal = Math.max(1, totalContextTokens);
  const rawBuckets: {
    key: "system" | "tools" | "rag" | "user" | "output";
    label: string;
    tokens: number;
  }[] = [
    { key: "system", label: "System prompt", tokens: sys },
    { key: "tools", label: "MCP / Tool schemas", tokens: tools },
    { key: "rag", label: "RAG & few-shot", tokens: rag },
    { key: "user", label: "User turn", tokens: user },
    { key: "output", label: "Output & reasoning", tokens: out },
  ];

  const buckets = rawBuckets.map((b) => ({
    ...b,
    shareOfTotalPct: (b.tokens / denomTotal) * 100,
    shareOfWindowPct: Math.min(100, (b.tokens / contextWindow) * 100),
  }));

  return {
    totalInputTokens,
    totalContextTokens,
    contextWindow,
    utilizationPct,
    exceedsWindow,
    cliffThreshold,
    cliffTriggered,
    tokensToCliff,
    baseTurnCostUsd,
    effectiveTurnCostUsd,
    cliffPenaltyPerTurnUsd,
    effectiveInputRate,
    effectiveOutputRate,
    buckets,
  };
}

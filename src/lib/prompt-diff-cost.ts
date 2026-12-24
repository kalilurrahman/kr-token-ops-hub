/**
 * Browser-safe Before vs. After Prompt Diff Token & Monthly Cost Estimator.
 * Estimates token deltas, static prefix-cache stability, cache-breaker patterns,
 * and monthly USD savings across hosted pricing tiers.
 */

export interface PromptDiffPreset {
  id: string;
  label: string;
  beforePrompt: string;
  afterPrompt: string;
  beforeOutputTokens: number;
  afterOutputTokens: number;
}

export interface PromptDiffInput {
  beforePrompt: string;
  afterPrompt: string;
  beforeOutputTokens: number;
  afterOutputTokens: number;
  requestsPerMonth: number;
  cacheHitPct: number;
  inputPricePerMtok: number;
  cachedInputPricePerMtok: number;
  outputPricePerMtok: number;
  enterpriseDiscountPct: number;
}

export interface PromptDiffResult {
  beforeInputTokens: number;
  afterInputTokens: number;
  inputTokenDelta: number;
  inputTokenDeltaPct: number;
  outputTokenDelta: number;
  commonPrefixTokens: number;
  prefixStablePct: number;
  beforeHasDynamicPrefixBreaker: boolean;
  afterHasDynamicPrefixBreaker: boolean;
  beforeMonthlyUsd: number;
  afterMonthlyUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPct: number;
}

export const PROMPT_DIFF_PRESETS: readonly PromptDiffPreset[] = [
  {
    id: "timestamp-prefix-fix",
    label: "Fix Dynamic Timestamp Prefix",
    beforePrompt: `Current timestamp: 2026-12-24T11:42:19Z | request_id: req_98a71b22
You are a senior enterprise customer support resolution agent. Always read the entire policy handbook carefully before answering.
Policy rules:
1. Never issue refunds above $250 without supervisor approval.
2. Always format your response with a polite greeting, a full restatement of the user's question, a detailed step-by-step rationale, and a warm closing paragraph.
3. Verify subscription tier, billing cycle, region, and SLA window before proposing credits.
4. Include full JSON metadata block at the end of every single response even for simple FAQ questions.`,
    afterPrompt: `Role: Enterprise support agent.
Rules:
- Refunds >$250 require supervisor approval.
- Verify tier, billing cycle, and SLA before credits.
- Reply concisely (max 4 bullets). Omit metadata JSON unless escalated.
[Dynamic user context appended at tail]`,
    beforeOutputTokens: 520,
    afterOutputTokens: 210,
  },
  {
    id: "json-schema-compact",
    label: "Compact Tool & JSON Schema",
    beforePrompt: `You must output a strictly formatted JSON object with deeply nested explanatory descriptions for every field:
{
  "customer_ticket_classification_category_name": "string describing the exact category selected from our taxonomy",
  "confidence_explanation_detailed_reasoning_paragraph": "write at least 3 full sentences explaining why you picked this category",
  "recommended_next_action_for_support_representative": "full action paragraph",
  "internal_audit_trace_metadata_object": {
    "model_self_reflection_notes": "detailed reflection",
    "policy_clauses_referenced_full_text": ["full quoted clause text"]
  }
}`,
    afterPrompt: `Output compact JSON only:
{"cat":"billing|bug|access","conf":0.0-1.0,"action":"<15 words","clause_ids":["P1"]}`,
    beforeOutputTokens: 380,
    afterOutputTokens: 75,
  },
  {
    id: "few-shot-trim",
    label: "Trim Redundant Few-Shot Examples",
    beforePrompt: `Classify support tickets into P0, P1, or P2.
Example 1: "Production checkout API returns 500 for all EU users." -> Priority: P0. Reasoning: Revenue-blocking outage affecting all users in a major region.
Example 2: "Database failover stalled on primary shard." -> Priority: P0. Reasoning: Core infrastructure unavailable.
Example 3: "CSV export button misaligned on Safari." -> Priority: P2. Reasoning: Minor visual issue with workaround.
Example 4: "SSO login fails intermittently for Okta tenants." -> Priority: P1. Reasoning: High-severity auth degradation for enterprise accounts.
Example 5: "Invoice PDF shows wrong timezone label." -> Priority: P2. Reasoning: Cosmetic formatting defect.
Now classify the following ticket with a full reasoning paragraph and summary.`,
    afterPrompt: `Classify ticket priority:
P0 = outage/revenue block | P1 = auth/major degradation | P2 = minor/UI.
Return JSON: {"priority":"P0|P1|P2","reason":"<=12 words"}`,
    beforeOutputTokens: 160,
    afterOutputTokens: 35,
  },
];

const DYNAMIC_BREAKER_REGEX =
  /\b(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}|request_id|trace_id|uuid|timestamp|session_id)\b/i;

export function estimatePromptTokens(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  // Blend character length and structural JSON/punctuation density for stable BPE approximation
  const symbolCount = (trimmed.match(/[{}[\]":,;]/g) ?? []).length;
  return Math.max(1, Math.ceil((trimmed.length + symbolCount * 0.7) / 4));
}

export function evaluatePromptDiffCost(input: PromptDiffInput): PromptDiffResult {
  const beforeInputTokens = estimatePromptTokens(input.beforePrompt);
  const afterInputTokens = estimatePromptTokens(input.afterPrompt);
  const beforeOut = Math.max(0, input.beforeOutputTokens);
  const afterOut = Math.max(0, input.afterOutputTokens);
  const reqs = Math.max(1, input.requestsPerMonth);
  const discount = 1 - Math.min(80, Math.max(0, input.enterpriseDiscountPct)) / 100;
  const targetCacheRatio = Math.min(0.95, Math.max(0, input.cacheHitPct / 100));

  const beforeHead = input.beforePrompt.slice(0, 400);
  const afterHead = input.afterPrompt.slice(0, 400);
  const beforeHasDynamicPrefixBreaker = DYNAMIC_BREAKER_REGEX.test(beforeHead);
  const afterHasDynamicPrefixBreaker = DYNAMIC_BREAKER_REGEX.test(afterHead);

  // Measure shared leading prefix characters
  const minLen = Math.min(input.beforePrompt.length, input.afterPrompt.length);
  let commonChars = 0;
  while (
    commonChars < minLen &&
    input.beforePrompt[commonChars] === input.afterPrompt[commonChars]
  ) {
    commonChars += 1;
  }
  const commonPrefixTokens = Math.floor(commonChars / 4);
  const prefixStablePct =
    beforeInputTokens > 0 ? Math.min(100, (commonPrefixTokens / beforeInputTokens) * 100) : 0;

  // Dynamic prefix breakers collapse effective cache hit rate on the broken prompt
  const effectiveBeforeCache = beforeHasDynamicPrefixBreaker
    ? Math.min(0.05, targetCacheRatio)
    : targetCacheRatio;
  const effectiveAfterCache = afterHasDynamicPrefixBreaker
    ? Math.min(0.05, targetCacheRatio)
    : targetCacheRatio;

  const inRate = input.inputPricePerMtok * discount;
  const cachedRate = input.cachedInputPricePerMtok * discount;
  const outRate = input.outputPricePerMtok * discount;

  const calcMonthly = (inTok: number, outTok: number, cacheRatio: number) => {
    const uncached = inTok * (1 - cacheRatio);
    const cached = inTok * cacheRatio;
    const perReq =
      (uncached / 1_000_000) * inRate +
      (cached / 1_000_000) * cachedRate +
      (outTok / 1_000_000) * outRate;
    return perReq * reqs;
  };

  const beforeMonthlyUsd = calcMonthly(beforeInputTokens, beforeOut, effectiveBeforeCache);
  const afterMonthlyUsd = calcMonthly(afterInputTokens, afterOut, effectiveAfterCache);
  const monthlySavingsUsd = beforeMonthlyUsd - afterMonthlyUsd;
  const savingsPct = beforeMonthlyUsd > 0 ? (monthlySavingsUsd / beforeMonthlyUsd) * 100 : 0;

  const inputTokenDelta = afterInputTokens - beforeInputTokens;
  const inputTokenDeltaPct =
    beforeInputTokens > 0 ? (inputTokenDelta / beforeInputTokens) * 100 : 0;

  return {
    beforeInputTokens,
    afterInputTokens,
    inputTokenDelta,
    inputTokenDeltaPct,
    outputTokenDelta: afterOut - beforeOut,
    commonPrefixTokens,
    prefixStablePct,
    beforeHasDynamicPrefixBreaker,
    afterHasDynamicPrefixBreaker,
    beforeMonthlyUsd,
    afterMonthlyUsd,
    monthlySavingsUsd,
    annualSavingsUsd: monthlySavingsUsd * 12,
    savingsPct,
  };
}

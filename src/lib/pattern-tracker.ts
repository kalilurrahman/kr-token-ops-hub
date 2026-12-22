export type PatternCategory =
  "Prompt & Context" | "Routing & Models" | "Agents & Multimodal" | "Governance & Margin";

export type PatternImpact = "High" | "Medium";
export type PatternEffort = "Low" | "Medium" | "High";

export interface OptimizationPatternSpec {
  id: string;
  number: string;
  title: string;
  summary: string;
  category: PatternCategory;
  impact: PatternImpact;
  effort: PatternEffort;
  typicalSavingsBand: string;
  savingsWeightPct: number;
  verificationCheck: string;
  actionHref: string;
  actionLabel: string;
}

export const FIFTEEN_PATTERNS: readonly OptimizationPatternSpec[] = [
  {
    id: "prompt-caching-prefix",
    number: "01",
    title: "Deterministic Prompt Prefix Caching",
    summary:
      "Freeze system instructions, few-shot examples, and schemas at the prompt head; move timestamps and user IDs to the tail.",
    category: "Prompt & Context",
    impact: "High",
    effort: "Low",
    typicalSavingsBand: "40–85% input",
    savingsWeightPct: 18,
    verificationCheck: "Cache hit rate >70% across multi-turn sessions; zero dynamic head tokens.",
    actionHref: "/governance",
    actionLabel: "Audit Prefix in Prompt Linter",
  },
  {
    id: "caveman-compression",
    number: "02",
    title: "Caveman Prompt & Boilerplate Compression",
    summary:
      "Strip politeness filler, redundant transitions, and verbose prose from system prompts and high-frequency templates while preserving constraints.",
    category: "Prompt & Context",
    impact: "Medium",
    effort: "Low",
    typicalSavingsBand: "15–35% prompt",
    savingsWeightPct: 7,
    verificationCheck: "Golden eval pass rate unchanged after compression; prompt diff reviewed.",
    actionHref: "/caveman",
    actionLabel: "Open Live Caveman Lab",
  },
  {
    id: "model-tier-cascade",
    number: "03",
    title: "Two-Tier Model Cascade & Routing",
    summary:
      "Default routine classification, extraction, and summaries to fast utility tiers (e.g., GPT-6 Luna / Haiku 5.5) and escalate only low-confidence edges.",
    category: "Routing & Models",
    impact: "High",
    effort: "Medium",
    typicalSavingsBand: "50–80% spend",
    savingsWeightPct: 22,
    verificationCheck:
      "≥65% of volume routed to utility/mid tier with shadow-replay quality parity.",
    actionHref: "/studio?section=router",
    actionLabel: "Open Smart Router Lab",
  },
  {
    id: "lazy-mcp-discovery",
    number: "04",
    title: "Lazy MCP Tool Discovery & Schema Pruning",
    summary:
      "Load only the 4–8 tools relevant to the active intent instead of injecting 40+ verbose MCP JSON schemas on every sub-agent turn.",
    category: "Agents & Multimodal",
    impact: "High",
    effort: "Medium",
    typicalSavingsBand: "55–85% tool tax",
    savingsWeightPct: 14,
    verificationCheck: "Tool schema prefix <2,000 tokens per turn; descriptions pruned of prose.",
    actionHref: "/calculator#mcp-fanout",
    actionLabel: "Simulate MCP Fan-Out",
  },
  {
    id: "context-cliff-compaction",
    number: "05",
    title: "Pre-Cliff Context Compaction",
    summary:
      "Summarize or evict stale conversation history and tool stdout before crossing 100K/200K/272K long-context billing cliffs that reprice the whole request.",
    category: "Prompt & Context",
    impact: "High",
    effort: "Medium",
    typicalSavingsBand: "30–50% long runs",
    savingsWeightPct: 11,
    verificationCheck: "P99 input tokens stay below provider long-context cliff threshold.",
    actionHref: "/calculator#context-cliff",
    actionLabel: "Model Long-Context Cliff",
  },
  {
    id: "reasoning-effort-tuning",
    number: "06",
    title: "Reasoning & Thinking Effort Budgeting",
    summary:
      "Cap internal reasoning tokens on deterministic lint, formatting, and lookup steps where always-on thinking bills 5–10× hidden output tokens.",
    category: "Routing & Models",
    impact: "High",
    effort: "Low",
    typicalSavingsBand: "35–65% output",
    savingsWeightPct: 13,
    verificationCheck: "Reasoning effort set to minimal/low on non-synthesis workflow nodes.",
    actionHref: "/calculator#reasoning-tax",
    actionLabel: "Calculate Reasoning Tax",
  },
  {
    id: "batch-flex-offload",
    number: "07",
    title: "Async Batch & Flex Queue Offloading",
    summary:
      "Shift nightly enrichment, evals, document indexing, and non-interactive reports to 50%-discounted Batch or Flex endpoints.",
    category: "Routing & Models",
    impact: "High",
    effort: "Low",
    typicalSavingsBand: "50% flat",
    savingsWeightPct: 10,
    verificationCheck: "All SLA >15-minute jobs tagged and routed to Batch API queues.",
    actionHref: "/calculator",
    actionLabel: "Model Batch Share",
  },
  {
    id: "rerank-top-k-trimming",
    number: "08",
    title: "Hybrid BM25 + Cross-Encoder Reranking",
    summary:
      "Retrieve top-20 candidates cheaply and rerank down to top-5 chunks before frontier LLM synthesis instead of stuffing raw retrieval payloads.",
    category: "Prompt & Context",
    impact: "Medium",
    effort: "Medium",
    typicalSavingsBand: "40–65% RAG input",
    savingsWeightPct: 8,
    verificationCheck: "Reranker fee <20% of saved LLM context input tokens; recall@5 verified.",
    actionHref: "/models",
    actionLabel: "Compare Rerankers",
  },
  {
    id: "hybrid-ocr-vision",
    number: "09",
    title: "Hybrid OCR + Selective Vision Routing",
    summary:
      "Parse plain-text PDF pages via deterministic OCR (~450 tok/page) and reserve high-resolution vision tiles (~1,500 tok/page) strictly for charts and tables.",
    category: "Agents & Multimodal",
    impact: "High",
    effort: "Medium",
    typicalSavingsBand: "50–75% doc COGS",
    savingsWeightPct: 9,
    verificationCheck: "Only visually dense pages hit high-res image tiling.",
    actionHref: "/calculator#vision-pdf",
    actionLabel: "Model Vision / PDF Router",
  },
  {
    id: "voice-vad-and-cascade",
    number: "10",
    title: "Voice VAD Gating & Cascaded Audio Fallback",
    summary:
      "Enable strict server VAD + sliding audio context compaction on native realtime voice, or route deterministic call flows to STT + Text LLM + TTS.",
    category: "Agents & Multimodal",
    impact: "High",
    effort: "Medium",
    typicalSavingsBand: "45–80% voice COGS",
    savingsWeightPct: 9,
    verificationCheck: "Silence frames stripped via VAD; session history bounded under 1.5×.",
    actionHref: "/calculator#voice-realtime",
    actionLabel: "Model Voice Realtime",
  },
  {
    id: "typed-decision-routing",
    number: "11",
    title: "Typed Decision Models for Classification",
    summary:
      "Replace open-ended generative LLM classifiers with input-only typed decision endpoints or compact classifiers with zero output-token verbosity.",
    category: "Routing & Models",
    impact: "Medium",
    effort: "Medium",
    typicalSavingsBand: "60–90% triage",
    savingsWeightPct: 8,
    verificationCheck: "Zero prose output billed on routing, moderation, and binary gates.",
    actionHref: "/calculator",
    actionLabel: "Compare Decision Routing",
  },
  {
    id: "output-schema-caps",
    number: "12",
    title: "Strict Output Schemas & Token Ceilings",
    summary:
      "Enforce concise JSON schemas, short field keys, stop sequences, and per-endpoint max_output_tokens because output tokens cost 3–8× input tokens.",
    category: "Prompt & Context",
    impact: "Medium",
    effort: "Low",
    typicalSavingsBand: "20–45% output",
    savingsWeightPct: 8,
    verificationCheck:
      "Every production route sets explicit max_output_tokens and structured output.",
    actionHref: "/governance",
    actionLabel: "Configure Gateway Caps",
  },
  {
    id: "retry-loop-circuit-breaker",
    number: "13",
    title: "Retry Deduplication & Agent Loop Caps",
    summary:
      "Bound agent max_turns, cache idempotent tool calls, and validate JSON locally before re-prompting so retry storms cannot double your bill.",
    category: "Governance & Margin",
    impact: "High",
    effort: "Low",
    typicalSavingsBand: "15–35% waste",
    savingsWeightPct: 10,
    verificationCheck:
      "Retry rate <3% of calls; hard max_turns enforced in gateway & orchestrator.",
    actionHref: "/token-tracker",
    actionLabel: "Detect Loops in Trace Inspector",
  },
  {
    id: "saas-fair-use-guardrails",
    number: "14",
    title: "Power-User Margin Caps & Credit Packs",
    summary:
      "Track top-5% tenant AI COGS vs. seat ARPU and enforce included fair-use token ceilings plus automated credit-pack overages.",
    category: "Governance & Margin",
    impact: "High",
    effort: "Medium",
    typicalSavingsBand: "+8–18 pt margin",
    savingsWeightPct: 11,
    verificationCheck: "Zero negative-margin seat cohorts; per-tenant monthly caps active.",
    actionHref: "/calculator#saas-margin-stress",
    actionLabel: "Stress-Test SaaS Margins",
  },
  {
    id: "finetune-break-even-gate",
    number: "15",
    title: "12-Month Fine-Tune vs. Cache Break-Even Gate",
    summary:
      "Require full 12-month TCO proof (dataset curation, evals, drift retraining, idle GPU capacity) before leaving prompt-cached hosted APIs.",
    category: "Governance & Margin",
    impact: "Medium",
    effort: "High",
    typicalSavingsBand: "Avoids $100K+ trap",
    savingsWeightPct: 6,
    verificationCheck: "ADR documents payback <8 months against cached utility API baseline.",
    actionHref: "/calculator#finetune-vs-cache",
    actionLabel: "Run 12-Mo Break-Even",
  },
];

export function exportPatternChecklistMarkdown(
  adoptedIds: readonly string[],
  orgName = "AI Platform",
): string {
  const adoptedSet = new Set(adoptedIds);
  const doneCount = FIFTEEN_PATTERNS.filter((p) => adoptedSet.has(p.id)).length;
  return `# ${orgName} — 15-Pattern TokenOps Adoption Tracker (${doneCount}/${FIFTEEN_PATTERNS.length})

${FIFTEEN_PATTERNS.map((p) => {
  const checked = adoptedSet.has(p.id) ? "x" : " ";
  return `- [${checked}] **${p.number}. ${p.title}** (${p.category} · Impact: ${p.impact} · Effort: ${p.effort} · Typical: ${p.typicalSavingsBand})\n  - Verification: ${p.verificationCheck}`;
}).join("\n")}
`;
}

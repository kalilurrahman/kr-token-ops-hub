/**
 * Pure, browser-safe Invoice Anomaly & Billing-Trap Auditor engine.
 * Analyzes LLM billing line items (from CSV, JSON, or sample datasets) against
 * verified December 2026 pricing mechanics to quantify recoverable spend.
 */

export type BillingTrapType =
  | "long-context-cliff"
  | "cache-miss-burst"
  | "cache-write-churn"
  | "reasoning-tax"
  | "batch-eligible-sync";

export interface InvoiceLineItem {
  id: string;
  workload: string;
  provider: string;
  model: string;
  requests: number;
  inputTokens: number;
  cachedInputTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  reasoningTokens: number;
  billedUsd: number;
  isAsyncEligible: boolean;
}

export interface InvoiceTrapFinding {
  id: string;
  lineItemId: string;
  workload: string;
  model: string;
  trapType: BillingTrapType;
  trapLabel: string;
  severity: "high" | "medium" | "low";
  estimatedMonthlyWasteUsd: number;
  evidence: string;
  remediation: string;
  targetRoute: "/optimize" | "/calculator" | "/governance" | "/models";
  targetTab?: string;
}

export interface InvoiceAuditReport {
  lineItemCount: number;
  totalBilledUsd: number;
  totalRecoverableUsd: number;
  recoverablePct: number;
  totalTokens: number;
  blendedCacheHitPct: number;
  highSeverityCount: number;
  findings: InvoiceTrapFinding[];
  trapBreakdown: { trapType: BillingTrapType; label: string; wasteUsd: number; count: number }[];
}

const TRAP_LABELS: Record<BillingTrapType, string> = {
  "long-context-cliff": "Long-Context Cliff Repricing",
  "cache-miss-burst": "Uncached System Prefix",
  "cache-write-churn": "Cache-Write TTL Churn",
  "reasoning-tax": "Unbounded Reasoning Tokens",
  "batch-eligible-sync": "Sync Pricing on Async Jobs",
};

export const SAMPLE_INVOICE_LINE_ITEMS: readonly InvoiceLineItem[] = [
  {
    id: "inv-01",
    workload: "MCP Coding Agent",
    provider: "Anthropic",
    model: "Claude Sonnet 5.6",
    requests: 42_000,
    inputTokens: 1_932_000_000,
    cachedInputTokens: 212_520_000,
    cacheWriteTokens: 1_120_000_000,
    outputTokens: 78_000_000,
    reasoningTokens: 22_000_000,
    billedUsd: 16_840,
    isAsyncEligible: false,
  },
  {
    id: "inv-02",
    workload: "Enterprise Support Triage",
    provider: "Anthropic",
    model: "Claude Haiku 5.5",
    requests: 19_500,
    inputTokens: 2_262_000_000,
    cachedInputTokens: 452_400_000,
    cacheWriteTokens: 180_000_000,
    outputTokens: 24_000_000,
    reasoningTokens: 0,
    billedUsd: 9_420,
    isAsyncEligible: false,
  },
  {
    id: "inv-03",
    workload: "Contract PDF Extraction",
    provider: "OpenAI",
    model: "GPT-6.3 Astra",
    requests: 28_000,
    inputTokens: 448_000_000,
    cachedInputTokens: 89_600_000,
    cacheWriteTokens: 0,
    outputTokens: 56_000_000,
    reasoningTokens: 38_000_000,
    billedUsd: 11_200,
    isAsyncEligible: true,
  },
  {
    id: "inv-04",
    workload: "Nightly Eval Judge",
    provider: "Google",
    model: "Gemini Helium",
    requests: 85_000,
    inputTokens: 610_000_000,
    cachedInputTokens: 366_000_000,
    cacheWriteTokens: 0,
    outputTokens: 42_000_000,
    reasoningTokens: 19_000_000,
    billedUsd: 4_680,
    isAsyncEligible: true,
  },
  {
    id: "inv-05",
    workload: "Customer Search Reranker",
    provider: "OpenAI",
    model: "GPT-6 Luna",
    requests: 320_000,
    inputTokens: 512_000_000,
    cachedInputTokens: 409_600_000,
    cacheWriteTokens: 12_000_000,
    outputTokens: 18_000_000,
    reasoningTokens: 0,
    billedUsd: 1_960,
    isAsyncEligible: false,
  },
];

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** Parse CSV or JSON invoice payload into normalized line items. */
export function parseInvoiceInput(raw: string): { items: InvoiceLineItem[]; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { items: [], error: "Paste CSV or JSON invoice rows, or load the sample invoice." };
  }

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      const rows = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === "object" &&
            Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : [parsed];
      const items: InvoiceLineItem[] = rows
        .map((row, index) => {
          if (!row || typeof row !== "object") return null;
          const r = row as Record<string, unknown>;
          return {
            id: typeof r.id === "string" && r.id ? r.id : `json-${index + 1}`,
            workload: String(r.workload ?? r.feature ?? `Workload ${index + 1}`),
            provider: String(r.provider ?? "Unknown"),
            model: String(r.model ?? "Unknown model"),
            requests: num(r.requests, 1),
            inputTokens: num(r.inputTokens ?? r.input_tokens, 0),
            cachedInputTokens: num(r.cachedInputTokens ?? r.cached_input_tokens, 0),
            cacheWriteTokens: num(r.cacheWriteTokens ?? r.cache_write_tokens, 0),
            outputTokens: num(r.outputTokens ?? r.output_tokens, 0),
            reasoningTokens: num(r.reasoningTokens ?? r.reasoning_tokens, 0),
            billedUsd: num(r.billedUsd ?? r.billed_usd ?? r.cost_usd ?? r.cost, 0),
            isAsyncEligible: Boolean(r.isAsyncEligible ?? r.async ?? false),
          };
        })
        .filter((item): item is InvoiceLineItem => item !== null && item.billedUsd > 0);
      if (items.length === 0) {
        return { items: [], error: "No valid invoice rows with billedUsd > 0 found in JSON." };
      }
      return { items };
    } catch {
      return { items: [], error: "Invalid JSON syntax. Check commas, quotes, and brackets." };
    }
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return {
      items: [],
      error: "CSV needs a header row plus at least one data row.",
    };
  }

  const headers = lines[0].split(",").map((h) =>
    h
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, ""),
  );
  const col = (...names: string[]) => {
    for (const name of names) {
      const idx = headers.indexOf(name);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const cWorkload = col("workload", "feature", "service", "name");
  const cProvider = col("provider", "vendor");
  const cModel = col("model");
  const cRequests = col("requests", "calls", "count");
  const cIn = col("inputtokens", "input_tokens", "prompt_tokens");
  const cCached = col("cachedinputtokens", "cached_input_tokens", "cache_read_tokens");
  const cWrite = col("cachewritetokens", "cache_write_tokens");
  const cOut = col("outputtokens", "output_tokens", "completion_tokens");
  const cReason = col("reasoningtokens", "reasoning_tokens", "thinking_tokens");
  const cBilled = col("billedusd", "billed_usd", "cost_usd", "cost", "amount");
  const cAsync = col("isasynceligible", "async", "batch_eligible");

  if (cBilled < 0) {
    return {
      items: [],
      error: "CSV header must include a cost column (e.g. billed_usd or cost_usd).",
    };
  }

  const items: InvoiceLineItem[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = lines[i].split(",").map((c) => c.trim());
    const billedUsd = num(cells[cBilled], 0);
    if (billedUsd <= 0) continue;
    const asyncRaw = cAsync >= 0 ? (cells[cAsync] ?? "").toLowerCase() : "";
    items.push({
      id: `csv-${i}`,
      workload: cWorkload >= 0 && cells[cWorkload] ? cells[cWorkload] : `Workload ${i}`,
      provider: cProvider >= 0 && cells[cProvider] ? cells[cProvider] : "Unknown",
      model: cModel >= 0 && cells[cModel] ? cells[cModel] : "Unknown model",
      requests: cRequests >= 0 ? Math.max(1, num(cells[cRequests], 1)) : 1,
      inputTokens: cIn >= 0 ? num(cells[cIn], 0) : 0,
      cachedInputTokens: cCached >= 0 ? num(cells[cCached], 0) : 0,
      cacheWriteTokens: cWrite >= 0 ? num(cells[cWrite], 0) : 0,
      outputTokens: cOut >= 0 ? num(cells[cOut], 0) : 0,
      reasoningTokens: cReason >= 0 ? num(cells[cReason], 0) : 0,
      billedUsd,
      isAsyncEligible: asyncRaw === "true" || asyncRaw === "yes" || asyncRaw === "1",
    });
  }

  if (items.length === 0) {
    return { items: [], error: "No invoice rows had a positive billed cost." };
  }
  return { items };
}

/** Run billing-trap heuristics on normalized invoice line items. */
export function auditInvoiceLineItems(items: readonly InvoiceLineItem[]): InvoiceAuditReport {
  let totalBilledUsd = 0;
  let totalInput = 0;
  let totalCached = 0;
  let totalTokens = 0;
  const findings: InvoiceTrapFinding[] = [];

  for (const item of items) {
    totalBilledUsd += item.billedUsd;
    totalInput += item.inputTokens;
    totalCached += item.cachedInputTokens;
    totalTokens += item.inputTokens + item.outputTokens;

    const avgInputPerReq = item.requests > 0 ? item.inputTokens / item.requests : 0;
    const cacheHitRatio = item.inputTokens > 0 ? item.cachedInputTokens / item.inputTokens : 0;
    const writeToReadRatio =
      item.cachedInputTokens > 0
        ? item.cacheWriteTokens / item.cachedInputTokens
        : item.cacheWriteTokens > 0
          ? 10
          : 0;
    const reasoningShare = item.outputTokens > 0 ? item.reasoningTokens / item.outputTokens : 0;

    // Trap 1: Long-Context Cliff Repricing (> 100K avg input tokens per request)
    if (avgInputPerReq >= 100_000) {
      const waste = Math.round(item.billedUsd * 0.34);
      if (waste > 0) {
        findings.push({
          id: `${item.id}-cliff`,
          lineItemId: item.id,
          workload: item.workload,
          model: item.model,
          trapType: "long-context-cliff",
          trapLabel: TRAP_LABELS["long-context-cliff"],
          severity: waste >= 2_000 ? "high" : "medium",
          estimatedMonthlyWasteUsd: waste,
          evidence: `Avg ${Math.round(avgInputPerReq / 1_000)}K input tok/call crosses the 100K cliff multiplier.`,
          remediation:
            "Enable rolling context compaction and top-K RAG trimming to keep prompts below threshold.",
          targetRoute: "/optimize",
          targetTab: "memory",
        });
      }
    }

    // Trap 2: Cache-Write TTL Churn (writes exceed reads by > 2x)
    if (item.cacheWriteTokens > 0 && writeToReadRatio >= 2.0) {
      const waste = Math.round(item.billedUsd * 0.24);
      if (waste > 0) {
        findings.push({
          id: `${item.id}-write-churn`,
          lineItemId: item.id,
          workload: item.workload,
          model: item.model,
          trapType: "cache-write-churn",
          trapLabel: TRAP_LABELS["cache-write-churn"],
          severity: waste >= 2_000 ? "high" : "medium",
          estimatedMonthlyWasteUsd: waste,
          evidence: `Cache-write volume (${(item.cacheWriteTokens / 1e6).toFixed(0)}M) is ${writeToReadRatio.toFixed(1)}× higher than cache reads.`,
          remediation:
            "Audit system prefix for dynamic timestamps/UUIDs and test 1-hour TTL vs. 5-minute TTL break-even.",
          targetRoute: "/optimize",
          targetTab: "prompt-diff",
        });
      }
    } else if (item.inputTokens >= 100_000_000 && cacheHitRatio < 0.3) {
      // Trap 3: Uncached System Prefix (< 30% hit rate on heavy volume)
      const waste = Math.round(item.billedUsd * 0.22);
      if (waste > 0) {
        findings.push({
          id: `${item.id}-cache-miss`,
          lineItemId: item.id,
          workload: item.workload,
          model: item.model,
          trapType: "cache-miss-burst",
          trapLabel: TRAP_LABELS["cache-miss-burst"],
          severity: waste >= 2_000 ? "high" : "medium",
          estimatedMonthlyWasteUsd: waste,
          evidence: `Only ${(cacheHitRatio * 100).toFixed(0)}% cache hit rate across ${(item.inputTokens / 1e6).toFixed(0)}M input tokens.`,
          remediation:
            "Freeze static prompt head before variable context and run the Prefix Linter.",
          targetRoute: "/governance",
          targetTab: "linter",
        });
      }
    }

    // Trap 4: Reasoning-Token Tax (> 35% of output tokens are reasoning/thinking)
    if (reasoningShare >= 0.35 && item.reasoningTokens >= 10_000_000) {
      const waste = Math.round(item.billedUsd * 0.19);
      if (waste > 0) {
        findings.push({
          id: `${item.id}-reasoning`,
          lineItemId: item.id,
          workload: item.workload,
          model: item.model,
          trapType: "reasoning-tax",
          trapLabel: TRAP_LABELS["reasoning-tax"],
          severity: waste >= 1_500 ? "high" : "medium",
          estimatedMonthlyWasteUsd: waste,
          evidence: `${(reasoningShare * 100).toFixed(0)}% of output tokens (${(item.reasoningTokens / 1e6).toFixed(0)}M) are hidden reasoning tokens.`,
          remediation:
            "Cap thinking effort at low/medium for deterministic tasks and route simple steps off reasoning models.",
          targetRoute: "/calculator",
        });
      }
    }

    // Trap 5: Sync Pricing on Async-Eligible Jobs (50% Batch API Arbitrage)
    if (item.isAsyncEligible) {
      const waste = Math.round(item.billedUsd * 0.42);
      if (waste > 0) {
        findings.push({
          id: `${item.id}-batch`,
          lineItemId: item.id,
          workload: item.workload,
          model: item.model,
          trapType: "batch-eligible-sync",
          trapLabel: TRAP_LABELS["batch-eligible-sync"],
          severity: waste >= 2_000 ? "high" : "low",
          estimatedMonthlyWasteUsd: waste,
          evidence: `Async workload (${item.requests.toLocaleString()} calls) billed at synchronous rates instead of 50% Batch API.`,
          remediation:
            "Shift non-interactive queues to 24-hour Batch API endpoints with automatic fallback monitoring.",
          targetRoute: "/models",
          targetTab: "compare",
        });
      }
    }
  }

  findings.sort((a, b) => b.estimatedMonthlyWasteUsd - a.estimatedMonthlyWasteUsd);

  // Apply a conservative cap so combined findings on one invoice line never exceed 72% of its billed cost
  const grossByLine = new Map<string, number>();
  const lineById = new Map<string, InvoiceLineItem>();
  for (const item of items) lineById.set(item.id, item);

  let totalRecoverableUsd = 0;
  for (const item of items) {
    const lineFindings = findings.filter((f) => f.lineItemId === item.id);
    const lineSum = lineFindings.reduce((s, f) => s + f.estimatedMonthlyWasteUsd, 0);
    grossByLine.set(item.id, lineSum);
    totalRecoverableUsd += Math.min(lineSum, Math.round(item.billedUsd * 0.72));
  }

  const trapMap = new Map<BillingTrapType, { wasteUsd: number; count: number }>();
  for (const f of findings) {
    const prev = trapMap.get(f.trapType) ?? { wasteUsd: 0, count: 0 };
    trapMap.set(f.trapType, {
      wasteUsd: prev.wasteUsd + f.estimatedMonthlyWasteUsd,
      count: prev.count + 1,
    });
  }

  const trapBreakdown = [...trapMap.entries()]
    .map(([trapType, data]) => ({
      trapType,
      label: TRAP_LABELS[trapType],
      wasteUsd: data.wasteUsd,
      count: data.count,
    }))
    .sort((a, b) => b.wasteUsd - a.wasteUsd);

  return {
    lineItemCount: items.length,
    totalBilledUsd: Math.round(totalBilledUsd),
    totalRecoverableUsd: Math.round(totalRecoverableUsd),
    recoverablePct: totalBilledUsd > 0 ? (totalRecoverableUsd / totalBilledUsd) * 100 : 0,
    totalTokens,
    blendedCacheHitPct: totalInput > 0 ? (totalCached / totalInput) * 100 : 0,
    highSeverityCount: findings.filter((f) => f.severity === "high").length,
    findings,
    trapBreakdown,
  };
}

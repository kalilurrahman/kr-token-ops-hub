import { totalTokens } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";

export interface FocusChargebackRow {
  BillingPeriodStart: string;
  BillingPeriodEnd: string;
  ProviderName: string;
  ServiceName: string;
  SubAccountName: string;
  ResourceName: string;
  ConsumedQuantity: number;
  ConsumedUnit: "Tokens";
  ListCost: number;
  BilledCost: number;
  EffectiveCost: number;
  BillingCurrency: string;
  ChargeCategory: "Usage";
  ChargeDescription: string;
  Tags: string;
}

export interface FocusChargebackOptions {
  currency?: string;
  fxRate?: number;
  enterpriseDiscountPct?: number;
  serviceName?: string;
}

export interface FocusChargebackSummary {
  rows: number;
  totalTokens: number;
  listCost: number;
  effectiveCost: number;
  baselineSavings: number;
  providers: string[];
}

export const SAMPLE_FOCUS_RUNS: readonly TokenRun[] = [
  {
    id: "sample-support-triage",
    name: "Support triage v2",
    workload: "Customer Support",
    runDate: "2026-12-15",
    model: "Claude Sonnet 4.6",
    actual: { input: 14_500_000, cachedInput: 9_800_000, output: 2_100_000 },
    baseline: { input: 14_500_000, cachedInput: 0, output: 2_800_000 },
    actualCostUsd: 48.2,
    baselineCostUsd: 85.5,
    baselineMode: "per-run",
    controls: "Prompt caching, concise output schema",
    findings: "Sample preview run — replace by saving real Tracker runs.",
    source: "manual",
    createdAt: "2026-12-15T10:00:00.000Z",
    updatedAt: "2026-12-15T10:00:00.000Z",
  },
  {
    id: "sample-rag-copilot",
    name: "Internal RAG copilot",
    workload: "Knowledge Search",
    runDate: "2026-12-18",
    model: "GPT-4.1",
    actual: { input: 22_000_000, cachedInput: 11_000_000, output: 3_400_000 },
    baseline: { input: 28_000_000, cachedInput: 0, output: 4_100_000 },
    actualCostUsd: 60.2,
    baselineCostUsd: 88.8,
    baselineMode: "per-run",
    controls: "Top-k pruning, semantic chunk cap",
    findings: "Sample preview run — replace by saving real Tracker runs.",
    source: "manual",
    createdAt: "2026-12-18T10:00:00.000Z",
    updatedAt: "2026-12-18T10:00:00.000Z",
  },
  {
    id: "sample-doc-extract",
    name: "Invoice extraction batch",
    workload: "Finance Ops",
    runDate: "2026-12-20",
    model: "Gemini 2.5 Flash",
    actual: { input: 18_000_000, cachedInput: 4_000_000, output: 1_900_000 },
    baseline: { input: 18_000_000, cachedInput: 0, output: 2_300_000 },
    actualCostUsd: 10.15,
    baselineCostUsd: 15.8,
    baselineMode: "per-run",
    controls: "Batch API tier, model downgrade",
    findings: "Sample preview run — replace by saving real Tracker runs.",
    source: "manual",
    createdAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-20T10:00:00.000Z",
  },
];

export function inferFocusProvider(modelName: string): string {
  const m = modelName.toLowerCase();
  if (m.includes("claude") || m.includes("anthropic")) return "Anthropic";
  if (m.includes("gpt") || /\bo[134]\b/.test(m) || m.includes("openai")) return "OpenAI";
  if (m.includes("gemini") || m.includes("google") || m.includes("vertex")) return "Google";
  if (m.includes("llama") || m.includes("qwen") || m.includes("deepseek") || m.includes("mistral"))
    return "Open-Weight / Self-Hosted";
  return "LLM Provider";
}

function monthBounds(dateIso: string): { start: string; end: string } {
  const match = /^(\d{4})-(\d{2})/.exec(dateIso);
  if (!match) {
    return { start: `${dateIso}T00:00:00Z`, end: `${dateIso}T23:59:59Z` };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const start = `${match[1]}-${match[2]}-01T00:00:00Z`;
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const end = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01T00:00:00Z`;
  return { start, end };
}

function roundMoney(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

export function buildFocusChargebackRows(
  runs: readonly TokenRun[],
  options: FocusChargebackOptions = {},
): FocusChargebackRow[] {
  const currency = options.currency ?? "USD";
  const fx = options.fxRate && options.fxRate > 0 ? options.fxRate : 1;
  const discountMult = 1 - Math.min(80, Math.max(0, options.enterpriseDiscountPct ?? 0)) / 100;
  const serviceName = options.serviceName ?? "Generative AI Inference";

  return runs.map((run) => {
    const period = monthBounds(run.runDate);
    const listCost = roundMoney(run.baselineCostUsd * fx);
    const billedCost = roundMoney(run.actualCostUsd * fx);
    const effectiveCost = roundMoney(run.actualCostUsd * fx * discountMult);
    const tags = JSON.stringify({
      workload: run.workload || "unassigned",
      model: run.model || "unspecified",
      source: run.source,
      controls: run.controls || "none",
    });

    return {
      BillingPeriodStart: period.start,
      BillingPeriodEnd: period.end,
      ProviderName: inferFocusProvider(run.model),
      ServiceName: serviceName,
      SubAccountName: run.workload || "Unallocated",
      ResourceName: run.model || run.name,
      ConsumedQuantity: totalTokens(run.actual),
      ConsumedUnit: "Tokens",
      ListCost: listCost,
      BilledCost: billedCost,
      EffectiveCost: effectiveCost,
      BillingCurrency: currency,
      ChargeCategory: "Usage",
      ChargeDescription: `${run.name} (${run.runDate})${run.controls ? ` — ${run.controls}` : ""}`,
      Tags: tags,
    };
  });
}

export function summarizeFocusRows(rows: readonly FocusChargebackRow[]): FocusChargebackSummary {
  const providers = Array.from(new Set(rows.map((r) => r.ProviderName))).sort();
  return {
    rows: rows.length,
    totalTokens: rows.reduce((s, r) => s + r.ConsumedQuantity, 0),
    listCost: rows.reduce((s, r) => s + r.ListCost, 0),
    effectiveCost: rows.reduce((s, r) => s + r.EffectiveCost, 0),
    baselineSavings: rows.reduce((s, r) => s + (r.ListCost - r.EffectiveCost), 0),
    providers,
  };
}

const FOCUS_HEADERS: readonly (keyof FocusChargebackRow)[] = [
  "BillingPeriodStart",
  "BillingPeriodEnd",
  "ProviderName",
  "ServiceName",
  "SubAccountName",
  "ResourceName",
  "ConsumedQuantity",
  "ConsumedUnit",
  "ListCost",
  "BilledCost",
  "EffectiveCost",
  "BillingCurrency",
  "ChargeCategory",
  "ChargeDescription",
  "Tags",
];

function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function focusRowsToCsv(rows: readonly FocusChargebackRow[]): string {
  const body = rows.map((row) => FOCUS_HEADERS.map((key) => csvCell(row[key])).join(","));
  return [FOCUS_HEADERS.join(","), ...body].join("\r\n");
}

export function focusRowsToJson(rows: readonly FocusChargebackRow[]): string {
  return JSON.stringify(
    {
      schema: "FOCUS-1.2-TokenOps-Chargeback",
      generatedAt: new Date().toISOString(),
      rows,
    },
    null,
    2,
  );
}

import { matchModelInCatalogue, parseCsvRows } from "@/lib/usage-importer";
import { clampDiscountPct } from "@/lib/workspace-context";
import { hostedModelOptions } from "@/tokenops/data";
import type { TokenRun } from "@/types/token-tracker.types";

export interface InvoiceLineRaw {
  provider: string;
  model: string;
  workload: string;
  billedInputTokens: number;
  billedCachedTokens: number;
  billedOutputTokens: number;
  billedUsd: number;
}

export type ReconcileStatus = "matched" | "edp-gap" | "overbill" | "shadow-untracked" | "credit";

export interface ReconciledInvoiceLine {
  lineNumber: number;
  provider: string;
  model: string;
  workload: string;
  billedTokens: number;
  billedUsd: number;
  trackerMatchedRuns: number;
  trackerUsd: number;
  trackerTokens: number;
  catalogueListEstimateUsd: number | null;
  catalogueEdpEstimateUsd: number | null;
  varianceUsd: number;
  variancePct: number;
  potentialEdpCreditUsd: number;
  status: ReconcileStatus;
  explanation: string;
}

export interface InvoiceReconciliationReport {
  lines: ReconciledInvoiceLine[];
  totalBilledUsd: number;
  totalTrackerUsd: number;
  totalVarianceUsd: number;
  totalVariancePct: number;
  shadowSpendUsd: number;
  potentialEdpCreditUsd: number;
  flaggedLineCount: number;
  auditMarkdown: string;
  auditCsv: string;
  parseWarnings: string[];
}

export const SAMPLE_VENDOR_INVOICE_CSV = [
  "provider,model,workload,billed_input_tokens,billed_cached_tokens,billed_output_tokens,billed_usd",
  "Anthropic,Claude Sonnet 4.6,Customer Support,14500000,9800000,2100000,56.50",
  "OpenAI,GPT-4.1,Knowledge Search,22000000,11000000,3400000,61.10",
  "Google,Gemini 2.5 Flash,Finance Ops,18000000,4000000,1900000,10.25",
  "OpenAI,GPT-5,Shadow Prototype,4200000,0,650000,28.90",
].join("\n");

function parseNum(value: string | undefined): number {
  if (!value) return 0;
  const cleaned = value.replace(/[$,\s]/g, "");
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function parseInvoiceLines(rawText: string): {
  lines: InvoiceLineRaw[];
  warnings: string[];
} {
  const trimmed = rawText.trim();
  if (!trimmed)
    return { lines: [], warnings: ["Paste or upload a vendor billing CSV or JSON array."] };

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === "object" &&
            Array.isArray((parsed as { items?: unknown[] }).items)
          ? (parsed as { items: unknown[] }).items
          : [parsed];
      const lines: InvoiceLineRaw[] = [];
      for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const r = entry as Record<string, unknown>;
        lines.push({
          provider: String(r.provider ?? r.ProviderName ?? "Unknown"),
          model: String(r.model ?? r.ResourceName ?? r.model_id ?? "Unspecified"),
          workload: String(r.workload ?? r.SubAccountName ?? r.team ?? "Unassigned"),
          billedInputTokens: Number(r.billed_input_tokens ?? r.input_tokens ?? 0) || 0,
          billedCachedTokens: Number(r.billed_cached_tokens ?? r.cached_tokens ?? 0) || 0,
          billedOutputTokens: Number(r.billed_output_tokens ?? r.output_tokens ?? 0) || 0,
          billedUsd: Number(r.billed_usd ?? r.BilledCost ?? r.cost_usd ?? r.amount ?? 0) || 0,
        });
      }
      return { lines, warnings: lines.length === 0 ? ["JSON contained no billing rows."] : [] };
    } catch {
      return { lines: [], warnings: ["Unable to parse invoice JSON syntax."] };
    }
  }

  const records = parseCsvRows(trimmed);
  if (records.length === 0) {
    return {
      lines: [],
      warnings: ["CSV needs a header row plus at least one vendor billing line."],
    };
  }

  const lines: InvoiceLineRaw[] = [];
  for (const rec of records) {
    const getVal = (candidates: string[]) => {
      for (const c of candidates) {
        for (const [k, v] of Object.entries(rec)) {
          if (k.toLowerCase().replace(/[^a-z0-9]/g, "_") === c && typeof v === "string") {
            return v;
          }
        }
      }
      return "";
    };

    const provider = getVal(["provider", "providername", "vendor"]) || "Vendor";
    const model = getVal(["model", "resourcename", "model_id", "sku"]) || "Unspecified";
    const workload = getVal(["workload", "subaccountname", "team", "feature"]) || "Unassigned";
    const rawIn = parseNum(getVal(["billed_input_tokens", "input_tokens", "prompt_tokens"]));
    const totalTok = parseNum(getVal(["consumedquantity", "total_tokens", "tokens"]));
    const billedCached = parseNum(
      getVal(["billed_cached_tokens", "cached_tokens", "cache_read_tokens"]),
    );
    const billedOut = parseNum(
      getVal(["billed_output_tokens", "output_tokens", "completion_tokens"]),
    );
    const billedUsd = parseNum(
      getVal(["billed_usd", "billedcost", "cost_usd", "amount_usd", "cost", "amount"]),
    );

    if (billedUsd === 0 && !model) continue;

    lines.push({
      provider,
      model,
      workload,
      billedInputTokens: rawIn > 0 ? rawIn : totalTok,
      billedCachedTokens: billedCached,
      billedOutputTokens: billedOut,
      billedUsd,
    });
  }

  return { lines, warnings: lines.length === 0 ? ["No valid billing lines found in CSV."] : [] };
}

function normKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function csvSafeCell(value: string | number): string {
  const raw = String(value);
  const neutralized = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replaceAll('"', '""')}"`;
}

export function reconcileInvoiceAgainstTracker(params: {
  rawInvoiceText: string;
  runs: readonly TokenRun[];
  enterpriseDiscountPct: number;
  tolerancePct?: number;
}): InvoiceReconciliationReport {
  const { rawInvoiceText, runs, enterpriseDiscountPct } = params;
  const tolerancePct = Math.max(0.5, Math.min(50, params.tolerancePct ?? 5));
  const discountPct = clampDiscountPct(enterpriseDiscountPct);
  const discountFactor = 1 - discountPct / 100;

  const { lines: rawLines, warnings } = parseInvoiceLines(rawInvoiceText);

  const reconciled: ReconciledInvoiceLine[] = rawLines.map((line, index) => {
    const lineModelKey = normKey(line.model);
    const lineWorkloadKey = normKey(line.workload);

    const matchedRuns = runs.filter((run) => {
      const runModel = normKey(run.model);
      const runWork = normKey(run.workload);
      const modelMatch =
        lineModelKey.length > 0 &&
        (runModel === lineModelKey ||
          runModel.includes(lineModelKey) ||
          lineModelKey.includes(runModel));
      const workloadMatch =
        lineWorkloadKey === "unassigned" ||
        runWork === lineWorkloadKey ||
        runWork.includes(lineWorkloadKey) ||
        lineWorkloadKey.includes(runWork);
      return modelMatch && workloadMatch;
    });

    const trackerUsd = matchedRuns.reduce((sum, r) => sum + r.actualCostUsd, 0);
    const trackerTokens = matchedRuns.reduce((sum, r) => sum + r.actual.input + r.actual.output, 0);
    const billedTokens = line.billedInputTokens + line.billedOutputTokens;

    const catModel = matchModelInCatalogue(line.model, hostedModelOptions);
    let catalogueListEstimateUsd: number | null = null;
    let catalogueEdpEstimateUsd: number | null = null;
    if (
      catModel &&
      catModel.inputPrice !== null &&
      catModel.outputPrice !== null &&
      billedTokens > 0
    ) {
      const uncachedIn = Math.max(0, line.billedInputTokens - line.billedCachedTokens);
      const readRate = catModel.cachedInputPrice ?? catModel.inputPrice;
      const listCost =
        (uncachedIn / 1_000_000) * catModel.inputPrice +
        (line.billedCachedTokens / 1_000_000) * readRate +
        (line.billedOutputTokens / 1_000_000) * catModel.outputPrice;
      catalogueListEstimateUsd = listCost;
      catalogueEdpEstimateUsd = listCost * discountFactor;
    }

    const varianceUsd = line.billedUsd - trackerUsd;
    const variancePct =
      trackerUsd > 0 ? (varianceUsd / trackerUsd) * 100 : line.billedUsd > 0 ? 100 : 0;

    // Detect if vendor billed list price despite contracted EDP discount.
    const edpMissingFromBill =
      discountPct >= 2 &&
      catalogueEdpEstimateUsd !== null &&
      catalogueListEstimateUsd !== null &&
      line.billedUsd > catalogueEdpEstimateUsd * (1 + tolerancePct / 100) &&
      Math.abs(line.billedUsd - catalogueListEstimateUsd) <=
        Math.max(1, catalogueListEstimateUsd * 0.12);

    const potentialEdpCreditUsd =
      edpMissingFromBill && catalogueEdpEstimateUsd !== null
        ? Math.max(0, line.billedUsd - catalogueEdpEstimateUsd)
        : 0;

    let status: ReconcileStatus = "matched";
    let explanation = `Within ±${tolerancePct}% tolerance against ${matchedRuns.length} logged Tracker run(s).`;

    if (matchedRuns.length === 0 && line.billedUsd > 0) {
      status = "shadow-untracked";
      explanation =
        "No matching runs found in local Tracker — likely shadow usage, rogue API key, or unimported batch job.";
    } else if (edpMissingFromBill) {
      status = "edp-gap";
      explanation = `Billed near list pricing (~$${catalogueListEstimateUsd?.toFixed(2)}) instead of contracted -${discountPct}% EDP rate (~$${catalogueEdpEstimateUsd?.toFixed(2)}).`;
    } else if (varianceUsd < 0 && Math.abs(variancePct) > tolerancePct) {
      status = "credit";
      explanation = `Invoice is $${Math.abs(varianceUsd).toFixed(2)} lower than Tracker logs (credit/promo applied or period cutoff).`;
    } else if (varianceUsd > 0 && variancePct > tolerancePct) {
      status = "overbill";
      explanation = `Vendor billed +${variancePct.toFixed(1)}% (+$${varianceUsd.toFixed(2)}) above Tracker runs — inspect retries, cache write surcharges, or hidden thinking tokens.`;
    }

    return {
      lineNumber: index + 1,
      provider: line.provider,
      model: line.model,
      workload: line.workload,
      billedTokens,
      billedUsd: line.billedUsd,
      trackerMatchedRuns: matchedRuns.length,
      trackerUsd,
      trackerTokens,
      catalogueListEstimateUsd,
      catalogueEdpEstimateUsd,
      varianceUsd,
      variancePct,
      potentialEdpCreditUsd,
      status,
      explanation,
    };
  });

  const totalBilledUsd = reconciled.reduce((s, r) => s + r.billedUsd, 0);
  const totalTrackerUsd = reconciled.reduce((s, r) => s + r.trackerUsd, 0);
  const totalVarianceUsd = totalBilledUsd - totalTrackerUsd;
  const totalVariancePct = totalTrackerUsd > 0 ? (totalVarianceUsd / totalTrackerUsd) * 100 : 0;
  const shadowSpendUsd = reconciled
    .filter((r) => r.status === "shadow-untracked")
    .reduce((s, r) => s + r.billedUsd, 0);
  const potentialEdpCreditUsd = reconciled.reduce((s, r) => s + r.potentialEdpCreditUsd, 0);
  const flaggedLineCount = reconciled.filter((r) => r.status !== "matched").length;

  const auditMarkdown = [
    `# TokenOps Vendor Invoice Reconciliation Report`,
    "",
    `- **Contracted EDP Discount:** ${discountPct}% | **Tolerance:** ±${tolerancePct}%`,
    `- **Total Billed:** $${totalBilledUsd.toFixed(2)} | **Total Tracker Expected:** $${totalTrackerUsd.toFixed(2)} | **Net Variance:** ${totalVarianceUsd >= 0 ? "+" : "-"}$${Math.abs(totalVarianceUsd).toFixed(2)} (${totalVariancePct.toFixed(1)}%)`,
    `- **Untracked / Shadow Spend:** $${shadowSpendUsd.toFixed(2)} | **Recoverable EDP Gap:** $${potentialEdpCreditUsd.toFixed(2)}`,
    "",
    `| # | Provider | Model | Workload | Billed USD | Tracker USD | Variance | Status | Notes |`,
    `| ---: | --- | --- | --- | ---: | ---: | ---: | --- | --- |`,
    ...reconciled.map(
      (r) =>
        `| ${r.lineNumber} | ${r.provider} | ${r.model} | ${r.workload} | $${r.billedUsd.toFixed(2)} | $${r.trackerUsd.toFixed(2)} | ${r.varianceUsd >= 0 ? "+" : "-"}$${Math.abs(r.varianceUsd).toFixed(2)} | ${r.status.toUpperCase()} | ${r.explanation} |`,
    ),
  ].join("\n");

  const csvHeaders = [
    "Line",
    "Provider",
    "Model",
    "Workload",
    "BilledTokens",
    "BilledUsd",
    "TrackerRuns",
    "TrackerUsd",
    "VarianceUsd",
    "VariancePct",
    "Status",
    "PotentialEdpCreditUsd",
    "Explanation",
  ];
  const csvRows = reconciled.map((r) =>
    [
      r.lineNumber,
      r.provider,
      r.model,
      r.workload,
      r.billedTokens,
      r.billedUsd.toFixed(2),
      r.trackerMatchedRuns,
      r.trackerUsd.toFixed(2),
      r.varianceUsd.toFixed(2),
      r.variancePct.toFixed(1),
      r.status,
      r.potentialEdpCreditUsd.toFixed(2),
      r.explanation,
    ]
      .map(csvSafeCell)
      .join(","),
  );
  const auditCsv = [csvHeaders.join(","), ...csvRows].join("\r\n");

  return {
    lines: reconciled,
    totalBilledUsd,
    totalTrackerUsd,
    totalVarianceUsd,
    totalVariancePct,
    shadowSpendUsd,
    potentialEdpCreditUsd,
    flaggedLineCount,
    auditMarkdown,
    auditCsv,
    parseWarnings: warnings,
  };
}

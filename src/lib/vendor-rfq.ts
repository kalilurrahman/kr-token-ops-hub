import type { ModelCatalogueEntry } from "@/types/model-economics.types";

export type RfqCriterionKey = "cost" | "caching" | "compliance" | "latency" | "context" | "edp";

export interface RfqCriterionMeta {
  key: RfqCriterionKey;
  label: string;
  hint: string;
}

export const RFQ_CRITERIA: readonly RfqCriterionMeta[] = [
  { key: "cost", label: "Unit Cost", hint: "Blended $/Mtok and output efficiency" },
  { key: "caching", label: "Prompt Caching", hint: "Read discount, TTL options, write fee" },
  { key: "compliance", label: "ZDR & Compliance", hint: "Zero data retention, residency, SOC2" },
  { key: "latency", label: "Latency / TTFT", hint: "Streaming responsiveness and SLA" },
  { key: "context", label: "Context Window", hint: "Long-context capacity and price cliff" },
  { key: "edp", label: "EDP / Commit Fit", hint: "Cloud marketplace / commit burndown" },
];

export type RfqWeights = Record<RfqCriterionKey, number>;

export const DEFAULT_RFQ_WEIGHTS: RfqWeights = {
  cost: 30,
  caching: 20,
  compliance: 20,
  latency: 15,
  context: 10,
  edp: 5,
};

export interface RfqVendorEntry {
  id: string;
  vendor: string;
  modelName: string;
  inputPerMtok: number | null;
  outputPerMtok: number | null;
  contextTokens: number;
  zdrEligible: boolean;
  notes: string;
  scores: Record<RfqCriterionKey, number>;
}

export interface RankedRfqVendor extends RfqVendorEntry {
  rank: number;
  weightedScore: number;
  blendedPerMtok: number | null;
  criterionContributions: Record<RfqCriterionKey, number>;
}

export function normalizeRfqWeights(weights: RfqWeights): RfqWeights {
  const total = RFQ_CRITERIA.reduce((sum, c) => sum + Math.max(0, weights[c.key]), 0);
  if (total <= 0) {
    const even = 1 / RFQ_CRITERIA.length;
    return {
      cost: even,
      caching: even,
      compliance: even,
      latency: even,
      context: even,
      edp: even,
    };
  }
  return {
    cost: Math.max(0, weights.cost) / total,
    caching: Math.max(0, weights.caching) / total,
    compliance: Math.max(0, weights.compliance) / total,
    latency: Math.max(0, weights.latency) / total,
    context: Math.max(0, weights.context) / total,
    edp: Math.max(0, weights.edp) / total,
  };
}

export function scoreVendorRfq(
  vendors: readonly RfqVendorEntry[],
  weights: RfqWeights,
): RankedRfqVendor[] {
  const norm = normalizeRfqWeights(weights);
  const scored = vendors.map((vendor) => {
    const contributions: Record<RfqCriterionKey, number> = {
      cost: 0,
      caching: 0,
      compliance: 0,
      latency: 0,
      context: 0,
      edp: 0,
    };
    let weightedTotal = 0;
    for (const c of RFQ_CRITERIA) {
      const clampedScore = Math.min(5, Math.max(0, vendor.scores[c.key]));
      const pts = (clampedScore / 5) * norm[c.key] * 100;
      contributions[c.key] = pts;
      weightedTotal += pts;
    }
    const blendedPerMtok =
      vendor.inputPerMtok !== null && vendor.outputPerMtok !== null
        ? vendor.inputPerMtok * 0.75 + vendor.outputPerMtok * 0.25
        : null;
    return {
      ...vendor,
      rank: 0,
      weightedScore: weightedTotal,
      blendedPerMtok,
      criterionContributions: contributions,
    };
  });

  scored.sort((a, b) => b.weightedScore - a.weightedScore || a.vendor.localeCompare(b.vendor));
  return scored.map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

function pickProviderRepresentative(
  models: readonly ModelCatalogueEntry[],
  providerMatch: RegExp,
): ModelCatalogueEntry | undefined {
  const candidates = models.filter(
    (m) => providerMatch.test(m.provider) && m.inputPrice !== null && m.outputPrice !== null,
  );
  return candidates.find((m) => /balanced|general|flagship/i.test(m.tier)) ?? candidates[0];
}

export function buildDefaultRfqVendors(
  catalogue: readonly ModelCatalogueEntry[],
): RfqVendorEntry[] {
  const anthropic = pickProviderRepresentative(catalogue, /anthropic/i);
  const openai = pickProviderRepresentative(catalogue, /openai/i);
  const google = pickProviderRepresentative(catalogue, /google/i);
  const openWeight = catalogue.find((m) => m.accessModel !== "proprietary");

  const defaults: RfqVendorEntry[] = [
    {
      id: "rfq-anthropic",
      vendor: anthropic?.provider ?? "Anthropic",
      modelName: anthropic?.name ?? "Claude Sonnet",
      inputPerMtok: anthropic?.inputPrice ?? 3,
      outputPerMtok: anthropic?.outputPrice ?? 15,
      contextTokens: anthropic?.contextTokens ?? 200_000,
      zdrEligible: anthropic?.zdrEligible ?? true,
      notes: "Strong caching economics (5-min & 1-hr TTL) and Bedrock/Vertex EDP availability.",
      scores: { cost: 3.5, caching: 5, compliance: 4.5, latency: 4, context: 4, edp: 5 },
    },
    {
      id: "rfq-openai",
      vendor: openai?.provider ?? "OpenAI",
      modelName: openai?.name ?? "GPT-4.1",
      inputPerMtok: openai?.inputPrice ?? 2,
      outputPerMtok: openai?.outputPrice ?? 8,
      contextTokens: openai?.contextTokens ?? 1_000_000,
      zdrEligible: openai?.zdrEligible ?? true,
      notes: "Automatic prefix caching and Azure PTU / commit burndown support.",
      scores: { cost: 4, caching: 4, compliance: 4, latency: 4.5, context: 5, edp: 5 },
    },
    {
      id: "rfq-google",
      vendor: google?.provider ?? "Google",
      modelName: google?.name ?? "Gemini 2.5 Pro",
      inputPerMtok: google?.inputPrice ?? 1.25,
      outputPerMtok: google?.outputPrice ?? 10,
      contextTokens: google?.contextTokens ?? 1_000_000,
      zdrEligible: google?.zdrEligible ?? true,
      notes: "Competitive long-context economics and Vertex AI GSU commitments.",
      scores: { cost: 4.5, caching: 4, compliance: 4, latency: 4, context: 5, edp: 4.5 },
    },
    {
      id: "rfq-self-hosted",
      vendor: "Self-Hosted / VPC",
      modelName: openWeight?.name ?? "Open-Weight Model",
      inputPerMtok: null,
      outputPerMtok: null,
      contextTokens: openWeight?.contextTokens ?? 128_000,
      zdrEligible: true,
      notes: "No universal hosted token rate; model from GPU, utilization, and ops assumptions.",
      scores: { cost: 4, caching: 3, compliance: 5, latency: 3.5, context: 3.5, edp: 2 },
    },
  ];
  return defaults;
}

export function buildRfqMarkdown(
  ranked: readonly RankedRfqVendor[],
  weights: RfqWeights,
  orgName: string,
): string {
  const norm = normalizeRfqWeights(weights);
  const lines: string[] = [
    `# Vendor RFQ Scorecard — ${orgName || "TokenOps Team"}`,
    "",
    `Generated: ${new Date().toISOString().slice(0, 10)} (100% browser-local assessment)`,
    "",
    "## Evaluation Weights",
    "",
    "| Criterion | Normalized Weight |",
    "| --- | ---: |",
    ...RFQ_CRITERIA.map((c) => `| ${c.label} | ${(norm[c.key] * 100).toFixed(1)}% |`),
    "",
    "## Ranked Matrix",
    "",
    "| Rank | Vendor | Model | Blended $/Mtok (3:1) | ZDR | Score (0–100) | Notes |",
    "| ---: | --- | --- | ---: | :---: | ---: | --- |",
    ...ranked.map((r) => {
      const blended =
        r.blendedPerMtok !== null ? `$${r.blendedPerMtok.toFixed(2)}` : "Self-hosted (N/A)";
      return `| ${r.rank} | ${r.vendor} | ${r.modelName} | ${blended} | ${r.zdrEligible ? "Yes" : "No"} | ${r.weightedScore.toFixed(1)} | ${r.notes.replaceAll("|", "/")} |`;
    }),
  ];
  return lines.join("\n");
}

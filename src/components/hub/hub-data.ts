import pricingData from "../../../data/pricing.json";

export type PricingModel = {
  display_name: string;
  input_per_mtok: number | null;
  output_per_mtok: number | null;
  context_tokens: number;
  tier: string;
};
type PricingDataset = {
  providers: Record<string, { label: string; models: Record<string, PricingModel> }>;
  presets: Record<string, { label: string; premium_model: string; cheap_model: string }>;
};
const dataset = pricingData as PricingDataset;
const formatCtx = (n: number) => (n >= 1_000_000 ? `${n / 1_000_000}M` : `${n / 1_000}K`);
const tierLabel: Record<string, string> = {
  frontier: "Frontier",
  reasoning: "Reasoning",
  mid: "Mid",
  cheap: "Cheap",
};
function modelById(qualifiedId: string): PricingModel {
  const [providerKey, modelKey] = qualifiedId.split("/");
  const model = dataset.providers[providerKey]?.models[modelKey];
  if (!model) throw new Error(`data/pricing.json missing ${qualifiedId}`);
  return model;
}
function hostedPrice(value: number | null, qualifiedId: string): number {
  if (value === null) throw new Error(`${qualifiedId} has no universal hosted token price`);
  return value;
}

export const PRESETS: Record<string, { inp: number; out: number; name: string }> =
  Object.fromEntries(
    Object.entries(dataset.presets).map(([key, preset]) => {
      const premium = modelById(preset.premium_model);
      return [
        key,
        {
          inp: hostedPrice(premium.input_per_mtok, preset.premium_model),
          out: hostedPrice(premium.output_per_mtok, preset.premium_model),
          name: preset.label,
        },
      ];
    }),
  );
export type PresetKey = string;

export const MODELS = Object.entries(dataset.providers).flatMap(([_pk, provider]) =>
  Object.values(provider.models)
    .filter((m) => m.input_per_mtok !== null && m.output_per_mtok !== null)
    .map((m) => ({
      provider: provider.label,
      model: m.display_name,
      inp: m.input_per_mtok ?? 0,
      out: m.output_per_mtok ?? 0,
      ctx: formatCtx(m.context_tokens),
      tier: tierLabel[m.tier] ?? m.tier,
    })),
);

export const CHECKLISTS = [
  { t: "Inventory all LLM API calls across services", l: 1 },
  { t: "Calculate baseline cost per request", l: 1 },
  { t: "Identify top 3 cost drivers", l: 1 },
  { t: "Define tagging schema (team, service, feature, env)", l: 1 },
  { t: "Deploy LLM gateway for centralised logging", l: 2 },
  { t: "Build cost allocation dashboard", l: 2 },
  { t: "Set up daily cost anomaly alerts", l: 2 },
  { t: "Establish token yield rate baseline", l: 2 },
  { t: "Compress highest-volume system prompts", l: 3 },
  { t: "Implement semantic caching for FAQ workloads", l: 3 },
  { t: "Route batch jobs to 50%-cheaper batch API", l: 3 },
  { t: "A/B test model tiering on classification tasks", l: 3 },
  { t: "Assign monthly token budgets to all services", l: 4 },
  { t: "Run monthly cross-team cost review", l: 4 },
  { t: "Include token cost in architecture review process", l: 4 },
  { t: "Transition from showback to chargeback model", l: 4 },
];

export const MATURITY = [
  {
    name: "Ad hoc",
    desc: "No instrumentation. Token costs are a surprise line on the invoice. No tagging, no allocation, no optimization strategy.",
    checks: [
      "No tagging schema",
      "No cost allocation",
      "No token budgets",
      "Single model for all tasks",
    ],
  },
  {
    name: "Instrumented",
    desc: "All API calls are tagged and logged. Costs are allocated by team and service. A dashboard exists. Anomaly alerts are configured.",
    checks: [
      "Tagging schema deployed",
      "Cost dashboard live",
      "Anomaly alerts set",
      "Baseline metrics established",
    ],
  },
  {
    name: "Optimized",
    desc: "Active optimization roadmap. Semantic caching deployed. Model tiering in use. Batch API routes for non-real-time workloads. Token yield tracked.",
    checks: [
      "Caching deployed",
      "Model tiering active",
      "Batch API in use",
      "Prompt compression done",
    ],
  },
  {
    name: "Governed",
    desc: "Token budgets enforced at gateway. Monthly reviews. Chargeback model active. Architecture reviews include cost estimates. Teams self-optimize.",
    checks: [
      "Token budgets enforced",
      "Monthly reviews running",
      "Chargeback model active",
      "Cost-aware culture established",
    ],
  },
];

export const fmt = (n: number) => {
  if (n >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return "$" + (n / 1e3).toFixed(0) + "K";
  return "$" + n.toFixed(0);
};
export const fmtN = (n: number) => {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(0) + "K";
  return n.toFixed(0);
};

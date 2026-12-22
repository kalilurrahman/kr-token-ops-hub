import type { ModelCatalogueEntry } from "@/types/model-economics.types";

export type SpendBand = "under-10k" | "10k-50k" | "50k-250k" | "over-250k";
export type MaturityLevel = "ad-hoc" | "tagged" | "governed";
export type PrimaryWorkload =
  "saas-copilot" | "coding-mcp-agents" | "rag-retrieval" | "batch-extraction";
export type LatencySla = "realtime-sub-2s" | "interactive-5s" | "async-batch";
export type DataSensitivity = "standard" | "zdr-enterprise" | "self-hosted-sovereign";

export interface RoadmapBuilderInput {
  teamName: string;
  monthlySpendBand: SpendBand;
  maturityLevel: MaturityLevel;
  primaryWorkload: PrimaryWorkload;
  zdrRequired: boolean;
}

export interface RoadmapPhasePlan {
  window: "Days 1–30" | "Days 31–60" | "Days 61–90";
  theme: string;
  owner: string;
  targetKpi: string;
  deliverables: string[];
}

export interface RoadmapBuilderResult {
  expectedSavingsBand: string;
  recommendedCadence: string;
  phases: RoadmapPhasePlan[];
  filename: string;
  markdown: string;
}

export const DEFAULT_ROADMAP_INPUT: RoadmapBuilderInput = {
  teamName: "AI Platform Engineering",
  monthlySpendBand: "50k-250k",
  maturityLevel: "ad-hoc",
  primaryWorkload: "coding-mcp-agents",
  zdrRequired: true,
};

const WORKLOAD_LABELS: Record<PrimaryWorkload, string> = {
  "saas-copilot": "B2B SaaS Copilot & Seat-Priced Features",
  "coding-mcp-agents": "Coding & Multi-Step MCP Agents",
  "rag-retrieval": "Enterprise RAG & Knowledge Retrieval",
  "batch-extraction": "High-Volume Document & Async Pipelines",
};

const SPEND_LABELS: Record<SpendBand, string> = {
  "under-10k": "<$10K / month",
  "10k-50k": "$10K – $50K / month",
  "50k-250k": "$50K – $250K / month",
  "over-250k": "$250K+ / month",
};

export function generateRoadmapPlan(input: RoadmapBuilderInput): RoadmapBuilderResult {
  const team = input.teamName.trim() || "AI Platform Team";

  const day30Deliverables: string[] = [];
  if (input.maturityLevel === "ad-hoc") {
    day30Deliverables.push(
      "Deploy OpenTelemetry GenAI + FinOps FOCUS 1.2 request tags (`tenant_id`, `feature_slug`, `model_tier`, `cache_read_tokens`, `reasoning_tokens`).",
      "Route 100% of production LLM traffic through a centralized gateway (LiteLLM / Envoy AI Gateway) with hard monthly and per-tenant spend caps.",
    );
  } else {
    day30Deliverables.push(
      "Audit existing attribution coverage for unattributed retries, hidden thinking tokens, and built-in tool fees (web search / grounding).",
      "Baseline unit cost per resolved outcome and identify the top 3 features driving >60% of monthly token spend.",
    );
  }

  if (input.zdrRequired) {
    day30Deliverables.push(
      "Enforce ZDR-eligible model allowlists at the gateway and enable pre-flight PII/secret redaction on all regulated routes.",
    );
  } else {
    day30Deliverables.push(
      "Stabilize static prompt prefixes (remove dynamic timestamps/UUIDs from system prompt head) and add a GitHub PR cache-regression gate.",
    );
  }

  const day60Deliverables: string[] = [];
  if (input.primaryWorkload === "coding-mcp-agents") {
    day60Deliverables.push(
      "Implement lazy MCP tool discovery and schema pruning to cut per-turn tool-definition token tax by 50–80%.",
      "Cap agent loop turns (`max_turns`), enforce context compaction before the 100K/272K pricing cliffs, and tune thinking effort per step.",
    );
  } else if (input.primaryWorkload === "saas-copilot") {
    day60Deliverables.push(
      "Segment top-5% power users by token COGS per seat; roll out included fair-use caps and metered credit packs.",
      "Introduce a 2-tier model cascade (utility/mid tier default with confidence-gated escalation to frontier).",
    );
  } else if (input.primaryWorkload === "rag-retrieval") {
    day60Deliverables.push(
      "Add hybrid BM25 + cross-encoder reranking to drop context stuffing from top-20 to top-5 chunks before frontier synthesis.",
      "Audit Matryoshka embedding dimensions and add semantic/prefix caching for repeated enterprise corpus queries.",
    );
  } else {
    day60Deliverables.push(
      "Move non-interactive classification and extraction queues to 50%-discounted Batch/Flex APIs with schema-enforced concise outputs.",
      "Replace frontier LLM classifiers with typed decision models or compact open-weight endpoints validated via shadow replay.",
    );
  }

  if (input.monthlySpendBand === "50k-250k" || input.monthlySpendBand === "over-250k") {
    day60Deliverables.push(
      "Stand up automated shadow replay evaluation on 2% of production traffic so cheaper model upgrades ship with quantified quality parity.",
    );
  } else {
    day60Deliverables.push(
      "Publish a lightweight golden eval set (50–100 real prompts) to verify routing and prompt compression changes before deploy.",
    );
  }

  const day90Deliverables: string[] = [
    "Establish a monthly Engineering + Finance TokenOps review using the CFO Unit-Economics Brief (AI COGS % MRR, cost/outcome, cache hit rate).",
    "Configure automated anomaly webhooks (Slack/PagerDuty) for >25% hourly burn spikes and cache-hit-rate drops below 50%.",
  ];

  if (input.monthlySpendBand === "over-250k") {
    day90Deliverables.push(
      "Run 12-month committed-use (PTU) vs. fine-tuned/self-hosted GPU break-even analysis and negotiate enterprise ZDR & volume tiers.",
    );
  } else {
    day90Deliverables.push(
      "Quarterly model-refresh drill: benchmark newly released utility/mid-tier models against current production routes and sunset legacy prompts.",
    );
  }

  const expectedSavingsBand =
    input.maturityLevel === "ad-hoc"
      ? "35% – 55% within 90 days"
      : input.maturityLevel === "tagged"
        ? "25% – 40% within 90 days"
        : "15% – 28% incremental margin lift";

  const recommendedCadence =
    input.monthlySpendBand === "over-250k" || input.monthlySpendBand === "50k-250k"
      ? "Weekly platform triage + monthly CFO/Board unit-economics review"
      : "Bi-weekly engineering optimization check-in + monthly spend review";

  const phases: RoadmapPhasePlan[] = [
    {
      window: "Days 1–30",
      theme: "Instrument, Gateway & Hard Guardrails",
      owner: "Staff Platform Engineer + Security",
      targetKpi: "≥ 95% attributed spend · 0 uncapped endpoints",
      deliverables: day30Deliverables,
    },
    {
      window: "Days 31–60",
      theme: "Workload Optimization & Routing Cascade",
      owner: "AI Platform Lead + Product Engineering",
      targetKpi: "≥ 70% cache hit rate · ≥ 65% utility/mid traffic mix",
      deliverables: day60Deliverables,
    },
    {
      window: "Days 61–90",
      theme: "Automated Governance & Unit-Economics Cadence",
      owner: "Platform Lead + FinOps / CFO",
      targetKpi: `${expectedSavingsBand} · Automated drift & burn alerts`,
      deliverables: day90Deliverables,
    },
  ];

  const slug =
    team
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || "tokenops";

  const markdown = `# ${team} — 30/60/90-Day TokenOps Rollout Plan

- **Spend Band:** ${SPEND_LABELS[input.monthlySpendBand]}
- **Primary Workload:** ${WORKLOAD_LABELS[input.primaryWorkload]}
- **Starting Maturity:** ${input.maturityLevel}
- **ZDR / Compliance Mode:** ${input.zdrRequired ? "Required (Zero Data Retention allowlist)" : "Standard commercial retention"}
- **Target Savings Potential:** ${expectedSavingsBand}
- **Operating Cadence:** ${recommendedCadence}

${phases
  .map(
    (p) => `## ${p.window}: ${p.theme}
- **Owner:** ${p.owner}
- **Exit KPI:** ${p.targetKpi}
${p.deliverables.map((item) => `- [ ] ${item}`).join("\n")}`,
  )
  .join("\n\n")}
`;

  return {
    expectedSavingsBand,
    recommendedCadence,
    phases,
    filename: `${slug}-30-60-90-roadmap.md`,
    markdown,
  };
}

export interface ArchitectureIntakeInput {
  workload: PrimaryWorkload;
  spendBand: SpendBand;
  latencySla: LatencySla;
  dataSensitivity: DataSensitivity;
}

export interface ArchitecturePrescription {
  headline: string;
  primaryRoute: {
    name: string;
    provider: string;
    priceSummary: string;
    rationale: string;
  };
  utilityRoute: {
    name: string;
    provider: string;
    priceSummary: string;
    rationale: string;
  };
  topLevers: string[];
  guardrails: string[];
  calculatorAnchor: string;
  calculatorLabel: string;
  studioSection:
    "router" | "agents" | "margins" | "whatifsimulator" | "piishield" | "policyguardrails";
  studioLabel: string;
}

export const DEFAULT_INTAKE_INPUT: ArchitectureIntakeInput = {
  workload: "coding-mcp-agents",
  spendBand: "50k-250k",
  latencySla: "interactive-5s",
  dataSensitivity: "zdr-enterprise",
};

function formatModelPrice(model: ModelCatalogueEntry): string {
  if (model.inputPrice !== null && model.outputPrice !== null) {
    const cacheNote =
      model.cachedInputPrice !== null ? ` · $${model.cachedInputPrice}/M cached` : "";
    return `$${model.inputPrice}/$${model.outputPrice} per MTok${cacheNote}`;
  }
  if (model.serverlessHostRange) {
    const r = model.serverlessHostRange;
    return `Self-hosted (serverless ~$${r.inputMin}–$${r.inputMax} in / $${r.outputMin}–$${r.outputMax} out)`;
  }
  return "Self-hosted / GPU compute-priced";
}

export function generateArchitecturePrescription(
  input: ArchitectureIntakeInput,
  catalogue: ModelCatalogueEntry[],
): ArchitecturePrescription {
  const findById = (id: string) => catalogue.find((m) => m.id === id);

  let primary: ModelCatalogueEntry | undefined;
  let utility: ModelCatalogueEntry | undefined;

  if (input.dataSensitivity === "self-hosted-sovereign") {
    primary =
      findById("deepseek/deepseek-v4-pro") ??
      findById("meta/llama-4-maverick") ??
      catalogue.find((m) => m.accessModel !== "proprietary");
    utility =
      findById("deepseek/deepseek-v4-flash") ??
      findById("qwen/qwen3-8-flash-next") ??
      findById("mistral/ministral-8b") ??
      primary;
  } else if (input.dataSensitivity === "zdr-enterprise") {
    const zdrHosted = catalogue.filter(
      (m) => m.zdrEligible && m.inputPrice !== null && (m.outputPrice ?? 0) > 0,
    );
    primary =
      (input.workload === "coding-mcp-agents"
        ? (findById("anthropic/claude-sonnet-5-6") ?? findById("openai/gpt-6-3-astra"))
        : (findById("openai/gpt-6-3-astra") ?? findById("anthropic/claude-sonnet-5-6"))) ??
      zdrHosted[0];
    utility =
      (input.latencySla === "realtime-sub-2s"
        ? (findById("openai/gpt-6-luna") ?? findById("anthropic/claude-haiku-5-5"))
        : (findById("anthropic/claude-haiku-5-5") ?? findById("openai/gpt-6-luna"))) ??
      zdrHosted[zdrHosted.length - 1];
  } else {
    primary =
      (input.workload === "rag-retrieval"
        ? (findById("google/gemini-4-carbon") ?? findById("anthropic/claude-sonnet-5-6"))
        : (findById("openai/gpt-6-3-astra") ?? findById("anthropic/claude-sonnet-5-6"))) ??
      catalogue[0];
    utility =
      (input.latencySla === "realtime-sub-2s"
        ? (findById("google/gemini-helium") ?? findById("openai/gpt-6-luna"))
        : (findById("openai/gpt-6-luna") ?? findById("google/gemini-helium"))) ?? catalogue[0];
  }

  const safePrimary = primary ?? catalogue[0];
  const safeUtility = utility ?? safePrimary;

  const topLevers: string[] = [];
  if (input.workload === "coding-mcp-agents") {
    topLevers.push(
      "Lazy MCP tool discovery + JSON schema pruning (cuts per-turn schema overhead 60–85%)",
      "Deterministic static prompt prefix ordering + 5-min/1-hr cache TTL sizing",
      "Compact conversation state before 100K/272K long-context billing cliffs",
      "Tune thinking effort down on lint/extraction sub-steps",
    );
  } else if (input.workload === "saas-copilot") {
    topLevers.push(
      "Route 70%+ of routine copilot turns to the utility tier with confidence escalation",
      "Enforce included fair-use token caps + credit packs for top-5% power users",
      "Stabilize workspace context in the cached prefix head",
      "Stream concise structured outputs with hard max_output_tokens bounds",
    );
  } else if (input.workload === "rag-retrieval") {
    topLevers.push(
      "Pair low-cost dense embeddings + BM25 with a cross-encoder reranker (top-20 → top-5)",
      "Cache shared corpus & policy prefixes to capture 75–90% read discounts",
      "Watch built-in web-search/grounding fees ($10–$35 per 1K calls) on utility queries",
      "Truncate Matryoshka vectors (768–1,024 dims) to cut vector DB RAM 3–4×",
    );
  } else {
    topLevers.push(
      "Route offline queues to 50%-discounted Batch/Flex APIs",
      "Replace generative classifiers with typed decision models (e.g., Jev) or compact open weights",
      "Enforce terse JSON schemas with short keys and zero preamble",
      "Evaluate 12-month fine-tune vs. cached API break-even only above 1M+ monthly calls",
    );
  }

  const guardrails: string[] = [
    input.dataSensitivity === "self-hosted-sovereign"
      ? "Deploy inside VPC on vLLM / SGLang with zero egress to external hosted APIs"
      : input.dataSensitivity === "zdr-enterprise"
        ? "Require enterprise ZDR addendum + gateway-level PII/secret redaction"
        : "Enforce gateway request tagging (OTel GenAI + FOCUS 1.2) by feature and tenant",
    input.spendBand === "over-250k" || input.spendBand === "50k-250k"
      ? "Hard monthly & per-tenant budget caps + automated PR prompt-cache regression gate"
      : "Per-environment daily spend ceiling + Slack burn-rate alert at 80%",
  ];

  let calculatorAnchor = "#saas-margin-stress";
  let calculatorLabel = "Open SaaS Margin Stress Tester";
  let studioSection: ArchitecturePrescription["studioSection"] = "margins";
  let studioLabel = "Open Margin Ledger in Ops Studio";

  if (input.workload === "coding-mcp-agents") {
    calculatorAnchor = "#mcp-fanout";
    calculatorLabel = "Simulate MCP Schema Fan-Out";
    studioSection = "agents";
    studioLabel = "Open Agent & MCP Governance in Studio";
  } else if (input.workload === "rag-retrieval") {
    calculatorAnchor = "#context-cliff";
    calculatorLabel = "Check Long-Context Cliff";
    studioSection = "router";
    studioLabel = "Open Smart Router Lab in Studio";
  } else if (input.workload === "batch-extraction") {
    calculatorAnchor = "#finetune-vs-cache";
    calculatorLabel = "Compare Fine-Tune vs. Cached API";
    studioSection = "whatifsimulator";
    studioLabel = "Open What-If Simulator in Studio";
  }

  if (input.dataSensitivity === "zdr-enterprise" && input.spendBand === "over-250k") {
    studioSection = "policyguardrails";
    studioLabel = "Open Policy Guardrails in Studio";
  }

  const headline = `${WORKLOAD_LABELS[input.workload]} · ${SPEND_LABELS[input.spendBand]}`;

  return {
    headline,
    primaryRoute: {
      name: safePrimary.name,
      provider: safePrimary.provider,
      priceSummary: formatModelPrice(safePrimary),
      rationale:
        input.dataSensitivity === "self-hosted-sovereign"
          ? "High-capability open-weight anchor for sovereign VPC or zero-retention inference."
          : "Primary complex reasoning / synthesis tier with verified ZDR & caching economics.",
    },
    utilityRoute: {
      name: safeUtility.name,
      provider: safeUtility.provider,
      priceSummary: formatModelPrice(safeUtility),
      rationale:
        input.latencySla === "async-batch"
          ? "High-throughput default for batch classification, extraction, and triage."
          : "Fast, low-cost workhorse for 65–80% of traffic before escalating to frontier.",
    },
    topLevers,
    guardrails,
    calculatorAnchor,
    calculatorLabel,
    studioSection,
    studioLabel,
  };
}

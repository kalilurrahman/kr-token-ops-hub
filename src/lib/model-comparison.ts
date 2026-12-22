import type { ModelComparisonEntry } from "@/types/model-comparison.types";

export const MODEL_REVIEW_DATE =
  "22/12/2026 (December additions; earlier briefings retain their own dates)";

export const modelComparisonEntries: ModelComparisonEntry[] = [
  {
    id: "gpt-6-ladder",
    name: "GPT-6.3 Astra and the GPT-6 ladder",
    role: "Current OpenAI flagship and three routing tiers",
    capabilities:
      "Astra for the hardest coding, design and research with persistent reasoning and native audio and video input; Sol, Terra and Luna for professional, everyday and utility work.",
    contextLimit:
      "1.05M window · 922K maximum input · 128K output · whole request reprices above 272K input",
    pricing:
      "Astra $8/$40, Sol $2/$10, Terra $1/$5, Luna $0.10/$0.50 per M input/output. Cache writes are billed; Batch is half, background tiers 30–40% lower.",
    latency:
      "Persistent reasoning can run for up to 24 hours; set token, time and turn ceilings. Fast mode costs twice the standard rate.",
    recommendedUses: [
      "Selective frontier escalation",
      "Tiered routing",
      "High-volume utility work",
      "Deadline-based background jobs",
    ],
    briefingFile: "models/december-2026-model-refresh.md",
    accessModel: "Proprietary",
    deployment: "Hosted API",
    license: "Proprietary",
  },
  {
    id: "claude-5-6",
    name: "Claude Opus 5.6, Sonnet 5.6, Haiku 5.5 and Fable 5.2",
    role: "Current Anthropic portfolio",
    capabilities:
      "Opus 5.6 for long-running agentic coding and knowledge work; Sonnet 5.6 for well-scoped volume; Haiku 5.5 for routing and extraction; Fable 5.2 when Opus fails evaluations.",
    contextLimit: "1M window · 128K output; Haiku 5.5 reprices above 100K-token prompts",
    pricing:
      "Opus $4/$20, Sonnet $2/$10, Haiku from $0.10/$0.50, Fable $8/$40 per M input/output. Cache reads $0.01–$0.20; writes cost 1.25x or 2x input.",
    latency:
      "Adaptive thinking is always on and billed as output; set effort per route. Benchmark full agent runs against your SLO.",
    recommendedUses: [
      "Repository agents",
      "Cached evidence packs",
      "High-volume agent tasks",
      "Classification and routing",
    ],
    briefingFile: "models/december-2026-model-refresh.md",
    accessModel: "Proprietary",
    deployment: "Hosted API / managed cloud",
    license: "Proprietary",
  },
  {
    id: "gemini-helium",
    name: "Gemini Helium and Gemini 4 Carbon",
    role: "Current Google everyday and reasoning routes",
    capabilities:
      "Helium for high-volume agents, parallel subagents and everyday tasks with five thinking levels; Carbon for demanding reasoning and long decode.",
    contextLimit: "Unified 1,048,576-token window; Helium defaults to 64K output per request",
    pricing:
      "Helium $1.50/$7.50, Carbon $4/$20 per M input/output. Batch is half. Gemini 4 cache writes cost 1.25x input from 12/01/2027.",
    latency:
      "Thinking level drives both latency and output tokens. Verify the vendor's reported 40% output-token reduction on your own tasks.",
    recommendedUses: [
      "Coding agents",
      "Parallel subagents",
      "Multimodal documents",
      "Delay-tolerant batch",
    ],
    briefingFile: "models/december-2026-model-refresh.md",
    accessModel: "Proprietary",
    deployment: "Gemini API / Google Cloud",
    license: "Proprietary",
  },
  {
    id: "jev-114",
    name: "Jev 1.14",
    role: "Typed decision model — not a text generator",
    capabilities:
      "Choice, Score, Noul and Box questions over shared state; bounded decisions rather than prose.",
    contextLimit: "64K per request; 32K state plus one question. Experimental 262K opt-in.",
    pricing:
      "$0.042/M input; output tokens uncharged. Include all decision calls, fallbacks and evaluation overhead.",
    latency:
      "Benchmark end-to-end p95, abstention and calibration; no universal latency guarantee.",
    recommendedUses: [
      "Preflight classification",
      "Tool selection",
      "Bounded scoring",
      "Confidence-aware routing",
    ],
    briefingFile: "models/jev-system-one-decision-economics.md",
    accessModel: "Proprietary",
    deployment: "TypeSafe hosted decision API",
    license: "Proprietary",
  },
  {
    id: "gemini-4",
    name: "Gemini 4 Hydrogen / Argon",
    role: "November generation — succeeded by Helium and Carbon",
    capabilities:
      "Hydrogen for efficient everyday coding and agentic workflows; Argon for demanding reasoning. Thinking tokens are billed.",
    contextLimit:
      "Unified 1,048,576 input/output window; 65,536 default synchronous output; long decode shares the window.",
    pricing:
      "Hydrogen $1.50/$7.50 and Argon $4/$20 per M input/output. Helium succeeded Hydrogen on 18/12/2026; Argon requests now route to Carbon.",
    latency:
      "Evaluate p50/p95 including thinking and grounding. Batch/Flex discounts are not interactive latency guarantees.",
    recommendedUses: [
      "Coding agents",
      "Multimodal tasks",
      "Reasoning escalation",
      "Delay-tolerant batch",
    ],
    briefingFile: "models/gemini-4-november-routing.md",
    accessModel: "Proprietary",
    deployment: "Gemini API",
    license: "Proprietary",
  },
  {
    id: "llm-wiki",
    name: "LLM Wiki",
    role: "Maintained knowledge pattern — not a model",
    capabilities:
      "Agent-maintained linked pages with ingest, query and lint operations; combines with source retrieval.",
    contextLimit:
      "Chosen model and retrieved page budget determine limits; no independent context window.",
    pricing:
      "Amortize ingestion, updates, linting and human review against avoided repeated input. Savings are workload-dependent.",
    latency: "Measure query latency separately from asynchronous ingestion and maintenance.",
    recommendedUses: [
      "Stable knowledge",
      "Repeated research",
      "Source-linked synthesis",
      "Knowledge operations",
    ],
    briefingFile: "techniques/llm-wiki-maintained-knowledge.md",
    accessModel: "Framework",
    deployment: "Provider-neutral; preserve original access scope",
    license: "Source and tooling licences apply",
    isFramework: true,
  },
  {
    id: "astra",
    name: "GPT-6 Astra",
    role: "Previous flagship — still listed",
    capabilities:
      "Highest-complexity reasoning, coding, research, tool use, and end-to-end professional work.",
    contextLimit: "1.05M input · 128K output · material price boundary above 272K input",
    pricing:
      "$10/M input · $1/M cached · $50/M output. GPT-6.3 Astra is cheaper at $8/$40; migrate after evaluation.",
    latency:
      "Expect deliberate reasoning. Measure p95 with tools; reserve for high-value work where completion quality outweighs delay.",
    recommendedUses: [
      "Complex research",
      "Hard coding escalations",
      "Gated cybersecurity",
      "Cross-document judgement",
    ],
    briefingFile: "models/openai-gpt-6-astra-tokenops.md",
    accessModel: "Proprietary",
    deployment: "Hosted API",
    license: "Proprietary",
  },
  {
    id: "gpt-56",
    name: "GPT-5.6 portfolio",
    role: "Previous routing ladder — still listed",
    capabilities:
      "Luna for utility work, Terra for balanced generation, and Sol for complex professional tasks.",
    contextLimit: "1.05M input · 128K output · long-context premium above 272K input",
    pricing:
      "Luna $0.20/$1.20, Terra $2/$12, Sol $5/$30 per M input/output. Sol promotion has ended; the GPT-6 ladder is cheaper at every tier.",
    latency:
      "Route for the product SLO: Luna for interactive volume, Terra for balanced work, Sol when additional reasoning is justified.",
    recommendedUses: ["Classification", "Extraction", "Drafting", "Tiered coding and analysis"],
    briefingFile: "models/openai-gpt-5-6-routing-economics.md",
    accessModel: "Proprietary",
    deployment: "Hosted API",
    license: "Proprietary",
  },
  {
    id: "fable",
    name: "Claude Fable 5.1",
    role: "Previous premium agent — still listed",
    capabilities:
      "Demanding coding and knowledge work with unusually strong repeated-context cache economics and compaction.",
    contextLimit: "1M input · 128K output; verify endpoint availability and regional terms",
    pricing:
      "$10/M input · $50/M output · $0.25/M cache reads. Fable 5.2 lists at $8/$40; the cache break-even method is unchanged.",
    latency:
      "No stable public figure in the briefing. Benchmark full agent runs, including tools and compaction, against your SLO.",
    recommendedUses: [
      "Repository agents",
      "Repeated evidence packs",
      "High-value analysis",
      "Stable tool-schema workloads",
    ],
    briefingFile: "models/claude-fable-5-1-cache-economics.md",
    accessModel: "Proprietary",
    deployment: "Hosted API / managed cloud",
    license: "Proprietary",
  },
  {
    id: "gemini",
    name: "Gemini 3.8 Flash",
    role: "Cost-efficient agent workhorse",
    capabilities:
      "Long-horizon coding and agents, multimodal input, built-in tools, tunable thinking, caching, Batch and priority tiers.",
    contextLimit: "1,048,576 input · 65,536 output",
    pricing:
      "Introductory $0.75/M input and $3.75/M output through 31/12/2026; $1.50/$7.50 from 01/01/2027, the same as Gemini Helium.",
    latency:
      "Designed for efficient work, but validate p50/p95 including thinking and tools. Use Batch only for delay-tolerant jobs.",
    recommendedUses: [
      "Agentic workflows",
      "Multimodal context",
      "High-volume coding",
      "Batch enrichment",
    ],
    briefingFile: "models/gemini-3-8-flash-agent-economics.md",
    accessModel: "Proprietary",
    deployment: "Hosted API / managed cloud",
    license: "Proprietary",
  },
  {
    id: "gpt-oss",
    name: "gpt-oss 120B / 20B",
    role: "Permissive self-hosted reasoning",
    capabilities:
      "Downloadable reasoning models for controlled environments, local adaptation, and infrastructure-owned inference.",
    contextLimit: "128K reference context; validate serving engine and quantisation configuration",
    pricing:
      "No universal token price. Calculate accelerator, utilisation, throughput, platform, and operations cost.",
    latency:
      "Hardware, precision, batching, concurrency, and serving engine determine latency; benchmark the deployed stack.",
    recommendedUses: [
      "Private inference",
      "Controlled adaptation",
      "Edge or dedicated serving",
      "Apache-licensed deployments",
    ],
    briefingFile: "models/open-models-tokenops-guide.md",
    accessModel: "Open source",
    deployment: "Self-hosted or third-party inference",
    license: "Apache 2.0",
  },
  {
    id: "deepseek-v4",
    name: "DeepSeek V4 family",
    role: "Large-context open-weight portfolio",
    capabilities:
      "Mixture-of-experts models for high-capability self-hosted or specialist-hosted inference.",
    contextLimit: "1M reference context; validate model-card and serving configuration",
    pricing:
      "Compute-priced when self-hosted; third-party token rates vary by inference provider and region.",
    latency:
      "Depends on active parameters, memory topology, quantisation, batching, and host capacity.",
    recommendedUses: [
      "Sovereign deployment",
      "Large-context analysis",
      "Custom serving",
      "High-volume batch",
    ],
    briefingFile: "models/open-models-tokenops-guide.md",
    accessModel: "Open weight",
    deployment: "Self-hosted or third-party inference",
    license: "DeepSeek model licence",
  },
  {
    id: "llama-4",
    name: "Llama 4 Scout / Maverick",
    role: "Broad-ecosystem open-weight models",
    capabilities:
      "Scout emphasizes very long context; Maverick provides a larger multimodal capability tier.",
    contextLimit: "Scout 10M · Maverick 1M reference context",
    pricing:
      "No universal token price. Hosted rates vary; self-hosted costs depend on the complete serving stack.",
    latency:
      "Benchmark each host and quantisation. Headline context limits do not imply economical full-window operation.",
    recommendedUses: [
      "Long-context retrieval",
      "Multimodal pipelines",
      "Cloud portability",
      "Custom evaluation",
    ],
    briefingFile: "models/open-models-tokenops-guide.md",
    accessModel: "Open weight",
    deployment: "Self-hosted or third-party inference",
    license: "Llama 4 Community License",
  },
  {
    id: "qwen-mistral",
    name: "Qwen and Mistral open families",
    role: "Efficient specialist deployment",
    capabilities:
      "Compact and mixture-of-experts options for multilingual, coding, edge, and throughput-sensitive workloads.",
    contextLimit: "Model-specific; verify exact model card, licence, and serving configuration",
    pricing:
      "No universal token price for downloaded weights. Compare measured accepted-output cost, not parameter count alone.",
    latency:
      "Smaller active footprints can improve throughput, but quality gates and hardware fit determine the useful result.",
    recommendedUses: [
      "Multilingual workloads",
      "Edge inference",
      "Coding assistants",
      "Cost-sensitive batch",
    ],
    briefingFile: "models/open-models-tokenops-guide.md",
    accessModel: "Open weight",
    deployment: "Self-hosted or third-party inference",
    license: "Model-specific; verify card",
  },
  {
    id: "routing-playbook",
    name: "Frontier routing playbook",
    role: "Decision framework — not a model",
    capabilities:
      "Five-route governance framework spanning utility, balanced, long-context, agentic, and frontier work.",
    contextLimit:
      "Not applicable. Enforces workload-specific context admission and budget thresholds.",
    pricing:
      "Normalizes input, cache, reasoning/output, tool, retry, fallback, regional, and priority costs across providers.",
    latency:
      "Requires per-route p50/p95, retry, timeout, and failover evidence instead of relying on provider claims.",
    recommendedUses: [
      "Portfolio design",
      "Governance",
      "Evaluation planning",
      "Procurement and telemetry",
    ],
    briefingFile: "models/frontier-model-routing-playbook-september-2026.md",
    accessModel: "Framework",
    deployment: "Provider-neutral",
    license: "Not applicable",
    isFramework: true,
  },
];

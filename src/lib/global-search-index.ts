import { readerEntries } from "@/lib/reader-catalog";
import { modelCatalogue, multimodalCatalogue } from "@/tokenops/data";
import type { NavSection } from "../../tokenops_v2/src/types/tokenops";

export interface GlobalCalculatorEntry {
  id: string;
  label: string;
  keywords: string;
  hash?: string;
}

export const GLOBAL_CALCULATORS: readonly GlobalCalculatorEntry[] = [
  {
    id: "blended-savings",
    label: "Blended Savings & Payback Calculator",
    keywords: "savings caching batch routing roi payback",
  },
  {
    id: "reasoning-tax",
    label: "Reasoning & Thinking-Token Tax",
    keywords: "thinking reasoning hidden output effort o1 claude sonnet gemini",
    hash: "reasoning-tax",
  },
  {
    id: "context-cliff",
    label: "Long-Context Cliff Simulator (100K/200K/272K)",
    keywords: "cliff long context repricing compaction threshold",
    hash: "context-cliff",
  },
  {
    id: "cache-ttl",
    label: "Prompt Cache TTL Break-Even (5-min vs 1-hr)",
    keywords: "cache write surcharge ttl break even anthropic",
    hash: "cache-ttl",
  },
  {
    id: "saas-margin-stress",
    label: "SaaS AI Margin & Power-User Stress Tester",
    keywords: "saas margin power user top 5% seat pricing fair use credit pack",
    hash: "saas-margin-stress",
  },
  {
    id: "mcp-fanout",
    label: "MCP Schema Tax & Multi-Agent Fan-Out Simulator",
    keywords: "mcp tool schema json fanout sub agent lazy discovery",
    hash: "mcp-fanout",
  },
  {
    id: "finetune-vs-cache",
    label: "Fine-Tuning vs. Prompt-Caching 12-Month Break-Even",
    keywords: "fine tuning sft gpu dedicated vs prompt caching tco",
    hash: "finetune-vs-cache",
  },
  {
    id: "voice-realtime",
    label: "Voice & Realtime Audio Agent Economics",
    keywords: "voice realtime audio speech vad stt tts cascade live",
    hash: "voice-realtime",
  },
  {
    id: "semantic-cache",
    label: "Semantic Caching vs. Exact-Match Hit-Rate Simulator",
    keywords: "semantic cache vector exact match embedding hit rate rework",
    hash: "semantic-cache",
  },
  {
    id: "structured-output",
    label: "Structured-Output JSON Schema & Retry Calculator",
    keywords: "structured output json schema retry overhead constrained decoding",
    hash: "structured-output",
  },
  {
    id: "vision-pdf",
    label: "Vision, PDF Page-to-Token & Hybrid OCR Router",
    keywords: "vision pdf ocr image tiles document pages multimodal",
    hash: "vision-pdf",
  },
  {
    id: "gpu-tco",
    label: "Self-Hosted GPU Cluster vs. Hosted API Break-Even",
    keywords: "gpu h100 h200 b200 self hosted open weight break even tco cluster",
    hash: "gpu-tco",
  },
  {
    id: "cascade-tuner",
    label: "Confidence-Threshold Cascade Routing Tuner",
    keywords: "cascade threshold escalation frontier judge verifier routing",
    hash: "cascade-tuner",
  },
  {
    id: "rag-reranker-tco",
    label: "RAG Chunking, Vector Churn & Reranker TCO Simulator",
    keywords: "rag chunk overlap embedding churn vector db reranker top k",
    hash: "rag-reranker-tco",
  },
  {
    id: "ptu-capacity",
    label: "PTU / GSU vs. PayGo Diurnal Capacity & Spillover Planner",
    keywords: "ptu gsu bedrock provisioned throughput diurnal spillover burst tpm 429 capacity",
    hash: "ptu-capacity",
  },
  {
    id: "saas-tier-designer",
    label: "SaaS Tier, Credit-Pack & Gross-Margin Designer",
    keywords: "saas tier seat pricing credit pack top up overage gross margin power user",
    hash: "saas-tier-designer",
  },
  {
    id: "eval-suite-cost",
    label: "LLM-as-a-Judge & CI Eval Suite Spend Estimator",
    keywords: "eval judge llm ci pr nightly golden set sampling cascade quality",
    hash: "eval-suite-cost",
  },
  {
    id: "finetune-crossover",
    label: "Fine-Tuning vs. Prompt-Caching Cumulative Crossover Chart",
    keywords: "fine tuning sft lora prompt caching paygo crossover 18 month tco retrain",
    hash: "finetune-crossover",
  },
  {
    id: "kv-cache-sizer",
    label: "KV-Cache VRAM, Quantization & Concurrency Hardware Sizer",
    keywords: "kv cache vram quantization fp8 int4 awq concurrency h100 h200 b200 mi300x",
    hash: "kv-cache-sizer",
  },
  {
    id: "gateway-resilience",
    label: "AI Gateway Failover, 429 Retry-Storm & Latency SLO Simulator",
    keywords: "gateway failover 429 retry storm circuit breaker latency slo penalty timeout",
    hash: "gateway-resilience",
  },
  {
    id: "cache-warmup-sim",
    label: "Cache TTL Arrival-Pattern & Keep-Alive Ping ROI Simulator",
    keywords: "cache ttl warmup keep alive ping diurnal arrival shard expiry 5m 1h",
    hash: "cache-warmup-sim",
  },
  {
    id: "coding-agent-roi",
    label: "Coding Agent Seat vs. API BYOK ROI Calculator",
    keywords: "coding agent cursor claude code flat seat byok cohort hybrid",
    hash: "coding-agent-roi",
  },
  {
    id: "media-generation-cost",
    label: "Image, Video & Neural TTS Media Generation Cost Estimator",
    keywords: "image video veo sora imagen tts neural audio cdn cache draft preview media",
    hash: "media-generation-cost",
  },
];

export interface GlobalStudioModule {
  section: NavSection;
  label: string;
  category: string;
}

export const GLOBAL_STUDIO_MODULES: readonly GlobalStudioModule[] = [
  { section: "overview", label: "Executive FinOps Overview", category: "FinOps" },
  { section: "audit", label: "30-Day Token Waste Audit", category: "Optimization" },
  { section: "router", label: "Gateway & Smart Router Lab", category: "Platform" },
  { section: "agents", label: "Agent & MCP Governance", category: "Platform" },
  { section: "failover", label: "Multi-Provider Failover & SLA", category: "Platform" },
  { section: "incidentresponse", label: "Token Incident Response", category: "Operations" },
  { section: "benchmark", label: "Model Price-Performance Benchmark", category: "Models" },
  { section: "shadowbenchmark", label: "Shadow Traffic Benchmark", category: "Platform" },
  { section: "replay", label: "Shadow Replay Quality Lab", category: "Platform" },
  { section: "prompts", label: "Prompt Registry & Canaries", category: "Platform" },
  { section: "finetuning", label: "Fine-Tuning ROI Workbench", category: "Models" },
  { section: "margins", label: "Customer & Tenant Margin Ledger", category: "FinOps" },
  { section: "chargeback", label: "Department Chargeback & Showback", category: "FinOps" },
  { section: "chargebackapi", label: "Chargeback Export API", category: "FinOps" },
  { section: "finopsconnector", label: "FOCUS 1.2 FinOps Connector", category: "FinOps" },
  { section: "capacity", label: "PTU & Capacity Planner", category: "FinOps" },
  { section: "trust", label: "AI Trust & Risk Posture", category: "Security" },
  { section: "compliance", label: "Compliance & Residency Controls", category: "Security" },
  { section: "complianceexport", label: "Auditor Compliance Export", category: "Security" },
  { section: "piishield", label: "PII & Secret Redaction Shield", category: "Security" },
  { section: "securitykeys", label: "Virtual API Keys & Quotas", category: "Security" },
  { section: "auditlog", label: "Immutable Governance Audit Log", category: "Security" },
  { section: "anomalydetection", label: "Spend & Burn Anomaly Detection", category: "Operations" },
  { section: "livetracing", label: "Live Trace & Span Explorer", category: "Operations" },
  { section: "latency", label: "Latency & TTFT Telemetry", category: "Operations" },
  { section: "drift", label: "Quality & Cost Drift Monitor", category: "Operations" },
  { section: "insights", label: "Automated Optimization Insights", category: "Optimization" },
  { section: "enterprisesso", label: "Enterprise SSO & RBAC Policy", category: "Security" },
  { section: "ecosystembench", label: "Ecosystem Model Leaderboard", category: "Models" },
  { section: "policyguardrails", label: "Policy-as-Code Guardrails", category: "Security" },
  {
    section: "providerreconciliation",
    label: "Provider Invoice Reconciliation",
    category: "FinOps",
  },
  { section: "revenueattribution", label: "AI Revenue & Outcome Attribution", category: "FinOps" },
  { section: "compliancesandbox", label: "ZDR Compliance Sandbox", category: "Security" },
  { section: "executivesummary", label: "Executive Board Summary", category: "FinOps" },
  {
    section: "providerreliability",
    label: "Provider Reliability & Uptime",
    category: "Operations",
  },
  { section: "whatifsimulator", label: "What-If Cost & Margin Simulator", category: "FinOps" },
  { section: "weeklysummary", label: "Weekly TokenOps Digest", category: "Operations" },
  { section: "budgetwebhooks", label: "Budget Webhooks & Alerts", category: "Operations" },
  { section: "driftheatmap", label: "Prompt & Model Drift Heatmap", category: "Operations" },
  { section: "roadmap", label: "Studio Rollout Roadmap", category: "Operations" },
];

export const GLOBAL_MODELS = [
  ...modelCatalogue.map((m) => ({
    id: m.id,
    label: m.name,
    subtitle: `${m.provider} · ${m.accessModel}`,
  })),
  ...multimodalCatalogue.map((m) => ({
    id: m.id,
    label: m.name,
    subtitle: `${m.provider} · ${m.modality}`,
  })),
];

export const GLOBAL_LIBRARY_DOCS = readerEntries.map((doc) => ({
  readPath: doc.readPath,
  title: doc.title,
  category: doc.category,
  desc: doc.desc,
}));

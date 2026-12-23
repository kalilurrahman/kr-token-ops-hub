export type NavSection =
  | "overview"
  | "audit"
  | "router"
  | "agents"
  | "failover"
  | "incidentresponse"
  | "benchmark"
  | "shadowbenchmark"
  | "replay"
  | "prompts"
  | "finetuning"
  | "margins"
  | "chargeback"
  | "chargebackapi"
  | "finopsconnector"
  | "capacity"
  | "trust"
  | "compliance"
  | "complianceexport"
  | "piishield"
  | "securitykeys"
  | "auditlog"
  | "anomalydetection"
  | "livetracing"
  | "latency"
  | "drift"
  | "insights"
  | "enterprisesso"
  | "ecosystembench"
  | "policyguardrails"
  | "providerreconciliation"
  | "revenueattribution"
  | "compliancesandbox"
  | "executivesummary"
  | "providerreliability"
  | "whatifsimulator"
  | "weeklysummary"
  | "budgetwebhooks"
  | "driftheatmap"
  | "roadmap";

export type EnvironmentFilter = "all" | "production" | "staging";
export type TimeframeFilter = "7d" | "30d" | "90d";

export interface ModelSpec {
  id: string;
  name: string;
  provider: "OpenAI" | "Anthropic" | "Google" | "Groq";
  tier: "Frontier" | "Balanced" | "Economy";
  inputPer1M: number;
  outputPer1M: number;
  cachedInputPer1M: number;
  avgLatencyMs: number;
}

export interface FeaturePolicy {
  id: string;
  featureName: string;
  workflowType:
    "Classification" | "Extraction" | "Summarization" | "Agent Reasoning" | "RAG Support";
  environment: "production" | "staging";
  monthlyCalls: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  baselineModelId: string;
  targetModelId: string;
  smartRoutingEnabled: boolean;
  semanticCacheEnabled: boolean;
  cacheThreshold: number;
  prefixCacheEnabled: boolean;
  batchOffloadEnabled: boolean;
  schemaGuardrail: boolean;
  unitMetricLabel: string;
  qualityParityPct: number;
}

export interface CustomerMarginRow {
  id: string;
  companyName: string;
  planName: "Starter ($99)" | "Pro ($299)" | "Business ($799)";
  mrrUsd: number;
  monthlyCalls: number;
  aiSpendUsd: number;
  blockedLoopSpendUsd: number;
  topFeature: string;
  throttled: boolean;
}

export interface AuditLineItem {
  provider: string;
  model: string;
  feature: string;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  spendUsd: number;
}

export interface ShadowCandidateResult {
  modelId: string;
  modelName: string;
  provider: string;
  tier: "Frontier" | "Balanced" | "Economy";
  schemaPassPct: number;
  qualityParityPct: number;
  p95LatencyMs: number;
  monthlyCostUsd: number;
  savingsPct: number;
  sampleOutput: string;
  verdict: "Recommended" | "Viable" | "Too Risky" | "Baseline";
}

export interface PromptVersionRecord {
  id: string;
  featureId: string;
  featureName: string;
  activeVersion: string;
  canaryVersion: string;
  canaryTrafficPct: number;
  unoptimizedTokens: number;
  optimizedTokens: number;
  prefixCacheHitPct: number;
  unoptimizedPrompt: string;
  optimizedPrompt: string;
  prNumber: string;
  prTitle: string;
  prAuthor: string;
  schemaPassRate: number;
}

export interface EcosystemPlaybook {
  id: string;
  sourceProduct: string;
  title: string;
  targetWorkflow: FeaturePolicy["workflowType"];
  summary: string;
  estimatedSavingsPct: string;
  recommendedTargetModelId: string;
  enableSemanticCache: boolean;
  enablePrefixCache: boolean;
  enableBatch: boolean;
}

export interface RoadmapPhase {
  id: string;
  phaseLabel: string;
  weeks: string;
  title: string;
  objective: string;
  architectureFocus: string[];
  deliverables: string[];
  exitCriteria: string;
}

export interface ScenarioPreset {
  id: string;
  companyName: string;
  segment: string;
  description: string;
  features: FeaturePolicy[];
  customers: CustomerMarginRow[];
}

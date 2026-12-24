/**
 * Curated catalog of high-value Atlas tools users can pin into the
 * cross-app Pinned Favorites Quick-Launch Bar.
 */

export interface FavoriteToolEntry {
  id: string;
  label: string;
  group: "Optimize" | "Calculate" | "Monitor" | "Govern";
  to: string;
  hash?: string;
  search?: Record<string, string>;
}

export const FAVORITE_TOOL_CATALOG: readonly FavoriteToolEntry[] = [
  {
    id: "trace-debugger",
    label: "Trace Debugger",
    group: "Monitor",
    to: "/token-tracker",
    hash: "trace-debugger",
  },
  {
    id: "tenant-heatmap",
    label: "Tenant Margin Heatmap",
    group: "Monitor",
    to: "/dashboard",
    hash: "tenant-margin-heatmap",
  },
  {
    id: "cloud-commit",
    label: "EDP / MACC Optimizer",
    group: "Monitor",
    to: "/dashboard",
    hash: "cloud-commit-optimizer",
  },
  {
    id: "variance-bridge",
    label: "Variance Bridge",
    group: "Monitor",
    to: "/dashboard",
    hash: "variance-bridge",
  },
  {
    id: "forecast-bands",
    label: "P10–P90 Forecast",
    group: "Monitor",
    to: "/dashboard",
    hash: "budget-forecast-bands",
  },
  {
    id: "gateway-resilience",
    label: "Gateway Resilience",
    group: "Calculate",
    to: "/calculator",
    hash: "gateway-resilience",
  },
  {
    id: "cache-warmup",
    label: "Cache Warmup Lab",
    group: "Calculate",
    to: "/calculator",
    hash: "cache-warmup-sim",
  },
  {
    id: "eval-suite-cost",
    label: "CI Eval Suite Cost",
    group: "Calculate",
    to: "/calculator",
    hash: "eval-suite-cost",
  },
  {
    id: "finetune-crossover",
    label: "Fine-Tune Crossover",
    group: "Calculate",
    to: "/calculator",
    hash: "finetune-crossover",
  },
  {
    id: "kv-cache-sizer",
    label: "KV-Cache VRAM Sizer",
    group: "Calculate",
    to: "/calculator",
    hash: "kv-cache-sizer",
  },
  {
    id: "saas-tier-designer",
    label: "SaaS Margin Designer",
    group: "Calculate",
    to: "/calculator",
    hash: "saas-tier-designer",
  },
  {
    id: "payload-compaction",
    label: "Payload Compaction",
    group: "Optimize",
    to: "/optimize",
    hash: "payload-compaction",
  },
  {
    id: "memory-compaction",
    label: "Agent Memory Curve",
    group: "Optimize",
    to: "/optimize",
    hash: "memory-compaction",
  },
  {
    id: "mcp-auditor",
    label: "MCP Bloat Auditor",
    group: "Optimize",
    to: "/optimize",
    hash: "mcp-auditor",
  },
  {
    id: "prompt-tokenizer",
    label: "Prompt Tokenizer",
    group: "Optimize",
    to: "/optimize",
    hash: "prompt-tokenizer",
  },
  {
    id: "showback",
    label: "Showback Allocation",
    group: "Govern",
    to: "/governance",
    search: { tab: "showback" },
  },
  {
    id: "contracts",
    label: "Contract & SLA Audit",
    group: "Govern",
    to: "/governance",
    search: { tab: "contracts" },
  },
  {
    id: "board-packet",
    label: "Board Packet Builder",
    group: "Govern",
    to: "/governance",
    search: { tab: "packet" },
  },
  {
    id: "prompt-linter",
    label: "Prompt & MCP Linter",
    group: "Govern",
    to: "/governance",
    search: { tab: "linter" },
  },
  {
    id: "pareto-eval",
    label: "Pareto Eval Matrix",
    group: "Govern",
    to: "/models",
    search: { tab: "eval" },
  },
  {
    id: "coding-agent-roi",
    label: "Coding Agent Seat vs. BYOK",
    group: "Calculate",
    to: "/calculator",
    hash: "coding-agent-roi",
  },
  {
    id: "media-generation-cost",
    label: "Image/Video/TTS Estimator",
    group: "Calculate",
    to: "/calculator",
    hash: "media-generation-cost",
  },
  {
    id: "telemetry-tags",
    label: "Telemetry Tag Auditor",
    group: "Govern",
    to: "/governance",
    search: { tab: "tags" },
  },
  {
    id: "prompt-sanitizer",
    label: "PII & Cost Sanitizer",
    group: "Govern",
    to: "/governance",
    search: { tab: "sanitizer" },
  },
  {
    id: "deploy-config-generator",
    label: "Config, CI & OTel SDK",
    group: "Govern",
    to: "/governance",
    search: { tab: "deploy" },
  },
  {
    id: "counterfactual-replay",
    label: "Counterfactual Replay",
    group: "Monitor",
    to: "/token-tracker",
    hash: "counterfactual-replay",
  },
  {
    id: "agent-dag-modeler",
    label: "Multi-Agent DAG Modeler",
    group: "Optimize",
    to: "/optimize",
    hash: "agent-dag-modeler",
  },
];

export const DEFAULT_FAVORITE_TOOL_IDS: readonly string[] = [
  "deploy-config-generator",
  "counterfactual-replay",
  "agent-dag-modeler",
  "trace-debugger",
  "tenant-heatmap",
];

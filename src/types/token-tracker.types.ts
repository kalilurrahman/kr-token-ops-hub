export interface TokenUsage {
  input: number;
  cachedInput: number;
  output: number;
}

export type TokenRunSource = "manual" | "trace-adviser";
export type BaselineMode = "per-run" | "previous-run" | "workload";

export interface WorkloadBaseline {
  workload: string;
  usage: TokenUsage;
  costUsd: number;
  updatedAt: string;
}

export interface TokenRun {
  id: string;
  name: string;
  workload: string;
  runDate: string;
  model: string;
  actual: TokenUsage;
  baseline: TokenUsage;
  actualCostUsd: number;
  baselineCostUsd: number;
  baselineMode: BaselineMode;
  baselineReference?: string;
  initiativeId?: string;
  controls: string;
  findings: string;
  source: TokenRunSource;
  createdAt: string;
  updatedAt: string;
}

export interface TrackerSummary {
  runs: number;
  actualTokens: number;
  baselineTokens: number;
  savedTokens: number;
  actualCostUsd: number;
  baselineCostUsd: number;
  savingsUsd: number;
  savingsPercent: number | null;
}

export interface TrackerTrendPoint {
  id: string;
  label: string;
  runDate: string;
  actualTokens: number;
  baselineTokens: number;
  actualCostUsd: number;
  baselineCostUsd: number;
  cumulativeSavingsUsd: number;
  cumulativeSavedTokens: number;
}

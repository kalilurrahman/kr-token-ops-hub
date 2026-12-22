export interface ServerlessHostRange {
  inputMin: number;
  inputMax: number;
  outputMin: number;
  outputMax: number;
  hosts: string[];
  note: string;
}

export interface EmbeddingCatalogueEntry {
  id: string;
  provider: string;
  name: string;
  category: "embedding" | "reranker";
  rateUsd: number;
  unit: string;
  dimensions: string;
  contextTokens: number;
  verifiedDate: string;
  notes: string;
}

export interface GroundingToolEntry {
  id: string;
  provider: string;
  name: string;
  rateUsd: number;
  unit: string;
  verifiedDate: string;
  notes: string;
}

export type MultimodalModality = "voice-realtime" | "speech-pipeline" | "vision-pdf" | "media-gen";

export interface MultimodalRateEntry {
  id: string;
  provider: string;
  name: string;
  modality: MultimodalModality;
  primaryRateUsd: number;
  secondaryRateUsd: number;
  unit: string;
  costDriver: string;
  verifiedDate: string;
  notes: string;
}

export interface ModelCatalogueEntry {
  id: string;
  provider: string;
  name: string;
  inputPrice: number | null;
  cachedInputPrice: number | null;
  cacheWriteShortPrice: number | null;
  cacheWriteLongPrice: number | null;
  cacheWriteShortLabel: string | null;
  cacheWriteLongLabel: string | null;
  outputPrice: number | null;
  contextTokens: number;
  longContextThreshold: number | null;
  longContextInputPrice: number | null;
  longContextOutputPrice: number | null;
  thinkingAlwaysOn: boolean;
  zdrEligible: boolean;
  promoExpires: string | null;
  serverlessHostRange: ServerlessHostRange | null;
  tier: string;
  accessModel: "proprietary" | "open-weight" | "open-source";
  deployment: string;
  license: string;
  verifiedDate: string;
  verifiedUrl: string;
  notes: string;
}

export interface SelfHostedEconomicsInput {
  accelerators: number;
  acceleratorHourlyCost: number;
  utilizationPercent: number;
  throughputTokensPerSecond: number;
  monthlyOperationsCost: number;
  monthlyPlatformCost: number;
  hostedInputPrice: number;
  hostedOutputPrice: number;
  inputSharePercent: number;
}

export interface SelfHostedEconomicsResult {
  monthlyInfrastructureCost: number;
  effectiveMillionTokensPerMonth: number;
  selfHostedCostPerMillion: number;
  hostedBlendedCostPerMillion: number;
  breakEvenMillionTokens: number | null;
  monthlyCostAtCapacityHosted: number;
  monthlySavingsAtCapacity: number;
}

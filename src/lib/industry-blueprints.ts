import type { WorkspaceProfile } from "@/lib/workspace-context";

export interface IndustryBlueprint {
  id: string;
  label: string;
  summary: string;
  profilePatch: Partial<WorkspaceProfile>;
}

export const INDUSTRY_BLUEPRINTS: readonly IndustryBlueprint[] = [
  {
    id: "saas-copilot",
    label: "B2B SaaS Copilot",
    summary: "$62K/mo · seat-priced · fair-use cap focus · ZDR optional",
    profilePatch: {
      orgName: "NovaCloud Copilot",
      monthlyAiSpendUsd: 62_000,
      monthlyAiBudgetUsd: 55_000,
      cacheHitRatePct: 58,
      primaryWorkload: "saas-copilot",
      spendBand: "50k-250k",
      latencySla: "interactive-5s",
      dataSensitivity: "standard",
      zdrRequired: false,
      maturityScores: { visibility: 3, caching: 2, routing: 2, governance: 2, economics: 1 },
      adoptedPatternIds: ["prompt-caching-prefix", "output-schema-caps"],
    },
  },
  {
    id: "agentic-coding",
    label: "Agentic Coding Platform",
    summary: "$145K/mo · heavy MCP tool fan-out · context-cliff risk · ZDR on",
    profilePatch: {
      orgName: "ForgeDev Agents",
      monthlyAiSpendUsd: 145_000,
      monthlyAiBudgetUsd: 120_000,
      cacheHitRatePct: 72,
      primaryWorkload: "coding-mcp-agents",
      spendBand: "50k-250k",
      latencySla: "interactive-5s",
      dataSensitivity: "zdr-enterprise",
      zdrRequired: true,
      maturityScores: { visibility: 3, caching: 3, routing: 2, governance: 2, economics: 2 },
      adoptedPatternIds: ["prompt-caching-prefix", "retry-loop-circuit-breaker"],
    },
  },
  {
    id: "enterprise-rag",
    label: "Regulated Healthcare RAG",
    summary: "$88K/mo · strict ZDR + PII redaction · rerank & OCR routing",
    profilePatch: {
      orgName: "MedVault Clinical AI",
      monthlyAiSpendUsd: 88_000,
      monthlyAiBudgetUsd: 90_000,
      cacheHitRatePct: 68,
      primaryWorkload: "rag-retrieval",
      spendBand: "50k-250k",
      latencySla: "interactive-5s",
      dataSensitivity: "zdr-enterprise",
      zdrRequired: true,
      maturityScores: { visibility: 4, caching: 3, routing: 2, governance: 4, economics: 2 },
      adoptedPatternIds: ["prompt-caching-prefix", "rerank-top-k-trimming", "hybrid-ocr-vision"],
    },
  },
  {
    id: "voice-support",
    label: "High-Volume Voice Support",
    summary: "$290K/mo · realtime audio + VAD · cascaded STT/LLM/TTS fallback",
    profilePatch: {
      orgName: "PulseCare Voice AI",
      monthlyAiSpendUsd: 290_000,
      monthlyAiBudgetUsd: 240_000,
      cacheHitRatePct: 49,
      primaryWorkload: "batch-extraction",
      spendBand: "over-250k",
      latencySla: "realtime-sub-2s",
      dataSensitivity: "zdr-enterprise",
      zdrRequired: true,
      maturityScores: { visibility: 2, caching: 2, routing: 1, governance: 3, economics: 2 },
      adoptedPatternIds: ["output-schema-caps", "retry-loop-circuit-breaker"],
    },
  },
];

export function findIndustryBlueprint(id: string): IndustryBlueprint | undefined {
  return INDUSTRY_BLUEPRINTS.find((bp) => bp.id === id);
}

import type { MaturityLevel } from "@/lib/roadmap-wizard";

export type MaturityPillarId = "visibility" | "caching" | "routing" | "governance" | "economics";

export type MaturityScores = Record<MaturityPillarId, number>;

export interface MaturityPillarSpec {
  id: MaturityPillarId;
  title: string;
  shortLabel: string;
  levels: readonly [string, string, string, string, string];
  remediation: string;
  targetHref: string;
  targetLabel: string;
}

export const DEFAULT_MATURITY_SCORES: MaturityScores = {
  visibility: 2,
  caching: 2,
  routing: 2,
  governance: 2,
  economics: 2,
};

export const MATURITY_PILLARS: readonly MaturityPillarSpec[] = [
  {
    id: "visibility",
    title: "Telemetry & Spend Attribution",
    shortLabel: "Visibility",
    levels: [
      "1 — Monthly provider invoices only; no per-feature attribution",
      "2 — Basic gateway logs by model, missing retries & thinking tokens",
      "3 — OTel GenAI + FOCUS 1.2 tags by tenant, feature, and cache hit",
      "4 — Automated cost-per-resolved-outcome dashboards & anomaly alerts",
      "5 — Real-time trace-to-margin ledger with automated waste detection",
    ],
    remediation:
      "Deploy OTel GenAI + FOCUS 1.2 attribution tags on every gateway call and capture hidden reasoning tokens, retries, and tool fees.",
    targetHref: "/token-tracker",
    targetLabel: "Import Usage & Inspect Traces",
  },
  {
    id: "caching",
    title: "Caching & Prefix Hygiene",
    shortLabel: "Caching",
    levels: [
      "1 — No prompt caching; dynamic timestamps/UUIDs break prefixes",
      "2 — Opportunistic implicit caching (<35% hit rate)",
      "3 — Deterministic static prefix ordering & explicit cache breakpoints",
      "4 — >70% hit rate with TTL break-even tuning & PR cache gates",
      "5 — Continuous prefix/MCP schema pruning & automated hit-rate SLOs",
    ],
    remediation:
      "Freeze static system instructions and MCP tool schemas at the prompt head, remove per-turn timestamps, and enforce a GitHub PR cache-regression gate.",
    targetHref: "/governance",
    targetLabel: "Lint Prompt Prefix & Generate PR Gate",
  },
  {
    id: "routing",
    title: "Model Routing & Quality Evals",
    shortLabel: "Routing",
    levels: [
      "1 — Single flagship model hardcoded across all tasks",
      "2 — Manual model selection by team without formal evals",
      "3 — Two-tier utility/frontier cascade with reasoning effort caps",
      "4 — Automated shadow replay evals validating cheaper model upgrades",
      "5 — Confidence-gated multi-provider router + batch/typed-decision offload",
    ],
    remediation:
      "Move 65–80% of classification, extraction, and triage calls to utility models or Batch APIs, validated via 2% production shadow replay.",
    targetHref: "/calculator#reasoning-tax",
    targetLabel: "Model Routing & Reasoning Calculators",
  },
  {
    id: "governance",
    title: "Governance, Caps & ZDR",
    shortLabel: "Governance",
    levels: [
      "1 — Direct provider API keys in services; no spend caps",
      "2 — Shared API gateway with soft email alerts only",
      "3 — Hard monthly/per-tenant caps, agent loop limits & ZDR allowlists",
      "4 — Policy-as-Code in Git (LiteLLM/Envoy) + gateway PII redaction",
      "5 — Zero-trust multi-tenant enforcement with automated circuit breakers",
    ],
    remediation:
      "Enforce hard monthly and per-tenant spend ceilings, cap agent loop turns, compact contexts before 100K/272K cliffs, and restrict regulated traffic to ZDR routes.",
    targetHref: "/governance",
    targetLabel: "Export Policy-as-Code Configs",
  },
  {
    id: "economics",
    title: "SaaS Unit Economics & Cadence",
    shortLabel: "Unit Economics",
    levels: [
      "1 — Flat-rate AI pricing; unknown power-user margin drag",
      "2 — Blended AI COGS estimated quarterly in spreadsheets",
      "3 — Cohort-level AI COGS % MRR tracked with top-5% outlier visibility",
      "4 — Fair-use caps + metered credit packs + monthly Eng/CFO QBR",
      "5 — Live per-tenant gross margin guardrails & automated pricing telemetry",
    ],
    remediation:
      "Stress-test top-5% power-user margin erosion, introduce included fair-use token limits with credit packs, and run a monthly Engineering + CFO unit-economics brief.",
    targetHref: "/calculator#saas-margin-stress",
    targetLabel: "Stress-Test SaaS Margins",
  },
];

export interface MaturityEvaluation {
  averageScore: number;
  levelNumber: 1 | 2 | 3 | 4 | 5;
  levelLabel: string;
  roadmapMaturityLevel: MaturityLevel;
  estimatedSavingsPotential: string;
  topGaps: (MaturityPillarSpec & { score: number })[];
  markdown: string;
  filename: string;
}

export function clampPillarScore(value: number): number {
  if (!Number.isFinite(value)) return 2;
  return Math.min(5, Math.max(1, Math.round(value)));
}

export function sanitizeMaturityScores(
  raw?: Partial<Record<MaturityPillarId, number>> | null,
): MaturityScores {
  return {
    visibility: clampPillarScore(raw?.visibility ?? DEFAULT_MATURITY_SCORES.visibility),
    caching: clampPillarScore(raw?.caching ?? DEFAULT_MATURITY_SCORES.caching),
    routing: clampPillarScore(raw?.routing ?? DEFAULT_MATURITY_SCORES.routing),
    governance: clampPillarScore(raw?.governance ?? DEFAULT_MATURITY_SCORES.governance),
    economics: clampPillarScore(raw?.economics ?? DEFAULT_MATURITY_SCORES.economics),
  };
}

export function evaluateMaturityScorecard(
  rawScores: MaturityScores,
  orgName = "AI Platform",
): MaturityEvaluation {
  const scores = sanitizeMaturityScores(rawScores);
  const values = MATURITY_PILLARS.map((p) => scores[p.id]);
  const averageScore = values.reduce((sum, n) => sum + n, 0) / values.length;

  let levelNumber: 1 | 2 | 3 | 4 | 5 = 1;
  let levelLabel = "Level 1 — Ad-hoc Spend";
  let roadmapMaturityLevel: MaturityLevel = "ad-hoc";
  let estimatedSavingsPotential = "40% – 60% immediate waste reduction";

  if (averageScore >= 4.4) {
    levelNumber = 5;
    levelLabel = "Level 5 — Autonomous TokenOps";
    roadmapMaturityLevel = "governed";
    estimatedSavingsPotential = "10% – 18% continuous margin defense";
  } else if (averageScore >= 3.5) {
    levelNumber = 4;
    levelLabel = "Level 4 — Governed & Margin-Aware";
    roadmapMaturityLevel = "governed";
    estimatedSavingsPotential = "15% – 28% incremental optimization";
  } else if (averageScore >= 2.6) {
    levelNumber = 3;
    levelLabel = "Level 3 — Instrumented & Caching";
    roadmapMaturityLevel = "tagged";
    estimatedSavingsPotential = "25% – 40% via routing, MCP pruning & batch";
  } else if (averageScore >= 1.8) {
    levelNumber = 2;
    levelLabel = "Level 2 — Emerging Visibility";
    roadmapMaturityLevel = "ad-hoc";
    estimatedSavingsPotential = "35% – 55% within 90 days";
  }

  const ranked = MATURITY_PILLARS.map((pillar) => ({
    ...pillar,
    score: scores[pillar.id],
  })).sort((a, b) => a.score - b.score);

  const topGaps = ranked.slice(0, 3);
  const safeOrg = orgName.trim() || "AI Platform";
  const slug =
    safeOrg
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-|-$/g, "") || "tokenops";

  const markdown = `# ${safeOrg} — TokenOps Maturity Scorecard

- **Overall Score:** ${averageScore.toFixed(1)} / 5.0 (${levelLabel})
- **Recommended 90-Day Roadmap Track:** \`${roadmapMaturityLevel}\`
- **Estimated Savings Headroom:** ${estimatedSavingsPotential}

## Pillar Breakdown
| Pillar | Score | Current State |
| --- | :---: | --- |
${MATURITY_PILLARS.map((p) => `| ${p.title} | ${scores[p.id]} / 5 | ${p.levels[scores[p.id] - 1]} |`).join("\n")}

## Top 3 Priority Leaks to Close Next
${topGaps
  .map((gap, idx) => `${idx + 1}. **${gap.title} (${gap.score}/5):** ${gap.remediation}`)
  .join("\n")}
`;

  return {
    averageScore,
    levelNumber,
    levelLabel,
    roadmapMaturityLevel,
    estimatedSavingsPotential,
    topGaps,
    markdown,
    filename: `${slug}-tokenops-maturity-scorecard.md`,
  };
}

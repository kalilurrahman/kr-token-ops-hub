/**
 * Browser-safe Enterprise AI Contract Clause & SLA Checklist Auditor.
 * Scores vendor MSAs/Order Forms across Data/ZDR, Pricing/Commits, SLAs/Deprecation,
 * and Security/Indemnity, generating redline-ready legal clause requests in Markdown & CSV.
 */

export type ContractClauseStatus = "verified" | "partial" | "missing" | "na";

export type ContractCategory =
  "data-zdr" | "pricing-commit" | "sla-deprecation" | "security-indemnity";

export interface ContractClauseSpec {
  id: string;
  category: ContractCategory;
  title: string;
  weight: 1 | 2 | 3 | 4 | 5;
  whatToCheck: string;
  redlineSuggestion: string;
}

export const CONTRACT_CATEGORY_LABELS: Record<ContractCategory, string> = {
  "data-zdr": "Data Rights & ZDR",
  "pricing-commit": "Pricing & Commit Protections",
  "sla-deprecation": "SLA, Rate Limits & Deprecation",
  "security-indemnity": "Security, Compliance & Indemnity",
};

export const CONTRACT_CLAUSES: readonly ContractClauseSpec[] = [
  {
    id: "zdr-zero-retention",
    category: "data-zdr",
    title: "Zero Data Retention (ZDR) Addendum",
    weight: 5,
    whatToCheck:
      "Prompts, completions, and embeddings are purged immediately after inference with no abuse-monitoring cache.",
    redlineSuggestion:
      "Vendor shall process Customer Prompts and Outputs in volatile memory only and retain zero copies post-response, waiving standard 30-day abuse logging.",
  },
  {
    id: "no-model-training",
    category: "data-zdr",
    title: "Strict No-Training & No-Distillation",
    weight: 5,
    whatToCheck:
      "Explicit prohibition against training, fine-tuning, RLHF, or evaluating future models on Customer Data.",
    redlineSuggestion:
      "Customer Data, prompts, outputs, and telemetry shall never be used to train, tune, distill, or improve any foundational or third-party AI model.",
  },
  {
    id: "data-residency",
    category: "data-zdr",
    title: "Regional Data Residency Pinning",
    weight: 4,
    whatToCheck:
      "Inference, failover routing, and logging remain pinned inside EU/US/approved regions.",
    redlineSuggestion:
      "All inference, failover, and metadata logs for Customer endpoints shall remain strictly within the designated geographic region specified in the Order Form.",
  },
  {
    id: "rate-lock-cap",
    category: "pricing-commit",
    title: "Annual Unit-Price Cap / Rate-Lock Protection",
    weight: 5,
    whatToCheck:
      "Protects against mid-term token price hikes or unannounced promo-tier expirations.",
    redlineSuggestion:
      "Per-million-token rates on committed SKUs shall not increase during the Term; if Vendor lowers public list prices, Customer automatically receives the lower rate.",
  },
  {
    id: "commit-rollover",
    category: "pricing-commit",
    title: "Unused Commit Rollover / Swap Flexibility",
    weight: 4,
    whatToCheck:
      "Allows unused annual committed credits to roll over or shift to newer model generations.",
    redlineSuggestion:
      "Customer may reallocate 100% of committed spend across any Vendor model SKU and roll over up to 20% of unused annual commit for 180 days.",
  },
  {
    id: "auto-deflation-pass-through",
    category: "pricing-commit",
    title: "Automatic New-Generation Price Parity",
    weight: 3,
    whatToCheck:
      "Avoids being trapped on legacy expensive SKUs when cheaper/faster replacements launch.",
    redlineSuggestion:
      "Discount tiers apply automatically to successor GA models, embeddings, caching, and batch APIs released during the Term.",
  },
  {
    id: "long-context-disclosure",
    category: "pricing-commit",
    title: "Long-Context & Reasoning Billing Notice",
    weight: 3,
    whatToCheck:
      "30–60 days advance notice before changing context cliffs, cache TTL surcharges, or hidden thinking billing.",
    redlineSuggestion:
      "Vendor shall provide at least 60 days written notice before modifying token-tier cliffs, cache-write multipliers, or reasoning-token billing rules.",
  },
  {
    id: "uptime-sla",
    category: "sla-deprecation",
    title: "99.9%+ Availability SLA & Service Credits",
    weight: 4,
    whatToCheck:
      "API uptime commitment covering both PayGo and Provisioned Throughput (PTU/GSU) capacity.",
    redlineSuggestion:
      "Vendor warrants 99.9% monthly uptime (99.95% for PTU/reserved endpoints) with tiered service credits applied automatically against the next invoice.",
  },
  {
    id: "deprecation-notice",
    category: "sla-deprecation",
    title: "Model Deprecation Notice (≥ 180 Days)",
    weight: 4,
    whatToCheck: "Prevents forced emergency migrations breaking eval quality or prompt caching.",
    redlineSuggestion:
      "Vendor shall provide at least 180 days advance notice prior to deprecating any pinned GA model snapshot, and maintain read-only access for eval parity.",
  },
  {
    id: "guaranteed-tpm-quota",
    category: "sla-deprecation",
    title: "Contractual RPM / TPM Floor & Burst Policy",
    weight: 3,
    whatToCheck:
      "Ensures traffic spikes do not trigger silent 429 retry storms or forced frontier failovers.",
    redlineSuggestion:
      "Order Form guarantees minimum Tokens-Per-Minute (TPM) per region with documented burst buffer before HTTP 429 throttling applies.",
  },
  {
    id: "batch-sla-credit",
    category: "sla-deprecation",
    title: "24-Hour Batch API Turnaround Remedy",
    weight: 2,
    whatToCheck:
      "Reimbursement or priority sync fallback if async 50%-off batch jobs miss the 24h SLA.",
    redlineSuggestion:
      "Batch API jobs not completed within 24 hours shall automatically expire without charge or qualify for priority synchronous execution at Batch pricing.",
  },
  {
    id: "ip-indemnity",
    category: "security-indemnity",
    title: "Uncapped Generative AI Copyright / IP Indemnity",
    weight: 5,
    whatToCheck:
      "Protects Customer against third-party copyright claims over Vendor model outputs.",
    redlineSuggestion:
      "Vendor shall defend and indemnify Customer against third-party IP/copyright infringement claims arising from unmodified Vendor model outputs.",
  },
  {
    id: "soc2-iso-subprocessors",
    category: "security-indemnity",
    title: "SOC 2 Type II, ISO 42001 & Subprocessor Notice",
    weight: 4,
    whatToCheck:
      "Annual independent audits plus 30-day advance notice for new GPU hosting subprocessors.",
    redlineSuggestion:
      "Vendor maintains SOC 2 Type II and ISO 27001/42001 attestations and provides 30 days prior notice before adding inference subprocessors.",
  },
  {
    id: "focus-billing-export",
    category: "security-indemnity",
    title: "FOCUS-Compatible Line-Item Billing API",
    weight: 3,
    whatToCheck:
      "Machine-readable invoice export splitting cached, uncached, write, reasoning, and tool fees.",
    redlineSuggestion:
      "Vendor provides daily API/CSV usage exports distinguishing uncached input, cached read/write, output, reasoning tokens, and non-token tool fees.",
  },
];

export const CONTRACT_PRESETS: Record<
  "enterprise-negotiated" | "standard-api-tos" | "unreviewed-draft",
  { label: string; statuses: Record<string, ContractClauseStatus> }
> = {
  "enterprise-negotiated": {
    label: "Negotiated Enterprise MSA",
    statuses: {
      "zdr-zero-retention": "verified",
      "no-model-training": "verified",
      "data-residency": "verified",
      "rate-lock-cap": "verified",
      "commit-rollover": "partial",
      "auto-deflation-pass-through": "verified",
      "long-context-disclosure": "partial",
      "uptime-sla": "verified",
      "deprecation-notice": "verified",
      "guaranteed-tpm-quota": "partial",
      "batch-sla-credit": "missing",
      "ip-indemnity": "verified",
      "soc2-iso-subprocessors": "verified",
      "focus-billing-export": "partial",
    },
  },
  "standard-api-tos": {
    label: "Standard Self-Serve API ToS",
    statuses: {
      "zdr-zero-retention": "missing",
      "no-model-training": "verified",
      "data-residency": "missing",
      "rate-lock-cap": "missing",
      "commit-rollover": "missing",
      "auto-deflation-pass-through": "verified",
      "long-context-disclosure": "partial",
      "uptime-sla": "partial",
      "deprecation-notice": "partial",
      "guaranteed-tpm-quota": "missing",
      "batch-sla-credit": "partial",
      "ip-indemnity": "missing",
      "soc2-iso-subprocessors": "verified",
      "focus-billing-export": "partial",
    },
  },
  "unreviewed-draft": {
    label: "Blank / New Review",
    statuses: {},
  },
};

export interface ContractAuditSummary {
  readinessScorePct: number;
  verifiedCount: number;
  partialCount: number;
  missingCount: number;
  naCount: number;
  openHighRiskClauses: ContractClauseSpec[];
  riskBand: "strong" | "moderate" | "high-risk";
}

export function evaluateContractAudit(
  statuses: Record<string, ContractClauseStatus>,
): ContractAuditSummary {
  let earned = 0;
  let possible = 0;
  let verifiedCount = 0;
  let partialCount = 0;
  let missingCount = 0;
  let naCount = 0;
  const openHighRiskClauses: ContractClauseSpec[] = [];

  for (const clause of CONTRACT_CLAUSES) {
    const status = statuses[clause.id] ?? "missing";
    if (status === "na") {
      naCount += 1;
      continue;
    }
    possible += clause.weight;
    if (status === "verified") {
      earned += clause.weight;
      verifiedCount += 1;
    } else if (status === "partial") {
      earned += clause.weight * 0.5;
      partialCount += 1;
      if (clause.weight >= 4) openHighRiskClauses.push(clause);
    } else {
      missingCount += 1;
      if (clause.weight >= 4) openHighRiskClauses.push(clause);
    }
  }

  const readinessScorePct = possible > 0 ? Math.round((earned / possible) * 100) : 100;
  const riskBand: ContractAuditSummary["riskBand"] =
    readinessScorePct >= 80 ? "strong" : readinessScorePct >= 55 ? "moderate" : "high-risk";

  return {
    readinessScorePct,
    verifiedCount,
    partialCount,
    missingCount,
    naCount,
    openHighRiskClauses,
    riskBand,
  };
}

export function buildContractRedlineMarkdown(args: {
  orgName: string;
  vendorName: string;
  statuses: Record<string, ContractClauseStatus>;
  summary: ContractAuditSummary;
}): string {
  const { orgName, vendorName, statuses, summary } = args;
  const gaps = CONTRACT_CLAUSES.filter((c) => {
    const s = statuses[c.id] ?? "missing";
    return s === "missing" || s === "partial";
  });

  return [
    `# AI Vendor Contract Redline Memo — ${vendorName}`,
    `**Customer:** ${orgName} | **Date:** ${new Date().toISOString().slice(0, 10)} | **Readiness Score:** ${summary.readinessScorePct}/100 (${summary.riskBand.toUpperCase()})`,
    "",
    "## Summary Status",
    `- Verified: ${summary.verifiedCount} | Partial: ${summary.partialCount} | Missing: ${summary.missingCount} | N/A: ${summary.naCount}`,
    `- High-Risk Open Items (Weight 4–5): ${summary.openHighRiskClauses.length}`,
    "",
    "## Requested Legal & Commercial Redlines",
    ...gaps.flatMap((c) => [
      `### ${c.title} (${(statuses[c.id] ?? "missing").toUpperCase()} · Weight ${c.weight}/5)`,
      `- **Audit Gap:** ${c.whatToCheck}`,
      `- **Proposed Redline Language:** "${c.redlineSuggestion}"`,
      "",
    ]),
  ].join("\n");
}

/**
 * Pure Governance Hub grouping & guided wizard recommendation engine.
 * Organizes the 15 Governance tabs into 4 functional suites so teams can focus
 * only on the compliance, deployment, or executive tools relevant to their goal.
 */

export type GovernanceGroupId = "guardrails" | "testing" | "compliance" | "executive";

export type GovernanceGoal = "deploy-gateway" | "ci-cost-safety" | "legal-zdr" | "board-review";

export interface GovernanceSuiteGroup {
  id: GovernanceGroupId;
  label: string;
  shortLabel: string;
  description: string;
  tabs: readonly string[];
}

export const GOVERNANCE_SUITE_GROUPS: readonly GovernanceSuiteGroup[] = [
  {
    id: "guardrails",
    label: "Guardrails & Config",
    shortLabel: "Guardrails",
    description: "Policy-as-Code, LiteLLM/Kong YAML, gateway simulator & PR cost gates",
    tabs: ["policy", "deploy", "gateway", "pr-gate"],
  },
  {
    id: "testing",
    label: "Prompt & Telemetry QA",
    shortLabel: "QA & Tags",
    description: "Prefix caching linter, PII/cost sanitizer, FOCUS tags & incident RCA",
    tabs: ["linter", "sanitizer", "tags", "rca"],
  },
  {
    id: "compliance",
    label: "Compliance & Contracts",
    shortLabel: "Compliance",
    description: "ZDR retention matrix, vendor SLA clauses & RFQ scorecards",
    tabs: ["compliance", "contracts", "rfq"],
  },
  {
    id: "executive",
    label: "Executive & Finance",
    shortLabel: "Executive",
    description: "Team showback, board packets, CFO brief & QBR slide deck",
    tabs: ["showback", "packet", "brief", "qbr"],
  },
];

export interface GovernanceWizardInput {
  goal: GovernanceGoal;
  regulatedIndustry: boolean;
  multiTeamChargeback: boolean;
}

export interface GovernanceWizardRecommendation {
  headline: string;
  summary: string;
  recommendedTabs: string[];
  recommendedGroup: GovernanceGroupId;
}

export function recommendGovernanceTabs(
  input: GovernanceWizardInput,
): GovernanceWizardRecommendation {
  const recommended = new Set<string>();
  let recommendedGroup: GovernanceGroupId = "guardrails";
  let headline = "Deploy Enforceable Gateway Guardrails";
  let summary =
    "Start with LiteLLM/Kong config exports, minute-level circuit breakers, and PR diff checks.";

  if (input.goal === "deploy-gateway") {
    recommendedGroup = "guardrails";
    ["policy", "deploy", "gateway"].forEach((t) => recommended.add(t));
  } else if (input.goal === "ci-cost-safety") {
    recommendedGroup = "testing";
    headline = "Catch Token Regressions Before Production";
    summary =
      "Lint static prompt prefixes, sanitize secrets/cost injections, and gate PR merges automatically.";
    ["pr-gate", "linter", "sanitizer", "tags"].forEach((t) => recommended.add(t));
  } else if (input.goal === "legal-zdr") {
    recommendedGroup = "compliance";
    headline = "Lock Down Retention, Contracts & Vendor SLAs";
    summary =
      "Verify Zero Data Retention eligibility, audit vendor pricing clauses, and score RFQs.";
    ["compliance", "contracts", "sanitizer", "rfq"].forEach((t) => recommended.add(t));
  } else if (input.goal === "board-review") {
    recommendedGroup = "executive";
    headline = "Prepare an Audit-Ready Executive QBR";
    summary =
      "Present live spend, maturity gaps, and variance bridges in fullscreen slide mode or export PDF.";
    ["qbr", "brief", "packet", "showback"].forEach((t) => recommended.add(t));
  }

  if (input.regulatedIndustry) {
    recommended.add("compliance");
    recommended.add("sanitizer");
  }
  if (input.multiTeamChargeback) {
    recommended.add("showback");
    recommended.add("tags");
  }

  return {
    headline,
    summary,
    recommendedTabs: Array.from(recommended),
    recommendedGroup,
  };
}

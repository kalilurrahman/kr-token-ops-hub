/**
 * Browser-safe Executive Board Packet Composer.
 * Bundles live Workspace KPIs, Business Case Tray, Contract Readiness,
 * Maturity Scorecard, Adopted Patterns, and Saved Scenarios into one
 * clean Markdown or print-ready brief.
 */

import { summarizeBusinessCaseTray, type WorkspaceProfile } from "@/lib/workspace-context";
import { evaluateContractAudit } from "@/lib/contract-audit";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";

export type BoardPacketSectionId =
  | "exec-summary"
  | "business-case"
  | "maturity-governance"
  | "contract-readiness"
  | "scenarios"
  | "team-budgets";

export const BOARD_PACKET_SECTIONS: readonly {
  id: BoardPacketSectionId;
  title: string;
  description: string;
}[] = [
  {
    id: "exec-summary",
    title: "Executive Spend & Budget Summary",
    description:
      "Current AI run-rate, monthly budget variance, cache hit %, discount, and ZDR posture.",
  },
  {
    id: "business-case",
    title: "Bundled Business Case Initiatives",
    description:
      "Initiatives collected in your Persistent Business Case Tray with 15% overlap haircut.",
  },
  {
    id: "maturity-governance",
    title: "5-Pillar FinOps Maturity & Patterns",
    description: "Average maturity score, top capability gaps, and adopted optimization patterns.",
  },
  {
    id: "contract-readiness",
    title: "Enterprise AI Contract & SLA Readiness",
    description: "14-clause MSA/Order Form readiness score and open high-risk legal items.",
  },
  {
    id: "scenarios",
    title: "Saved Workspace Scenario Snapshots",
    description: "Named baseline vs. target scenarios saved locally for executive review.",
  },
  {
    id: "team-budgets",
    title: "Per-Team Budget Caps & Guardrails",
    description: "Configured team monthly caps and warning thresholds.",
  },
];

export function buildBoardPacketMarkdown(args: {
  profile: WorkspaceProfile;
  title: string;
  periodLabel: string;
  selectedSections: readonly BoardPacketSectionId[];
  formatMoney: (usd: number) => string;
}): string {
  const { profile, title, periodLabel, selectedSections, formatMoney } = args;
  const set = new Set(selectedSections);
  const lines: string[] = [
    `# ${title}`,
    `**Organization:** ${profile.orgName} | **Period:** ${periodLabel} | **Generated:** ${new Date().toISOString().slice(0, 10)}`,
    `**Currency:** ${profile.currency} | **Negotiated Discount:** ${profile.enterpriseDiscountPct}% | **ZDR:** ${profile.zdrRequired ? "Required" : "Optional"}`,
    "",
  ];

  if (set.has("exec-summary")) {
    const variance = profile.monthlyAiSpendUsd - profile.monthlyAiBudgetUsd;
    const varPct =
      profile.monthlyAiBudgetUsd > 0 ? (variance / profile.monthlyAiBudgetUsd) * 100 : 0;
    lines.push(
      "## 1. Executive Spend & Budget Summary",
      `- **Monthly AI Spend Run-Rate:** ${formatMoney(profile.monthlyAiSpendUsd)}`,
      `- **Planned Monthly Budget:** ${formatMoney(profile.monthlyAiBudgetUsd)}`,
      `- **Variance:** ${variance >= 0 ? "+" : "-"}${formatMoney(Math.abs(variance))} (${varPct >= 0 ? "+" : ""}${varPct.toFixed(1)}%)`,
      `- **Observed Cache Hit Rate:** ${profile.cacheHitRatePct}%`,
      `- **Annualized AI Spend:** ${formatMoney(profile.monthlyAiSpendUsd * 12)}`,
      "",
    );
  }

  if (set.has("business-case")) {
    const tray = summarizeBusinessCaseTray(profile.businessCaseItems, 15);
    lines.push("## 2. Bundled Business Case Initiatives");
    if (tray.count === 0) {
      lines.push("_No initiatives currently queued in the Business Case Tray._", "");
    } else {
      lines.push(
        `- **Initiatives Bundled:** ${tray.count}`,
        `- **Gross Monthly Impact:** ${formatMoney(tray.grossMonthlyUsd)}`,
        `- **Net Monthly Impact (incl. 15% overlap haircut for 2+):** ${formatMoney(tray.netMonthlyUsd)}`,
        `- **Net Annualized Impact:** ${formatMoney(tray.netAnnualUsd)}`,
        `- **Implementation Cost:** ${formatMoney(tray.totalImplementationUsd)}${tray.paybackMonths !== null ? ` (Payback: ${tray.paybackMonths.toFixed(1)} mo)` : ""}`,
        "",
        "| Initiative | Source Tool | Category | Monthly Impact |",
        "| :--- | :--- | :--- | ---: |",
        ...profile.businessCaseItems.map(
          (item) =>
            `| ${item.title} | ${item.sourceTool} | ${item.category} | ${formatMoney(item.monthlyImpactUsd)} |`,
        ),
        "",
      );
    }
  }

  if (set.has("maturity-governance")) {
    const maturity = evaluateMaturityScorecard(profile.maturityScores, profile.orgName);
    lines.push(
      "## 3. 5-Pillar FinOps Maturity & Adopted Patterns",
      `- **Maturity Score:** ${maturity.averageScore.toFixed(1)} / 5.0 (${maturity.levelLabel})`,
      `- **Adopted Optimization Patterns:** ${profile.adoptedPatternIds.length} / ${FIFTEEN_PATTERNS.length}`,
      `- **Top Gap:** ${maturity.topGaps[0]?.title ?? "N/A"} (${maturity.topGaps[0]?.score ?? 0}/5)`,
      "",
    );
  }

  if (set.has("contract-readiness")) {
    const contract = evaluateContractAudit(profile.contractAudit);
    lines.push(
      "## 4. Enterprise AI Contract & SLA Readiness",
      `- **Readiness Score:** ${contract.readinessScorePct}/100 (${contract.riskBand.toUpperCase()})`,
      `- **Clause Status:** ${contract.verifiedCount} verified · ${contract.partialCount} partial · ${contract.missingCount} missing · ${contract.naCount} N/A`,
      `- **Open High-Risk Items (Weight 4–5):** ${contract.openHighRiskClauses.length}`,
      "",
    );
  }

  if (set.has("scenarios")) {
    lines.push("## 5. Saved Workspace Scenarios");
    if (profile.savedScenarios.length === 0) {
      lines.push("_No named scenarios saved yet._", "");
    } else {
      lines.push(
        "| Scenario | Date | Monthly Spend | Budget | Cache Hit | Discount |",
        "| :--- | :--- | ---: | ---: | ---: | ---: |",
        ...profile.savedScenarios.map(
          (s) =>
            `| ${s.name} | ${s.savedAt} | ${formatMoney(s.monthlyAiSpendUsd)} | ${formatMoney(s.monthlyAiBudgetUsd)} | ${s.cacheHitRatePct}% | ${s.enterpriseDiscountPct}% |`,
        ),
        "",
      );
    }
  }

  if (set.has("team-budgets")) {
    lines.push(
      "## 6. Per-Team Budget Caps & Guardrails",
      "| Team Slug | Monthly Cap | Alert Threshold |",
      "| :--- | ---: | ---: |",
      ...profile.teamBudgets.map(
        (b) => `| ${b.teamSlug} | ${formatMoney(b.monthlyCapUsd)} | ${b.warnAtPct}% |`,
      ),
      "",
    );
  }

  return lines.join("\n");
}

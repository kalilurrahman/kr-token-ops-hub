/**
 * Pure browser-safe Unified Executive Report builder.
 * Merges Workspace KPIs, 5-Pillar Maturity Scorecard, 30/60/90 Roadmap,
 * Business Case Tray items, and local Tracker evidence into Markdown.
 */

import type { BusinessCaseItem, WorkspaceProfile } from "./workspace-context.ts";
import { MATURITY_PILLARS } from "./maturity-scorecard.ts";

export interface ReportSectionFlags {
  workspaceKpis: boolean;
  maturityScorecard: boolean;
  roadmapPlan: boolean;
  businessCaseTray: boolean;
  trackerEvidence: boolean;
}

export const DEFAULT_REPORT_SECTIONS: ReportSectionFlags = {
  workspaceKpis: true,
  maturityScorecard: true,
  roadmapPlan: true,
  businessCaseTray: true,
  trackerEvidence: true,
};

export interface TrackerEvidenceSummary {
  runCount: number;
  actualSpendUsd: number;
  baselineSpendUsd: number;
  cachedTokenSharePct: number;
  lastRunDate: string | null;
}

export interface UnifiedReportInput {
  profile: WorkspaceProfile;
  sections: ReportSectionFlags;
  tracker: TrackerEvidenceSummary;
  generatedDate?: string;
}

export interface UnifiedReportMetrics {
  annualizedSpendUsd: number;
  budgetUtilizationPct: number;
  maturityAverage: number;
  maturityBand: string;
  trayMonthlySavingsUsd: number;
  trayMonthlyRiskAvoidanceUsd: number;
  trayImplementationCostUsd: number;
  trayNetFirstYearUsd: number;
  trackerSavedUsd: number;
}

function fmtUsd(value: number): string {
  const rounded = Math.round(value);
  return `$${rounded.toLocaleString("en-US")}`;
}

export function computeReportMetrics(
  profile: WorkspaceProfile,
  tracker: TrackerEvidenceSummary,
): UnifiedReportMetrics {
  const spend = Math.max(0, profile.monthlyAiSpendUsd);
  const budget = Math.max(0, profile.monthlyAiBudgetUsd);
  const annualizedSpendUsd = spend * 12;
  const budgetUtilizationPct = budget > 0 ? (spend / budget) * 100 : 0;

  const scores = MATURITY_PILLARS.map((p) => profile.maturityScores[p.id] ?? 2);
  const maturityAverage = scores.reduce((sum, n) => sum + n, 0) / scores.length;
  const maturityBand =
    maturityAverage >= 4.2
      ? "Governed"
      : maturityAverage >= 3.2
        ? "Optimized"
        : maturityAverage >= 2.2
          ? "Instrumented"
          : "Ad hoc";

  const trayMonthlySavingsUsd = profile.businessCaseItems
    .filter((i) => i.category !== "risk-avoidance")
    .reduce((sum, i) => sum + i.monthlyImpactUsd, 0);
  const trayMonthlyRiskAvoidanceUsd = profile.businessCaseItems
    .filter((i) => i.category === "risk-avoidance")
    .reduce((sum, i) => sum + i.monthlyImpactUsd, 0);
  const trayImplementationCostUsd = profile.businessCaseItems.reduce(
    (sum, i) => sum + i.implementationCostUsd,
    0,
  );
  const trayNetFirstYearUsd =
    (trayMonthlySavingsUsd + trayMonthlyRiskAvoidanceUsd) * 12 - trayImplementationCostUsd;
  const trackerSavedUsd = Math.max(0, tracker.baselineSpendUsd - tracker.actualSpendUsd);

  return {
    annualizedSpendUsd,
    budgetUtilizationPct,
    maturityAverage,
    maturityBand,
    trayMonthlySavingsUsd,
    trayMonthlyRiskAvoidanceUsd,
    trayImplementationCostUsd,
    trayNetFirstYearUsd,
    trackerSavedUsd,
  };
}

function buildPhaseItems(items: readonly BusinessCaseItem[]): {
  day30: BusinessCaseItem[];
  day60: BusinessCaseItem[];
  day90: BusinessCaseItem[];
} {
  const sorted = [...items].sort((a, b) => b.monthlyImpactUsd - a.monthlyImpactUsd);
  const day30: BusinessCaseItem[] = [];
  const day60: BusinessCaseItem[] = [];
  const day90: BusinessCaseItem[] = [];

  for (const item of sorted) {
    if (item.implementationCostUsd <= 2_500 || item.category === "risk-avoidance") {
      day30.push(item);
    } else if (item.implementationCostUsd <= 10_000) {
      day60.push(item);
    } else {
      day90.push(item);
    }
  }
  return { day30, day60, day90 };
}

export function buildUnifiedExecutiveReport(input: UnifiedReportInput): string {
  const { profile, sections, tracker } = input;
  const dateLabel = input.generatedDate ?? new Date().toISOString().slice(0, 10);
  const metrics = computeReportMetrics(profile, tracker);

  const lines: string[] = [
    `# TokenOps Executive Report — ${profile.orgName}`,
    "",
    `- **Generated:** ${dateLabel}`,
    `- **Currency / EDP:** ${profile.currency}${profile.enterpriseDiscountPct > 0 ? ` · -${profile.enterpriseDiscountPct}% committed discount` : ""}`,
    `- **Primary Workload:** ${profile.primaryWorkload} · **ZDR Required:** ${profile.zdrRequired ? "Yes" : "No"}`,
    `- **Maturity Band:** ${metrics.maturityBand} (${metrics.maturityAverage.toFixed(1)} / 5.0)`,
    "",
  ];

  if (sections.workspaceKpis) {
    lines.push(
      "## 1. Executive Spend & Budget Snapshot",
      "",
      "| Metric | Value |",
      "| --- | ---: |",
      `| Monthly AI Run-Rate | ${fmtUsd(profile.monthlyAiSpendUsd)} |`,
      `| Annualized Run-Rate | ${fmtUsd(metrics.annualizedSpendUsd)} |`,
      `| Monthly Budget Cap | ${fmtUsd(profile.monthlyAiBudgetUsd)} |`,
      `| Budget Utilization | ${metrics.budgetUtilizationPct.toFixed(1)}% |`,
      `| Prompt Cache Hit Rate | ${profile.cacheHitRatePct}% |`,
      `| Active Team Caps | ${profile.teamBudgets.length} |`,
      `| Circuit-Breaker Rules | ${profile.circuitBreakerRules.filter((r) => r.enabled).length} enabled |`,
      "",
    );
  }

  if (sections.maturityScorecard) {
    lines.push(
      "## 2. Five-Pillar TokenOps Maturity Scorecard",
      "",
      "| Pillar | Score | Next Action |",
      "| --- | ---: | --- |",
    );
    for (const pillar of MATURITY_PILLARS) {
      const score = profile.maturityScores[pillar.id] ?? 2;
      lines.push(`| ${pillar.title} | ${score} / 5 | ${pillar.remediation} |`);
    }
    lines.push("");
  }

  if (sections.roadmapPlan) {
    lines.push("## 3. 30 / 60 / 90-Day Execution Roadmap", "");
    if (profile.businessCaseItems.length === 0) {
      lines.push(
        "- **Days 1–30 (Stabilize):** Deploy gateway attribution tags, soft/hard budget caps, and prefix hygiene lint gates.",
        "- **Days 31–60 (Optimize):** Shift low-complexity traffic to utility tiers, tune prompt cache TTLs, and offload async jobs to Batch APIs.",
        "- **Days 61–90 (Govern):** Formalize tenant showback, negotiate committed-spend tiers, and establish quarterly QBR reviews.",
      );
    } else {
      const phases = buildPhaseItems(profile.businessCaseItems);
      const emitPhase = (title: string, phaseItems: BusinessCaseItem[], fallback: string) => {
        lines.push(`### ${title}`);
        if (phaseItems.length === 0) {
          lines.push(`- ${fallback}`);
        } else {
          for (const item of phaseItems) {
            lines.push(
              `- **${item.title}** (${fmtUsd(item.monthlyImpactUsd)}/mo · setup ${fmtUsd(item.implementationCostUsd)}) — ${item.sourceTool}`,
            );
          }
        }
        lines.push("");
      };
      emitPhase(
        "Days 1–30 — Quick Wins & Risk Controls",
        phases.day30,
        "Baseline telemetry tagging, prefix hygiene checks, and soft budget alerts.",
      );
      emitPhase(
        "Days 31–60 — Core Optimization",
        phases.day60,
        "Model routing cascades, prompt compression rollouts, and cache warming.",
      );
      emitPhase(
        "Days 61–90 — Structural Governance",
        phases.day90,
        "Committed-spend renegotiation, tenant showback, and deprecation readiness.",
      );
    }
    lines.push("");
  }

  if (sections.businessCaseTray) {
    lines.push(
      "## 4. Business Case Tray Portfolio",
      "",
      `- **Initiatives Bundled:** ${profile.businessCaseItems.length}`,
      `- **Projected Monthly Savings / Margin Lift:** ${fmtUsd(metrics.trayMonthlySavingsUsd)}`,
      `- **Monthly Risk Avoidance:** ${fmtUsd(metrics.trayMonthlyRiskAvoidanceUsd)}`,
      `- **Total Implementation Cost:** ${fmtUsd(metrics.trayImplementationCostUsd)}`,
      `- **Net Year-1 Value:** ${fmtUsd(metrics.trayNetFirstYearUsd)}`,
      "",
    );
    if (profile.businessCaseItems.length > 0) {
      lines.push(
        "| Initiative | Category | Monthly Impact | Setup Cost | Source |",
        "| --- | --- | ---: | ---: | --- |",
      );
      for (const item of profile.businessCaseItems) {
        lines.push(
          `| ${item.title} | ${item.category} | ${fmtUsd(item.monthlyImpactUsd)} | ${fmtUsd(item.implementationCostUsd)} | ${item.sourceTool} |`,
        );
      }
      lines.push("");
    }
  }

  if (sections.trackerEvidence) {
    lines.push(
      "## 5. Local Tracker Verification Evidence",
      "",
      "| Metric | Value |",
      "| --- | ---: |",
      `| Recorded Local Runs | ${tracker.runCount} |`,
      `| Measured Actual Spend | ${fmtUsd(tracker.actualSpendUsd)} |`,
      `| Baseline Spend | ${fmtUsd(tracker.baselineSpendUsd)} |`,
      `| Verified Savings vs. Baseline | ${fmtUsd(metrics.trackerSavedUsd)} |`,
      `| Cached Token Share | ${tracker.cachedTokenSharePct.toFixed(1)}% |`,
      `| Latest Run Date | ${tracker.lastRunDate ?? "None logged"} |`,
      "",
    );
  }

  lines.push(
    "---",
    "_Generated 100% locally in your browser via TokenOps Atlas. Zero telemetry or remote storage used._",
  );

  return lines.join("\n");
}

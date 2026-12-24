/**
 * Browser-safe 30/60/90-Day FinOps Execution Roadmap Builder & Jira/Linear Exporter.
 * Sequences Business Case Tray initiatives by payback and effort into actionable sprints.
 */

import type { BusinessCaseItem } from "@/lib/workspace-context";

export type RoadmapPhaseId = "days-30" | "days-60" | "days-90";

export interface RoadmapInitiative {
  item: BusinessCaseItem;
  phase: RoadmapPhaseId;
  ownerTrack: "Platform Eng" | "AI Engineering" | "FinOps & Finance";
  priority: "High" | "Medium" | "Low";
  storyPoints: number;
  paybackMonths: number;
}

export interface RoadmapPhaseSummary {
  id: RoadmapPhaseId;
  label: string;
  subtitle: string;
  initiatives: RoadmapInitiative[];
  monthlyImpactUsd: number;
  implementationCostUsd: number;
}

export interface FinOpsRoadmapPlan {
  phases: RoadmapPhaseSummary[];
  totalMonthlyImpactUsd: number;
  totalAnnualImpactUsd: number;
  totalImplementationCostUsd: number;
  initiativeCount: number;
}

function classifyPhase(item: BusinessCaseItem): RoadmapPhaseId {
  const payback =
    item.monthlyImpactUsd > 0 ? item.implementationCostUsd / item.monthlyImpactUsd : 12;
  if (
    item.category === "risk-avoidance" ||
    (item.implementationCostUsd <= 3_000 && payback <= 1.5)
  ) {
    return "days-30";
  }
  if (item.implementationCostUsd <= 8_000 && payback <= 3.5) {
    return "days-60";
  }
  return "days-90";
}

function assignOwnerTrack(item: BusinessCaseItem): RoadmapInitiative["ownerTrack"] {
  if (item.category === "margin-lift") return "FinOps & Finance";
  if (item.category === "risk-avoidance") return "Platform Eng";
  return "AI Engineering";
}

function estimateStoryPoints(implCostUsd: number): number {
  if (implCostUsd <= 2_000) return 3;
  if (implCostUsd <= 5_000) return 5;
  if (implCostUsd <= 10_000) return 8;
  return 13;
}

export function buildFinOpsRoadmap(items: readonly BusinessCaseItem[]): FinOpsRoadmapPlan {
  const mapped: RoadmapInitiative[] = items.map((item) => {
    const phase = classifyPhase(item);
    const paybackMonths =
      item.monthlyImpactUsd > 0 ? item.implementationCostUsd / item.monthlyImpactUsd : 0;
    const priority: RoadmapInitiative["priority"] =
      phase === "days-30" || item.monthlyImpactUsd >= 5_000
        ? "High"
        : phase === "days-60"
          ? "Medium"
          : "Low";
    return {
      item,
      phase,
      ownerTrack: assignOwnerTrack(item),
      priority,
      storyPoints: estimateStoryPoints(item.implementationCostUsd),
      paybackMonths,
    };
  });

  const defs: readonly { id: RoadmapPhaseId; label: string; subtitle: string }[] = [
    {
      id: "days-30",
      label: "Days 1–30 · Quick Wins & Risk Caps",
      subtitle: "Fast-payback prefix caching, circuit breakers & cost-gate guardrails",
    },
    {
      id: "days-60",
      label: "Days 31–60 · Routing & Architecture",
      subtitle: "Model tiering, counterfactual migrations & multi-agent DAG tuning",
    },
    {
      id: "days-90",
      label: "Days 61–90 · Scale, Margin & Commits",
      subtitle: "SaaS pricing tiers, EDP/PTU commitments & structural FinOps controls",
    },
  ];

  const phases: RoadmapPhaseSummary[] = defs.map((def) => {
    const inPhase = mapped
      .filter((m) => m.phase === def.id)
      .sort((a, b) => b.item.monthlyImpactUsd - a.item.monthlyImpactUsd);
    return {
      ...def,
      initiatives: inPhase,
      monthlyImpactUsd: inPhase.reduce((s, x) => s + x.item.monthlyImpactUsd, 0),
      implementationCostUsd: inPhase.reduce((s, x) => s + x.item.implementationCostUsd, 0),
    };
  });

  const totalMonthlyImpactUsd = mapped.reduce((s, x) => s + x.item.monthlyImpactUsd, 0);
  const totalImplementationCostUsd = mapped.reduce((s, x) => s + x.item.implementationCostUsd, 0);

  return {
    phases,
    totalMonthlyImpactUsd,
    totalAnnualImpactUsd: totalMonthlyImpactUsd * 12,
    totalImplementationCostUsd,
    initiativeCount: mapped.length,
  };
}

function safeCsvCell(value: string | number): string {
  const raw = String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function exportRoadmapJiraCsv(orgName: string, plan: FinOpsRoadmapPlan): string {
  const headers = [
    "Summary",
    "Issue Type",
    "Priority",
    "Labels",
    "Story Points",
    "Owner Track",
    "Sprint Phase",
    "Monthly Impact USD",
    "Description",
  ];
  const rows: string[][] = [];
  for (const phase of plan.phases) {
    for (const init of phase.initiatives) {
      rows.push([
        `[TokenOps] ${init.item.title}`,
        "Story",
        init.priority,
        `tokenops,${init.phase},${init.item.category}`,
        String(init.storyPoints),
        init.ownerTrack,
        phase.label,
        String(Math.round(init.item.monthlyImpactUsd)),
        `Org: ${orgName} | Source: ${init.item.sourceTool} | Est. Impact: $${Math.round(init.item.monthlyImpactUsd).toLocaleString()}/mo | Impl Cost: $${Math.round(init.item.implementationCostUsd).toLocaleString()} | Notes: ${init.item.notes}`,
      ]);
    }
  }
  return [headers, ...rows].map((r) => r.map(safeCsvCell).join(",")).join("\r\n");
}

export function exportRoadmapLinearMarkdown(orgName: string, plan: FinOpsRoadmapPlan): string {
  const lines: string[] = [
    `# TokenOps 30/60/90-Day Execution Roadmap — ${orgName}`,
    `Total Initiatives: ${plan.initiativeCount} | Est. Monthly Impact: $${Math.round(plan.totalMonthlyImpactUsd).toLocaleString()}/mo ($${Math.round(plan.totalAnnualImpactUsd).toLocaleString()}/yr)`,
    "",
  ];
  for (const phase of plan.phases) {
    lines.push(`## ${phase.label}`);
    lines.push(`_${phase.subtitle}_`);
    lines.push("");
    if (phase.initiatives.length === 0) {
      lines.push("- _No initiatives currently scheduled in this phase._");
      lines.push("");
      continue;
    }
    for (const init of phase.initiatives) {
      lines.push(
        `- [ ] **[${init.priority}] ${init.item.title}** (\`${init.ownerTrack}\` · ${init.storyPoints} pts · +$${Math.round(init.item.monthlyImpactUsd).toLocaleString()}/mo)`,
      );
      if (init.item.notes) {
        lines.push(`  - ${init.item.notes}`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

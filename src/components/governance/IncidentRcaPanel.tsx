import { useMemo, useState } from "react";
import {
  AlertOctagon,
  Briefcase,
  Check,
  ClipboardList,
  Copy,
  Download,
  ShieldCheck,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  INCIDENT_ARCHETYPES,
  buildIncidentRcaReport,
  type IncidentArchetypeId,
} from "@/lib/incident-rca-builder";

export function IncidentRcaPanel() {
  const { profile, allPricedModels, formatMoney, addBusinessCaseItem } = useWorkspace();

  const [archetypeId, setArchetypeId] = useState<IncidentArchetypeId>("agent-infinite-loop");
  const initialArch =
    INCIDENT_ARCHETYPES.find((a) => a.id === "agent-infinite-loop") ?? INCIDENT_ARCHETYPES[0];

  const [incidentId, setIncidentId] = useState("INC-2026-1223");
  const [severity, setSeverity] = useState<"SEV-1" | "SEV-2" | "SEV-3">(
    initialArch.severityDefault,
  );
  const [serviceName, setServiceName] = useState("coding-mcp-orchestrator");
  const [affectedModel, setAffectedModel] = useState(
    () => allPricedModels[0]?.name ?? "Claude Sonnet 5.6",
  );
  const [incidentDate, setIncidentDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [baselineHourlyUsd, setBaselineHourlyUsd] = useState(initialArch.defaultBaselineHourlyUsd);
  const [peakHourlyUsd, setPeakHourlyUsd] = useState(initialArch.defaultPeakHourlyUsd);
  const [durationHours, setDurationHours] = useState(initialArch.defaultDurationHours);
  const [detectionMinutes, setDetectionMinutes] = useState(42);
  const [mitigationMinutes, setMitigationMinutes] = useState(28);
  const [expectedRecurrencePerYear, setExpectedRecurrencePerYear] = useState(3);
  const [summary, setSummary] = useState(initialArch.summaryTemplate);
  const [rootCause, setRootCause] = useState(initialArch.rootCauseTemplate);

  const [copiedMode, setCopiedMode] = useState<"md" | "jira" | null>(null);
  const [addedToTray, setAddedToTray] = useState(false);

  const handleSelectArchetype = (nextId: IncidentArchetypeId) => {
    const next = INCIDENT_ARCHETYPES.find((a) => a.id === nextId) ?? INCIDENT_ARCHETYPES[0];
    setArchetypeId(nextId);
    setSeverity(next.severityDefault);
    setBaselineHourlyUsd(next.defaultBaselineHourlyUsd);
    setPeakHourlyUsd(next.defaultPeakHourlyUsd);
    setDurationHours(next.defaultDurationHours);
    setSummary(next.summaryTemplate);
    setRootCause(next.rootCauseTemplate);
    setAddedToTray(false);
  };

  const report = useMemo(
    () =>
      buildIncidentRcaReport(
        {
          incidentId,
          orgName: profile.orgName,
          archetypeId,
          severity,
          serviceName,
          affectedModel,
          incidentDate,
          baselineHourlyUsd,
          peakHourlyUsd,
          durationHours,
          detectionMinutes,
          mitigationMinutes,
          summary,
          rootCause,
          expectedRecurrencePerYear,
        },
        formatMoney,
      ),
    [
      incidentId,
      profile.orgName,
      archetypeId,
      severity,
      serviceName,
      affectedModel,
      incidentDate,
      baselineHourlyUsd,
      peakHourlyUsd,
      durationHours,
      detectionMinutes,
      mitigationMinutes,
      summary,
      rootCause,
      expectedRecurrencePerYear,
      formatMoney,
    ],
  );

  const handleCopy = async (mode: "md" | "jira") => {
    const text = mode === "md" ? report.markdown : report.jiraDescription;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      setTimeout(() => setCopiedMode(null), 2000);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([report.markdown], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${incidentId.toLowerCase().replace(/[^a-z0-9-]+/g, "-")}-rca.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAddToTray = () => {
    const monthlyAvoidance = Math.round(report.annualizedRiskPreventedUsd / 12);
    if (monthlyAvoidance <= 0) return;
    addBusinessCaseItem({
      id: `rca-guardrails-${archetypeId}`,
      title: `Prevent ${report.archetype.label} (${serviceName})`,
      sourceTool: "Incident RCA Generator",
      sourcePath: "/governance?tab=rca",
      monthlyImpactUsd: monthlyAvoidance,
      implementationCostUsd: 2500,
      category: "risk-avoidance",
      notes: `Blast radius ${formatMoney(report.excessBlastRadiusUsd)}/incident × ${expectedRecurrencePerYear}/yr avoided via ${report.archetype.preventionGuardrails.length} gateway guardrails.`,
    });
    setAddedToTray(true);
  };

  return (
    <section
      id="incident-rca"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="incident-rca-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <AlertOctagon size={13} aria-hidden="true" />
            <span>FinOps Incident Response · Blameless Post-Mortem</span>
          </div>
          <h2 id="incident-rca-heading" className="mt-1 text-xl font-semibold text-foreground">
            Token Incident Post-Mortem &amp; Blameless RCA Generator
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Quantify the exact dollar blast radius of an AI burn spike, pair it with concrete
            TokenOps gateway and prompt-linter guardrails, and export a blameless Markdown RCA or
            Jira remediation ticket in seconds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy("md")}
            className="secondary-action text-xs"
          >
            {copiedMode === "md" ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copiedMode === "md" ? "Copied RCA" : "Copy RCA (.md)"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy("jira")}
            className="secondary-action text-xs"
          >
            {copiedMode === "jira" ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <ClipboardList size={13} aria-hidden="true" />
            )}
            <span>{copiedMode === "jira" ? "Copied Jira" : "Copy Jira Ticket"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMarkdown}
            className="secondary-action text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export (.md)</span>
          </button>
          <button
            type="button"
            onClick={handleAddToTray}
            disabled={report.annualizedRiskPreventedUsd <= 0}
            className="primary-action button-action text-xs disabled:opacity-50"
          >
            {addedToTray ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{addedToTray ? "In Business Case" : "Add Risk Avoidance"}</span>
          </button>
        </div>
      </div>

      {/* Incident Taxonomy Selector */}
      <div className="mt-4 flex flex-wrap gap-2">
        {INCIDENT_ARCHETYPES.map((arch) => (
          <button
            key={arch.id}
            type="button"
            onClick={() => handleSelectArchetype(arch.id)}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              arch.id === archetypeId
                ? "border-risk/60 bg-risk/10 text-risk"
                : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
            }`}
          >
            {arch.label}
          </button>
        ))}
      </div>

      {/* Blast Radius KPIs */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-risk/40 bg-risk/10 p-4">
          <div className="font-mono text-xs text-risk uppercase">Excess Blast Radius</div>
          <div className="mt-1 font-mono text-2xl font-bold text-risk">
            {formatMoney(report.excessBlastRadiusUsd)}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {report.burnMultiplier.toFixed(1)}× normal burn over {durationHours}h
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Actual vs Baseline Burn
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {formatMoney(report.actualBurnUsd)}
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            vs {formatMoney(report.baselineExpectedUsd)} normal window
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="font-mono text-xs text-muted-foreground uppercase">
            Response Velocity (MTTR)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold text-foreground">
            {report.mttrMinutes} min
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            MTTD {detectionMinutes}m + Mitigate {mitigationMinutes}m
          </div>
        </div>

        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="font-mono text-xs text-saving uppercase">Annualized Risk Prevented</div>
          <div className="mt-1 font-mono text-2xl font-bold text-saving">
            {formatMoney(report.annualizedRiskPreventedUsd)}/yr
          </div>
          <div className="mt-1 font-mono text-xs text-muted-foreground">
            {formatMoney(report.annualizedRiskPreventedUsd / 12)}/mo est. (
            {expectedRecurrencePerYear}
            ×/yr)
          </div>
        </div>
      </div>

      {/* Incident Parameters Form */}
      <div className="mt-5 grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Incident ID
          <input
            type="text"
            value={incidentId}
            onChange={(e) => setIncidentId(e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Severity
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value as "SEV-1" | "SEV-2" | "SEV-3")}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          >
            <option value="SEV-1">SEV-1 (Critical Spend Spike)</option>
            <option value="SEV-2">SEV-2 (Major Variance)</option>
            <option value="SEV-3">SEV-3 (Contained Drift)</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Affected Service
          <input
            type="text"
            value={serviceName}
            onChange={(e) => setServiceName(e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Affected Model
          <input
            type="text"
            value={affectedModel}
            onChange={(e) => setAffectedModel(e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm text-foreground"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Baseline Hourly Burn ($/h)
          <input
            type="number"
            min={0}
            value={baselineHourlyUsd}
            onChange={(e) => setBaselineHourlyUsd(Math.max(0, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Peak Hourly Burn ($/h)
          <input
            type="number"
            min={0}
            value={peakHourlyUsd}
            onChange={(e) => setPeakHourlyUsd(Math.max(0, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Duration (Hours)
          <input
            type="number"
            min={0.25}
            step={0.5}
            value={durationHours}
            onChange={(e) => setDurationHours(Math.max(0.25, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Est. Recurrences / Year
          <input
            type="number"
            min={1}
            max={24}
            value={expectedRecurrencePerYear}
            onChange={(e) =>
              setExpectedRecurrencePerYear(Math.min(24, Math.max(1, Number(e.target.value))))
            }
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Incident Date
          <input
            type="date"
            value={incidentDate}
            onChange={(e) => setIncidentDate(e.target.value)}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Time to Detect (MTTD min)
          <input
            type="number"
            min={1}
            value={detectionMinutes}
            onChange={(e) => setDetectionMinutes(Math.max(1, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Time to Mitigate (min)
          <input
            type="number"
            min={1}
            value={mitigationMinutes}
            onChange={(e) => setMitigationMinutes(Math.max(1, Number(e.target.value)))}
            className="rounded-lg border border-border bg-card px-2.5 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
      </div>

      {/* Narrative Inputs */}
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Executive Incident Summary
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 p-3 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Blameless Technical Root Cause
          <textarea
            rows={3}
            value={rootCause}
            onChange={(e) => setRootCause(e.target.value)}
            className="rounded-lg border border-border bg-surface-1 p-3 text-sm text-foreground"
          />
        </label>
      </div>

      {/* Tailored Prevention Guardrails Table */}
      <div className="mt-5">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <ShieldCheck size={14} className="text-saving" aria-hidden="true" />
          <span>Recommended Prevention Guardrails ({report.archetype.label})</span>
        </div>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2">Owner</th>
                <th className="px-3 py-2">Remediation Guardrail</th>
                <th className="px-3 py-2">TokenOps Artifact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {report.archetype.preventionGuardrails.map((g) => (
                <tr key={g.action} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2 font-mono font-semibold text-foreground">{g.owner}</td>
                  <td className="px-3 py-2 text-foreground">{g.action}</td>
                  <td className="px-3 py-2 font-mono text-primary">{g.artifact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Live Markdown Preview */}
      <details className="mt-5 rounded-lg border border-border bg-surface-1 p-3">
        <summary className="cursor-pointer font-mono text-xs font-semibold text-foreground">
          Preview generated Blameless Post-Mortem Markdown
        </summary>
        <pre className="mt-3 max-h-64 overflow-auto rounded-md border border-border bg-card p-3 font-mono text-xs whitespace-pre-wrap text-muted-foreground">
          {report.markdown}
        </pre>
      </details>
    </section>
  );
}

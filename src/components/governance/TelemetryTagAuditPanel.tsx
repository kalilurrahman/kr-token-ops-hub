import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, Database, FileSpreadsheet, RotateCcw, Tags } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import { listTokenRuns } from "@/lib/token-tracker-storage";
import { saveDeployConfigHandoff } from "@/lib/tool-handoff";
import {
  SAMPLE_TELEMETRY_BATCH,
  auditTelemetryTags,
  parseTelemetryBatch,
} from "@/lib/telemetry-tag-audit";

const GATEWAY_ENFORCEMENT_SNIPPET = `# LiteLLM Proxy + OpenTelemetry FOCUS 1.2 Header Enforcement
general_settings:
  enforce_required_metadata:
    - team_slug          # Required for team showback (25% score weight)
    - cost_center        # Required for ERP/FOCUS BillingAccountId (20%)
    - workload           # Required for feature unit economics (20%)
    - environment        # prod | staging | ci (15%)
    - trace_id           # OTel / Langfuse root trace correlation (10%)
    - tenant_id          # Multi-tenant noisy-neighbor COGS attribution (10%)
litellm_settings:
  reject_untagged_requests: true
  fallback_metadata_header: "x-finops-unallocated-quarantine"`;

export function TelemetryTagAuditPanel() {
  const navigate = useNavigate();
  const { profile, formatMoney } = useWorkspace();
  const t = useChartTheme();
  const [rawBatch, setRawBatch] = useState<string>(SAMPLE_TELEMETRY_BATCH);
  const [sourceNote, setSourceNote] = useState<string>("Sample multi-service telemetry batch");
  const [copiedRule, setCopiedRule] = useState(false);

  const records = useMemo(() => parseTelemetryBatch(rawBatch), [rawBatch]);
  const audit = useMemo(
    () => auditTelemetryTags(records, profile.monthlyAiSpendUsd),
    [records, profile.monthlyAiSpendUsd],
  );

  const chartData = useMemo(
    () =>
      audit.tagCoverage.map((row) => ({
        tag: row.label,
        CoveragePct: Math.round(row.coveragePct),
      })),
    [audit.tagCoverage],
  );

  const handleLoadLocalRuns = async () => {
    const runs = await listTokenRuns().catch(() => []);
    if (runs.length === 0) {
      setSourceNote("No local Token Tracker runs saved yet — showing sample batch.");
      return;
    }
    const serialized = runs.map((run) => ({
      id: run.id,
      workload: run.workload || run.name,
      team_slug: run.workload ? "tracked-team" : "",
      environment: "prod",
      trace_id: run.id,
      cost_usd: run.actualCostUsd,
    }));
    setRawBatch(JSON.stringify(serialized, null, 2));
    setSourceNote(`Auditing ${runs.length} local Agent Run Tracker records from IndexedDB`);
  };

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(GATEWAY_ENFORCEMENT_SNIPPET);
      setCopiedRule(true);
      setTimeout(() => setCopiedRule(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const scoreToneClass =
    audit.hygieneScorePct >= 85
      ? "border-saving/40 bg-saving/10 text-saving"
      : audit.hygieneScorePct >= 60
        ? "border-money/40 bg-money-fill text-money-text"
        : "border-risk/40 bg-risk/10 text-risk";

  return (
    <section
      id="telemetry-tag-audit"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="telemetry-tag-audit-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Tags size={13} aria-hidden="true" />
            <span>FinOps Tag Hygiene &amp; FOCUS 1.2 Completeness</span>
          </div>
          <h2
            id="telemetry-tag-audit-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            FinOps Telemetry Tag &amp; FOCUS Label Auditor
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Audit exported OTel / gateway JSON or JSONL usage logs locally for required{" "}
            <code className="font-mono text-xs">team_slug</code>,{" "}
            <code className="font-mono text-xs">cost_center</code>,{" "}
            <code className="font-mono text-xs">workload</code>,{" "}
            <code className="font-mono text-xs">environment</code>,{" "}
            <code className="font-mono text-xs">trace_id</code>, and{" "}
            <code className="font-mono text-xs">tenant_id</code> labels. Zero telemetry leaves your
            browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleLoadLocalRuns()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <Database size={13} aria-hidden="true" />
            <span>Audit Local Tracker Runs</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRawBatch(SAMPLE_TELEMETRY_BATCH);
              setSourceNote("Sample multi-service telemetry batch");
            }}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Load Sample Batch</span>
          </button>
          <button
            type="button"
            onClick={() => {
              saveDeployConfigHandoff({
                subTab: "otel-sdk",
                sourceLabel: `Telemetry Tag Auditor (${audit.hygieneScorePct}/100 hygiene)`,
                requiredFocusTags: [
                  "team_slug",
                  "cost_center",
                  "workload",
                  "environment",
                  "tenant_id",
                  "trace_id",
                ],
              });
              void navigate({ to: "/governance", search: { tab: "deploy" } });
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Generate OTel SDK</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className={`rounded-lg border p-3.5 ${scoreToneClass}`}>
          <div className="text-xs opacity-90">Weighted Hygiene Score</div>
          <div className="mt-1 font-mono text-2xl font-semibold">{audit.hygieneScorePct}/100</div>
          <div className="mt-0.5 text-xs opacity-80">
            {audit.totalRecords} records parsed ({sourceNote})
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Fully Tagged Records</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {audit.fullyTaggedPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">All 6 FOCUS allocation tags</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Unallocated Spend Share</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-risk">
            {audit.unallocatedSharePct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Missing team or cost-center tag
          </div>
        </div>
        <div className="rounded-lg border border-risk/40 bg-risk/10 p-3.5">
          <div className="text-xs text-risk">Monthly Unallocated Spend Risk</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-risk">
            {formatMoney(audit.estimatedUnallocatedMonthlyUsd)}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Scaled to {formatMoney(profile.monthlyAiSpendUsd)}/mo workspace spend
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-2 lg:col-span-6">
          <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
            <label htmlFor="telemetry-json-input" className="inline-flex items-center gap-1.5">
              <FileSpreadsheet size={13} aria-hidden="true" />
              <span>Telemetry Log Payload (JSON array, wrapped object, or JSONL)</span>
            </label>
            <span className="font-mono text-[11px]">{records.length} valid events</span>
          </div>
          <textarea
            id="telemetry-json-input"
            rows={12}
            value={rawBatch}
            onChange={(e) => {
              setRawBatch(e.target.value);
              setSourceNote("Custom pasted telemetry batch");
            }}
            spellCheck={false}
            className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground"
            placeholder="Paste JSON array or JSONL telemetry events with team, cost_center, workload, env, trace_id, tenant_id, cost_usd..."
          />
        </div>

        <div className="flex flex-col gap-3 lg:col-span-6">
          <div className="text-xs font-medium text-muted-foreground">
            Per-Tag Coverage Completeness (% across {audit.totalRecords} events)
          </div>
          <div className="h-[260px] rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 16, right: 16 }}>
                <CartesianGrid stroke={t.grid} horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  stroke={t.axis}
                  tick={{ fill: t.axis, fontSize: 11 }}
                />
                <YAxis
                  type="category"
                  dataKey="tag"
                  width={120}
                  stroke={t.axis}
                  tick={{ fill: t.axis, fontSize: 11 }}
                />
                <Tooltip contentStyle={t.tooltip} />
                <Bar dataKey="CoveragePct" name="Tag Present (%)" fill={t.saving} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {audit.worstOffenders.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-surface-1 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Service / Workload</th>
                <th className="px-3 py-2 font-medium">Sample Cost</th>
                <th className="px-3 py-2 font-medium">Present Tags</th>
                <th className="px-3 py-2 font-medium">Missing Required Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {audit.worstOffenders.map((row) => (
                <tr key={`${row.index}-${row.label}`} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2 font-mono text-muted-foreground">{row.index}</td>
                  <td className="px-3 py-2 font-medium text-foreground">{row.label}</td>
                  <td className="px-3 py-2 font-mono">{formatMoney(row.costUsd)}</td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {row.presentTags.length > 0 ? row.presentTags.join(", ") : "None"}
                  </td>
                  <td className="px-3 py-2 font-mono text-risk">{row.missingTags.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="rounded-lg border border-border bg-surface-1 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Gateway Metadata Enforcement Rule
            </h3>
            <p className="text-xs text-muted-foreground">
              Drop this snippet into LiteLLM or Envoy AI Gateway to quarantine untagged requests
              before they hit finance reconciliation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopySnippet()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copiedRule ? (
              <Check size={13} className="text-saving" aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copiedRule ? "Copied Rule" : "Copy Enforcement YAML"}</span>
          </button>
        </div>
        <pre className="mt-3 overflow-x-auto rounded-md border border-border bg-card p-3 font-mono text-xs text-foreground">
          {GATEWAY_ENFORCEMENT_SNIPPET}
        </pre>
      </div>
    </section>
  );
}

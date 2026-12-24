import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Scale,
  ShieldCheck,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  CONTRACT_CATEGORY_LABELS,
  CONTRACT_CLAUSES,
  CONTRACT_PRESETS,
  buildContractRedlineMarkdown,
  evaluateContractAudit,
  type ContractCategory,
  type ContractClauseStatus,
} from "@/lib/contract-audit";

const STATUS_META: Record<ContractClauseStatus, { label: string; badgeClass: string }> = {
  verified: {
    label: "Verified",
    badgeClass: "border-saving/40 bg-saving/10 text-saving",
  },
  partial: {
    label: "Partial",
    badgeClass: "border-money/40 bg-money-fill text-money-text",
  },
  missing: {
    label: "Missing",
    badgeClass: "border-risk/40 bg-risk/10 text-risk",
  },
  na: {
    label: "N/A",
    badgeClass: "border-border bg-surface-1 text-muted-foreground",
  },
};

const ALL_CATEGORIES: readonly ContractCategory[] = [
  "data-zdr",
  "pricing-commit",
  "sla-deprecation",
  "security-indemnity",
];

function safeCsvCell(value: string | number): string {
  const raw = String(value);
  const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function ContractClauseAuditorPanel() {
  const { profile, updateProfile } = useWorkspace();
  const [vendorName, setVendorName] = useState("Frontier AI Provider MSA");
  const [categoryFilter, setCategoryFilter] = useState<ContractCategory | "all">("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copiedMemo, setCopiedMemo] = useState(false);
  const [copiedClauseId, setCopiedClauseId] = useState<string | null>(null);

  const statuses = profile.contractAudit;

  const summary = useMemo(() => evaluateContractAudit(statuses), [statuses]);

  const filteredClauses = useMemo(
    () =>
      categoryFilter === "all"
        ? CONTRACT_CLAUSES
        : CONTRACT_CLAUSES.filter((clause) => clause.category === categoryFilter),
    [categoryFilter],
  );

  const setClauseStatus = (clauseId: string, status: ContractClauseStatus) => {
    updateProfile({
      contractAudit: {
        ...statuses,
        [clauseId]: status,
      },
    });
  };

  const applyPreset = (presetKey: keyof typeof CONTRACT_PRESETS) => {
    updateProfile({
      contractAudit: { ...CONTRACT_PRESETS[presetKey].statuses },
    });
  };

  const redlineMarkdown = useMemo(
    () =>
      buildContractRedlineMarkdown({
        orgName: profile.orgName,
        vendorName: vendorName.trim() || "AI Vendor",
        statuses,
        summary,
      }),
    [profile.orgName, vendorName, statuses, summary],
  );

  const handleCopyMemo = async () => {
    try {
      await navigator.clipboard.writeText(redlineMarkdown);
      setCopiedMemo(true);
      setTimeout(() => setCopiedMemo(false), 1800);
    } catch {
      setCopiedMemo(false);
    }
  };

  const handleDownloadMemo = () => {
    const slug = (vendorName.trim() || "ai-vendor").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const blob = new Blob([redlineMarkdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `contract-redline-memo-${slug}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = ["Category", "Clause", "Weight", "Status", "WhatToCheck", "ProposedRedline"];
    const rows = CONTRACT_CLAUSES.map((clause) => [
      CONTRACT_CATEGORY_LABELS[clause.category],
      clause.title,
      clause.weight,
      (statuses[clause.id] ?? "missing").toUpperCase(),
      clause.whatToCheck,
      clause.redlineSuggestion,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.map(safeCsvCell).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-contract-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyClause = async (clauseId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedClauseId(clauseId);
      setTimeout(() => setCopiedClauseId((curr) => (curr === clauseId ? null : curr)), 1600);
    } catch {
      setCopiedClauseId(null);
    }
  };

  const riskLabel =
    summary.riskBand === "strong"
      ? "Enterprise-Ready"
      : summary.riskBand === "moderate"
        ? "Needs Commercial Redlines"
        : "High Risk — Hold Signature";

  const riskToneClass =
    summary.riskBand === "strong"
      ? "text-saving"
      : summary.riskBand === "moderate"
        ? "text-money-text"
        : "text-risk";

  const riskBorderClass =
    summary.riskBand === "strong"
      ? "border-saving/40 bg-saving/10"
      : summary.riskBand === "moderate"
        ? "border-money/40 bg-money-fill"
        : "border-risk/40 bg-risk/10";

  return (
    <section
      id="contract-audit"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="contract-audit-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Scale size={13} aria-hidden="true" />
            <span>Procurement &amp; Legal · Local Checklist</span>
          </div>
          <h2 id="contract-audit-heading" className="mt-1 text-xl font-semibold text-foreground">
            Enterprise AI Contract Clause &amp; SLA Auditor
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Score vendor MSAs, order forms, and API addenda across 14 weighted clauses covering Zero
            Data Retention, price-lock caps, model deprecation notice, IP indemnity, and FOCUS
            billing exports. Saved locally on this device and included in Unified Local Backup.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyMemo()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copiedMemo ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copiedMemo ? "Copied Memo" : "Copy Redline Memo (.md)"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadMemo}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <FileText size={13} aria-hidden="true" />
            <span>Export Memo (.md)</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Controls: Vendor name + Presets */}
      <div className="grid gap-4 rounded-lg border border-border bg-surface-1 p-4 lg:grid-cols-12 lg:items-end">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground lg:col-span-5">
          Vendor / Agreement Name
          <input
            type="text"
            value={vendorName}
            onChange={(event) => setVendorName(event.target.value)}
            placeholder="e.g., Anthropic Enterprise Order Form 2027"
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
          />
        </label>
        <div className="flex flex-col gap-1.5 lg:col-span-7">
          <span className="text-xs font-medium text-muted-foreground">
            Load quick benchmark preset
          </span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CONTRACT_PRESETS) as (keyof typeof CONTRACT_PRESETS)[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => applyPreset(key)}
                className="secondary-action whitespace-nowrap py-1.5 px-3 text-xs"
              >
                {CONTRACT_PRESETS[key].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Readiness KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className={`rounded-lg border p-4 ${riskBorderClass}`}>
          <div className="text-xs text-muted-foreground">Contract Readiness Score</div>
          <div className={`mt-1 font-mono text-2xl font-semibold ${riskToneClass}`}>
            {summary.readinessScorePct}/100
          </div>
          <div className={`mt-1 text-xs font-semibold ${riskToneClass}`}>{riskLabel}</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="text-xs text-muted-foreground">Open High-Risk Gaps (Wt 4–5)</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold ${
              summary.openHighRiskClauses.length > 0 ? "text-risk" : "text-saving"
            }`}
          >
            {summary.openHighRiskClauses.length}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {summary.openHighRiskClauses.length > 0
              ? "Escalate to Legal before renewal"
              : "All critical clauses verified"}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="text-xs text-muted-foreground">Verified / Partial Clauses</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            <span className="text-saving">{summary.verifiedCount}</span>
            <span className="mx-1 text-muted-foreground">/</span>
            <span className="text-money-text">{summary.partialCount}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Out of {CONTRACT_CLAUSES.length - summary.naCount} applicable clauses
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="text-xs text-muted-foreground">Missing / N/A</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            <span className={summary.missingCount > 0 ? "text-risk" : "text-saving"}>
              {summary.missingCount}
            </span>
            <span className="mx-1 text-muted-foreground">/</span>
            <span className="text-muted-foreground">{summary.naCount}</span>
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Redline memo covers {summary.partialCount + summary.missingCount} item
            {summary.partialCount + summary.missingCount === 1 ? "" : "s"}
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="filter-tabs" role="tablist" aria-label="Filter contract clauses by category">
        <button
          type="button"
          role="tab"
          aria-selected={categoryFilter === "all"}
          className={`filter-tab whitespace-nowrap ${categoryFilter === "all" ? "active" : ""}`}
          onClick={() => setCategoryFilter("all")}
        >
          All Categories ({CONTRACT_CLAUSES.length})
        </button>
        {ALL_CATEGORIES.map((category) => {
          const count = CONTRACT_CLAUSES.filter((c) => c.category === category).length;
          return (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={categoryFilter === category}
              className={`filter-tab whitespace-nowrap ${categoryFilter === category ? "active" : ""}`}
              onClick={() => setCategoryFilter(category)}
            >
              {CONTRACT_CATEGORY_LABELS[category]} ({count})
            </button>
          );
        })}
      </div>

      {/* Interactive 14-Clause Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface-1">
        <table className="w-full min-w-[780px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-border bg-card text-xs text-muted-foreground">
              <th className="p-3.5 font-semibold text-foreground">Clause &amp; What to Verify</th>
              <th className="p-3.5 font-semibold text-foreground">Category</th>
              <th className="p-3.5 font-semibold text-foreground text-center">Weight</th>
              <th className="p-3.5 font-semibold text-foreground">Audit Status</th>
              <th className="p-3.5 font-semibold text-foreground text-right">Redline</th>
            </tr>
          </thead>
          <tbody>
            {filteredClauses.map((clause) => {
              const status: ContractClauseStatus = statuses[clause.id] ?? "missing";
              const isExpanded = expandedId === clause.id;
              const statusMeta = STATUS_META[status];

              return (
                <tr key={clause.id} className="border-b border-border align-top last:border-b-0">
                  <td className="p-3.5">
                    <div className="flex items-start gap-2">
                      {status === "verified" ? (
                        <CheckCircle2
                          size={15}
                          className="mt-0.5 shrink-0 text-saving"
                          aria-hidden="true"
                        />
                      ) : status === "missing" && clause.weight >= 4 ? (
                        <AlertTriangle
                          size={15}
                          className="mt-0.5 shrink-0 text-risk"
                          aria-hidden="true"
                        />
                      ) : (
                        <ShieldCheck
                          size={15}
                          className="mt-0.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="font-semibold text-foreground">{clause.title}</div>
                        <p className="mt-0.5 mb-0 text-xs leading-5 text-muted-foreground">
                          {clause.whatToCheck}
                        </p>
                        {isExpanded && (
                          <div className="mt-3 rounded-lg border border-border bg-card p-3">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold tracking-wider text-primary uppercase">
                                Suggested Legal Redline Clause
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCopyClause(clause.id, clause.redlineSuggestion)
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-surface-1 px-2 py-1 text-xs font-medium text-foreground hover:border-primary/50"
                              >
                                {copiedClauseId === clause.id ? (
                                  <Check size={12} className="text-saving" aria-hidden="true" />
                                ) : (
                                  <Copy size={12} aria-hidden="true" />
                                )}
                                <span>
                                  {copiedClauseId === clause.id ? "Copied" : "Copy clause"}
                                </span>
                              </button>
                            </div>
                            <p className="mt-2 mb-0 text-xs leading-5 text-foreground">
                              “{clause.redlineSuggestion}”
                            </p>
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="p-3.5 text-xs text-muted-foreground whitespace-nowrap">
                    {CONTRACT_CATEGORY_LABELS[clause.category]}
                  </td>
                  <td className="p-3.5 text-center font-mono text-xs tabular-nums">
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 font-semibold ${
                        clause.weight >= 4
                          ? "border-risk/40 bg-risk/10 text-risk"
                          : "border-border bg-card text-muted-foreground"
                      }`}
                    >
                      {clause.weight}/5
                    </span>
                  </td>
                  <td className="p-3.5">
                    <select
                      aria-label={`Audit status for ${clause.title}`}
                      value={status}
                      onChange={(event) =>
                        setClauseStatus(clause.id, event.target.value as ContractClauseStatus)
                      }
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold ${statusMeta.badgeClass}`}
                    >
                      <option value="verified">Verified</option>
                      <option value="partial">Partial</option>
                      <option value="missing">Missing</option>
                      <option value="na">N/A</option>
                    </select>
                  </td>
                  <td className="p-3.5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => setExpandedId(isExpanded ? null : clause.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-foreground hover:border-primary/50"
                    >
                      <span>{isExpanded ? "Hide" : "Clause"}</span>
                      {isExpanded ? (
                        <ChevronUp size={13} aria-hidden="true" />
                      ) : (
                        <ChevronDown size={13} aria-hidden="true" />
                      )}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { useMemo, useState, type FormEvent } from "react";
import {
  Briefcase,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { summarizeBusinessCaseTray, type BusinessCaseItem } from "@/lib/workspace-context";
import {
  buildFinOpsRoadmap,
  exportRoadmapJiraCsv,
  exportRoadmapLinearMarkdown,
} from "@/lib/finops-roadmap";

const CATEGORY_LABELS: Record<BusinessCaseItem["category"], string> = {
  savings: "Cost Savings",
  "risk-avoidance": "Risk Avoidance",
  "margin-lift": "Margin Lift",
};

function buildBusinessCaseMarkdown(args: {
  orgName: string;
  items: readonly BusinessCaseItem[];
  overlapHaircutPct: number;
  formatMoney: (usd: number) => string;
}): string {
  const { orgName, items, overlapHaircutPct, formatMoney } = args;
  const summary = summarizeBusinessCaseTray(items, overlapHaircutPct);
  const dateStr = new Date().toISOString().slice(0, 10);

  return [
    `# TokenOps Executive Business Case — ${orgName}`,
    `Generated: ${dateStr} | Initiatives Bundled: ${summary.count} | Overlap Haircut: ${items.length >= 2 ? `${overlapHaircutPct}%` : "0% (single item)"}`,
    "",
    "## Financial Summary",
    `- **Gross Monthly Impact:** ${formatMoney(summary.grossMonthlyUsd)}/mo`,
    `- **Conservative Net Monthly Impact:** ${formatMoney(summary.netMonthlyUsd)}/mo`,
    `- **Annualized Impact (12-Month Run-Rate):** ${formatMoney(summary.netAnnualUsd)}/yr`,
    `- **Estimated Implementation Investment:** ${formatMoney(summary.totalImplementationUsd)}`,
    `- **Estimated Payback Period:** ${summary.paybackMonths !== null ? `${summary.paybackMonths.toFixed(1)} months` : "Immediate"}`,
    "",
    "## Bundled Initiatives",
    "| Initiative | Category | Source Tool | Monthly Impact | Impl. Cost | Notes |",
    "| --- | --- | --- | ---: | ---: | --- |",
    ...items.map(
      (item) =>
        `| ${item.title} | ${CATEGORY_LABELS[item.category]} | ${item.sourceTool} | ${formatMoney(item.monthlyImpactUsd)} | ${formatMoney(item.implementationCostUsd)} | ${item.notes.replace(/\|/g, "/")} |`,
    ),
    "",
    "---",
    "_Compiled locally in TokenOps Atlas Persistent Business Case Tray._",
  ].join("\n");
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function BusinessCaseTray() {
  const {
    profile,
    formatMoney,
    addBusinessCaseItem,
    removeBusinessCaseItem,
    clearBusinessCaseItems,
    businessCaseTrayOpen,
    setBusinessCaseTrayOpen,
  } = useWorkspace();

  const [overlapHaircutPct, setOverlapHaircutPct] = useState(15);
  const [trayView, setTrayView] = useState<"items" | "roadmap">("items");
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState("");
  const [monthlyImpact, setMonthlyImpact] = useState("4500");
  const [implCost, setImplCost] = useState("2000");
  const [category, setCategory] = useState<BusinessCaseItem["category"]>("savings");
  const [copied, setCopied] = useState(false);
  const [copiedLinear, setCopiedLinear] = useState(false);

  const items = profile.businessCaseItems;
  const summary = useMemo(
    () => summarizeBusinessCaseTray(items, overlapHaircutPct),
    [items, overlapHaircutPct],
  );
  const roadmap = useMemo(() => buildFinOpsRoadmap(items), [items]);

  const handleManualAdd = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) return;
    addBusinessCaseItem({
      title: title.trim(),
      sourceTool: "Manual Initiative",
      sourcePath: "/dashboard",
      monthlyImpactUsd: Math.max(0, Number(monthlyImpact) || 0),
      implementationCostUsd: Math.max(0, Number(implCost) || 0),
      category,
      notes: "Added directly in Business Case Tray.",
    });
    setTitle("");
    setShowAddForm(false);
  };

  const handleCopyMarkdown = async () => {
    const md = buildBusinessCaseMarkdown({
      orgName: profile.orgName,
      items,
      overlapHaircutPct,
      formatMoney,
    });
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in restricted frame
    }
  };

  const handleExportMarkdown = () => {
    const md = buildBusinessCaseMarkdown({
      orgName: profile.orgName,
      items,
      overlapHaircutPct,
      formatMoney,
    });
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokenops-business-case-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const headers = [
      "Initiative",
      "Category",
      "Source Tool",
      "Monthly Impact (USD)",
      "Annual Impact (USD)",
      "Implementation Cost (USD)",
      "Added Date",
      "Notes",
    ];
    const rows = items.map((item) => [
      item.title,
      CATEGORY_LABELS[item.category],
      item.sourceTool,
      item.monthlyImpactUsd,
      item.monthlyImpactUsd * 12,
      item.implementationCostUsd,
      item.addedAt,
      item.notes,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokenops-business-case-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJiraCsv = () => {
    const csv = exportRoadmapJiraCsv(profile.orgName, roadmap);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokenops-30-60-90-jira-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyLinearRoadmap = async () => {
    const md = exportRoadmapLinearMarkdown(profile.orgName, roadmap);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedLinear(true);
      setTimeout(() => setCopiedLinear(false), 2000);
    } catch {
      // Clipboard blocked in restricted frame
    }
  };

  return (
    <div className="fixed right-3 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-50 md:right-4 md:bottom-4 print:hidden">
      {!businessCaseTrayOpen ? (
        <button
          type="button"
          onClick={() => setBusinessCaseTrayOpen(true)}
          className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg transition-colors sm:gap-2 sm:px-3.5 sm:py-2.5 ${
            items.length > 0
              ? "border-saving/50 bg-card text-foreground hover:border-saving"
              : "border-border bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground"
          }`}
          aria-label="Open Persistent Business Case Tray"
        >
          <Briefcase
            size={14}
            className={items.length > 0 ? "text-saving" : "text-primary"}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">Business Case</span>
          <span className="sm:hidden">Case</span>
          <span
            className={`rounded-md px-1.5 py-0.5 font-mono text-xs ${
              items.length > 0 ? "bg-saving/15 text-saving" : "bg-surface-1 text-muted-foreground"
            }`}
          >
            {items.length}
          </span>
          {items.length > 0 && (
            <span className="font-mono text-saving">{formatMoney(summary.netMonthlyUsd)}/mo</span>
          )}
          <ChevronUp size={13} aria-hidden="true" />
        </button>
      ) : (
        <aside
          aria-label="Persistent Business Case Tray"
          className="flex max-h-[70dvh] w-[min(94vw,420px)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl md:max-h-[82vh] md:rounded-xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-border bg-surface-1 px-4 py-3">
            <div className="flex items-center gap-2">
              <Briefcase size={15} className="text-saving" aria-hidden="true" />
              <div>
                <div className="text-xs font-semibold text-foreground">
                  Business Case Tray ({summary.count})
                </div>
                <div className="font-mono text-xs text-muted-foreground">{profile.orgName}</div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {items.length > 0 && (
                <button
                  type="button"
                  onClick={clearBusinessCaseItems}
                  className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:border-risk/50 hover:text-risk"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setBusinessCaseTrayOpen(false)}
                aria-label="Collapse Business Case Tray"
                className="rounded-md border border-border p-1 text-muted-foreground hover:text-foreground"
              >
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-3 gap-2 border-b border-border bg-card px-4 py-3">
            <div className="rounded-lg border border-saving/30 bg-saving/10 p-2">
              <div className="font-mono text-xs text-saving">Net / mo</div>
              <div className="font-mono text-sm font-bold text-saving">
                {formatMoney(summary.netMonthlyUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2">
              <div className="font-mono text-xs text-muted-foreground">Annual</div>
              <div className="font-mono text-sm font-bold text-foreground">
                {formatMoney(summary.netAnnualUsd)}
              </div>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-2">
              <div className="font-mono text-xs text-muted-foreground">Payback</div>
              <div className="font-mono text-sm font-bold text-foreground">
                {summary.paybackMonths !== null ? `${summary.paybackMonths.toFixed(1)}m` : "—"}
              </div>
            </div>
          </div>

          {/* Tray View Switcher: Initiatives vs 30/60/90 Roadmap */}
          <div className="grid grid-cols-2 gap-1.5 border-b border-border bg-surface-1/70 px-4 py-2">
            <button
              type="button"
              onClick={() => setTrayView("items")}
              className={`min-h-9 rounded-md border text-xs font-semibold transition-colors ${
                trayView === "items"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              Initiatives ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTrayView("roadmap")}
              className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md border text-xs font-semibold transition-colors ${
                trayView === "roadmap"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <CalendarRange size={13} aria-hidden="true" />
              <span>30/60/90 Roadmap</span>
            </button>
          </div>

          {/* Overlap Haircut Control */}
          {trayView === "items" && items.length >= 2 && (
            <div className="border-b border-border bg-surface-1/60 px-4 py-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Multi-initiative overlap haircut</span>
                <span className="font-mono font-semibold text-foreground">
                  -{overlapHaircutPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={40}
                step={5}
                value={overlapHaircutPct}
                aria-label="Multi-initiative overlap haircut percentage"
                onChange={(e) => setOverlapHaircutPct(Number(e.target.value))}
                className="mt-1 w-full"
              />
            </div>
          )}

          {/* Body */}
          <div className="flex-1 space-y-2 overflow-y-auto p-4">
            {trayView === "roadmap" ? (
              items.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border bg-surface-1 p-4 text-center text-xs text-muted-foreground">
                  Add at least one initiative from Calculators, Models, Optimize, or Dashboard to
                  auto-sequence a 30/60/90-day Jira &amp; Linear sprint roadmap.
                </div>
              ) : (
                <div className="space-y-3">
                  {roadmap.phases.map((phase) => (
                    <div
                      key={phase.id}
                      className="rounded-lg border border-border bg-surface-1 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-foreground">{phase.label}</span>
                        <span className="font-mono font-semibold text-saving">
                          +{formatMoney(phase.monthlyImpactUsd)}/mo
                        </span>
                      </div>
                      <p className="mt-0.5 mb-2 text-[11px] text-muted-foreground">
                        {phase.subtitle}
                      </p>
                      {phase.initiatives.length === 0 ? (
                        <p className="m-0 text-[11px] text-muted-foreground">
                          No initiatives assigned to this window.
                        </p>
                      ) : (
                        <ul className="m-0 space-y-1.5 pl-0 list-none">
                          {phase.initiatives.map((init) => (
                            <li
                              key={init.item.id}
                              className="rounded-md border border-border bg-card p-2"
                            >
                              <div className="flex items-center justify-between gap-2 font-medium text-foreground">
                                <span>{init.item.title}</span>
                                <span className="shrink-0 font-mono text-[11px] text-saving">
                                  +{formatMoney(init.item.monthlyImpactUsd)}
                                </span>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] text-muted-foreground">
                                <span>
                                  {init.ownerTrack} · {init.storyPoints} pts
                                </span>
                                <span>{init.priority} priority</span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )
            ) : items.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border bg-surface-1 p-4 text-center text-xs text-muted-foreground">
                Bundle savings, margin lift, or risk avoidance from{" "}
                <strong className="text-foreground">Model Comparator</strong>,{" "}
                <strong className="text-foreground">Prompt Diff Lab</strong>,{" "}
                <strong className="text-foreground">DAG Modeler</strong>,{" "}
                <strong className="text-foreground">Replay</strong>, or{" "}
                <strong className="text-foreground">Calculators</strong> into one combined executive
                business case and 30/60/90 roadmap.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-border bg-surface-1 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-foreground">{item.title}</div>
                    <button
                      type="button"
                      onClick={() => removeBusinessCaseItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="text-muted-foreground hover:text-risk"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono">
                    <span className="font-bold text-saving">
                      +{formatMoney(item.monthlyImpactUsd)}/mo
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-xs ${
                        item.category === "risk-avoidance"
                          ? "border-risk/40 bg-risk/10 text-risk"
                          : item.category === "margin-lift"
                            ? "border-money/40 bg-money-fill text-money-text"
                            : "border-saving/40 bg-saving/10 text-saving"
                      }`}
                    >
                      {CATEGORY_LABELS[item.category]}
                    </span>
                  </div>
                  {item.notes && <p className="mt-1.5 m-0 text-muted-foreground">{item.notes}</p>}
                  <div className="mt-2 flex items-center justify-between border-t border-border pt-1.5 font-mono text-muted-foreground">
                    <span>Impl: {formatMoney(item.implementationCostUsd)}</span>
                    <a
                      href={item.sourcePath}
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      <span>{item.sourceTool}</span>
                      <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  </div>
                </div>
              ))
            )}

            {/* Quick Manual Add Form */}
            {trayView === "items" &&
              (showAddForm ? (
                <form
                  onSubmit={handleManualAdd}
                  className="space-y-2 rounded-lg border border-primary/40 bg-surface-1 p-3 text-xs"
                >
                  <div className="flex items-center justify-between font-semibold text-foreground">
                    <span>Add Custom Initiative</span>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      aria-label="Cancel adding initiative"
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    placeholder="Initiative title (e.g. Semantic Cache Rollout)"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded border border-border bg-card px-2.5 py-1.5 text-foreground"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      placeholder="Monthly USD"
                      value={monthlyImpact}
                      onChange={(e) => setMonthlyImpact(e.target.value)}
                      className="rounded border border-border bg-card px-2 py-1.5 font-mono text-foreground"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Impl Cost USD"
                      value={implCost}
                      onChange={(e) => setImplCost(e.target.value)}
                      className="rounded border border-border bg-card px-2 py-1.5 font-mono text-foreground"
                    />
                  </div>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as BusinessCaseItem["category"])}
                    className="w-full rounded border border-border bg-card px-2 py-1.5 text-foreground"
                  >
                    <option value="savings">Cost Savings</option>
                    <option value="margin-lift">Margin Lift</option>
                    <option value="risk-avoidance">Risk Avoidance</option>
                  </select>
                  <button
                    type="submit"
                    className="primary-action button-action min-h-10 w-full justify-center text-xs"
                  >
                    Save to Tray
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowAddForm(true)}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-border py-2 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground"
                >
                  <Plus size={13} aria-hidden="true" />
                  <span>Add custom initiative</span>
                </button>
              ))}
          </div>

          {/* Export Footer */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border bg-surface-1 px-4 py-3">
            {trayView === "roadmap" ? (
              <>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => void handleCopyLinearRoadmap()}
                  className="secondary-action min-h-10 flex-1 justify-center whitespace-nowrap text-xs disabled:opacity-50"
                >
                  {copiedLinear ? (
                    <Check size={12} aria-hidden="true" />
                  ) : (
                    <Copy size={12} aria-hidden="true" />
                  )}
                  <span>{copiedLinear ? "Copied Linear" : "Linear (.md)"}</span>
                </button>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={handleExportJiraCsv}
                  className="primary-action button-action min-h-10 flex-1 justify-center whitespace-nowrap text-xs disabled:opacity-50"
                >
                  <Download size={12} aria-hidden="true" />
                  <span>Jira (.csv)</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={() => void handleCopyMarkdown()}
                  className="secondary-action min-h-10 flex-1 justify-center whitespace-nowrap text-xs disabled:opacity-50"
                >
                  {copied ? (
                    <Check size={12} aria-hidden="true" />
                  ) : (
                    <Copy size={12} aria-hidden="true" />
                  )}
                  <span>{copied ? "Copied" : "Copy (.md)"}</span>
                </button>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={handleExportMarkdown}
                  className="primary-action button-action min-h-10 flex-1 justify-center whitespace-nowrap text-xs disabled:opacity-50"
                >
                  <Download size={12} aria-hidden="true" />
                  <span>Brief (.md)</span>
                </button>
                <button
                  type="button"
                  disabled={items.length === 0}
                  onClick={handleExportCsv}
                  className="secondary-action min-h-10 justify-center whitespace-nowrap text-xs disabled:opacity-50"
                >
                  <Download size={12} aria-hidden="true" />
                  <span>CSV</span>
                </button>
              </>
            )}
          </div>
        </aside>
      )}
    </div>
  );
}

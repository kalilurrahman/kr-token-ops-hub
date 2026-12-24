import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, Check, Copy, GitCompareArrows, RotateCcw, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { spendToBand, type WorkspaceScenarioSnapshot } from "@/lib/workspace-context";

export const OPEN_SCENARIO_COMPARE_EVENT = "tokenops-open-scenario-compare";

export function dispatchOpenScenarioCompare() {
  window.dispatchEvent(new Event(OPEN_SCENARIO_COMPARE_EVENT));
}

function formatSignedMoney(deltaUsd: number, formatMoney: (usd: number) => string): string {
  if (Math.abs(deltaUsd) < 0.5) return formatMoney(0);
  return `${deltaUsd > 0 ? "+" : "-"}${formatMoney(Math.abs(deltaUsd))}`;
}

export function WorkspaceScenarioCompareModal() {
  const { profile, updateProfile, formatMoney } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [leftId, setLeftId] = useState<string>("__live__");
  const [rightId, setRightId] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_SCENARIO_COMPARE_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_SCENARIO_COMPARE_EVENT, onOpen);
  }, []);

  const liveSnapshot = useMemo<WorkspaceScenarioSnapshot>(
    () => ({
      id: "__live__",
      name: "Current Live Workspace",
      savedAt: new Date().toISOString().slice(0, 10),
      orgName: profile.orgName,
      currency: profile.currency,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
      monthlyAiSpendUsd: profile.monthlyAiSpendUsd,
      monthlyAiBudgetUsd: profile.monthlyAiBudgetUsd,
      cacheHitRatePct: profile.cacheHitRatePct,
      zdrRequired: profile.zdrRequired,
      primaryWorkload: profile.primaryWorkload,
      activeLens: profile.activeLens,
      businessCaseCount: profile.businessCaseItems.length,
      customModelCount: profile.customModels.length,
    }),
    [profile],
  );

  const scenarios = profile.savedScenarios;

  const allOptions = useMemo(() => [liveSnapshot, ...scenarios], [liveSnapshot, scenarios]);

  const left = useMemo(
    () => allOptions.find((s) => s.id === leftId) ?? liveSnapshot,
    [allOptions, leftId, liveSnapshot],
  );

  const right = useMemo(
    () => allOptions.find((s) => s.id === rightId) ?? scenarios[0] ?? liveSnapshot,
    [allOptions, rightId, scenarios, liveSnapshot],
  );

  const handleSaveSnapshot = () => {
    const trimmed = newName.trim() || `Snapshot ${scenarios.length + 1}`;
    const id = `scn-${Date.now().toString(36)}`;
    const snapshot: WorkspaceScenarioSnapshot = {
      ...liveSnapshot,
      id,
      name: trimmed,
      savedAt: new Date().toISOString().slice(0, 10),
    };
    const next = [snapshot, ...scenarios].slice(0, 16);
    updateProfile({ savedScenarios: next });
    setRightId(id);
    setNewName("");
  };

  const handleRestore = (snap: WorkspaceScenarioSnapshot) => {
    if (snap.id === "__live__") return;
    updateProfile({
      orgName: snap.orgName,
      currency: snap.currency,
      enterpriseDiscountPct: snap.enterpriseDiscountPct,
      monthlyAiSpendUsd: snap.monthlyAiSpendUsd,
      monthlyAiBudgetUsd: snap.monthlyAiBudgetUsd,
      cacheHitRatePct: snap.cacheHitRatePct,
      zdrRequired: snap.zdrRequired,
      primaryWorkload: snap.primaryWorkload,
      activeLens: snap.activeLens,
      spendBand: spendToBand(snap.monthlyAiSpendUsd),
    });
  };

  const handleDelete = (id: string) => {
    const next = scenarios.filter((s) => s.id !== id);
    updateProfile({ savedScenarios: next });
    if (leftId === id) setLeftId("__live__");
    if (rightId === id) setRightId(next[0]?.id ?? "");
  };

  const diffRows = useMemo(() => {
    const spendDelta = right.monthlyAiSpendUsd - left.monthlyAiSpendUsd;
    const budgetDelta = right.monthlyAiBudgetUsd - left.monthlyAiBudgetUsd;
    const leftVar = left.monthlyAiSpendUsd - left.monthlyAiBudgetUsd;
    const rightVar = right.monthlyAiSpendUsd - right.monthlyAiBudgetUsd;
    const varDelta = rightVar - leftVar;
    const discountDelta = right.enterpriseDiscountPct - left.enterpriseDiscountPct;
    const cacheDelta = right.cacheHitRatePct - left.cacheHitRatePct;

    return [
      {
        label: "Monthly AI Spend",
        left: formatMoney(left.monthlyAiSpendUsd),
        right: formatMoney(right.monthlyAiSpendUsd),
        delta: formatSignedMoney(spendDelta, formatMoney),
        tone: spendDelta < 0 ? "saving" : spendDelta > 0 ? "risk" : "neutral",
      },
      {
        label: "Monthly AI Budget",
        left: formatMoney(left.monthlyAiBudgetUsd),
        right: formatMoney(right.monthlyAiBudgetUsd),
        delta: formatSignedMoney(budgetDelta, formatMoney),
        tone: "neutral",
      },
      {
        label: "Budget Variance (Spend − Budget)",
        left: formatSignedMoney(leftVar, formatMoney),
        right: formatSignedMoney(rightVar, formatMoney),
        delta: formatSignedMoney(varDelta, formatMoney),
        tone: varDelta < 0 ? "saving" : varDelta > 0 ? "risk" : "neutral",
      },
      {
        label: "Enterprise Discount (EDP/MACC)",
        left: `${left.enterpriseDiscountPct}%`,
        right: `${right.enterpriseDiscountPct}%`,
        delta: `${discountDelta > 0 ? "+" : ""}${discountDelta}%`,
        tone: discountDelta > 0 ? "saving" : discountDelta < 0 ? "risk" : "neutral",
      },
      {
        label: "Cache Hit Rate",
        left: `${left.cacheHitRatePct}%`,
        right: `${right.cacheHitRatePct}%`,
        delta: `${cacheDelta > 0 ? "+" : ""}${cacheDelta}%`,
        tone: cacheDelta > 0 ? "saving" : cacheDelta < 0 ? "risk" : "neutral",
      },
      {
        label: "Zero Data Retention (ZDR)",
        left: left.zdrRequired ? "Required" : "Optional",
        right: right.zdrRequired ? "Required" : "Optional",
        delta: left.zdrRequired === right.zdrRequired ? "Unchanged" : "Changed",
        tone: "neutral",
      },
      {
        label: "Active Role Lens",
        left: left.activeLens.toUpperCase(),
        right: right.activeLens.toUpperCase(),
        delta: left.activeLens === right.activeLens ? "Unchanged" : "Changed",
        tone: "neutral",
      },
      {
        label: "Business Case Items / Custom SKUs",
        left: `${left.businessCaseCount} / ${left.customModelCount}`,
        right: `${right.businessCaseCount} / ${right.customModelCount}`,
        delta: `${right.businessCaseCount - left.businessCaseCount >= 0 ? "+" : ""}${right.businessCaseCount - left.businessCaseCount} items`,
        tone: "neutral",
      },
    ] as const;
  }, [left, right, formatMoney]);

  const handleCopyDiff = async () => {
    const md = [
      `# Workspace Scenario Comparison`,
      `**Baseline (A):** ${left.name} (${left.savedAt}) vs. **Target (B):** ${right.name} (${right.savedAt})`,
      "",
      "| Metric | Scenario A | Scenario B | Delta (B − A) |",
      "| :--- | ---: | ---: | ---: |",
      ...diffRows.map((row) => `| ${row.label} | ${row.left} | ${row.right} | ${row.delta} |`),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[88vh] max-w-4xl overflow-y-auto bg-card text-foreground">
        <div className="border-b border-border pb-3">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <GitCompareArrows size={13} aria-hidden="true" />
            <span>Browser-Local Scenario Diff</span>
          </div>
          <DialogTitle className="mt-1 text-xl font-semibold text-foreground">
            Saved Workspace Scenarios &amp; Side-by-Side Diff
          </DialogTitle>
          <DialogDescription className="mt-1 text-sm text-muted-foreground">
            Snapshot your current workspace assumptions (spend, budget, EDP discount, caching, ZDR)
            and compare any two scenarios side by side. Stored locally and included in Unified Local
            Backup.
          </DialogDescription>
        </div>

        {/* Save new snapshot */}
        <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface-1 p-3">
          <label className="grid flex-1 min-w-[200px] gap-1 text-xs font-medium text-muted-foreground">
            Save current workspace as named scenario
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g., Q1 Target — 80% Cache + 22% EDP"
              className="rounded-md border border-border bg-card px-3 py-1.5 text-sm text-foreground"
            />
          </label>
          <button
            type="button"
            onClick={handleSaveSnapshot}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <BookmarkPlus size={14} aria-hidden="true" />
            <span>Save Snapshot</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyDiff()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copied ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>{copied ? "Copied Diff" : "Copy Diff (.md)"}</span>
          </button>
        </div>

        {/* Selectors */}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Scenario A (Baseline)
            <select
              value={left.id}
              onChange={(e) => setLeftId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
            >
              {allOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.savedAt})
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Scenario B (Target)
            <select
              value={right.id}
              onChange={(e) => setRightId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
            >
              {allOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.savedAt})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Diff table */}
        <div className="overflow-x-auto rounded-lg border border-border bg-surface-1">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border bg-card text-xs text-muted-foreground">
                <th className="p-3 font-semibold text-foreground">Metric</th>
                <th className="p-3 font-semibold text-foreground">{left.name}</th>
                <th className="p-3 font-semibold text-foreground">{right.name}</th>
                <th className="p-3 font-semibold text-foreground">Delta (B − A)</th>
              </tr>
            </thead>
            <tbody>
              {diffRows.map((row) => (
                <tr key={row.label} className="border-b border-border last:border-b-0">
                  <td className="p-3 font-medium text-foreground">{row.label}</td>
                  <td className="p-3 font-mono text-xs text-muted-foreground">{row.left}</td>
                  <td className="p-3 font-mono text-xs text-foreground">{row.right}</td>
                  <td
                    className={`p-3 font-mono text-xs font-semibold ${
                      row.tone === "saving"
                        ? "text-saving"
                        : row.tone === "risk"
                          ? "text-risk"
                          : "text-muted-foreground"
                    }`}
                  >
                    {row.delta}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Saved snapshots list */}
        <div className="grid gap-2">
          <div className="text-xs font-semibold text-muted-foreground uppercase">
            Saved Snapshots ({scenarios.length}/16)
          </div>
          {scenarios.length === 0 ? (
            <p className="m-0 rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
              No saved scenarios yet. Enter a label above and click “Save Snapshot” to start
              comparing cost-reduction targets against your baseline.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {scenarios.map((snap) => (
                <div
                  key={snap.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-1 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold text-foreground">{snap.name}</div>
                    <div className="font-mono text-muted-foreground tabular-nums">
                      {formatMoney(snap.monthlyAiSpendUsd)}/mo · {snap.cacheHitRatePct}% cache · -
                      {snap.enterpriseDiscountPct}% disc
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleRestore(snap)}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 font-medium text-foreground hover:border-primary/50"
                      title="Restore this scenario into active workspace"
                    >
                      <RotateCcw size={12} aria-hidden="true" />
                      <span>Load</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(snap.id)}
                      className="inline-flex items-center rounded-md border border-border bg-card p-1 text-muted-foreground hover:border-risk/50 hover:text-risk"
                      aria-label={`Delete scenario ${snap.name}`}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

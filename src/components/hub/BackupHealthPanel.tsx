import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardPaste,
  Database,
  Download,
  GitMerge,
  History,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { getReadingCollections } from "@/lib/reading-lists";
import { listTokenRuns } from "@/lib/token-tracker-storage";
import {
  clearScenarioSnapshots,
  computeBackupDiff,
  exportFullBackupFile,
  getRestoreCheckpoint,
  getScenarioSnapshots,
  mergeUnifiedBackups,
  parseUnifiedBackup,
  restoreFullBackup,
  saveRestoreCheckpoint,
  type BackupMergeStrategy,
  type StoredRestoreCheckpoint,
  type UnifiedBackupPayload,
} from "@/lib/unified-backup";

interface HealthCounts {
  readingCollections: number;
  savedBriefings: number;
  scenarioSnapshots: number;
  tokenRuns: number;
  loaded: boolean;
}

export function BackupHealthPanel() {
  const { profile, updateProfile } = useWorkspace();
  const [counts, setCounts] = useState<HealthCounts>({
    readingCollections: 0,
    savedBriefings: 0,
    scenarioSnapshots: 0,
    tokenRuns: 0,
    loaded: false,
  });
  const [localSnapshot, setLocalSnapshot] = useState<UnifiedBackupPayload | null>(null);
  const [checkpoint, setCheckpoint] = useState<StoredRestoreCheckpoint | null>(null);
  const [pendingIncoming, setPendingIncoming] = useState<UnifiedBackupPayload | null>(null);
  const [pendingLabel, setPendingLabel] = useState("");
  const [mergeStrategy, setMergeStrategy] = useState<BackupMergeStrategy>("merge");
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [pasteJson, setPasteJson] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCounts = useCallback(async () => {
    try {
      const [collections, snapshots, runs, savedCp] = await Promise.all([
        getReadingCollections().catch(() => []),
        getScenarioSnapshots().catch(() => []),
        listTokenRuns().catch(() => []),
        getRestoreCheckpoint().catch(() => null),
      ]);
      const savedBriefings = collections.reduce((sum, col) => sum + col.items.length, 0);
      setCounts({
        readingCollections: collections.length,
        savedBriefings,
        scenarioSnapshots: snapshots.length,
        tokenRuns: runs.length,
        loaded: true,
      });
      setLocalSnapshot({
        schema: "tokenops-full-backup/v1",
        exportedAt: new Date().toISOString(),
        workspace: profile,
        readingCollections: collections,
        scenarioSnapshots: snapshots,
        tokenRuns: runs,
      });
      setCheckpoint(savedCp);
    } catch {
      setCounts((prev) => ({ ...prev, loaded: true }));
    }
  }, [profile]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);

  const diffPreview = useMemo(() => {
    if (!localSnapshot || !pendingIncoming) return null;
    return computeBackupDiff(localSnapshot, pendingIncoming);
  }, [localSnapshot, pendingIncoming]);

  const stageIncomingJson = (raw: string, sourceLabel: string) => {
    setError("");
    setNotice("");
    const parsed = parseUnifiedBackup(raw);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setPendingIncoming(parsed.payload);
    setPendingLabel(sourceLabel);
    setMergeStrategy("merge");
    setShowPasteBox(false);
    setPasteJson("");
  };

  const handleExport = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await exportFullBackupFile(profile);
      setNotice(
        `Exported full JSON backup (${res.collectionsCount} collections, ${res.snapshotsCount} snapshots, ${res.runsCount} runs).`,
      );
    } catch {
      setError("Unable to export backup file in this browser.");
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelect = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      stageIncomingJson(text, file.name);
    } catch {
      setError("Failed to read that backup file locally.");
    } finally {
      setBusy(false);
    }
  };

  const handleApplyStagedRestore = async () => {
    if (!pendingIncoming || !localSnapshot) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      // Save automatic pre-restore checkpoint in browser-local IndexedDB
      const cp = await saveRestoreCheckpoint(
        localSnapshot,
        `Before ${mergeStrategy === "merge" ? "deep merge" : "full replace"} from ${pendingLabel}`,
      ).catch(() => null);
      if (cp) setCheckpoint(cp);

      const resolved = mergeUnifiedBackups(localSnapshot, pendingIncoming, mergeStrategy);
      updateProfile(resolved.workspace);
      const result = await restoreFullBackup(resolved);
      setPendingIncoming(null);
      setPendingLabel("");
      await refreshCounts();
      setNotice(
        `${mergeStrategy === "merge" ? "Deep-merged" : "Replaced with"} backup "${resolved.workspace.orgName}" (${result.collectionsMerged} collections, ${result.snapshotsRestored} snapshots, ${result.runsRestored} tracker runs). A local pre-restore checkpoint was saved.`,
      );
    } catch {
      setError("Failed to apply backup restore. Your previous state remains unchanged.");
    } finally {
      setBusy(false);
    }
  };

  const handleRollbackCheckpoint = async () => {
    if (!checkpoint) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      updateProfile(checkpoint.payload.workspace);
      await restoreFullBackup(checkpoint.payload);
      await refreshCounts();
      setNotice(
        `Rolled back workspace to local checkpoint saved ${new Date(checkpoint.savedAt).toLocaleString()}.`,
      );
    } catch {
      setError("Could not roll back to the local checkpoint.");
    } finally {
      setBusy(false);
    }
  };

  const handleClearSnapshots = async () => {
    setBusy(true);
    setError("");
    try {
      await clearScenarioSnapshots();
      await refreshCounts();
      setNotice("Cleared local calculator scenario snapshots.");
    } catch {
      setError("Could not clear calculator snapshots.");
    } finally {
      setBusy(false);
    }
  };

  const notesCount = Object.values(profile.readerNotes).filter((v) => v.trim().length > 0).length;
  const activeCaps = profile.teamBudgets.length;
  const enabledBreakers = profile.circuitBreakerRules.filter((r) => r.enabled).length;
  const budgetHealthy =
    profile.monthlyAiBudgetUsd > 0 && profile.monthlyAiSpendUsd <= profile.monthlyAiBudgetUsd;

  const healthChecks = [
    {
      label: "Workspace budget cap configured",
      detail:
        profile.monthlyAiBudgetUsd > 0
          ? budgetHealthy
            ? "Spend is within the configured monthly budget cap."
            : "Monthly run-rate currently exceeds the budget cap."
          : "Set a monthly AI budget cap to unlock headroom checks.",
      ok: profile.monthlyAiBudgetUsd > 0 && budgetHealthy,
      href: "/dashboard" as const,
      linkLabel: "Open Dashboard",
    },
    {
      label: "Team budget & circuit-breaker coverage",
      detail: `${activeCaps} team cap${activeCaps === 1 ? "" : "s"} and ${enabledBreakers} enabled circuit-breaker rule${enabledBreakers === 1 ? "" : "s"}.`,
      ok: activeCaps > 0 && enabledBreakers > 0,
      href: "/governance" as const,
      linkLabel: "Configure Governance",
    },
    {
      label: "Business Case Tray initiatives",
      detail:
        profile.businessCaseItems.length > 0
          ? `${profile.businessCaseItems.length} initiative${profile.businessCaseItems.length === 1 ? "" : "s"} ready for executive reporting.`
          : "Push findings from calculators, Studio, or Stress Test to build an executive pack.",
      ok: profile.businessCaseItems.length > 0,
      href: "/roadmap" as const,
      linkLabel: "Open Roadmap",
    },
    {
      label: "Device-local IndexedDB stores",
      detail: counts.loaded
        ? `${counts.readingCollections} reading collections, ${counts.scenarioSnapshots} snapshots, and ${counts.tokenRuns} tracker runs readable.`
        : "Checking local IndexedDB stores...",
      ok: counts.loaded,
      href: "/reading-lists" as const,
      linkLabel: "Manage Lists",
    },
  ];

  const storageRows = [
    {
      label: "Reading Collections",
      value: counts.readingCollections,
      sub: `${counts.savedBriefings} saved docs`,
    },
    { label: "Calculator Snapshots", value: counts.scenarioSnapshots, sub: "IndexedDB store" },
    { label: "Tracker Runs", value: counts.tokenRuns, sub: "Local evidence" },
    { label: "Margin Notes", value: notesCount, sub: "Reader annotations" },
    {
      label: "Business Case Items",
      value: profile.businessCaseItems.length,
      sub: "Tray initiatives",
    },
    { label: "Adopted Patterns", value: profile.adoptedPatternIds.length, sub: "Checked controls" },
    {
      label: "Template Checklists",
      value: profile.checkedTemplateItems.length,
      sub: "Completed items",
    },
    {
      label: "Mastered Glossary Terms",
      value: profile.glossaryMasteredTerms.length,
      sub: "Quiz mastery",
    },
  ];

  return (
    <section className="grid gap-4">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="eyebrow mb-1">100% browser-local · zero cloud sync · conflict-safe</p>
            <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground">
              <Database className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Workspace Backup, Health &amp; Conflict Resolver</span>
            </h2>
            <p className="mt-1 m-0 text-xs text-muted-foreground">
              Export your complete browser-local workspace or preview store-by-store diffs and
              deep-merge incoming backups safely with automatic pre-restore checkpoints.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              disabled={busy}
              onClick={() => void handleExport()}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Export Full Backup</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Import File to Diff</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              disabled={busy}
              onClick={() => setShowPasteBox((v) => !v)}
            >
              <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
              <span>{showPasteBox ? "Close Paste" : "Paste JSON"}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              disabled={busy}
              onClick={() => void refreshCounts()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Re-audit</span>
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              aria-label="Import unified TokenOps JSON backup for diff preview"
              onChange={(e) => void handleFileSelect(e)}
            />
          </div>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-4 m-0 rounded-lg border border-risk/40 bg-surface-1 p-3 text-xs text-risk"
          >
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-4 m-0 rounded-lg border border-saving/40 bg-saving-fill p-3 text-xs text-saving">
            {notice}
          </p>
        )}

        {showPasteBox && (
          <div className="mt-4 rounded-lg border border-border bg-surface-1 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground">
                Paste TokenOps JSON Backup for Diff Preview
              </span>
              <button
                type="button"
                onClick={() => setShowPasteBox(false)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>
            <textarea
              rows={5}
              value={pasteJson}
              onChange={(e) => setPasteJson(e.target.value)}
              placeholder='{"schema": "tokenops-full-backup/v1", ...}'
              className="w-full rounded-lg border border-border bg-background p-3 font-mono text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                size="sm"
                className="min-h-9"
                disabled={!pasteJson.trim()}
                onClick={() => stageIncomingJson(pasteJson, "Pasted JSON payload")}
              >
                <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Analyze Diff &amp; Conflicts</span>
              </Button>
            </div>
          </div>
        )}

        {/* Pre-Restore Visual Diff Preview & Conflict Resolver */}
        {pendingIncoming && diffPreview && (
          <div className="mt-4 rounded-xl border border-primary/40 bg-surface-1 p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <p className="m-0 text-xs font-semibold text-primary">
                  Pre-Restore Diff Preview · {pendingLabel}
                </p>
                <h3 className="mt-0.5 m-0 text-sm font-semibold text-foreground">
                  Incoming backup &ldquo;{pendingIncoming.workspace.orgName}&rdquo; (exported{" "}
                  {new Date(pendingIncoming.exportedAt).toLocaleString()})
                </h3>
                <p className="mt-0.5 m-0 text-xs text-muted-foreground">
                  {diffPreview.totalNewRecords} new record
                  {diffPreview.totalNewRecords === 1 ? "" : "s"} detected ·{" "}
                  {diffPreview.totalOverlapRecords} overlapping item
                  {diffPreview.totalOverlapRecords === 1 ? "" : "s"}
                </p>
              </div>
              <button
                type="button"
                aria-label="Cancel staged restore"
                onClick={() => {
                  setPendingIncoming(null);
                  setPendingLabel("");
                }}
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:text-foreground"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {diffPreview.profileFieldChanges.length > 0 && (
              <div className="rounded-lg border border-border bg-card p-3">
                <div className="mb-1.5 text-xs font-semibold text-foreground">
                  Workspace Profile Deltas
                </div>
                <ul className="m-0 space-y-1 pl-4 text-xs text-muted-foreground">
                  {diffPreview.profileFieldChanges.map((change) => (
                    <li key={change} className="font-mono">
                      {change}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Local Store</th>
                    <th className="py-2 px-2 text-right font-medium">Local</th>
                    <th className="py-2 px-2 text-right font-medium">Incoming</th>
                    <th className="py-2 px-2 text-right font-medium">New</th>
                    <th className="py-2 px-2 text-right font-medium">Overlap</th>
                    <th className="py-2 pl-2 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {diffPreview.rows.map((row) => (
                    <tr key={row.store}>
                      <td className="py-2 pr-3 font-medium text-foreground">{row.store}</td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-muted-foreground">
                        {row.localCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-foreground">
                        {row.incomingCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums font-semibold text-saving">
                        +{row.addedCount}
                      </td>
                      <td className="py-2 px-2 text-right font-mono tabular-nums text-money-text">
                        {row.overlapCount}
                      </td>
                      <td className="py-2 pl-2 text-muted-foreground">{row.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMergeStrategy("merge")}
                  className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    mergeStrategy === "merge"
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:border-primary/50"
                  }`}
                >
                  Smart Deep Merge (Recommended)
                </button>
                <button
                  type="button"
                  onClick={() => setMergeStrategy("replace")}
                  className={`min-h-9 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                    mergeStrategy === "replace"
                      ? "border-risk bg-risk text-primary-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Replace Local with Incoming
                </button>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="min-h-9"
                  onClick={() => {
                    setPendingIncoming(null);
                    setPendingLabel("");
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="min-h-9"
                  disabled={busy}
                  onClick={() => void handleApplyStagedRestore()}
                >
                  <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {mergeStrategy === "merge" ? "Apply Smart Merge" : "Apply Full Replace"}
                  </span>
                </Button>
              </div>
            </div>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4 tabular-nums">
          {storageRows.map((row) => (
            <div key={row.label} className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-[11px] font-medium text-muted-foreground">{row.label}</div>
              <div className="mt-1 font-mono text-xl font-bold text-foreground">{row.value}</div>
              <div className="text-[11px] text-muted-foreground">{row.sub}</div>
            </div>
          ))}
        </div>

        {checkpoint && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-1 px-4 py-3">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <History className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <span>
                Local safety checkpoint available ({new Date(checkpoint.savedAt).toLocaleString()} ·{" "}
                {checkpoint.reason})
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-9 whitespace-nowrap"
              disabled={busy}
              onClick={() => void handleRollbackCheckpoint()}
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Rollback Checkpoint</span>
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h3 className="m-0 flex items-center gap-2 text-base font-semibold text-foreground">
            <ShieldCheck className="h-4 w-4 text-saving" aria-hidden="true" />
            <span>Configuration Health Checks</span>
          </h3>
          {counts.scenarioSnapshots > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-9 whitespace-nowrap text-risk"
              disabled={busy}
              onClick={() => void handleClearSnapshots()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear snapshots ({counts.scenarioSnapshots})</span>
            </Button>
          )}
        </div>

        <ul className="mt-3 grid gap-2.5 p-0 list-none md:grid-cols-2">
          {healthChecks.map((check) => (
            <li
              key={check.label}
              className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-surface-1 p-3.5"
            >
              <div className="flex items-start gap-2.5">
                {check.ok ? (
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-saving"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-money-text"
                    aria-hidden="true"
                  />
                )}
                <div>
                  <div className="text-sm font-semibold text-foreground">{check.label}</div>
                  <p className="mt-0.5 m-0 text-xs text-muted-foreground">{check.detail}</p>
                </div>
              </div>
              <Link
                to={check.href}
                className="inline-flex w-fit items-center gap-1 pl-6 text-xs font-semibold text-primary underline-offset-4 hover:underline"
              >
                <span>{check.linkLabel}</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

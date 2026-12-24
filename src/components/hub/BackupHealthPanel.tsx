import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { getReadingCollections } from "@/lib/reading-lists";
import { listTokenRuns } from "@/lib/token-tracker-storage";
import {
  clearScenarioSnapshots,
  exportFullBackupFile,
  getScenarioSnapshots,
  parseUnifiedBackup,
  restoreFullBackup,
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
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCounts = useCallback(async () => {
    try {
      const [collections, snapshots, runs] = await Promise.all([
        getReadingCollections().catch(() => []),
        getScenarioSnapshots().catch(() => []),
        listTokenRuns().catch(() => []),
      ]);
      const savedBriefings = collections.reduce((sum, col) => sum + col.items.length, 0);
      setCounts({
        readingCollections: collections.length,
        savedBriefings,
        scenarioSnapshots: snapshots.length,
        tokenRuns: runs.length,
        loaded: true,
      });
    } catch {
      setCounts((prev) => ({ ...prev, loaded: true }));
    }
  }, []);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);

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

  const handleRestore = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const text = await file.text();
      const parsed = parseUnifiedBackup(text);
      if (!parsed.ok) {
        setError(parsed.error);
        return;
      }
      updateProfile(parsed.payload.workspace);
      const result = await restoreFullBackup(parsed.payload);
      await refreshCounts();
      setNotice(
        `Restored workspace "${parsed.payload.workspace.orgName}", ${result.collectionsMerged} reading collections, ${result.snapshotsRestored} calculator snapshots, and ${result.runsRestored} tracker runs.`,
      );
    } catch {
      setError("Failed to read or restore that backup file.");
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
            <p className="eyebrow mb-1">100% browser-local · zero cloud sync</p>
            <h2 className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground">
              <Database className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Workspace Backup &amp; Data Health Audit</span>
            </h2>
            <p className="mt-1 m-0 text-xs text-muted-foreground">
              Export or restore your entire workspace profile, reading lists, calculator snapshots,
              and local tracker runs in a single portable JSON file.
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
              <span>Restore Backup</span>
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
              aria-label="Restore unified TokenOps JSON backup"
              onChange={(e) => void handleRestore(e)}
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

        <div className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4 tabular-nums">
          {storageRows.map((row) => (
            <div key={row.label} className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-[11px] font-medium text-muted-foreground">{row.label}</div>
              <div className="mt-1 font-mono text-xl font-bold text-foreground">{row.value}</div>
              <div className="text-[11px] text-muted-foreground">{row.sub}</div>
            </div>
          ))}
        </div>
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

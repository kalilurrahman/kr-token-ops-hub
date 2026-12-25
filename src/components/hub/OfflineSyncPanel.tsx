import { useState, useEffect } from "react";
import {
  Download,
  Upload,
  Database,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  ShieldCheck,
  FileText,
} from "lucide-react";
import {
  exportWorkspaceSnapshot,
  getLatestOfflineSnapshot,
  resolveSnapshotConflict,
  type WorkspaceBackupSnapshot,
} from "@/lib/offline-sync";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { listTokenRuns } from "@/lib/token-tracker-storage";

export function OfflineSyncPanel() {
  const { businessCaseItems } = useWorkspace();
  const [latestSnap, setLatestSnap] = useState<WorkspaceBackupSnapshot | null>(null);
  const [exporting, setExporting] = useState(false);
  const [importText, setImportText] = useState("");
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    getLatestOfflineSnapshot().then((s) => setLatestSnap(s));
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      const runs = await listTokenRuns();
      const snap = await exportWorkspaceSnapshot({
        tokenRuns: runs,
        businessCaseItems,
        roadmapTasks: JSON.parse(localStorage.getItem("tokenops_roadmap_tasks") || "{}"),
        adoptedPatterns: JSON.parse(localStorage.getItem("tokenops_adopted_patterns") || "[]"),
      });
      setLatestSnap(snap);

      // trigger download
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `tokenops_atlas_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setSuccessMsg("Successfully exported full offline IndexedDB workspace backup!");
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (e) {
      console.error(e);
    } finally {
      setExporting(false);
    }
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText) as WorkspaceBackupSnapshot;
      if (!parsed.data || !parsed.version) {
        throw new Error("Invalid backup file format.");
      }

      // perform deep merge conflict resolution
      const localData = {
        tokenRuns: [],
        businessCaseItems,
        roadmapTasks: JSON.parse(localStorage.getItem("tokenops_roadmap_tasks") || "{}"),
        adoptedPatterns: JSON.parse(localStorage.getItem("tokenops_adopted_patterns") || "[]"),
      };

      const result = resolveSnapshotConflict(localData, parsed.data, "merge_deep");
      if (result.mergedData.roadmapTasks) {
        localStorage.setItem(
          "tokenops_roadmap_tasks",
          JSON.stringify(result.mergedData.roadmapTasks),
        );
      }
      if (result.mergedData.adoptedPatterns) {
        localStorage.setItem(
          "tokenops_adopted_patterns",
          JSON.stringify(result.mergedData.adoptedPatterns),
        );
      }

      setConflictMsg(result.summary);
      setLatestSnap(parsed);
      setImportText("");
      setTimeout(() => setConflictMsg(null), 5000);
    } catch (err) {
      setConflictMsg(err instanceof Error ? err.message : "Failed to parse backup JSON.");
    }
  };

  return (
    <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-saving/10 text-saving mb-2">
            <ShieldCheck className="w-3.5 h-3.5" /> 100% Device-Local Privacy Model
          </div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Unified Offline Backup, IndexedDB Sync & Conflict Resolver
          </h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Export your complete workspace state (token runs, roadmap checkboxes, adopted patterns,
            business case tray items) into a secure JSON backup, or restore and resolve merge
            conflicts offline.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm shadow hover:bg-primary/90 transition disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? "Generating Backup..." : "Export Full Backup"}
          </button>
        </div>
      </div>

      {successMsg && (
        <div className="p-4 rounded-xl bg-saving/10 border border-saving/30 text-saving text-sm font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {successMsg}
        </div>
      )}

      {conflictMsg && (
        <div className="p-4 rounded-xl bg-primary/10 border border-primary/30 text-foreground text-sm font-medium flex items-center gap-2">
          <Database className="w-4 h-4 text-primary shrink-0" /> {conflictMsg}
        </div>
      )}

      {latestSnap && (
        <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Latest Local Snapshot Status
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-muted-foreground block text-xs">Device ID:</span>
              <span className="font-mono text-foreground text-xs">{latestSnap.deviceId}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs">Timestamp:</span>
              <span className="font-semibold text-foreground">
                {new Date(latestSnap.timestamp).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs">Business Cases:</span>
              <span className="font-semibold text-foreground tabular-nums">
                {latestSnap.data.businessCaseItems?.length || 0} items
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-xs">Adopted Patterns:</span>
              <span className="font-semibold text-foreground tabular-nums">
                {latestSnap.data.adoptedPatterns?.length || 0} patterns
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Import & Conflict Resolution */}
      <div className="space-y-3 pt-2 border-t border-border">
        <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
          <Upload className="w-4 h-4 text-primary" /> Restore & Deep-Merge Backup JSON
        </h3>
        <p className="text-xs text-muted-foreground">
          Paste your exported TokenOps backup JSON below to safely sync and merge records without
          overwriting local progress.
        </p>
        <textarea
          rows={4}
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          placeholder="Paste backup JSON payload here..."
          className="w-full rounded-xl border border-border bg-background p-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        />
        <div className="flex justify-end">
          <button
            onClick={handleImport}
            disabled={!importText.trim()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary text-secondary-foreground text-sm font-medium hover:bg-secondary/80 transition disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" /> Import & Resolve Conflicts
          </button>
        </div>
      </div>
    </div>
  );
}

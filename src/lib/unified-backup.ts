import {
  getReadingCollections,
  importReadingCollections,
  parseReadingListsBackup,
  serializeReadingListsBackup,
} from "@/lib/reading-lists";
import { listTokenRuns, saveTokenRun } from "@/lib/token-tracker-storage";
import { parseStoredWorkspace, type WorkspaceProfile } from "@/lib/workspace-context";
import type { ReadingCollection } from "@/types/reading-list.types";
import type { TokenRun } from "@/types/token-tracker.types";

export interface SavedScenarioSnapshot {
  id: string;
  name: string;
  calculator: string;
  inputs: [string, string][];
  results: [string, string][];
}

export interface UnifiedBackupPayload {
  schema: "tokenops-full-backup/v1";
  exportedAt: string;
  workspace: WorkspaceProfile;
  readingCollections: ReadingCollection[];
  scenarioSnapshots: SavedScenarioSnapshot[];
  tokenRuns: TokenRun[];
}

export type BackupMergeStrategy = "merge" | "replace";

export interface StoreDiffRow {
  store: string;
  localCount: number;
  incomingCount: number;
  addedCount: number;
  overlapCount: number;
  detail: string;
}

export interface BackupDiffSummary {
  rows: StoreDiffRow[];
  profileFieldChanges: string[];
  totalNewRecords: number;
  totalOverlapRecords: number;
}

export interface StoredRestoreCheckpoint {
  savedAt: string;
  reason: string;
  payload: UnifiedBackupPayload;
}

const SCENARIO_DB = "tokenops-calculator-scenarios";
const SCENARIO_STORE = "snapshots";

const CHECKPOINT_DB = "tokenops-backup-checkpoints";
const CHECKPOINT_STORE = "checkpoints";
const LATEST_CHECKPOINT_KEY = "latest-pre-restore";

function openScenarioDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(SCENARIO_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(SCENARIO_STORE)) {
        request.result.createObjectStore(SCENARIO_STORE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function openCheckpointDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(CHECKPOINT_DB, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(CHECKPOINT_STORE)) {
        request.result.createObjectStore(CHECKPOINT_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveRestoreCheckpoint(
  payload: UnifiedBackupPayload,
  reason = "Pre-restore safety checkpoint",
): Promise<StoredRestoreCheckpoint | null> {
  if (typeof indexedDB === "undefined") return null;
  const record: StoredRestoreCheckpoint = {
    savedAt: new Date().toISOString(),
    reason,
    payload,
  };
  const db = await openCheckpointDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHECKPOINT_STORE, "readwrite");
      tx.objectStore(CHECKPOINT_STORE).put(record, LATEST_CHECKPOINT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    return record;
  } finally {
    db.close();
  }
}

export async function getRestoreCheckpoint(): Promise<StoredRestoreCheckpoint | null> {
  if (typeof indexedDB === "undefined") return null;
  const db = await openCheckpointDb();
  try {
    return await new Promise<StoredRestoreCheckpoint | null>((resolve, reject) => {
      const tx = db.transaction(CHECKPOINT_STORE, "readonly");
      const req = tx.objectStore(CHECKPOINT_STORE).get(LATEST_CHECKPOINT_KEY);
      tx.oncomplete = () => resolve((req.result as StoredRestoreCheckpoint | undefined) ?? null);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function clearRestoreCheckpoint(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openCheckpointDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(CHECKPOINT_STORE, "readwrite");
      tx.objectStore(CHECKPOINT_STORE).delete(LATEST_CHECKPOINT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getScenarioSnapshots(): Promise<SavedScenarioSnapshot[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openScenarioDb();
  try {
    return await new Promise<SavedScenarioSnapshot[]>((resolve, reject) => {
      const tx = db.transaction(SCENARIO_STORE, "readonly");
      const req = tx.objectStore(SCENARIO_STORE).getAll();
      tx.oncomplete = () => resolve((req.result as SavedScenarioSnapshot[]) ?? []);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function importScenarioSnapshots(
  incoming: readonly SavedScenarioSnapshot[],
): Promise<number> {
  if (typeof indexedDB === "undefined" || incoming.length === 0) return 0;
  const db = await openScenarioDb();
  try {
    return await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(SCENARIO_STORE, "readwrite");
      const store = tx.objectStore(SCENARIO_STORE);
      for (const snap of incoming) {
        store.put(snap);
      }
      tx.oncomplete = () => resolve(incoming.length);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function clearScenarioSnapshots(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const db = await openScenarioDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(SCENARIO_STORE, "readwrite");
      tx.objectStore(SCENARIO_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export function serializeUnifiedBackup(
  workspace: WorkspaceProfile,
  readingCollections: readonly ReadingCollection[],
  scenarioSnapshots: readonly SavedScenarioSnapshot[],
  tokenRuns: readonly TokenRun[] = [],
): string {
  const payload: UnifiedBackupPayload = {
    schema: "tokenops-full-backup/v1",
    exportedAt: new Date().toISOString(),
    workspace,
    readingCollections: [...readingCollections],
    scenarioSnapshots: [...scenarioSnapshots],
    tokenRuns: [...tokenRuns],
  };
  return JSON.stringify(payload, null, 2);
}

function sanitizeSnapshots(raw: unknown): SavedScenarioSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is SavedScenarioSnapshot => {
      return (
        Boolean(entry) &&
        typeof entry === "object" &&
        typeof (entry as SavedScenarioSnapshot).id === "string" &&
        typeof (entry as SavedScenarioSnapshot).name === "string" &&
        Array.isArray((entry as SavedScenarioSnapshot).inputs) &&
        Array.isArray((entry as SavedScenarioSnapshot).results)
      );
    })
    .map((entry) => ({
      id: entry.id.slice(0, 80),
      name: entry.name.slice(0, 120),
      calculator: typeof entry.calculator === "string" ? entry.calculator.slice(0, 120) : "Saved",
      inputs: entry.inputs
        .filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length === 2)
        .map(([k, v]) => [String(k), String(v)]),
      results: entry.results
        .filter((pair): pair is [string, string] => Array.isArray(pair) && pair.length === 2)
        .map(([k, v]) => [String(k), String(v)]),
    }));
}

function sanitizeUsage(raw: unknown): TokenRun["actual"] {
  if (!raw || typeof raw !== "object") return { input: 0, cachedInput: 0, output: 0 };
  const u = raw as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
  return {
    input: num(u.input),
    cachedInput: num(u.cachedInput),
    output: num(u.output),
  };
}

function sanitizeTokenRuns(raw: unknown): TokenRun[] {
  if (!Array.isArray(raw)) return [];
  const now = new Date().toISOString();
  return raw
    .filter((entry): entry is Record<string, unknown> => {
      return (
        Boolean(entry) &&
        typeof entry === "object" &&
        typeof (entry as Record<string, unknown>).id === "string" &&
        typeof (entry as Record<string, unknown>).name === "string"
      );
    })
    .map((entry) => {
      const baselineMode =
        entry.baselineMode === "previous-run" ||
        entry.baselineMode === "workload" ||
        entry.baselineMode === "per-run"
          ? entry.baselineMode
          : "per-run";
      const source = entry.source === "trace-adviser" ? "trace-adviser" : "manual";
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
      return {
        id: String(entry.id).slice(0, 120),
        name: String(entry.name).slice(0, 160),
        workload: typeof entry.workload === "string" ? entry.workload.slice(0, 120) : "",
        runDate: typeof entry.runDate === "string" ? entry.runDate.slice(0, 20) : now.slice(0, 10),
        model: typeof entry.model === "string" ? entry.model.slice(0, 120) : "",
        actual: sanitizeUsage(entry.actual),
        baseline: sanitizeUsage(entry.baseline),
        actualCostUsd: num(entry.actualCostUsd),
        baselineCostUsd: num(entry.baselineCostUsd),
        baselineMode,
        ...(typeof entry.baselineReference === "string"
          ? { baselineReference: entry.baselineReference.slice(0, 120) }
          : {}),
        ...(typeof entry.initiativeId === "string" && entry.initiativeId.trim()
          ? { initiativeId: entry.initiativeId.trim().slice(0, 64) }
          : {}),
        controls: typeof entry.controls === "string" ? entry.controls.slice(0, 500) : "",
        findings: typeof entry.findings === "string" ? entry.findings.slice(0, 2000) : "",
        source,
        createdAt: typeof entry.createdAt === "string" ? entry.createdAt : now,
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : now,
      };
    });
}

export function parseUnifiedBackup(
  raw: string,
): { ok: true; payload: UnifiedBackupPayload } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<Omit<UnifiedBackupPayload, "schema">> & {
      schema?: string;
      profile?: unknown;
    } & Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, error: "File does not contain a valid JSON object." };
    }
    if (parsed.schema === "tokenops-full-backup/v1" && parsed.workspace) {
      const listsCheck = parseReadingListsBackup(
        serializeReadingListsBackup(
          Array.isArray(parsed.readingCollections) ? parsed.readingCollections : [],
        ),
      );
      return {
        ok: true,
        payload: {
          schema: "tokenops-full-backup/v1",
          exportedAt:
            typeof parsed.exportedAt === "string" ? parsed.exportedAt : new Date().toISOString(),
          workspace: parseStoredWorkspace(JSON.stringify(parsed.workspace)),
          readingCollections: listsCheck.ok ? listsCheck.collections : [],
          scenarioSnapshots: sanitizeSnapshots(parsed.scenarioSnapshots),
          tokenRuns: sanitizeTokenRuns(parsed.tokenRuns),
        },
      };
    }
    // Also gracefully accept legacy workspace-only backup files
    const fallbackWorkspace =
      parsed.schema === "tokenops-atlas-workspace/v1" && parsed.profile ? parsed.profile : parsed;
    if (
      typeof (fallbackWorkspace as WorkspaceProfile).orgName === "string" ||
      typeof (fallbackWorkspace as WorkspaceProfile).currency === "string" ||
      typeof (fallbackWorkspace as WorkspaceProfile).monthlyAiSpendUsd === "number"
    ) {
      return {
        ok: true,
        payload: {
          schema: "tokenops-full-backup/v1",
          exportedAt: new Date().toISOString(),
          workspace: parseStoredWorkspace(JSON.stringify(fallbackWorkspace)),
          readingCollections: [],
          scenarioSnapshots: [],
          tokenRuns: [],
        },
      };
    }
    return {
      ok: false,
      error: "Unrecognized backup format. Export a TokenOps Full or Workspace JSON backup first.",
    };
  } catch {
    return { ok: false, error: "Invalid JSON syntax — unable to parse backup file." };
  }
}

function diffById<T extends { id: string }>(
  local: readonly T[],
  incoming: readonly T[],
): { added: number; overlap: number } {
  const localIds = new Set(local.map((item) => item.id));
  let added = 0;
  let overlap = 0;
  for (const item of incoming) {
    if (localIds.has(item.id)) overlap += 1;
    else added += 1;
  }
  return { added, overlap };
}

function diffStrings(
  local: readonly string[],
  incoming: readonly string[],
): { added: number; overlap: number } {
  const localSet = new Set(local);
  let added = 0;
  let overlap = 0;
  for (const item of incoming) {
    if (localSet.has(item)) overlap += 1;
    else added += 1;
  }
  return { added, overlap };
}

function mergeById<T extends { id: string }>(local: readonly T[], incoming: readonly T[]): T[] {
  const map = new Map<string, T>();
  for (const item of local) map.set(item.id, item);
  for (const item of incoming) map.set(item.id, item);
  return Array.from(map.values());
}

function unionStrings(local: readonly string[], incoming: readonly string[]): string[] {
  return Array.from(new Set([...local, ...incoming]));
}

export function computeBackupDiff(
  local: UnifiedBackupPayload,
  incoming: UnifiedBackupPayload,
): BackupDiffSummary {
  const profileFieldChanges: string[] = [];
  if (local.workspace.orgName !== incoming.workspace.orgName) {
    profileFieldChanges.push(
      `Org name: "${local.workspace.orgName}" → "${incoming.workspace.orgName}"`,
    );
  }
  if (local.workspace.currency !== incoming.workspace.currency) {
    profileFieldChanges.push(
      `Currency: ${local.workspace.currency} → ${incoming.workspace.currency}`,
    );
  }
  if (local.workspace.monthlyAiSpendUsd !== incoming.workspace.monthlyAiSpendUsd) {
    profileFieldChanges.push(
      `Monthly spend: $${local.workspace.monthlyAiSpendUsd.toLocaleString()} → $${incoming.workspace.monthlyAiSpendUsd.toLocaleString()}`,
    );
  }
  if (local.workspace.monthlyAiBudgetUsd !== incoming.workspace.monthlyAiBudgetUsd) {
    profileFieldChanges.push(
      `Monthly budget: $${local.workspace.monthlyAiBudgetUsd.toLocaleString()} → $${incoming.workspace.monthlyAiBudgetUsd.toLocaleString()}`,
    );
  }
  if (local.workspace.enterpriseDiscountPct !== incoming.workspace.enterpriseDiscountPct) {
    profileFieldChanges.push(
      `EDP discount: ${local.workspace.enterpriseDiscountPct}% → ${incoming.workspace.enterpriseDiscountPct}%`,
    );
  }
  if (local.workspace.cacheHitRatePct !== incoming.workspace.cacheHitRatePct) {
    profileFieldChanges.push(
      `Cache hit rate: ${local.workspace.cacheHitRatePct}% → ${incoming.workspace.cacheHitRatePct}%`,
    );
  }

  const caseDiff = diffById(
    local.workspace.businessCaseItems,
    incoming.workspace.businessCaseItems,
  );
  const localChecks = [
    ...local.workspace.adoptedPatternIds,
    ...local.workspace.checkedTemplateItems,
  ];
  const incomingChecks = [
    ...incoming.workspace.adoptedPatternIds,
    ...incoming.workspace.checkedTemplateItems,
  ];
  const checksDiff = diffStrings(localChecks, incomingChecks);
  const colDiff = diffById(local.readingCollections, incoming.readingCollections);
  const snapDiff = diffById(local.scenarioSnapshots, incoming.scenarioSnapshots);
  const runDiff = diffById(local.tokenRuns, incoming.tokenRuns);

  const rows: StoreDiffRow[] = [
    {
      store: "Workspace Settings",
      localCount: 1,
      incomingCount: 1,
      addedCount: 0,
      overlapCount: profileFieldChanges.length,
      detail:
        profileFieldChanges.length > 0
          ? `${profileFieldChanges.length} setting delta${profileFieldChanges.length === 1 ? "" : "s"}`
          : "Identical core settings",
    },
    {
      store: "Business Case Tray",
      localCount: local.workspace.businessCaseItems.length,
      incomingCount: incoming.workspace.businessCaseItems.length,
      addedCount: caseDiff.added,
      overlapCount: caseDiff.overlap,
      detail: caseDiff.added > 0 ? `+${caseDiff.added} new initiatives` : "No new initiatives",
    },
    {
      store: "Patterns & Checklists",
      localCount: localChecks.length,
      incomingCount: incomingChecks.length,
      addedCount: checksDiff.added,
      overlapCount: checksDiff.overlap,
      detail: checksDiff.added > 0 ? `+${checksDiff.added} checked controls` : "No new checkboxes",
    },
    {
      store: "Reading Collections",
      localCount: local.readingCollections.length,
      incomingCount: incoming.readingCollections.length,
      addedCount: colDiff.added,
      overlapCount: colDiff.overlap,
      detail: colDiff.added > 0 ? `+${colDiff.added} collections` : "Collections aligned",
    },
    {
      store: "Calculator Snapshots",
      localCount: local.scenarioSnapshots.length,
      incomingCount: incoming.scenarioSnapshots.length,
      addedCount: snapDiff.added,
      overlapCount: snapDiff.overlap,
      detail: snapDiff.added > 0 ? `+${snapDiff.added} saved scenarios` : "No new scenarios",
    },
    {
      store: "Tracker Runs",
      localCount: local.tokenRuns.length,
      incomingCount: incoming.tokenRuns.length,
      addedCount: runDiff.added,
      overlapCount: runDiff.overlap,
      detail: runDiff.added > 0 ? `+${runDiff.added} logged runs` : "No new runs",
    },
  ];

  const totalNewRecords = rows.reduce((sum, r) => sum + r.addedCount, 0);
  const totalOverlapRecords = rows.reduce((sum, r) => sum + r.overlapCount, 0);

  return {
    rows,
    profileFieldChanges,
    totalNewRecords,
    totalOverlapRecords,
  };
}

export function mergeWorkspaceProfiles(
  local: WorkspaceProfile,
  incoming: WorkspaceProfile,
  strategy: BackupMergeStrategy,
): WorkspaceProfile {
  if (strategy === "replace") {
    return incoming;
  }
  return {
    ...local,
    ...incoming,
    businessCaseItems: mergeById(local.businessCaseItems, incoming.businessCaseItems),
    teamBudgets: mergeById(local.teamBudgets, incoming.teamBudgets),
    circuitBreakerRules: mergeById(local.circuitBreakerRules, incoming.circuitBreakerRules),
    adoptedPatternIds: unionStrings(local.adoptedPatternIds, incoming.adoptedPatternIds),
    checkedTemplateItems: unionStrings(local.checkedTemplateItems, incoming.checkedTemplateItems),
    glossaryMasteredTerms: unionStrings(
      local.glossaryMasteredTerms,
      incoming.glossaryMasteredTerms,
    ),
    glossaryMissedTerms: unionStrings(local.glossaryMissedTerms, incoming.glossaryMissedTerms),
    readBriefingFiles: unionStrings(local.readBriefingFiles, incoming.readBriefingFiles),
    pinnedCalculators: unionStrings(local.pinnedCalculators, incoming.pinnedCalculators),
    favoriteTools: unionStrings(local.favoriteTools, incoming.favoriteTools),
    readerNotes: {
      ...local.readerNotes,
      ...incoming.readerNotes,
    },
  };
}

export function mergeUnifiedBackups(
  local: UnifiedBackupPayload,
  incoming: UnifiedBackupPayload,
  strategy: BackupMergeStrategy,
): UnifiedBackupPayload {
  if (strategy === "replace") {
    return incoming;
  }
  return {
    schema: "tokenops-full-backup/v1",
    exportedAt: new Date().toISOString(),
    workspace: mergeWorkspaceProfiles(local.workspace, incoming.workspace, "merge"),
    readingCollections: mergeById(local.readingCollections, incoming.readingCollections),
    scenarioSnapshots: mergeById(local.scenarioSnapshots, incoming.scenarioSnapshots),
    tokenRuns: mergeById(local.tokenRuns, incoming.tokenRuns),
  };
}

export async function exportFullBackupFile(workspace: WorkspaceProfile): Promise<{
  collectionsCount: number;
  snapshotsCount: number;
  runsCount: number;
}> {
  const [collections, snapshots, runs] = await Promise.all([
    getReadingCollections().catch(() => []),
    getScenarioSnapshots().catch(() => []),
    listTokenRuns().catch(() => []),
  ]);
  const json = serializeUnifiedBackup(workspace, collections, snapshots, runs);
  const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `tokenops-full-backup-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(url);
  return {
    collectionsCount: collections.length,
    snapshotsCount: snapshots.length,
    runsCount: runs.length,
  };
}

export async function restoreFullBackup(payload: UnifiedBackupPayload): Promise<{
  collectionsMerged: number;
  snapshotsRestored: number;
  runsRestored: number;
}> {
  const restoreRuns = async () => {
    if (typeof indexedDB === "undefined" || payload.tokenRuns.length === 0) return 0;
    let count = 0;
    for (const run of payload.tokenRuns) {
      try {
        await saveTokenRun(run);
        count += 1;
      } catch {
        // Ignore individual invalid/blocked run writes
      }
    }
    return count;
  };
  const [collectionsMerged, snapshotsRestored, runsRestored] = await Promise.all([
    payload.readingCollections.length > 0
      ? importReadingCollections(payload.readingCollections).catch(() => 0)
      : Promise.resolve(0),
    payload.scenarioSnapshots.length > 0
      ? importScenarioSnapshots(payload.scenarioSnapshots).catch(() => 0)
      : Promise.resolve(0),
    restoreRuns(),
  ]);
  return { collectionsMerged, snapshotsRestored, runsRestored };
}

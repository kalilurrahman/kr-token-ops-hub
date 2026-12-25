export interface WorkspaceBackupSnapshot {
  version: number;
  timestamp: string;
  deviceId: string;
  data: {
    tokenRuns?: unknown[];
    businessCaseItems?: unknown[];
    roadmapTasks?: Record<string, boolean>;
    scenarioSnapshots?: unknown[];
    adoptedPatterns?: string[];
    savedFilters?: Record<string, unknown>;
  };
}

const DB_NAME = "tokenops_offline_sync_db";
const STORE_NAME = "snapshots";
const META_KEY = "current_sync_state";

export function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

export async function exportWorkspaceSnapshot(
  data: WorkspaceBackupSnapshot["data"],
): Promise<WorkspaceBackupSnapshot> {
  const snapshot: WorkspaceBackupSnapshot = {
    version: 1,
    timestamp: new Date().toISOString(),
    deviceId: `device_${Math.random().toString(36).substring(2, 9)}`,
    data,
  };

  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.put(snapshot, META_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.error("Failed to save offline snapshot to IndexedDB:", e);
  }

  return snapshot;
}

export async function getLatestOfflineSnapshot(): Promise<WorkspaceBackupSnapshot | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise<WorkspaceBackupSnapshot | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(META_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export interface ConflictResolutionResult {
  mergedData: WorkspaceBackupSnapshot["data"];
  conflictCount: number;
  summary: string;
}

export function resolveSnapshotConflict(
  localData: WorkspaceBackupSnapshot["data"],
  incomingData: WorkspaceBackupSnapshot["data"],
  strategy: "keep_local" | "keep_incoming" | "merge_deep",
): ConflictResolutionResult {
  let conflictCount = 0;

  if (strategy === "keep_local") {
    return {
      mergedData: localData,
      conflictCount: 0,
      summary: "Kept local workspace snapshot without changes.",
    };
  }
  if (strategy === "keep_incoming") {
    return {
      mergedData: incomingData,
      conflictCount: 0,
      summary: "Replaced local snapshot with incoming imported backup.",
    };
  }

  const mergedAdoptedPatterns = Array.from(
    new Set([...(localData.adoptedPatterns || []), ...(incomingData.adoptedPatterns || [])]),
  );
  if (localData.adoptedPatterns && incomingData.adoptedPatterns) {
    conflictCount += Math.abs(localData.adoptedPatterns.length - mergedAdoptedPatterns.length);
  }

  const mergedRoadmap = {
    ...(localData.roadmapTasks || {}),
    ...(incomingData.roadmapTasks || {}),
  };
  conflictCount += Object.keys(incomingData.roadmapTasks || {}).length;

  const mergedBusinessCases = [
    ...(localData.businessCaseItems || []),
    ...(incomingData.businessCaseItems || []),
  ];

  const mergedTokenRuns = [...(localData.tokenRuns || []), ...(incomingData.tokenRuns || [])];

  const mergedSnapshots = [
    ...(localData.scenarioSnapshots || []),
    ...(incomingData.scenarioSnapshots || []),
  ];

  return {
    mergedData: {
      tokenRuns: mergedTokenRuns,
      businessCaseItems: mergedBusinessCases,
      roadmapTasks: mergedRoadmap,
      scenarioSnapshots: mergedSnapshots,
      adoptedPatterns: mergedAdoptedPatterns,
      savedFilters: {
        ...(localData.savedFilters || {}),
        ...(incomingData.savedFilters || {}),
      },
    },
    conflictCount: Math.max(1, conflictCount),
    summary: `Successfully merged local state with incoming backup using deep merge strategy. Resolved ${conflictCount} overlapping records.`,
  };
}

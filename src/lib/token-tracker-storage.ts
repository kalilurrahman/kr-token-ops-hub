import type { TokenRun, WorkloadBaseline } from "@/types/token-tracker.types";

const DB_NAME = "tokenops-run-tracker";
const RUNS = "runs";
const DRAFTS = "trace-drafts";
const WORKLOAD_BASELINES = "workload-baselines";
export const TOKEN_TRACKER_CHANGED = "tokenops-run-tracker-changed";

function openTracker(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(RUNS)) {
        request.result.createObjectStore(RUNS, { keyPath: "id" });
      }
      if (!request.result.objectStoreNames.contains(DRAFTS)) {
        request.result.createObjectStore(DRAFTS, { keyPath: "id" });
      }
      if (!request.result.objectStoreNames.contains(WORKLOAD_BASELINES)) {
        request.result.createObjectStore(WORKLOAD_BASELINES, { keyPath: "workload" });
      }
    };
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => database.close();
      resolve(database);
    };
    request.onblocked = () => reject(new Error("Close other token tracker tabs and try again."));
    request.onerror = () => reject(request.error ?? new Error("The token tracker could not open."));
  });
}

async function transact<T>(
  storeName: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openTracker();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const request = operation(transaction.objectStore(storeName));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error ?? new Error("Tracker storage failed."));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error("Tracker storage stopped."));
    });
  } finally {
    database.close();
  }
}

export async function listTokenRuns(): Promise<TokenRun[]> {
  const runs = await transact(
    RUNS,
    "readonly",
    (store) => store.getAll() as IDBRequest<TokenRun[]>,
  );
  return runs.sort(
    (a, b) => b.runDate.localeCompare(a.runDate) || b.createdAt.localeCompare(a.createdAt),
  );
}

export async function saveTokenRun(run: TokenRun): Promise<void> {
  const database = await openTracker();
  try {
    await new Promise<void>((resolve, reject) => {
      const stores =
        run.baselineMode === "workload" ? [RUNS, DRAFTS, WORKLOAD_BASELINES] : [RUNS, DRAFTS];
      const transaction = database.transaction(stores, "readwrite");
      transaction.objectStore(RUNS).put(run);
      if (run.baselineMode === "workload") {
        transaction.objectStore(WORKLOAD_BASELINES).put({
          workload: run.workload,
          usage: run.baseline,
          costUsd: run.baselineCostUsd,
          updatedAt: run.updatedAt,
        });
      }
      if (run.source === "trace-adviser") transaction.objectStore(DRAFTS).delete(run.id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error("The run could not be saved."));
      transaction.onabort = () => reject(transaction.error ?? new Error("The run save stopped."));
    });
  } finally {
    database.close();
  }
  window.dispatchEvent(new Event(TOKEN_TRACKER_CHANGED));
}

export async function deleteTokenRun(id: string): Promise<void> {
  await transact(RUNS, "readwrite", (store) => store.delete(id));
  window.dispatchEvent(new Event(TOKEN_TRACKER_CHANGED));
}

export async function getWorkloadBaseline(workload: string): Promise<WorkloadBaseline | undefined> {
  return transact(
    WORKLOAD_BASELINES,
    "readonly",
    (store) => store.get(workload) as IDBRequest<WorkloadBaseline | undefined>,
  );
}

export async function saveTraceDraft(run: TokenRun): Promise<void> {
  await transact(DRAFTS, "readwrite", (store) => store.put(run));
}

export async function getTraceDraft(id: string): Promise<TokenRun | undefined> {
  return transact(DRAFTS, "readonly", (store) => store.get(id) as IDBRequest<TokenRun | undefined>);
}

export async function deleteTraceDraft(id: string): Promise<void> {
  await transact(DRAFTS, "readwrite", (store) => store.delete(id));
}

export async function clearTokenRunsAndBaselines(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openTracker();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction([RUNS, DRAFTS, WORKLOAD_BASELINES], "readwrite");
      tx.objectStore(RUNS).clear();
      tx.objectStore(DRAFTS).clear();
      tx.objectStore(WORKLOAD_BASELINES).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to clear tracker storage."));
      tx.onabort = () => reject(tx.error ?? new Error("Tracker clear aborted."));
    });
  } finally {
    database.close();
  }
  window.dispatchEvent(new Event(TOKEN_TRACKER_CHANGED));
}

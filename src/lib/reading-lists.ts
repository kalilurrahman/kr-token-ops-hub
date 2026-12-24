import type { ReadingCollection, SavedBriefing } from "@/types/reading-list.types";

const DB_NAME = "tokenops-reading-lists";
const STORE_NAME = "collections";
const DB_VERSION = 1;
export const DEFAULT_COLLECTION_ID = "saved";
export const READING_LISTS_CHANGED = "tokenops-reading-lists-changed";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("Reading lists could not be opened."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Reading list update failed."));
  });
}

async function ensureDefaultCollection(database: IDBDatabase): Promise<void> {
  const transaction = database.transaction(STORE_NAME, "readwrite");
  const store = transaction.objectStore(STORE_NAME);
  const existing = await requestResult(
    store.get(DEFAULT_COLLECTION_ID) as IDBRequest<ReadingCollection | undefined>,
  );
  if (!existing) {
    await requestResult(
      store.put({
        id: DEFAULT_COLLECTION_ID,
        name: "Saved",
        createdAt: new Date().toISOString(),
        items: [],
      }),
    );
  }
}

export async function getReadingCollections(): Promise<ReadingCollection[]> {
  const database = await openDatabase();
  await ensureDefaultCollection(database);
  const transaction = database.transaction(STORE_NAME, "readonly");
  const collections = await requestResult(
    transaction.objectStore(STORE_NAME).getAll() as IDBRequest<ReadingCollection[]>,
  );
  database.close();
  return collections.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveCollection(collection: ReadingCollection): Promise<void> {
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  await requestResult(transaction.objectStore(STORE_NAME).put(collection));
  database.close();
  window.dispatchEvent(new Event(READING_LISTS_CHANGED));
}

export async function createReadingCollection(name: string): Promise<ReadingCollection> {
  const collection: ReadingCollection = {
    id: crypto.randomUUID(),
    name: name.trim(),
    createdAt: new Date().toISOString(),
    items: [],
  };
  await saveCollection(collection);
  return collection;
}

export async function deleteReadingCollection(id: string): Promise<void> {
  if (id === DEFAULT_COLLECTION_ID) return;
  const database = await openDatabase();
  const transaction = database.transaction(STORE_NAME, "readwrite");
  await requestResult(transaction.objectStore(STORE_NAME).delete(id));
  database.close();
  window.dispatchEvent(new Event(READING_LISTS_CHANGED));
}

export async function toggleBriefingInCollection(
  collectionId: string,
  briefing: SavedBriefing,
): Promise<boolean> {
  const collections = await getReadingCollections();
  const collection = collections.find((entry) => entry.id === collectionId);
  if (!collection) return false;
  const exists = collection.items.some((entry) => entry.file === briefing.file);
  const items = exists
    ? collection.items.filter((entry) => entry.file !== briefing.file)
    : [...collection.items, { ...briefing, savedAt: new Date().toISOString() }];
  await saveCollection({ ...collection, items });
  return !exists;
}

export interface ReadingListsBackupPayload {
  format: "tokenops-reading-lists-v1";
  exportedAt: string;
  collections: ReadingCollection[];
}

export function serializeReadingListsBackup(collections: readonly ReadingCollection[]): string {
  const payload: ReadingListsBackupPayload = {
    format: "tokenops-reading-lists-v1",
    exportedAt: new Date().toISOString(),
    collections: [...collections],
  };
  return JSON.stringify(payload, null, 2);
}

export function parseReadingListsBackup(
  raw: string,
): { ok: true; collections: ReadingCollection[] } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(raw) as Partial<ReadingListsBackupPayload>;
    if (!parsed || !Array.isArray(parsed.collections)) {
      return { ok: false, error: "Invalid reading lists backup file." };
    }
    const sanitized: ReadingCollection[] = parsed.collections
      .filter((c): c is ReadingCollection => {
        return (
          Boolean(c) &&
          typeof c.id === "string" &&
          typeof c.name === "string" &&
          Array.isArray(c.items)
        );
      })
      .map((c) => ({
        id: c.id.trim() || crypto.randomUUID(),
        name: c.name.trim().slice(0, 60) || "Imported",
        createdAt: typeof c.createdAt === "string" ? c.createdAt : new Date().toISOString(),
        items: c.items
          .filter(
            (item): item is SavedBriefing =>
              Boolean(item) && typeof item.file === "string" && typeof item.title === "string",
          )
          .map((item) => ({
            file: item.file,
            title: item.title,
            category: typeof item.category === "string" ? item.category : "Library",
            description: typeof item.description === "string" ? item.description : "",
            savedAt: typeof item.savedAt === "string" ? item.savedAt : new Date().toISOString(),
          })),
      }));
    return { ok: true, collections: sanitized };
  } catch {
    return { ok: false, error: "Could not parse JSON backup file." };
  }
}

export async function importReadingCollections(
  incoming: readonly ReadingCollection[],
): Promise<number> {
  const existing = await getReadingCollections();
  const byId = new Map(existing.map((col) => [col.id, col]));
  let mergedCount = 0;

  for (const col of incoming) {
    const current = byId.get(col.id);
    if (!current) {
      await saveCollection(col);
      mergedCount += 1;
      continue;
    }
    const seenFiles = new Set(current.items.map((item) => item.file));
    const additions = col.items.filter((item) => !seenFiles.has(item.file));
    if (additions.length > 0) {
      await saveCollection({ ...current, items: [...current.items, ...additions] });
      mergedCount += 1;
    }
  }
  return mergedCount;
}

export async function resetAllReadingCollections(): Promise<void> {
  if (typeof indexedDB === "undefined") return;
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      store.put({
        id: DEFAULT_COLLECTION_ID,
        name: "Saved",
        createdAt: new Date().toISOString(),
        items: [],
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to reset reading lists."));
      tx.onabort = () => reject(tx.error ?? new Error("Reading list reset aborted."));
    });
  } finally {
    database.close();
  }
  window.dispatchEvent(new Event(READING_LISTS_CHANGED));
}

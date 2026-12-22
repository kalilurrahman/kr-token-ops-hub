import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { BookOpen, Check, Download, FolderPlus, Pencil, Trash2, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  createReadingCollection,
  deleteReadingCollection,
  DEFAULT_COLLECTION_ID,
  getReadingCollections,
  importReadingCollections,
  parseReadingListsBackup,
  READING_LISTS_CHANGED,
  saveCollection,
  serializeReadingListsBackup,
} from "@/lib/reading-lists";
import type { ReadingCollection } from "@/types/reading-list.types";

export const Route = createFileRoute("/reading-lists")({
  component: ReadingListsPage,
  head: () => ({
    meta: [
      { title: "Private reading lists — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Organize TokenOps model and technique briefings into private collections stored on this device, with JSON export and import backup.",
      },
      { property: "og:title", content: "Private reading lists — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Return to saved TokenOps model and technique briefings from private device-local collections.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ReadingListsPage() {
  const [collections, setCollections] = useState<ReadingCollection[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const refresh = async () => {
    try {
      setCollections(await getReadingCollections());
      setError("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Reading lists could not be loaded.");
    }
  };

  useEffect(() => {
    void refresh();
    window.addEventListener(READING_LISTS_CHANGED, refresh);
    return () => window.removeEventListener(READING_LISTS_CHANGED, refresh);
  }, []);

  const createCollection = async () => {
    if (!name.trim()) return;
    await createReadingCollection(name);
    setName("");
    setNotice("Collection created locally.");
  };

  const startRename = (collection: ReadingCollection) => {
    setEditingId(collection.id);
    setEditingName(collection.name);
  };

  const commitRename = async (collection: ReadingCollection) => {
    const nextName = editingName.trim();
    if (!nextName) return;
    await saveCollection({ ...collection, name: nextName });
    setEditingId(null);
    setEditingName("");
  };

  const exportBackup = () => {
    const json = serializeReadingListsBackup(collections);
    const blob = new Blob([json], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-reading-lists-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(`Exported ${collections.length} collections to JSON.`);
    setError("");
  };

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseReadingListsBackup(text);
      if (!parsed.ok) {
        setError(parsed.error);
        setNotice("");
        return;
      }
      const merged = await importReadingCollections(parsed.collections);
      setNotice(
        merged > 0
          ? `Merged ${merged} updated or new collection${merged === 1 ? "" : "s"} from backup.`
          : "All briefings from that backup were already saved locally.",
      );
      setError("");
    } catch {
      setError("Failed to read backup file.");
      setNotice("");
    }
  };

  const totalSaved = collections.reduce((sum, col) => sum + col.items.length, 0);

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Private by design</p>
        <h1>Reading lists</h1>
        <p>
          Bookmarks are stored only in this browser on this device. No account, tracking, or cloud
          sync is used. Export a JSON backup anytime to move collections between browsers.
        </p>
        <p className="mt-2 text-xs text-muted-foreground tabular-nums">
          {collections.length} collection{collections.length === 1 ? "" : "s"} · {totalSaved} saved
          briefing{totalSaved === 1 ? "" : "s"}
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
        <label className="sr-only" htmlFor="new-collection">
          New collection name
        </label>
        <input
          id="new-collection"
          className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-surface-1 px-3 text-sm text-foreground"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="New collection name"
          maxLength={60}
        />
        <div className="flex flex-wrap gap-2">
          <Button type="button" onClick={() => void createCollection()} disabled={!name.trim()}>
            <FolderPlus /> Create collection
          </Button>
          <Button type="button" variant="outline" onClick={exportBackup}>
            <Download className="h-4 w-4" /> Export JSON
          </Button>
          <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" /> Import JSON
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(event) => void handleImport(event)}
            className="hidden"
            aria-label="Import reading lists JSON backup"
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-risk/40 bg-card p-3 text-sm text-risk">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-lg border border-saving/40 bg-saving-fill p-3 text-sm text-saving">
          {notice}
        </p>
      )}

      <div className="grid gap-5">
        {collections.map((collection) => (
          <section className="rounded-xl border border-border bg-card p-5" key={collection.id}>
            <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
              <div className="min-w-0 flex-1">
                {editingId === collection.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={editingName}
                      onChange={(e) => setEditingName(e.target.value)}
                      maxLength={60}
                      aria-label="Rename collection"
                      className="h-9 rounded-lg border border-border bg-surface-1 px-3 text-sm text-foreground"
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Save collection name"
                      onClick={() => void commitRename(collection)}
                    >
                      <Check className="h-4 w-4 text-saving" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label="Cancel rename"
                      onClick={() => setEditingId(null)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <h2 className="mb-0.5 text-lg font-semibold">{collection.name}</h2>
                    <p className="m-0 text-xs text-muted-foreground tabular-nums">
                      {collection.items.length} saved{" "}
                      {collection.items.length === 1 ? "briefing" : "briefings"}
                    </p>
                  </>
                )}
              </div>
              <div className="flex gap-2">
                {editingId !== collection.id && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Rename collection"
                    aria-label={`Rename ${collection.name}`}
                    onClick={() => startRename(collection)}
                  >
                    <Pencil />
                  </Button>
                )}
                {collection.id !== DEFAULT_COLLECTION_ID && (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    title="Delete collection"
                    aria-label={`Delete ${collection.name}`}
                    onClick={() => void deleteReadingCollection(collection.id)}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </header>
            {collection.items.length === 0 ? (
              <p className="m-0 text-sm text-muted-foreground">
                No briefings saved here yet. Open a model or technique briefing and use its bookmark
                control.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {collection.items.map((item) => (
                  <article
                    className="rounded-lg border border-border bg-surface-1 p-4"
                    key={item.file}
                  >
                    <p className="m-0 text-xs font-medium text-muted-foreground">{item.category}</p>
                    <h3 className="mt-1.5 text-base font-semibold">{item.title}</h3>
                    <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
                    <Link
                      className="download-btn mt-3 w-fit"
                      to="/read/$"
                      params={{ _splat: item.file }}
                    >
                      <BookOpen size={15} /> Reopen
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </section>
  );
}

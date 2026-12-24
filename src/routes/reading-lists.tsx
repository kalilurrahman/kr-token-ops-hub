import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  Download,
  FolderPlus,
  Pencil,
  Search,
  StickyNote,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { readerEntries } from "@/lib/reader-catalog";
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
  const { profile, updateProfile } = useWorkspace();
  const [collections, setCollections] = useState<ReadingCollection[]>([]);
  const [name, setName] = useState("");
  const [noteQuery, setNoteQuery] = useState("");
  const [copiedNoteKey, setCopiedNoteKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const noteRecords = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    return Object.entries(profile.readerNotes)
      .filter(([, text]) => text.trim().length > 0)
      .map(([docKey, text]) => {
        const meta = readerEntries.find((entry) => entry.key === docKey);
        return {
          docKey,
          title: meta?.title ?? docKey,
          category: meta?.category ?? "Library",
          readPath: meta?.readPath ?? docKey,
          text,
        };
      })
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.docKey.toLowerCase().includes(q) ||
          item.text.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [profile.readerNotes, noteQuery]);

  const updateSingleNote = (docKey: string, nextText: string) => {
    const nextNotes = { ...profile.readerNotes };
    const bounded = nextText.slice(0, 4000);
    if (bounded.trim().length > 0) {
      nextNotes[docKey] = bounded;
    } else {
      delete nextNotes[docKey];
    }
    updateProfile({ readerNotes: nextNotes });
  };

  const exportNotesMarkdown = () => {
    const entries = Object.entries(profile.readerNotes).filter(([, t]) => t.trim().length > 0);
    if (entries.length === 0) return;
    const md = [
      `# TokenOps Atlas — Private Reader Margin Notes`,
      "",
      `Exported: ${new Date().toISOString().slice(0, 10)} · Workspace: ${profile.orgName}`,
      "",
      ...entries.flatMap(([docKey, text]) => {
        const meta = readerEntries.find((entry) => entry.key === docKey);
        return [
          `## ${meta?.title ?? docKey}`,
          `- **Document:** ${docKey} (${meta?.category ?? "Reference"})`,
          "",
          text.trim(),
          "",
          "---",
          "",
        ];
      }),
    ].join("\n");

    const blob = new Blob([md], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-margin-notes-${new Date().toISOString().slice(0, 10)}.md`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice(
      `Exported ${entries.length} margin note${entries.length === 1 ? "" : "s"} to Markdown.`,
    );
  };

  const copySingleNote = async (docKey: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNoteKey(docKey);
      window.setTimeout(() => setCopiedNoteKey(null), 1500);
    } catch {
      // Ignore clipboard restriction
    }
  };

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
  const totalNotes = Object.values(profile.readerNotes).filter((t) => t.trim().length > 0).length;
  const readCount = profile.readBriefingFiles.length;
  const readPct =
    readerEntries.length > 0 ? Math.round((readCount / readerEntries.length) * 100) : 0;

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Private by design</p>
        <h1>Reading lists</h1>
        <p>
          Bookmarks and notes are stored only in this browser on this device. No account, tracking,
          or cloud sync is used.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Collections</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {collections.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Saved Docs</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">{totalSaved}</div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Reader Notes</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">{totalNotes}</div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Read Progress</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">
              {readPct}% ({readCount})
            </div>
          </div>
        </div>
        <div className="mt-3">
          <Link
            to="/hub"
            search={{ tab: "backup" }}
            className="inline-flex items-center gap-1 text-xs font-semibold text-primary underline-offset-4 hover:underline"
          >
            <span>Open Full Workspace Backup &amp; Health Audit</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Single-row sticky mobile jumper */}
      <nav
        aria-label="Reading lists section jumper"
        className="sticky top-[var(--header-h,56px)] z-20 -mx-1 flex items-center gap-2 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden"
      >
        <a
          href="#saved-collections"
          className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground whitespace-nowrap"
        >
          Collections ({collections.length})
        </a>
        <a
          href="#margin-notes-hub"
          className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground whitespace-nowrap"
        >
          Margin Notes ({totalNotes})
        </a>
      </nav>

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

      <div id="saved-collections" className="grid gap-5">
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

      <section
        id="margin-notes-hub"
        aria-labelledby="margin-notes-heading"
        className="rounded-xl border border-border bg-card p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1">Device-Local Knowledge Base</p>
            <h2
              id="margin-notes-heading"
              className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground"
            >
              <StickyNote size={17} className="text-money-text" aria-hidden="true" />
              <span>Central Reader Margin Notes</span>
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Search, edit, or export every private margin note recorded across Reader briefings.
              Automatically synced in Unified Local Backup JSON.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportNotesMarkdown}
            disabled={Object.keys(profile.readerNotes).length === 0}
          >
            <Download className="h-3.5 w-3.5" /> Export All Notes (.md)
          </Button>
        </div>

        <div className="relative mt-4">
          <Search
            size={15}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={noteQuery}
            onChange={(e) => setNoteQuery(e.target.value)}
            placeholder="Filter notes by briefing title, path, or keyword..."
            aria-label="Filter saved margin notes"
            className="w-full rounded-lg border border-border bg-surface-1 py-2 pr-3 pl-9 text-xs text-foreground"
          />
        </div>

        {noteRecords.length === 0 ? (
          <p className="mt-4 m-0 text-sm text-muted-foreground">
            {Object.keys(profile.readerNotes).length === 0
              ? "No margin notes saved yet. Open any briefing in the Library and add notes inside the Private Margin Notes panel."
              : "No saved margin notes match your search filter."}
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {noteRecords.map((note) => (
              <article
                key={note.docKey}
                className="flex flex-col gap-2 rounded-lg border border-border bg-surface-1 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">
                      {note.category}
                    </span>
                    <h3 className="m-0 text-sm font-semibold text-foreground">{note.title}</h3>
                  </div>
                  <Link
                    to="/read/$"
                    params={{ _splat: note.readPath }}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-money-text hover:underline"
                  >
                    <BookOpen size={13} aria-hidden="true" />
                    <span>Open</span>
                  </Link>
                </div>

                <textarea
                  rows={3}
                  value={note.text}
                  onChange={(e) => updateSingleNote(note.docKey, e.target.value)}
                  aria-label={`Edit margin note for ${note.title}`}
                  className="w-full rounded-md border border-border bg-card p-2.5 text-xs leading-5 text-foreground"
                />

                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-mono tabular-nums">{note.text.length}/4000</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void copySingleNote(note.docKey, note.text)}
                      className="secondary-action !py-1 !px-2 text-xs"
                    >
                      {copiedNoteKey === note.docKey ? (
                        <>
                          <Check size={12} className="text-saving" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} aria-hidden="true" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSingleNote(note.docKey, "")}
                      className="secondary-action !py-1 !px-2 text-xs text-risk"
                    >
                      <Trash2 size={12} aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}

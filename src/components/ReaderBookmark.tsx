import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bookmark, BookmarkCheck, FolderHeart } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getReadingCollections,
  READING_LISTS_CHANGED,
  toggleBriefingInCollection,
} from "@/lib/reading-lists";
import type { ReadingCollection, SavedBriefing } from "@/types/reading-list.types";

export function ReaderBookmark({ item }: { item: SavedBriefing }) {
  const [collections, setCollections] = useState<ReadingCollection[]>([]);
  const [open, setOpen] = useState(false);
  const refresh = async () => setCollections(await getReadingCollections());

  useEffect(() => {
    void refresh();
    window.addEventListener(READING_LISTS_CHANGED, refresh);
    return () => window.removeEventListener(READING_LISTS_CHANGED, refresh);
  }, []);

  const saved = collections.some((collection) =>
    collection.items.some((entry) => entry.file === item.file),
  );
  return (
    <div className="relative">
      <button
        className="reader-icon-btn"
        type="button"
        title="Save to reading list"
        aria-label="Save to reading list"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
      </button>
      {open && (
        <div className="absolute right-0 top-12 z-30 w-72 rounded-md border border-[var(--line)] bg-[var(--surface)] p-3 shadow-[var(--shadow)]">
          <p className="mb-2 text-sm font-semibold text-[var(--ink)]">
            Save to a private collection
          </p>
          <div className="grid gap-1">
            {collections.map((collection) => {
              const inCollection = collection.items.some((entry) => entry.file === item.file);
              return (
                <Button
                  key={collection.id}
                  type="button"
                  variant={inCollection ? "default" : "outline"}
                  className="justify-start"
                  onClick={() => void toggleBriefingInCollection(collection.id, item)}
                >
                  {inCollection ? <BookmarkCheck /> : <Bookmark />} {collection.name}
                </Button>
              );
            })}
          </div>
          <Link
            className="mt-3 flex items-center gap-2 text-sm font-semibold text-[var(--blue)]"
            to="/reading-lists"
          >
            <FolderHeart size={16} /> Manage reading lists
          </Link>
        </div>
      )}
    </div>
  );
}

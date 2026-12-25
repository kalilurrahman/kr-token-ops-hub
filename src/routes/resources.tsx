import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { CheckSquare, Download, Eye, FileCode2, FileText, FolderDown, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import content from "@/tokenops/content.json";
import documents from "@/tokenops/documents.json";
import type { TokenOpsContent } from "@/tokenops/data";
import { downloadAllTemplates } from "@/tokenops/data";
import { ResourceCard } from "@/components/ResourceCard";

const data = content as TokenOpsContent;
const documentStore = documents as {
  library: Record<string, string>;
  templates: Record<string, string>;
};

const DECEMBER_BRIEFINGS = [
  "models/december-2026-model-refresh.md",
  "models/jev-system-one-decision-economics.md",
  "models/gemini-4-november-routing.md",
  "techniques/llm-wiki-maintained-knowledge.md",
  "advanced/model-tetris-specialist-intelligence.md",
];

export const Route = createFileRoute("/resources")({
  component: ResourcesPage,
  head: () => ({
    meta: [
      { title: "Resources — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Documents, templates, custom starter bundles, and starter artifacts to implement TokenOps across your organization.",
      },
      { property: "og:title", content: "TokenOps resources and December intelligence" },
      {
        property: "og:description",
        content: "Verified model briefings, LLM Wiki guidance and practical economics references.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ResourcesPage() {
  const [filter, setFilter] = useState("All");
  const categories = ["All", "Document", "Engineering", "Finance", "Governance"];
  const allItems = useMemo(() => [...data.resources, ...data.templates], []);
  const bundleEligible = useMemo(
    () =>
      allItems.filter(
        (item): item is typeof item & { file: string } =>
          typeof item.file === "string" && item.file in documentStore.templates,
      ),
    [allItems],
  );
  const [selectedFiles, setSelectedFiles] = useState<string[]>(() =>
    bundleEligible.slice(0, 4).map((i) => i.file),
  );
  const [previewFile, setPreviewFile] = useState<string>(() => bundleEligible[0]?.file ?? "");

  const selectedSet = useMemo(() => new Set(selectedFiles), [selectedFiles]);

  const toggleBundleFile = (file: string) => {
    setSelectedFiles((prev) =>
      prev.includes(file) ? prev.filter((f) => f !== file) : [...prev, file],
    );
  };

  const downloadCustomBundle = () => {
    const chosen = bundleEligible.filter((item) => selectedSet.has(item.file));
    if (chosen.length === 0) return;
    const combined = chosen
      .map((item) => {
        const body = documentStore.templates[item.file] ?? "";
        return [
          `<!-- ===== ${item.title} (${item.file}) ===== -->`,
          `# ${item.title}`,
          "",
          body.trim(),
        ].join("\n");
      })
      .join("\n\n---\n\n");

    const blob = new Blob([combined], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-starter-bundle-${chosen.length}-files.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const filtered =
    filter === "All" ? allItems : allItems.filter((item) => item.category === filter);
  const intelBriefings = data.library.filter((item) => DECEMBER_BRIEFINGS.includes(item.file));
  const previewItem = bundleEligible.find((item) => item.file === previewFile) ?? bundleEligible[0];
  const previewBody = previewItem ? (documentStore.templates[previewItem.file] ?? "") : "";

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Starter Kits &amp; Intelligence</p>
        <h1>Resources</h1>
        <p>
          Documents, templates, custom bundle builder, and verified intelligence briefings to
          implement TokenOps across your organization.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">
              Templates &amp; Docs
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {allItems.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Intel Briefings</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {intelBriefings.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Bundle Selected</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">
              {selectedFiles.length}/{bundleEligible.length}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Formats</div>
            <div className="mt-0.5 text-sm font-bold text-foreground">YAML · SQL · MD</div>
          </div>
        </div>
      </div>

      {/* Custom Starter Kit Bundle Picker & Live Preview */}
      <section
        aria-labelledby="bundle-builder-heading"
        className="rounded-xl border border-border bg-card p-5 print-keep"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow mb-1">Custom Starter Kit Builder</p>
            <h2
              id="bundle-builder-heading"
              className="m-0 flex items-center gap-2 text-lg font-semibold text-foreground"
            >
              <Package size={18} className="text-primary" aria-hidden="true" />
              <span>Pick &amp; Preview Your Starter Bundle</span>
            </h2>
            <p className="mt-1 m-0 text-xs text-muted-foreground">
              Select the schemas, YAML guardrails, and FinOps checklists you need, preview their
              contents, and download a single combined bundle or every template individually.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 no-print">
            <Button
              type="button"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              disabled={selectedFiles.length === 0}
              onClick={downloadCustomBundle}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download Selected ({selectedFiles.length})</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="min-h-10 whitespace-nowrap"
              onClick={downloadAllTemplates}
            >
              <FolderDown className="h-4 w-4" aria-hidden="true" />
              <span>Download All</span>
            </Button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="grid gap-2">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Bundle artifacts ({bundleEligible.length})</span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setSelectedFiles(bundleEligible.map((i) => i.file))}
                  className="font-semibold text-primary hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedFiles([])}
                  className="font-semibold text-muted-foreground hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="grid gap-2 max-h-72 overflow-y-auto pr-1">
              {bundleEligible.map((item) => {
                const checked = selectedSet.has(item.file);
                const isPreviewing = previewItem?.file === item.file;
                return (
                  <div
                    key={item.file}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      isPreviewing ? "border-primary/60 bg-surface-2" : "border-border bg-surface-1"
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleBundleFile(item.file)}
                        className="h-4 w-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-foreground">
                          {item.title}
                        </span>
                        <span className="block text-[11px] text-muted-foreground">
                          {item.format} · {item.category}
                        </span>
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setPreviewFile(item.file)}
                      className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-border bg-card px-2 text-[11px] font-medium text-foreground hover:border-primary/50"
                    >
                      <Eye size={12} aria-hidden="true" />
                      <span>Preview</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <FileCode2 size={14} className="text-primary" aria-hidden="true" />
                <span>{previewItem ? previewItem.title : "Preview"}</span>
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {previewItem?.file}
              </span>
            </div>
            <pre
              className="mt-2.5 max-h-60 overflow-auto font-mono text-[11px] leading-relaxed text-foreground whitespace-pre-wrap"
              tabIndex={0}
            >
              {previewBody.slice(0, 1800)}
              {previewBody.length > 1800 ? "\n\n… (open Reader or download for full file)" : ""}
            </pre>
          </div>
        </div>
      </section>

      <section className="stack">
        <h2>December intelligence update</h2>
        <div className="section-grid two">
          {intelBriefings.map((item) => (
            <article className="resource-card print-keep" key={item.file}>
              <span className="category-tag">{item.category}</span>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
              <Link className="download-btn no-print" to="/read/$" params={{ _splat: item.file }}>
                <FileText size={16} /> Read briefing
              </Link>
            </article>
          ))}
        </div>
        <Link to="/calculator" className="download-btn no-print">
          <CheckSquare size={15} /> Decision routing and LLM Wiki calculators
        </Link>
      </section>

      {/* Single-row sticky mobile filter */}
      <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden no-print">
        <label className="flex items-center gap-2 text-xs">
          <span className="shrink-0 font-semibold text-muted-foreground">Category</span>
          <select
            aria-label="Filter resources by category"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="min-h-10 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="filter-tabs hidden md:flex no-print">
        {categories.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`filter-tab whitespace-nowrap ${filter === cat ? "active" : ""}`}
            onClick={() => setFilter(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="section-grid two">
        {filtered.map((item) => (
          <ResourceCard key={item.title} item={item} />
        ))}
      </div>
    </section>
  );
}

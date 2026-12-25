export type SourceCategory =
  "Vendor Docs & Pricing" | "Standards & FinOps" | "Research & Benchmarks" | "Tooling & Telemetry";

export interface CategorizedSource {
  id: string;
  index: number;
  raw: string;
  title: string;
  url: string | null;
  category: SourceCategory;
}

export function extractSourceUrl(source: string): string | null {
  const match = source.match(/https?:\/\/[^\s)]+/);
  return match ? match[0].replace(/[.,;]+$/, "") : null;
}

export function classifySourceCategory(raw: string): SourceCategory {
  const lower = raw.toLowerCase();
  if (
    lower.includes("finops") ||
    lower.includes("focus") ||
    lower.includes("nist") ||
    lower.includes("iso") ||
    lower.includes("owasp") ||
    lower.includes("standard") ||
    lower.includes("governance") ||
    lower.includes("zero data retention")
  ) {
    return "Standards & FinOps";
  }
  if (
    lower.includes("opentelemetry") ||
    lower.includes("otel") ||
    lower.includes("litellm") ||
    lower.includes("gateway") ||
    lower.includes("portkey") ||
    lower.includes("langfuse") ||
    lower.includes("prometheus")
  ) {
    return "Tooling & Telemetry";
  }
  if (
    lower.includes("openai") ||
    lower.includes("anthropic") ||
    lower.includes("claude") ||
    lower.includes("google") ||
    lower.includes("gemini") ||
    lower.includes("bedrock") ||
    lower.includes("vertex") ||
    lower.includes("azure") ||
    lower.includes("deepseek") ||
    lower.includes("pricing") ||
    lower.includes("cursor") ||
    lower.includes("github copilot")
  ) {
    return "Vendor Docs & Pricing";
  }
  return "Research & Benchmarks";
}

function cleanSourceTitle(raw: string, url: string | null): string {
  const withoutUrl = url ? raw.replace(url, "").trim() : raw.trim();
  const cleaned = withoutUrl.replace(/[—:\-,.\s]+$/, "").trim();
  return cleaned || url || raw.trim();
}

export function categorizeSources(sources: readonly string[]): CategorizedSource[] {
  return sources.map((raw, idx) => {
    const url = extractSourceUrl(raw);
    return {
      id: `src-${idx + 1}`,
      index: idx + 1,
      raw,
      title: cleanSourceTitle(raw, url),
      url,
      category: classifySourceCategory(raw),
    };
  });
}

function bibKey(source: CategorizedSource): string {
  const slug = source.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
  return `tokenops_${slug || "ref"}_${source.index}`;
}

export function formatSourcesBibtex(sources: readonly CategorizedSource[]): string {
  return sources
    .map((src) => {
      const key = bibKey(src);
      const safeTitle = src.title.replace(/[{}]/g, "");
      const urlLine = src.url ? `,\n  url = {${src.url}}` : "";
      return `@misc{${key},\n  title = {${safeTitle}},\n  note = {TokenOps Atlas — ${src.category}}${urlLine},\n  year = {2026}\n}`;
    })
    .join("\n\n");
}

export function formatSourcesMarkdown(sources: readonly CategorizedSource[]): string {
  const lines = [
    "# TokenOps Atlas — Cited Reference Sources",
    "",
    `Exported ${sources.length} citations.`,
    "",
  ];
  for (const src of sources) {
    lines.push(
      src.url
        ? `- **[${src.category}]** [${src.title}](${src.url})`
        : `- **[${src.category}]** ${src.title}`,
    );
  }
  return lines.join("\n");
}

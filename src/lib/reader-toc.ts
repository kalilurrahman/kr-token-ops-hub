import { slugify } from "@/lib/markdown";

export interface MarkdownTocItem {
  level: 2 | 3;
  text: string;
  id: string;
}

/**
 * Extract H2/H3 headings from Markdown using the exact same slug collision rules
 * as renderMarkdown() in src/lib/markdown.ts.
 */
export function extractMarkdownToc(markdown: string): MarkdownTocItem[] {
  const items: MarkdownTocItem[] = [];
  const seen = new Map<string, number>();
  let inCode = false;
  for (const line of markdown.split(/\r?\n/)) {
    if (line.trim().startsWith("```")) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const match = line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;
    const level = match[1].length as 2 | 3;
    const text = match[2].replace(/[`*_[\]]/g, "").trim();
    const base = slugify(text);
    if (!text || !base) continue;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    const id = count ? `${base}-${count}` : base;
    items.push({ level, text, id });
  }
  return items;
}

export function estimateWordCount(markdown: string): number {
  return markdown.trim().split(/\s+/).filter(Boolean).length;
}

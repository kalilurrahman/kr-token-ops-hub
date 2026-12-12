import content from "@/tokenops/content.json";
import type { TokenOpsContent } from "@/tokenops/data";

const data = content as TokenOpsContent;

export type ReaderEntry = {
  source: "library" | "template";
  key: string;
  readPath: string;
  title: string;
  desc: string;
  category: string;
  format: string;
};

export const readerEntries: ReaderEntry[] = [
  ...data.library.map((item) => ({
    source: "library" as const,
    key: item.file,
    readPath: `library/${item.file}`,
    title: item.title,
    desc: item.desc,
    category: item.category,
    format: item.format,
  })),
  ...[...data.resources, ...data.templates]
    .filter((item) => item.file && item.format !== "PDF")
    .map((item) => ({
      source: "template" as const,
      key: item.file!,
      readPath: `template/${item.file}`,
      title: item.title,
      desc: item.desc,
      category: item.category,
      format: item.format,
    })),
];

export function resolveReaderPath(path: string) {
  if (path.startsWith("template/"))
    return { source: "template" as const, key: path.slice("template/".length) };
  if (path.startsWith("library/"))
    return { source: "library" as const, key: path.slice("library/".length) };
  return { source: "library" as const, key: path };
}

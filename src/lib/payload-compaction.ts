/**
 * Browser-safe Payload Format Compaction Diff engine.
 * Converts structured JSON payloads into Minified JSON, YAML, CSV, and TOON/Compact KV
 * to measure token bloat reduction and monthly savings.
 */

export type PayloadFormatId = "pretty-json" | "minified-json" | "yaml" | "csv" | "toon-kv";

export interface PayloadFormatResult {
  id: PayloadFormatId;
  label: string;
  output: string;
  bytes: number;
  estimatedTokens: number;
  savingsVsPrettyPct: number;
  monthlyCostUsd: number;
  supported: boolean;
}

export interface PayloadCompactionReport {
  ok: boolean;
  error?: string;
  formats: PayloadFormatResult[];
  bestFormat: PayloadFormatResult | null;
}

export const PAYLOAD_PRESETS: Record<string, { label: string; json: string }> = {
  orders: {
    label: "E-Commerce Order List",
    json: JSON.stringify(
      [
        {
          order_id: "ORD-9012",
          customer: "Apex Robotics",
          status: "shipped",
          total_usd: 1420.5,
          region: "us-east",
          priority: "express",
        },
        {
          order_id: "ORD-9013",
          customer: "Northstar Logistics",
          status: "pending",
          total_usd: 890.0,
          region: "eu-west",
          priority: "standard",
        },
        {
          order_id: "ORD-9014",
          customer: "Veridian Health",
          status: "delivered",
          total_usd: 3250.75,
          region: "us-west",
          priority: "express",
        },
        {
          order_id: "ORD-9015",
          customer: "Cobalt Systems",
          status: "shipped",
          total_usd: 640.0,
          region: "ap-south",
          priority: "standard",
        },
        {
          order_id: "ORD-9016",
          customer: "Helios Media",
          status: "review",
          total_usd: 2110.2,
          region: "us-east",
          priority: "urgent",
        },
      ],
      null,
      2,
    ),
  },
  k8s: {
    label: "Kubernetes Pod Status",
    json: JSON.stringify(
      [
        {
          pod: "llm-gateway-7d9f",
          namespace: "prod",
          phase: "Running",
          cpu_pct: 68,
          mem_mb: 1420,
          restarts: 0,
        },
        {
          pod: "vllm-worker-a1",
          namespace: "gpu-pool",
          phase: "Running",
          cpu_pct: 91,
          mem_mb: 64200,
          restarts: 1,
        },
        {
          pod: "vllm-worker-b2",
          namespace: "gpu-pool",
          phase: "Pending",
          cpu_pct: 0,
          mem_mb: 0,
          restarts: 0,
        },
        {
          pod: "rag-indexer-4c2x",
          namespace: "data",
          phase: "Running",
          cpu_pct: 52,
          mem_mb: 3180,
          restarts: 0,
        },
      ],
      null,
      2,
    ),
  },
};

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // Punctuation/structural-aware heuristic closer to cl100k/o200k than pure /4
  const structuralMatches = text.match(/[{}[\]":,]/g)?.length ?? 0;
  return Math.max(1, Math.ceil((text.length + structuralMatches * 0.45) / 3.9));
}

function toYaml(value: unknown, indent = 0): string {
  const pad = " ".repeat(indent);
  if (value === null || value === undefined) return "null";
  if (typeof value !== "object") return String(value);
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (item && typeof item === "object") {
          const inner = toYaml(item, indent + 2).split("\n");
          return `${pad}- ${inner[0].trimStart()}\n${inner.slice(1).join("\n")}`;
        }
        return `${pad}- ${String(item)}`;
      })
      .join("\n");
  }
  return Object.entries(value as Record<string, unknown>)
    .map(([k, v]) => {
      if (v && typeof v === "object") {
        return `${pad}${k}:\n${toYaml(v, indent + 2)}`;
      }
      return `${pad}${k}: ${String(v)}`;
    })
    .join("\n");
}

function extractFlatRows(parsed: unknown): { headers: string[]; rows: string[][] } | null {
  const list = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object"
      ? [parsed]
      : null;
  if (!list || list.length === 0) return null;
  if (!list.every((r) => r && typeof r === "object" && !Array.isArray(r))) return null;

  const headers = Array.from(
    new Set(list.flatMap((r) => Object.keys(r as Record<string, unknown>))),
  );
  const rows = list.map((r) => {
    const rec = r as Record<string, unknown>;
    return headers.map((h) => {
      const val = rec[h];
      if (val === null || val === undefined) return "";
      if (typeof val === "object") return JSON.stringify(val);
      return String(val);
    });
  });
  return { headers, rows };
}

export function comparePayloadFormats(args: {
  rawJson: string;
  monthlyCalls: number;
  inputPricePerMtok: number;
}): PayloadCompactionReport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(args.rawJson);
  } catch {
    return {
      ok: false,
      error: "Invalid JSON payload. Fix syntax or load one of the presets above.",
      formats: [],
      bestFormat: null,
    };
  }

  const pretty = JSON.stringify(parsed, null, 2);
  const minified = JSON.stringify(parsed);
  const yaml = toYaml(parsed);
  const flat = extractFlatRows(parsed);

  const csv = flat
    ? [
        flat.headers.join(","),
        ...flat.rows.map((r) =>
          r
            .map((cell) => (/[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell))
            .join(","),
        ),
      ].join("\n")
    : "(Nested structure — CSV requires flat objects or object array)";

  const toon = flat
    ? [
        `[${flat.rows.length}]{${flat.headers.join(",")}}:`,
        ...flat.rows.map((r) => r.join("|")),
      ].join("\n")
    : Object.entries(parsed as Record<string, unknown>)
        .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
        .join("\n");

  const prettyTokens = estimateTokens(pretty);
  const calls = Math.max(0, args.monthlyCalls);
  const price = Math.max(0, args.inputPricePerMtok);

  const build = (
    id: PayloadFormatId,
    label: string,
    output: string,
    supported: boolean,
  ): PayloadFormatResult => {
    const tokens = supported ? estimateTokens(output) : prettyTokens;
    const savingsVsPrettyPct =
      prettyTokens > 0 && supported ? ((prettyTokens - tokens) / prettyTokens) * 100 : 0;
    const monthlyCostUsd = ((tokens * calls) / 1_000_000) * price;
    return {
      id,
      label,
      output,
      bytes: new TextEncoder().encode(output).length,
      estimatedTokens: tokens,
      savingsVsPrettyPct,
      monthlyCostUsd,
      supported,
    };
  };

  const formats: PayloadFormatResult[] = [
    build("pretty-json", "Pretty JSON (Baseline)", pretty, true),
    build("minified-json", "Minified JSON", minified, true),
    build("yaml", "YAML", yaml, true),
    build("csv", "CSV Table", csv, Boolean(flat)),
    build("toon-kv", "TOON / Pipe-KV", toon, true),
  ];

  const supportedFormats = formats.filter((f) => f.supported);
  const bestFormat =
    [...supportedFormats].sort((a, b) => a.estimatedTokens - b.estimatedTokens)[0] ?? null;

  return { ok: true, formats, bestFormat };
}

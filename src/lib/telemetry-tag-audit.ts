/**
 * Browser-safe FinOps Telemetry Tag & FOCUS 1.2 Label Completeness Auditor.
 * Parses JSON/JSONL or CSV telemetry records locally, audits required allocation tags,
 * quantifies unallocated monthly spend risk, and generates gateway enforcement rules.
 */

export const REQUIRED_FINOPS_TAGS = [
  {
    key: "teamSlug",
    aliases: ["team", "team_slug", "gen_ai.team", "x-team"],
    label: "Team Slug",
    weight: 25,
  },
  {
    key: "costCenter",
    aliases: ["cost_center", "costCenter", "billing_account_id", "cc"],
    label: "Cost Center",
    weight: 20,
  },
  {
    key: "workload",
    aliases: ["workload", "feature", "service.name", "service"],
    label: "Workload / Feature",
    weight: 20,
  },
  {
    key: "environment",
    aliases: ["env", "environment", "deployment.environment"],
    label: "Environment",
    weight: 15,
  },
  {
    key: "traceId",
    aliases: ["trace_id", "traceId", "run_id", "request_id"],
    label: "Trace / Run ID",
    weight: 10,
  },
  {
    key: "tenantId",
    aliases: ["tenant_id", "tenantId", "customer_id", "enduser.id"],
    label: "Tenant / Customer",
    weight: 10,
  },
] as const;

export type FinOpsTagKey = (typeof REQUIRED_FINOPS_TAGS)[number]["key"];

export interface TagCoverageRow {
  key: FinOpsTagKey;
  label: string;
  weight: number;
  presentCount: number;
  missingCount: number;
  coveragePct: number;
}

export interface AuditedTelemetryRecord {
  index: number;
  label: string;
  costUsd: number;
  presentTags: FinOpsTagKey[];
  missingTags: FinOpsTagKey[];
}

export interface TelemetryTagAuditResult {
  totalRecords: number;
  totalSampleSpendUsd: number;
  hygieneScorePct: number;
  fullyTaggedPct: number;
  unallocatedSharePct: number;
  estimatedUnallocatedMonthlyUsd: number;
  tagCoverage: TagCoverageRow[];
  worstOffenders: AuditedTelemetryRecord[];
}

export const SAMPLE_TELEMETRY_BATCH = JSON.stringify(
  [
    {
      service: "copilot-chat",
      team: "product-copilot",
      cost_center: "CC-4100",
      env: "prod",
      trace_id: "tr-901",
      tenant_id: "ten-apex",
      cost_usd: 420.5,
    },
    { service: "mcp-coder", team: "ai-platform", env: "prod", trace_id: "tr-902", cost_usd: 315.2 },
    { workload: "rag-search", cost_center: "CC-6000", env: "staging", cost_usd: 88.4 },
    {
      service: "support-triage",
      team: "support-ai",
      cost_center: "CC-5100",
      environment: "prod",
      run_id: "tr-904",
      customer_id: "ten-northstar",
      cost_usd: 194.0,
    },
    { model: "gpt-6-3-astra", cost_usd: 265.8 },
    {
      workload: "nightly-eval",
      team: "ai-platform",
      env: "ci",
      traceId: "tr-906",
      cost_usd: 142.3,
    },
  ],
  null,
  2,
);

function findTagValue(record: Record<string, unknown>, aliases: readonly string[]): string | null {
  for (const alias of aliases) {
    const direct = record[alias];
    if (typeof direct === "string" && direct.trim()) return direct.trim();
    const tags = record.tags ?? record.attributes ?? record.metadata;
    if (tags && typeof tags === "object" && !Array.isArray(tags)) {
      const nested = (tags as Record<string, unknown>)[alias];
      if (typeof nested === "string" && nested.trim()) return nested.trim();
    }
  }
  return null;
}

export function parseTelemetryBatch(raw: string): Record<string, unknown>[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (r): r is Record<string, unknown> => Boolean(r) && typeof r === "object",
      );
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.records)) return obj.records as Record<string, unknown>[];
      if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
      return [obj];
    }
  } catch {
    // Try JSONL
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const out: Record<string, unknown>[] = [];
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (obj && typeof obj === "object" && !Array.isArray(obj)) {
          out.push(obj as Record<string, unknown>);
        }
      } catch {
        // Ignore unparseable line
      }
    }
    if (out.length > 0) return out;
  }
  return [];
}

export function auditTelemetryTags(
  records: readonly Record<string, unknown>[],
  monthlyAiSpendUsd: number,
): TelemetryTagAuditResult {
  if (records.length === 0) {
    return {
      totalRecords: 0,
      totalSampleSpendUsd: 0,
      hygieneScorePct: 0,
      fullyTaggedPct: 0,
      unallocatedSharePct: 100,
      estimatedUnallocatedMonthlyUsd: monthlyAiSpendUsd,
      tagCoverage: REQUIRED_FINOPS_TAGS.map((t) => ({
        key: t.key,
        label: t.label,
        weight: t.weight,
        presentCount: 0,
        missingCount: 0,
        coveragePct: 0,
      })),
      worstOffenders: [],
    };
  }

  const presentCounts = new Map<FinOpsTagKey, number>();
  for (const tag of REQUIRED_FINOPS_TAGS) presentCounts.set(tag.key, 0);

  let totalSampleSpendUsd = 0;
  let unallocatedSpendSampleUsd = 0;
  let fullyTaggedCount = 0;

  const auditedRecords: AuditedTelemetryRecord[] = records.map((rec, idx) => {
    const costRaw = rec.cost_usd ?? rec.costUsd ?? rec.cost ?? rec.billed_cost ?? 0;
    const costUsd =
      typeof costRaw === "number" && Number.isFinite(costRaw) && costRaw >= 0 ? costRaw : 0;
    totalSampleSpendUsd += costUsd;

    const presentTags: FinOpsTagKey[] = [];
    const missingTags: FinOpsTagKey[] = [];
    for (const tag of REQUIRED_FINOPS_TAGS) {
      if (findTagValue(rec, tag.aliases)) {
        presentTags.push(tag.key);
        presentCounts.set(tag.key, (presentCounts.get(tag.key) ?? 0) + 1);
      } else {
        missingTags.push(tag.key);
      }
    }

    if (missingTags.length === 0) fullyTaggedCount += 1;
    // If missing teamSlug or costCenter, finance cannot allocate this spend
    if (missingTags.includes("teamSlug") || missingTags.includes("costCenter")) {
      unallocatedSpendSampleUsd += costUsd;
    }

    const label = findTagValue(rec, ["workload", "service", "model"]) ?? `Record #${idx + 1}`;

    return {
      index: idx + 1,
      label,
      costUsd,
      presentTags,
      missingTags,
    };
  });

  const tagCoverage: TagCoverageRow[] = REQUIRED_FINOPS_TAGS.map((tag) => {
    const presentCount = presentCounts.get(tag.key) ?? 0;
    const missingCount = records.length - presentCount;
    const coveragePct = (presentCount / records.length) * 100;
    return {
      key: tag.key,
      label: tag.label,
      weight: tag.weight,
      presentCount,
      missingCount,
      coveragePct,
    };
  });

  const hygieneScorePct = Math.round(
    tagCoverage.reduce((sum, row) => sum + (row.coveragePct / 100) * row.weight, 0),
  );
  const fullyTaggedPct = (fullyTaggedCount / records.length) * 100;
  const unallocatedSharePct =
    totalSampleSpendUsd > 0
      ? (unallocatedSpendSampleUsd / totalSampleSpendUsd) * 100
      : 100 - fullyTaggedPct;
  const estimatedUnallocatedMonthlyUsd = Math.round(
    (unallocatedSharePct / 100) * Math.max(0, monthlyAiSpendUsd),
  );

  const worstOffenders = [...auditedRecords]
    .filter((r) => r.missingTags.length > 0)
    .sort((a, b) => b.missingTags.length - a.missingTags.length || b.costUsd - a.costUsd)
    .slice(0, 12);

  return {
    totalRecords: records.length,
    totalSampleSpendUsd,
    hygieneScorePct,
    fullyTaggedPct,
    unallocatedSharePct,
    estimatedUnallocatedMonthlyUsd,
    tagCoverage,
    worstOffenders,
  };
}

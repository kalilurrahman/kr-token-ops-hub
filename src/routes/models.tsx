import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpDown,
  Clock3,
  Coins,
  Download,
  Layers3,
  Ruler,
  Scale,
  Search,
} from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { MigrationAndEdpPanel } from "@/components/models/MigrationAndEdpPanel";
import { PricingAuditPanel } from "@/components/models/PricingAuditPanel";
import { ParetoEvalMatrixPanel } from "@/components/models/ParetoEvalMatrixPanel";
import { PricingShockPanel } from "@/components/models/PricingShockPanel";
import { CustomModelSkusPanel } from "@/components/models/CustomModelSkusPanel";
import { ModelComparatorPanel } from "@/components/models/ModelComparatorPanel";
import { modelComparisonEntries, MODEL_REVIEW_DATE } from "@/lib/model-comparison";
import {
  embeddingsCatalogue,
  groundingToolsCatalogue,
  modelCatalogue,
  multimodalCatalogue,
  openModelOptions,
} from "@/tokenops/data";

export type ModelsViewMode =
  | "compare"
  | "guide"
  | "billing"
  | "ecosystem"
  | "multimodal"
  | "migration"
  | "eval"
  | "shock"
  | "custom-skus"
  | "audit";

const VALID_TABS: readonly ModelsViewMode[] = [
  "compare",
  "guide",
  "billing",
  "ecosystem",
  "multimodal",
  "migration",
  "eval",
  "shock",
  "custom-skus",
  "audit",
];

const MODEL_TAB_META: readonly { id: ModelsViewMode; label: string; shortLabel: string }[] = [
  { id: "guide", label: "Workload Comparison", shortLabel: "Guide" },
  { id: "compare", label: "Head-to-Head Compare", shortLabel: "Compare 2–4" },
  { id: "billing", label: "Billing Traps & ZDR Matrix", shortLabel: "Billing & ZDR" },
  { id: "ecosystem", label: "Open Hosts, Embeddings & Grounding", shortLabel: "Ecosystem" },
  { id: "multimodal", label: "Multimodal (Voice, Vision & Media)", shortLabel: "Multimodal" },
  { id: "migration", label: "Migration & EDP/PTU", shortLabel: "Migration" },
  { id: "eval", label: "Pareto Eval Matrix", shortLabel: "Pareto Eval" },
  { id: "shock", label: "Pricing Shock", shortLabel: "Shock" },
  { id: "custom-skus", label: "Custom SKUs", shortLabel: "Custom SKUs" },
  { id: "audit", label: "Freshness & Promo Audit", shortLabel: "Audit" },
];

export const Route = createFileRoute("/models")({
  validateSearch: (search: Record<string, unknown>): { tab?: ModelsViewMode } => ({
    ...(typeof search.tab === "string" && VALID_TABS.includes(search.tab as ModelsViewMode)
      ? { tab: search.tab as ModelsViewMode }
      : {}),
  }),
  component: ModelsPage,
  head: () => ({
    meta: [
      { title: "Model comparison matrix — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Compare current proprietary, open-weight, and open-source models by capability, context, pricing, deployment, licence, and recommended workload.",
      },
      { property: "og:title", content: "Model comparison matrix — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "A practical, dated comparison of frontier model capabilities and routing economics.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const columns = [
  { key: "capabilities", label: "Capabilities" },
  { key: "contextLimit", label: "Context limits" },
  { key: "pricing", label: "Pricing considerations" },
  { key: "latency", label: "Latency guidance" },
] as const;

function ModelsPage() {
  const { tab: searchTab } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { profile, formatMoney, formatRate } = useWorkspace();
  const [viewMode, setViewModeState] = useState<ModelsViewMode>(searchTab ?? "guide");
  useEffect(() => {
    if (searchTab) setViewModeState(searchTab);
  }, [searchTab]);
  const setViewMode = (next: ModelsViewMode) => {
    setViewModeState(next);
    void navigate({ search: { tab: next === "guide" ? undefined : next }, replace: true });
  };
  const [accessFilter, setAccessFilter] = useState("All");
  const [tableQuery, setTableQuery] = useState("");
  const [billingTraitFilter, setBillingTraitFilter] = useState<
    "all" | "zdr" | "cliff" | "thinking"
  >("all");
  const [billingSortKey, setBillingSortKey] = useState<
    "default" | "name" | "input" | "cached" | "context"
  >("default");
  const [billingSortDir, setBillingSortDir] = useState<"asc" | "desc">("asc");

  const normalizedQuery = tableQuery.trim().toLowerCase();

  const entries = useMemo(() => {
    return modelComparisonEntries.filter((entry) => {
      if (accessFilter !== "All" && entry.accessModel !== accessFilter) return false;
      if (!normalizedQuery) return true;
      return (
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.role.toLowerCase().includes(normalizedQuery) ||
        entry.capabilities.toLowerCase().includes(normalizedQuery) ||
        entry.pricing.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [accessFilter, normalizedQuery]);

  const billingEntries = useMemo(() => {
    const filtered = modelCatalogue.filter((entry) => {
      if (accessFilter === "Proprietary" && entry.accessModel !== "proprietary") return false;
      if (accessFilter === "Open weight" && entry.accessModel !== "open-weight") return false;
      if (accessFilter === "Open source" && entry.accessModel !== "open-source") return false;
      if (billingTraitFilter === "zdr" && !entry.zdrEligible) return false;
      if (billingTraitFilter === "cliff" && entry.longContextThreshold === null) return false;
      if (billingTraitFilter === "thinking" && !entry.thinkingAlwaysOn) return false;
      if (!normalizedQuery) return true;
      return (
        entry.name.toLowerCase().includes(normalizedQuery) ||
        entry.provider.toLowerCase().includes(normalizedQuery) ||
        entry.notes.toLowerCase().includes(normalizedQuery)
      );
    });

    if (billingSortKey === "default") return filtered;
    const sorted = [...filtered];
    sorted.sort((a, b) => {
      let cmp = 0;
      if (billingSortKey === "name") {
        cmp = a.name.localeCompare(b.name);
      } else if (billingSortKey === "input") {
        cmp = (a.inputPrice ?? Number.MAX_SAFE_INTEGER) - (b.inputPrice ?? Number.MAX_SAFE_INTEGER);
      } else if (billingSortKey === "cached") {
        cmp =
          (a.cachedInputPrice ?? Number.MAX_SAFE_INTEGER) -
          (b.cachedInputPrice ?? Number.MAX_SAFE_INTEGER);
      } else if (billingSortKey === "context") {
        cmp = a.contextTokens - b.contextTokens;
      }
      return billingSortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [accessFilter, billingTraitFilter, normalizedQuery, billingSortKey, billingSortDir]);

  const toggleBillingSort = (key: Exclude<typeof billingSortKey, "default">) => {
    if (billingSortKey === key) {
      setBillingSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setBillingSortKey(key);
      setBillingSortDir("asc");
    }
  };

  const csvCell = (val: string | number | null | undefined) => {
    const raw = val === null || val === undefined ? "" : String(val);
    const safe = typeof val === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replaceAll('"', '""')}"`;
  };

  const exportBillingCsv = () => {
    const headers = [
      "Model",
      "Provider",
      "AccessModel",
      "InputPer1MUsd",
      "OutputPer1MUsd",
      "CachedInputPer1MUsd",
      "ContextTokens",
      "LongContextCliffTokens",
      "AlwaysOnThinking",
      "ZdrEligible",
      "VerifiedDate",
    ];
    const rows = billingEntries.map((item) =>
      [
        item.name,
        item.provider,
        item.accessModel,
        item.inputPrice ?? "self-hosted",
        item.outputPrice ?? "self-hosted",
        item.cachedInputPrice ?? "",
        item.contextTokens,
        item.longContextThreshold ?? "",
        item.thinkingAlwaysOn ? "Yes" : "No",
        item.zdrEligible ? "Yes" : "No",
        item.verifiedDate,
      ]
        .map(csvCell)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-models-billing-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportGuideCsv = () => {
    const headers = [
      "ModelOrFramework",
      "Role",
      "AccessModel",
      "Capabilities",
      "ContextLimit",
      "Pricing",
      "Latency",
      "Deployment",
      "License",
    ];
    const rows = entries.map((entry) =>
      [
        entry.name,
        entry.role,
        entry.accessModel,
        entry.capabilities,
        entry.contextLimit,
        entry.pricing,
        entry.latency,
        entry.deployment,
        entry.license,
      ]
        .map(csvCell)
        .join(","),
    );
    const csv = [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `tokenops-models-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Model intelligence</p>
        <h1>Model comparison &amp; billing mechanics</h1>
        <p>
          Compare proprietary, open-weight, and open-source routes alongside structured 2026 billing
          rules — cache-write TTLs, long-context cliffs, always-on thinking, and zero-data-retention
          eligibility. Reviewed {MODEL_REVIEW_DATE}.
          {(profile.currency !== "USD" || profile.enterpriseDiscountPct > 0) && (
            <span className="ml-1.5 font-mono text-xs font-semibold text-money-text">
              Showing {profile.currency}
              {profile.enterpriseDiscountPct > 0
                ? ` · -${profile.enterpriseDiscountPct}% enterprise discount applied`
                : ""}
              .
            </span>
          )}
        </p>
        <LastReviewed page="/models" />
      </div>

      {/* Sticky Hub Sub-Navigation (Mobile Dropdown + Scroll Chips, Desktop Tabs) */}
      <div
        className="sticky top-[var(--to-header-h)] z-20 -mx-4 border-y border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
        role="navigation"
        aria-label="Model intelligence views"
      >
        <div className="md:hidden">
          <label className="sr-only" htmlFor="models-mobile-jumper">
            Jump to model view
          </label>
          <select
            id="models-mobile-jumper"
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as ModelsViewMode)}
            className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground"
          >
            {MODEL_TAB_META.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
                {tab.id === "custom-skus" && profile.customModels.length > 0
                  ? ` (${profile.customModels.length})`
                  : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 md:hidden">
          {MODEL_TAB_META.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setViewMode(tab.id)}
              className={`min-h-9 shrink-0 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap ${
                viewMode === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        <div
          className="hidden flex-wrap gap-1.5 md:flex"
          role="tablist"
          aria-label="Model matrix view"
        >
          {MODEL_TAB_META.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={viewMode === tab.id}
              className={`min-h-10 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                viewMode === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-1 hover:text-foreground"
              }`}
              onClick={() => setViewMode(tab.id)}
            >
              {tab.label}
              {tab.id === "custom-skus" && profile.customModels.length > 0
                ? ` (${profile.customModels.length})`
                : ""}
            </button>
          ))}
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop Catalog KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Catalog Models</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
            {modelCatalogue.length}
          </div>
          <div className="text-[11px] text-muted-foreground">verified {MODEL_REVIEW_DATE}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">ZDR-Eligible Routes</div>
          <div className="mt-1 font-mono text-lg font-semibold text-saving sm:text-xl">
            {modelCatalogue.filter((m) => m.zdrEligible).length}
          </div>
          <div className="text-[11px] text-muted-foreground">enterprise retention safe</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Long-Context Cliffs</div>
          <div className="mt-1 font-mono text-lg font-semibold text-money-text sm:text-xl">
            {modelCatalogue.filter((m) => m.longContextThreshold !== null).length}
          </div>
          <div className="text-[11px] text-muted-foreground">models with retroactive repricing</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Active Rate Basis</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
            {profile.currency}
            {profile.enterpriseDiscountPct > 0 ? ` -${profile.enterpriseDiscountPct}%` : ""}
          </div>
          <button
            type="button"
            onClick={() => setViewMode("compare")}
            className="mt-0.5 text-[11px] font-semibold text-primary hover:underline"
          >
            Compare 2–4 models →
          </button>
        </div>
      </div>

      {(viewMode === "guide" || viewMode === "billing") && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="filter-tabs" aria-label="Filter model access">
            {["All", "Proprietary", "Open weight", "Open source", "Framework"].map((filter) => (
              <button
                type="button"
                className={`filter-tab whitespace-nowrap ${accessFilter === filter ? "active" : ""}`}
                key={filter}
                onClick={() => setAccessFilter(filter)}
              >
                {filter}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px]">
              <Search
                size={13}
                className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={tableQuery}
                onChange={(e) => setTableQuery(e.target.value)}
                placeholder="Search models..."
                aria-label="Search models table"
                className="min-h-10 w-full rounded-lg border border-border bg-card py-1.5 pr-3 pl-8 text-xs text-foreground"
              />
            </div>
            <button
              type="button"
              onClick={viewMode === "billing" ? exportBillingCsv : exportGuideCsv}
              className="secondary-action min-h-10 whitespace-nowrap !py-1.5 !px-3 text-xs"
            >
              <Download size={13} aria-hidden="true" />
              <span>Export Filtered CSV</span>
            </button>
          </div>
        </div>
      )}

      {viewMode === "billing" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="filter-tabs" aria-label="Filter billing traits">
            {(
              [
                { id: "all", label: `All billing rows (${billingEntries.length})` },
                { id: "zdr", label: "ZDR Eligible" },
                { id: "cliff", label: "Long-Context Cliff" },
                { id: "thinking", label: "Always-On Thinking" },
              ] as const
            ).map((trait) => (
              <button
                key={trait.id}
                type="button"
                onClick={() => setBillingTraitFilter(trait.id)}
                className={`filter-tab whitespace-nowrap ${billingTraitFilter === trait.id ? "active" : ""}`}
              >
                {trait.label}
              </button>
            ))}
          </div>
          <span>
            Click column headers to sort by name, input rate, cache read, or context window.
          </span>
        </div>
      )}

      {viewMode === "compare" ? (
        <ModelComparatorPanel />
      ) : viewMode === "audit" ? (
        <PricingAuditPanel />
      ) : viewMode === "eval" ? (
        <ParetoEvalMatrixPanel />
      ) : viewMode === "shock" ? (
        <PricingShockPanel />
      ) : viewMode === "custom-skus" ? (
        <CustomModelSkusPanel />
      ) : viewMode === "migration" ? (
        <MigrationAndEdpPanel />
      ) : viewMode === "multimodal" ? (
        <div className="stack">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">
            <span>
              Voice streams, high-resolution PDF tiles, and 1 fps video frames multiply input volume
              dramatically compared to text prompts. Simulate your exact workload before shipping.
            </span>
            <div className="flex flex-wrap gap-4">
              <a
                href="/calculator#voice-realtime"
                className="font-semibold text-money-text underline-offset-4 hover:underline whitespace-nowrap"
              >
                Voice Realtime Calculator →
              </a>
              <a
                href="/calculator#vision-pdf"
                className="font-semibold text-money-text underline-offset-4 hover:underline whitespace-nowrap"
              >
                Vision / PDF Router Calculator →
              </a>
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <div className="border-b border-border p-4">
              <h2 className="text-base font-semibold text-foreground">
                Voice, Vision, PDF &amp; Media generation pricing mechanics
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Structured multimodal unit costs and tokenization benchmarks derived from{" "}
                <code className="font-mono">data/pricing.json</code>.
              </p>
            </div>
            <table className="w-full min-w-[980px] border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-4 font-semibold text-foreground">Modality / Endpoint</th>
                  <th className="p-4 font-semibold text-foreground">Primary / Secondary Rate</th>
                  <th className="p-4 font-semibold text-foreground">Billing Unit</th>
                  <th className="p-4 font-semibold text-foreground">Primary Cost Trap</th>
                  <th className="p-4 font-semibold text-foreground">Engineering Guidance</th>
                </tr>
              </thead>
              <tbody>
                {multimodalCatalogue.map((item) => {
                  const isTokenCount = item.modality === "vision-pdf";
                  const rateDisplay = isTokenCount
                    ? `${item.primaryRateUsd.toLocaleString()} / ${item.secondaryRateUsd.toLocaleString()} tok`
                    : item.modality === "voice-realtime"
                      ? `${formatRate(item.primaryRateUsd)} / ${formatRate(item.secondaryRateUsd)}`
                      : `${formatMoney(item.primaryRateUsd, { maximumFractionDigits: 4 })} / ${formatMoney(item.secondaryRateUsd, { maximumFractionDigits: 4 })}`;
                  const modalityLabel =
                    item.modality === "voice-realtime"
                      ? "Voice Realtime"
                      : item.modality === "speech-pipeline"
                        ? "Speech Pipeline"
                        : item.modality === "vision-pdf"
                          ? "Vision / Video"
                          : "Media Gen";
                  return (
                    <tr key={item.id} className="border-b border-border align-top last:border-b-0">
                      <td className="p-4">
                        <strong className="block text-foreground">{item.name}</strong>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {item.provider} · {modalityLabel} · verified {item.verifiedDate}
                        </span>
                      </td>
                      <td className="p-4 font-mono font-semibold text-money-text whitespace-nowrap">
                        {rateDisplay}
                      </td>
                      <td className="p-4 text-xs text-muted-foreground">{item.unit}</td>
                      <td className="p-4 text-xs font-medium text-foreground">{item.costDriver}</td>
                      <td className="p-4 text-xs leading-5 text-muted-foreground">{item.notes}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === "ecosystem" ? (
        <div className="stack">
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <div className="border-b border-border p-4">
              <h2 className="text-base font-semibold text-foreground">
                Open-weight &amp; open-source indicative serverless host ranges
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Self-hosted open models have no universal token price (kept as null in{" "}
                <code className="font-mono">data/pricing.json</code> and calculated from GPU
                economics). These ranges reflect third-party serverless inference hosts for quick
                budget scoping.
              </p>
            </div>
            <table className="w-full min-w-[960px] border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-4 font-semibold text-foreground">Model</th>
                  <th className="p-4 font-semibold text-foreground">
                    Serverless Input Range ($/1M)
                  </th>
                  <th className="p-4 font-semibold text-foreground">
                    Serverless Output Range ($/1M)
                  </th>
                  <th className="p-4 font-semibold text-foreground">Context</th>
                  <th className="p-4 font-semibold text-foreground">Common Hosts &amp; Notes</th>
                </tr>
              </thead>
              <tbody>
                {openModelOptions.map((item) => (
                  <tr key={item.id} className="border-b border-border align-top last:border-b-0">
                    <td className="p-4">
                      <strong className="block text-foreground">{item.name}</strong>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {item.provider} · {item.accessModel} · {item.license}
                      </span>
                    </td>
                    <td className="p-4 font-mono text-foreground">
                      {item.serverlessHostRange
                        ? `$${item.serverlessHostRange.inputMin.toFixed(2)} – $${item.serverlessHostRange.inputMax.toFixed(2)}`
                        : "Self-hosted / GPU"}
                    </td>
                    <td className="p-4 font-mono text-foreground">
                      {item.serverlessHostRange
                        ? `$${item.serverlessHostRange.outputMin.toFixed(2)} – $${item.serverlessHostRange.outputMax.toFixed(2)}`
                        : "Self-hosted / GPU"}
                    </td>
                    <td className="p-4 font-mono text-xs text-muted-foreground">
                      {item.contextTokens >= 1_000_000
                        ? `${(item.contextTokens / 1_000_000).toFixed(1)}M`
                        : `${Math.round(item.contextTokens / 1000)}K`}
                    </td>
                    <td className="p-4 text-xs leading-5 text-muted-foreground">
                      {item.serverlessHostRange ? (
                        <>
                          <div className="font-medium text-foreground">
                            {item.serverlessHostRange.hosts.join(" · ")}
                          </div>
                          <div className="mt-0.5">{item.serverlessHostRange.note}</div>
                        </>
                      ) : (
                        item.notes
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <div className="border-b border-border p-4">
              <h2 className="text-base font-semibold text-foreground">
                Embeddings &amp; cross-encoder rerankers
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Retrieval pipelines rarely fail on embedding token cost — they fail on storing
                high-dimension vectors and stuffing 20 unranked chunks into frontier LLMs.
              </p>
            </div>
            <table className="w-full min-w-[920px] border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-4 font-semibold text-foreground">Model</th>
                  <th className="p-4 font-semibold text-foreground">Rate</th>
                  <th className="p-4 font-semibold text-foreground">Dimensions / Scoring</th>
                  <th className="p-4 font-semibold text-foreground">Context</th>
                  <th className="p-4 font-semibold text-foreground">Engineering Guidance</th>
                </tr>
              </thead>
              <tbody>
                {embeddingsCatalogue.map((item) => (
                  <tr key={item.id} className="border-b border-border align-top last:border-b-0">
                    <td className="p-4">
                      <strong className="block text-foreground">{item.name}</strong>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {item.provider} · {item.category}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className="font-mono font-semibold text-foreground">
                        ${item.rateUsd.toFixed(2)}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {item.unit}
                      </span>
                    </td>
                    <td className="p-4 text-xs text-muted-foreground">{item.dimensions}</td>
                    <td className="p-4 font-mono text-xs text-muted-foreground">
                      {item.contextTokens.toLocaleString()} tok
                    </td>
                    <td className="p-4 text-xs leading-5 text-muted-foreground">{item.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <div className="border-b border-border p-4">
              <h2 className="text-base font-semibold text-foreground">
                Grounding &amp; built-in provider tool fees
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Hidden per-call fees sit outside $/1M token pricing. On fast utility models, a
                single web search or grounding call can cost 20–50x more than the tokens themselves.
              </p>
            </div>
            <table className="w-full min-w-[880px] border-collapse text-left text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-4 font-semibold text-foreground">Built-in Tool / Feature</th>
                  <th className="p-4 font-semibold text-foreground">Fee</th>
                  <th className="p-4 font-semibold text-foreground">Billing Unit</th>
                  <th className="p-4 font-semibold text-foreground">Cost Control Notes</th>
                </tr>
              </thead>
              <tbody>
                {groundingToolsCatalogue.map((tool) => (
                  <tr key={tool.id} className="border-b border-border align-top last:border-b-0">
                    <td className="p-4">
                      <strong className="block text-foreground">{tool.name}</strong>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {tool.provider} · verified {tool.verifiedDate}
                      </span>
                    </td>
                    <td className="p-4 font-mono font-semibold text-money-text">
                      ${tool.rateUsd.toFixed(2)}
                    </td>
                    <td className="p-4 text-xs text-muted-foreground">{tool.unit}</td>
                    <td className="p-4 text-xs leading-5 text-muted-foreground">{tool.notes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === "billing" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[1040px] border-collapse text-left text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="p-4 font-semibold text-foreground">
                  <button
                    type="button"
                    onClick={() => toggleBillingSort("name")}
                    className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-money-text"
                  >
                    <span>Model</span>
                    <ArrowUpDown size={12} aria-hidden="true" />
                    {billingSortKey === "name" && (
                      <span>{billingSortDir === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th className="p-4 font-semibold text-foreground">
                  <button
                    type="button"
                    onClick={() => toggleBillingSort("input")}
                    className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-money-text"
                  >
                    <span>Input / Output ($/1M)</span>
                    <ArrowUpDown size={12} aria-hidden="true" />
                    {billingSortKey === "input" && (
                      <span>{billingSortDir === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th className="p-4 font-semibold text-foreground">
                  <button
                    type="button"
                    onClick={() => toggleBillingSort("cached")}
                    className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-money-text"
                  >
                    <span>Cache Read / Write</span>
                    <ArrowUpDown size={12} aria-hidden="true" />
                    {billingSortKey === "cached" && (
                      <span>{billingSortDir === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th className="p-4 font-semibold text-foreground">
                  <button
                    type="button"
                    onClick={() => toggleBillingSort("context")}
                    className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-money-text"
                  >
                    <span>Context Cliff</span>
                    <ArrowUpDown size={12} aria-hidden="true" />
                    {billingSortKey === "context" && (
                      <span>{billingSortDir === "asc" ? "↑" : "↓"}</span>
                    )}
                  </button>
                </th>
                <th className="p-4 font-semibold text-foreground">Thinking &amp; Retention</th>
                <th className="p-4 font-semibold text-foreground">Verified</th>
              </tr>
            </thead>
            <tbody>
              {billingEntries.map((item) => (
                <tr key={item.id} className="border-b border-border align-top last:border-b-0">
                  <td className="p-4">
                    <strong className="block text-foreground">{item.name}</strong>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {item.provider} · {item.accessModel}
                    </span>
                  </td>
                  <td className="p-4 font-mono text-foreground">
                    {item.inputPrice !== null && item.outputPrice !== null ? (
                      <>
                        {formatRate(item.inputPrice)} / {formatRate(item.outputPrice)}
                      </>
                    ) : (
                      <span className="text-muted-foreground">Self-hosted / infra</span>
                    )}
                    {item.promoExpires && (
                      <span className="mt-1 block font-sans text-xs font-medium text-risk">
                        Promo expires {item.promoExpires}
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-xs leading-5 text-muted-foreground">
                    <div>
                      Read:{" "}
                      <span className="font-mono text-foreground">
                        {item.cachedInputPrice !== null
                          ? `${formatRate(item.cachedInputPrice)}/M`
                          : "—"}
                      </span>
                    </div>
                    {item.cacheWriteShortPrice !== null && (
                      <div>
                        Write ({item.cacheWriteShortLabel ?? "Short"}):{" "}
                        <span className="font-mono text-foreground">
                          {formatRate(item.cacheWriteShortPrice)}/M
                        </span>
                      </div>
                    )}
                    {item.cacheWriteLongPrice !== null && (
                      <div>
                        Write ({item.cacheWriteLongLabel ?? "Long"}):{" "}
                        <span className="font-mono text-foreground">
                          {formatRate(item.cacheWriteLongPrice)}/M
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-xs leading-5 text-muted-foreground">
                    {item.longContextThreshold ? (
                      <>
                        <span className="font-mono font-semibold text-money-text">
                          &gt;{Math.round(item.longContextThreshold / 1000)}K tokens
                        </span>
                        <div>
                          Reprices to{" "}
                          {item.longContextInputPrice !== null
                            ? formatRate(item.longContextInputPrice)
                            : "—"}
                          /
                          {item.longContextOutputPrice !== null
                            ? formatRate(item.longContextOutputPrice)
                            : "—"}
                        </div>
                      </>
                    ) : (
                      <span>
                        No cliff documented ({Math.round(item.contextTokens / 1000)}K window)
                      </span>
                    )}
                  </td>
                  <td className="p-4 text-xs leading-5">
                    <div
                      className={
                        item.thinkingAlwaysOn
                          ? "font-medium text-money-text"
                          : "text-muted-foreground"
                      }
                    >
                      {item.thinkingAlwaysOn
                        ? "Always-on thinking (billed as output)"
                        : "Standard / tunable thinking"}
                    </div>
                    <div className={item.zdrEligible ? "text-saving" : "font-medium text-risk"}>
                      {item.zdrEligible
                        ? "ZDR eligible / self-hosted"
                        : "30-day retention unless ZDR approved"}
                    </div>
                  </td>
                  <td className="p-4 font-mono text-xs text-muted-foreground">
                    {item.verifiedDate}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] shadow-[var(--shadow)] lg:block">
            <table className="w-full min-w-[1120px] table-fixed border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)]">
                  <th className="w-[16%] p-4 text-[var(--ink)]">Model / framework</th>
                  {columns.map((column) => (
                    <th className="p-4 text-[var(--ink)]" key={column.key}>
                      {column.label}
                    </th>
                  ))}
                  <th className="p-4 text-[var(--ink)]">Deployment / licence</th>
                  <th className="w-[17%] p-4 text-[var(--ink)]">Recommended use cases</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr
                    className="border-b border-[var(--line)] align-top last:border-b-0"
                    key={entry.id}
                  >
                    <td className="p-4">
                      <strong className="block text-[var(--ink)]">{entry.name}</strong>
                      <span className="mt-1 block text-xs text-[var(--muted)]">{entry.role}</span>
                      <span className="mt-2 block text-xs text-muted-foreground">
                        {entry.accessModel}
                      </span>
                      <Link
                        className="mt-3 inline-flex items-center gap-1 font-semibold text-[var(--blue)]"
                        to="/read/$"
                        params={{ _splat: entry.briefingFile }}
                      >
                        Read briefing <ArrowRight size={14} />
                      </Link>
                    </td>
                    {columns.map((column) => (
                      <td className="p-4 leading-6 text-[var(--muted)]" key={column.key}>
                        {entry[column.key]}
                      </td>
                    ))}
                    <td className="p-4 leading-6 text-[var(--muted)]">
                      {entry.deployment}
                      <br />
                      <span className="text-xs">{entry.license}</span>
                    </td>
                    <td className="p-4">
                      <ul className="m-0 grid gap-2 pl-4 text-[var(--muted)]">
                        {entry.recommendedUses.map((use) => (
                          <li key={use}>{use}</li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-4 lg:hidden">
            {entries.map((entry) => (
              <article className="resource-card" key={entry.id}>
                <div>
                  <span className="text-xs text-muted-foreground">
                    {entry.isFramework ? "Framework" : "Model"} · {entry.accessModel}
                  </span>
                  <h2 className="mt-2">{entry.name}</h2>
                  <p className="text-[var(--muted)]">{entry.role}</p>
                </div>
                <dl className="grid gap-4 sm:grid-cols-2">
                  <ComparisonDetail
                    icon={Layers3}
                    label="Capabilities"
                    value={entry.capabilities}
                  />
                  <ComparisonDetail
                    icon={Ruler}
                    label="Context limits"
                    value={entry.contextLimit}
                  />
                  <ComparisonDetail icon={Coins} label="Pricing" value={entry.pricing} />
                  <ComparisonDetail icon={Clock3} label="Latency" value={entry.latency} />
                  <ComparisonDetail
                    icon={Scale}
                    label="Deployment and licence"
                    value={`${entry.deployment ?? "Verify provider"} · ${entry.license ?? "Verify terms"}`}
                  />
                </dl>
                <div>
                  <h3>Recommended use cases</h3>
                  <p className="text-xs text-muted-foreground">
                    {entry.recommendedUses.join(" · ")}
                  </p>
                </div>
                <Link
                  className="download-btn w-fit"
                  to="/read/$"
                  params={{ _splat: entry.briefingFile }}
                >
                  Read full briefing <ArrowRight size={15} />
                </Link>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function ComparisonDetail({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Layers3;
  label: string;
  value: string;
}) {
  return (
    <div>
      <dt className="mb-1 flex items-center gap-2 font-semibold text-[var(--ink)]">
        <Icon size={16} />
        {label}
      </dt>
      <dd className="m-0 text-sm leading-6 text-[var(--muted)]">{value}</dd>
    </div>
  );
}

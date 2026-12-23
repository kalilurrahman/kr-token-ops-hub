import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Clock3, Coins, Layers3, Ruler, Scale } from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { MigrationAndEdpPanel } from "@/components/models/MigrationAndEdpPanel";
import { PricingAuditPanel } from "@/components/models/PricingAuditPanel";
import { modelComparisonEntries, MODEL_REVIEW_DATE } from "@/lib/model-comparison";
import {
  embeddingsCatalogue,
  groundingToolsCatalogue,
  modelCatalogue,
  multimodalCatalogue,
  openModelOptions,
} from "@/tokenops/data";

export type ModelsViewMode =
  "guide" | "billing" | "ecosystem" | "multimodal" | "migration" | "audit";

const VALID_TABS: readonly ModelsViewMode[] = [
  "guide",
  "billing",
  "ecosystem",
  "multimodal",
  "migration",
  "audit",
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
  const entries =
    accessFilter === "All"
      ? modelComparisonEntries
      : modelComparisonEntries.filter((entry) => entry.accessModel === accessFilter);

  const billingEntries =
    accessFilter === "All"
      ? modelCatalogue
      : modelCatalogue.filter((entry) => {
          if (accessFilter === "Proprietary") return entry.accessModel === "proprietary";
          if (accessFilter === "Open weight") return entry.accessModel === "open-weight";
          if (accessFilter === "Open source") return entry.accessModel === "open-source";
          return false;
        });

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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="filter-tabs" role="tablist" aria-label="Model matrix view">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "guide"}
            className={`filter-tab whitespace-nowrap ${viewMode === "guide" ? "active" : ""}`}
            onClick={() => setViewMode("guide")}
          >
            Workload comparison
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "billing"}
            className={`filter-tab whitespace-nowrap ${viewMode === "billing" ? "active" : ""}`}
            onClick={() => setViewMode("billing")}
          >
            Billing traps &amp; ZDR matrix
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "ecosystem"}
            className={`filter-tab whitespace-nowrap ${viewMode === "ecosystem" ? "active" : ""}`}
            onClick={() => setViewMode("ecosystem")}
          >
            Open hosts, embeddings &amp; grounding
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "multimodal"}
            className={`filter-tab whitespace-nowrap ${viewMode === "multimodal" ? "active" : ""}`}
            onClick={() => setViewMode("multimodal")}
          >
            Multimodal (Voice, Vision &amp; Media)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "migration"}
            className={`filter-tab whitespace-nowrap ${viewMode === "migration" ? "active" : ""}`}
            onClick={() => setViewMode("migration")}
          >
            Migration &amp; EDP/PTU
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "audit"}
            className={`filter-tab whitespace-nowrap ${viewMode === "audit" ? "active" : ""}`}
            onClick={() => setViewMode("audit")}
          >
            Freshness &amp; Promo Audit
          </button>
        </div>
        {viewMode !== "ecosystem" &&
          viewMode !== "multimodal" &&
          viewMode !== "migration" &&
          viewMode !== "audit" && (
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
          )}
      </div>

      {viewMode === "audit" ? (
        <PricingAuditPanel />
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
                <th className="p-4 font-semibold text-foreground">Model</th>
                <th className="p-4 font-semibold text-foreground">Input / Output ($/1M)</th>
                <th className="p-4 font-semibold text-foreground">Cache Read / Write</th>
                <th className="p-4 font-semibold text-foreground">Context Cliff</th>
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

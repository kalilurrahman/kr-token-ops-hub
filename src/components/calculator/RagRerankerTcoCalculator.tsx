import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import { calculateRagRerankerEconomics } from "@/lib/rag-reranker-economics";
import { embeddingsCatalogue, hostedModelOptions } from "@/tokenops/data";

export function RagRerankerTcoCalculator() {
  const { profile, formatMoney, formatRate } = useWorkspace();
  const chart = useChartTheme();

  const pricedModels = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);
  const embeddingChoices = useMemo(
    () => embeddingsCatalogue.filter((e) => !e.category.toLowerCase().includes("rerank")),
    [],
  );
  const rerankChoices = useMemo(
    () => embeddingsCatalogue.filter((e) => e.category.toLowerCase().includes("rerank")),
    [],
  );

  const [genModelId, setGenModelId] = useState(
    () => pricedModels.find((m) => (m.inputPrice ?? 0) >= 2)?.id ?? pricedModels[0]?.id ?? "",
  );
  const [embeddingId, setEmbeddingId] = useState(
    () => embeddingChoices[0]?.id ?? embeddingsCatalogue[0]?.id ?? "",
  );
  const [rerankerRatePer1k, setRerankerRatePer1k] = useState(
    () => rerankChoices.find((r) => r.rateUsd > 0)?.rateUsd ?? 2.0,
  );
  const [corpusDocs, setCorpusDocs] = useState(50_000);
  const [avgDocTokens, setAvgDocTokens] = useState(1_800);
  const [monthlyChurnPct, setMonthlyChurnPct] = useState(15);
  const [chunkSizeTokens, setChunkSizeTokens] = useState(380);
  const [chunkOverlapPct, setChunkOverlapPct] = useState(15);
  const [vectorDbMonthlyUsd, setVectorDbMonthlyUsd] = useState(350);
  const [monthlyQueries, setMonthlyQueries] = useState(1_000_000);
  const [naiveTopK, setNaiveTopK] = useState(16);
  const [rerankedTopK, setRerankedTopK] = useState(5);

  const genModel = useMemo(
    () => pricedModels.find((m) => m.id === genModelId) ?? pricedModels[0],
    [pricedModels, genModelId],
  );
  const embeddingModel = useMemo(
    () => embeddingChoices.find((e) => e.id === embeddingId) ?? embeddingChoices[0],
    [embeddingChoices, embeddingId],
  );

  const result = useMemo(() => {
    if (!genModel) return null;
    return calculateRagRerankerEconomics({
      corpusDocs,
      avgDocTokens,
      monthlyChurnPct,
      chunkSizeTokens,
      chunkOverlapPct,
      embeddingPricePerMtok: embeddingModel?.rateUsd ?? 0.02,
      vectorDbMonthlyUsd,
      monthlyQueries,
      naiveTopK,
      initialRecallTopK: Math.max(naiveTopK, 30),
      rerankedTopK,
      rerankerCostPer1kSearchesUsd: rerankerRatePer1k,
      generationInputPerMtok: genModel.inputPrice,
      generationCachedInputPerMtok: genModel.cachedInputPrice,
      generationOutputPerMtok: genModel.outputPrice,
      systemPromptTokens: 1_200,
      avgOutputTokens: 350,
      cacheHitRatePct: profile.cacheHitRatePct,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    genModel,
    embeddingModel,
    corpusDocs,
    avgDocTokens,
    monthlyChurnPct,
    chunkSizeTokens,
    chunkOverlapPct,
    vectorDbMonthlyUsd,
    monthlyQueries,
    naiveTopK,
    rerankedTopK,
    rerankerRatePer1k,
    profile.cacheHitRatePct,
    profile.enterpriseDiscountPct,
  ]);

  if (!genModel || !result) return null;

  return (
    <article id="rag-reranker-tco" className="rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Full-Stack RAG Cost Economics</p>
          <h2 className="text-xl font-semibold text-foreground">
            RAG Chunking, Vector Churn &amp; Reranker TCO Simulator
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Compare large un-reranked top-K context stuffing against embedding churn, vector DB
            hosting, and a cross-encoder reranker pass that prunes retrieved tokens cleanly.
          </p>
        </div>
        <span
          className={`text-xs font-semibold ${result.netMonthlySavingsUsd >= 0 ? "text-saving" : "text-risk"}`}
        >
          {result.netMonthlySavingsUsd >= 0
            ? `Reranker cuts TCO by ${result.savingsPct.toFixed(1)}%`
            : "Reranker fee exceeds context savings"}
        </span>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-12">
        <div className="grid grid-cols-2 gap-3 text-xs lg:col-span-5">
          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Generation model ({formatRate(genModel.inputPrice)}/{formatRate(genModel.outputPrice)}{" "}
            per 1M)
            <select
              value={genModel.id}
              onChange={(e) => setGenModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {pricedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.provider})
                </option>
              ))}
            </select>
          </label>

          <label className="col-span-2 grid gap-1 text-muted-foreground">
            Embedding endpoint (re-indexing + query vectors)
            <select
              value={embeddingModel?.id ?? ""}
              onChange={(e) => setEmbeddingId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-2 text-xs text-foreground"
            >
              {embeddingChoices.map((emb) => (
                <option key={emb.id} value={emb.id}>
                  {emb.name} — ${emb.rateUsd.toFixed(3)} ({emb.unit})
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Corpus documents
            <input
              type="number"
              min={100}
              step={5_000}
              value={corpusDocs}
              onChange={(e) => setCorpusDocs(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Monthly churn (%)
            <input
              type="number"
              min={0}
              max={200}
              value={monthlyChurnPct}
              onChange={(e) => setMonthlyChurnPct(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Avg doc tokens
            <input
              type="number"
              min={100}
              step={100}
              value={avgDocTokens}
              onChange={(e) => setAvgDocTokens(Math.max(50, Number(e.target.value) || 100))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Chunk size (tok) · {chunkOverlapPct}% overlap
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={100}
                max={2000}
                step={20}
                value={chunkSizeTokens}
                onChange={(e) => setChunkSizeTokens(Math.max(50, Number(e.target.value) || 300))}
                aria-label="Chunk size in tokens"
                className="rounded-md border border-border bg-surface-1 px-2 py-1.5 font-mono text-sm text-foreground"
              />
              <input
                type="number"
                min={0}
                max={50}
                value={chunkOverlapPct}
                onChange={(e) =>
                  setChunkOverlapPct(Math.min(50, Math.max(0, Number(e.target.value) || 0)))
                }
                aria-label="Chunk overlap percentage"
                className="rounded-md border border-border bg-surface-1 px-2 py-1.5 font-mono text-sm text-foreground"
              />
            </div>
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Monthly RAG queries
            <input
              type="number"
              min={1_000}
              step={50_000}
              value={monthlyQueries}
              onChange={(e) => setMonthlyQueries(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Vector DB infra ($/mo)
            <input
              type="number"
              min={0}
              step={50}
              value={vectorDbMonthlyUsd}
              onChange={(e) => setVectorDbMonthlyUsd(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Naive top-K vs Reranked K
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={1}
                max={100}
                value={naiveTopK}
                onChange={(e) => setNaiveTopK(Math.max(1, Number(e.target.value) || 1))}
                aria-label="Naive top-K chunks"
                className="rounded-md border border-border bg-surface-1 px-2 py-1.5 font-mono text-sm text-foreground"
              />
              <input
                type="number"
                min={1}
                max={50}
                value={rerankedTopK}
                onChange={(e) => setRerankedTopK(Math.max(1, Number(e.target.value) || 1))}
                aria-label="Reranked top-K chunks"
                className="rounded-md border border-border bg-surface-1 px-2 py-1.5 font-mono text-sm text-foreground"
              />
            </div>
          </label>

          <label className="grid gap-1 text-muted-foreground">
            Reranker ($/1K searches)
            <input
              type="number"
              min={0}
              step={0.25}
              value={rerankerRatePer1k}
              onChange={(e) => setRerankerRatePer1k(Math.max(0, Number(e.target.value) || 0))}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="grid gap-3 tabular-nums sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Naive RAG TCO</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.totalNaiveRagMonthlyUsd)}
              </div>
              <div className="text-xs text-muted-foreground">
                {result.naiveContextTokensPerQuery.toLocaleString()} ctx tok/query
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Reranked RAG TCO</div>
              <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                {formatMoney(result.totalRerankedRagMonthlyUsd)}
              </div>
              <div className="text-xs text-muted-foreground">
                {result.rerankedContextTokensPerQuery.toLocaleString()} ctx tok (-
                {result.contextTokenReductionPct.toFixed(0)}%)
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Net monthly savings</div>
              <div
                className={`mt-1 font-mono text-lg font-semibold ${result.netMonthlySavingsUsd >= 0 ? "text-saving" : "text-risk"}`}
              >
                {result.netMonthlySavingsUsd >= 0 ? "" : "-"}
                {formatMoney(Math.abs(result.netMonthlySavingsUsd))}
              </div>
              <div className="text-xs text-muted-foreground">
                {formatMoney(Math.abs(result.annualSavingsUsd))}/yr
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-3">
              <div className="text-xs text-muted-foreground">Embed + Rerank spend</div>
              <div className="mt-1 font-mono text-lg font-semibold text-money-text">
                {formatMoney(result.monthlyEmbeddingCostUsd + result.monthlyRerankCostUsd, {
                  maximumFractionDigits: 2,
                })}
              </div>
              <div className="text-xs text-muted-foreground">
                {(result.monthlyReembeddedTokens / 1_000_000).toFixed(1)}M churn tok/mo
              </div>
            </div>
          </div>

          <div className="h-64 w-full rounded-lg border border-border bg-surface-1 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.stageBreakdown}>
                <CartesianGrid stroke={chart.grid} strokeDasharray="3 3" />
                <XAxis dataKey="stage" tick={{ fill: chart.axis, fontSize: 11 }} />
                <YAxis tick={{ fill: chart.axis, fontSize: 11 }} />
                <Tooltip contentStyle={chart.tooltip} />
                <Legend wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="naiveUsd" name="Naive Top-K ($/mo)" fill={chart.risk} />
                <Bar dataKey="rerankedUsd" name="Chunk + Reranked ($/mo)" fill={chart.saving} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </article>
  );
}

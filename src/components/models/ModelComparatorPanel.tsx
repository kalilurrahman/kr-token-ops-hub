import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ArrowRight, Briefcase, Check, Link2, Plus, RotateCcw, Scale, Trash2 } from "lucide-react";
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
import {
  DEFAULT_HEAD_TO_HEAD_WORKLOAD,
  compareModelsHeadToHead,
  type HeadToHeadWorkloadInput,
} from "@/lib/model-comparator";
import { saveDeployConfigHandoff } from "@/lib/tool-handoff";
import { buildShareableToolUrl, readScenarioFromWindow } from "@/lib/url-scenario-state";
import { modelCatalogue } from "@/tokenops/data";

function pickDefaultModelIds(): string[] {
  const hosted = modelCatalogue.filter((m) => m.inputPrice !== null && m.outputPrice !== null);
  const picks: string[] = [];
  const providersSeen = new Set<string>();
  for (const m of hosted) {
    if (!providersSeen.has(m.provider) && picks.length < 3) {
      picks.push(m.id);
      providersSeen.add(m.provider);
    }
  }
  for (const m of hosted) {
    if (!picks.includes(m.id) && picks.length < 3) picks.push(m.id);
  }
  return picks.length >= 2 ? picks : modelCatalogue.slice(0, 2).map((m) => m.id);
}

export function ModelComparatorPanel() {
  const navigate = useNavigate();
  const { profile, formatMoney, formatRate, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();

  const [selectedIds, setSelectedIds] = useState<string[]>(() => pickDefaultModelIds());
  const [workload, setWorkload] = useState<HeadToHeadWorkloadInput>(() => ({
    ...DEFAULT_HEAD_TO_HEAD_WORKLOAD,
    cacheHitPct: profile.cacheHitRatePct,
    enterpriseDiscountPct: profile.enterpriseDiscountPct,
  }));
  const [added, setAdded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    setWorkload((prev) => ({
      ...prev,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    }));
  }, [profile.enterpriseDiscountPct]);

  useEffect(() => {
    const shared = readScenarioFromWindow("cmp", (raw) => {
      const ids = Array.isArray(raw.ids)
        ? raw.ids
            .filter((id): id is string => typeof id === "string")
            .filter((id) => modelCatalogue.some((m) => m.id === id))
            .slice(0, 4)
        : [];
      const patch: Partial<HeadToHeadWorkloadInput> = {};
      if (typeof raw.req === "number" && Number.isFinite(raw.req))
        patch.requestsPerMonth = Math.max(100, Math.round(raw.req));
      if (typeof raw.in === "number" && Number.isFinite(raw.in))
        patch.inputTokens = Math.max(50, Math.round(raw.in));
      if (typeof raw.out === "number" && Number.isFinite(raw.out))
        patch.outputTokens = Math.max(0, Math.round(raw.out));
      if (typeof raw.rsn === "number" && Number.isFinite(raw.rsn))
        patch.reasoningTokens = Math.max(0, Math.round(raw.rsn));
      if (typeof raw.ch === "number" && Number.isFinite(raw.ch))
        patch.cacheHitPct = Math.min(95, Math.max(0, Math.round(raw.ch)));
      if (typeof raw.bs === "number" && Number.isFinite(raw.bs))
        patch.batchSharePct = Math.min(100, Math.max(0, Math.round(raw.bs)));
      return { ids, patch };
    });
    if (!shared) return;
    if (shared.ids.length >= 2) setSelectedIds(shared.ids);
    if (Object.keys(shared.patch).length > 0) {
      setWorkload((prev) => ({ ...prev, ...shared.patch }));
    }
  }, []);

  const selectedModels = useMemo(
    () =>
      selectedIds
        .map((id) => modelCatalogue.find((m) => m.id === id))
        .filter((m): m is (typeof modelCatalogue)[number] => Boolean(m)),
    [selectedIds],
  );

  const comparison = useMemo(
    () => compareModelsHeadToHead(selectedModels, workload),
    [selectedModels, workload],
  );

  const cheapestRow = useMemo(
    () => comparison.rows.find((r) => r.model.id === comparison.cheapestHostedId) ?? null,
    [comparison],
  );
  const priciestRow = useMemo(
    () => comparison.rows.find((r) => r.model.id === comparison.mostExpensiveHostedId) ?? null,
    [comparison],
  );

  const chartData = useMemo(
    () =>
      comparison.rows
        .filter((r) => !r.isSelfHosted && r.monthlyCostUsd !== null)
        .map((r) => ({
          name: r.model.name.length > 16 ? `${r.model.name.slice(0, 15)}…` : r.model.name,
          UncachedIn: Math.round(r.inputCostUsd ?? 0),
          CachedIn: Math.round(r.cachedCostUsd ?? 0),
          OutputReason: Math.round(r.outputCostUsd ?? 0),
        })),
    [comparison.rows],
  );

  const updateSlot = (slotIdx: number, nextId: string) => {
    setSelectedIds((prev) => prev.map((id, idx) => (idx === slotIdx ? nextId : id)));
  };

  const addSlot = () => {
    if (selectedIds.length >= 4) return;
    const candidate =
      modelCatalogue.find((m) => m.inputPrice !== null && !selectedIds.includes(m.id)) ??
      modelCatalogue[0];
    if (candidate) setSelectedIds((prev) => [...prev, candidate.id]);
  };

  const removeSlot = (slotIdx: number) => {
    if (selectedIds.length <= 2) return;
    setSelectedIds((prev) => prev.filter((_, idx) => idx !== slotIdx));
  };

  const handleCopyShareLink = async () => {
    const url = buildShareableToolUrl({
      origin: window.location.origin,
      pathname: "/models",
      query: { tab: "compare" },
      hash: "model-head-to-head",
      paramKey: "cmp",
      payload: {
        ids: selectedIds,
        req: workload.requestsPerMonth,
        in: workload.inputTokens,
        out: workload.outputTokens,
        rsn: workload.reasoningTokens,
        ch: workload.cacheHitPct,
        bs: workload.batchSharePct,
      },
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const handleAddToTray = () => {
    if (!cheapestRow || !priciestRow || comparison.maxMonthlySpreadUsd <= 0) return;
    addBusinessCaseItem({
      id: `model-compare-${priciestRow.model.id}-to-${cheapestRow.model.id}`,
      title: `Route Workload: ${priciestRow.model.name} → ${cheapestRow.model.name}`,
      sourceTool: "Head-to-Head Model Comparator",
      sourcePath: "/models?tab=compare",
      monthlyImpactUsd: Math.round(comparison.maxMonthlySpreadUsd),
      implementationCostUsd: 2_500,
      category: "savings",
      notes: `${workload.requestsPerMonth.toLocaleString()} req/mo (${workload.inputTokens.toLocaleString()} in / ${workload.outputTokens.toLocaleString()} out, ${workload.cacheHitPct}% cache hit).`,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  const handleExportGatewayYaml = () => {
    saveDeployConfigHandoff({
      subTab: "gateway",
      sourceLabel: `Model Comparator (${cheapestRow?.model.name ?? "Cheapest Route"})`,
      primaryModelId: priciestRow?.model.id,
      fallbackModelId: cheapestRow?.model.id,
      targetCacheHitPct: workload.cacheHitPct,
      autoFallbackOnTrip: true,
    });
    void navigate({ to: "/governance", search: { tab: "deploy" } });
  };

  return (
    <section
      id="model-head-to-head"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="model-comparator-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-saving uppercase">
            <Scale size={13} aria-hidden="true" />
            <span>Head-to-Head Workload Comparator</span>
          </div>
          <h2 id="model-comparator-heading" className="mt-1 text-xl font-semibold text-foreground">
            Side-by-Side 2-to-4 Model Cost, Cache &amp; Cliff Comparison
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Compare up to four catalog models against your exact request volume, prefix cache hit
            rate, reasoning tokens, and batch share — including automatic long-context cliff
            repricing and self-hosted null-price guardrails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {copiedLink ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Link2 size={14} aria-hidden="true" />
            )}
            <span>{copiedLink ? "Link Copied" : "Share Link"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedIds(pickDefaultModelIds());
              setWorkload({
                ...DEFAULT_HEAD_TO_HEAD_WORKLOAD,
                cacheHitPct: profile.cacheHitRatePct,
                enterpriseDiscountPct: profile.enterpriseDiscountPct,
              });
            }}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={comparison.maxMonthlySpreadUsd <= 0}
            onClick={handleAddToTray}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Spread to Tray"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportGatewayYaml}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Export Route YAML</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Model slot pickers */}
      <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-foreground">
            Models Compared ({selectedIds.length} / 4)
          </span>
          {selectedIds.length < 4 && (
            <button
              type="button"
              onClick={addSlot}
              className="secondary-action min-h-10 whitespace-nowrap text-xs"
            >
              <Plus size={13} aria-hidden="true" />
              <span>Add Model Slot</span>
            </button>
          )}
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {selectedIds.map((modelId, idx) => (
            <div key={`${idx}-${modelId}`} className="flex items-center gap-1.5">
              <select
                aria-label={`Model slot ${idx + 1}`}
                value={modelId}
                onChange={(e) => updateSlot(idx, e.target.value)}
                className="min-h-11 w-full rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground"
              >
                {modelCatalogue.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.provider}
                    {m.inputPrice === null
                      ? " · Self-Hosted"
                      : ` · $${m.inputPrice}/$${m.outputPrice}`}
                    )
                  </option>
                ))}
              </select>
              {selectedIds.length > 2 && (
                <button
                  type="button"
                  onClick={() => removeSlot(idx)}
                  aria-label={`Remove model slot ${idx + 1}`}
                  className="inline-flex min-h-11 min-w-10 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:border-risk/50 hover:text-risk"
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop KPIs */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-3">
          <div className="text-[11px] font-medium text-saving">Lowest Monthly Cost</div>
          <div className="mt-1 font-mono text-lg font-semibold text-saving sm:text-xl">
            {cheapestRow?.monthlyCostUsd != null ? formatMoney(cheapestRow.monthlyCostUsd) : "—"}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-saving">
            {cheapestRow?.model.name ?? "Select hosted model"}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Max Monthly Spread</div>
          <div className="mt-1 font-mono text-lg font-semibold text-money-text sm:text-xl">
            {formatMoney(comparison.maxMonthlySpreadUsd)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">highest vs. lowest route</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Annualized Spread</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
            {formatMoney(comparison.maxMonthlySpreadUsd * 12)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">12-month delta</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">
            EDP &amp; Cache Profile
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
            {workload.cacheHitPct}% hit
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {workload.batchSharePct}% batch · -{workload.enterpriseDiscountPct}% EDP
          </div>
        </div>
      </div>

      {/* Workload inputs + chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid content-start gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-2 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Requests / Month
            <input
              type="number"
              min={100}
              step={10000}
              value={workload.requestsPerMonth}
              onChange={(e) =>
                setWorkload((prev) => ({
                  ...prev,
                  requestsPerMonth: Math.max(100, Number(e.target.value) || 100),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Input Tokens / Req
            <input
              type="number"
              min={50}
              step={500}
              value={workload.inputTokens}
              onChange={(e) =>
                setWorkload((prev) => ({
                  ...prev,
                  inputTokens: Math.max(50, Number(e.target.value) || 50),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Output Tokens / Req
            <input
              type="number"
              min={0}
              step={100}
              value={workload.outputTokens}
              onChange={(e) =>
                setWorkload((prev) => ({
                  ...prev,
                  outputTokens: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Reasoning Tokens / Req
            <input
              type="number"
              min={0}
              step={200}
              value={workload.reasoningTokens}
              onChange={(e) =>
                setWorkload((prev) => ({
                  ...prev,
                  reasoningTokens: Math.max(0, Number(e.target.value) || 0),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Prompt Cache Hit (%)
            <input
              type="number"
              min={0}
              max={95}
              value={workload.cacheHitPct}
              onChange={(e) =>
                setWorkload((prev) => ({
                  ...prev,
                  cacheHitPct: Math.min(95, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            24h Batch Share (%)
            <input
              type="number"
              min={0}
              max={100}
              value={workload.batchSharePct}
              onChange={(e) =>
                setWorkload((prev) => ({
                  ...prev,
                  batchSharePct: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                }))
              }
              className="min-h-11 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
        </div>

        <div className="h-[260px] rounded-lg border border-border bg-surface-1 p-3 lg:col-span-7">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Monthly Cost Breakdown by Token Class (USD)
          </p>
          <ResponsiveContainer width="100%" height="88%">
            <BarChart data={chartData}>
              <CartesianGrid stroke={t.grid} vertical={false} />
              <XAxis dataKey="name" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
              <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
              <Tooltip contentStyle={t.tooltip} />
              <Legend />
              <Bar dataKey="UncachedIn" stackId="a" name="Uncached Input" fill={t.baseline} />
              <Bar dataKey="CachedIn" stackId="a" name="Cached Read" fill={t.saving} />
              <Bar dataKey="OutputReason" stackId="a" name="Output + Reasoning" fill={t.money} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Side-by-side matrix */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs tabular-nums">
          <thead className="border-b border-border bg-surface-1 text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-semibold text-foreground">Model</th>
              <th className="px-3 py-2.5 text-right font-semibold text-foreground">
                Effective In / Out
              </th>
              <th className="px-3 py-2.5 text-right font-semibold text-foreground">Per 1k Reqs</th>
              <th className="px-3 py-2.5 text-right font-semibold text-foreground">Monthly Cost</th>
              <th className="px-3 py-2.5 text-right font-semibold text-foreground">vs. Cheapest</th>
              <th className="px-3 py-2.5 font-semibold text-foreground">
                Context, Cliff &amp; ZDR
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {comparison.rows.map((row) => {
              const isCheapest = row.model.id === comparison.cheapestHostedId;
              return (
                <tr key={row.model.id} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-foreground">{row.model.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      {row.model.provider} · {row.model.accessModel}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {row.isSelfHosted ? (
                      <span className="text-muted-foreground">Self-hosted (GPU)</span>
                    ) : (
                      <>
                        {formatRate(row.effectiveInputRate!)} /{" "}
                        {formatRate(row.effectiveOutputRate!)}
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {row.costPer1kReqUsd !== null
                      ? formatMoney(row.costPer1kReqUsd, { maximumFractionDigits: 2 })
                      : "—"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                    {row.monthlyCostUsd !== null ? formatMoney(row.monthlyCostUsd) : "Infra TCO"}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">
                    {row.isSelfHosted ? (
                      <span className="text-muted-foreground">Use GPU TCO</span>
                    ) : isCheapest ? (
                      <span className="font-semibold text-saving">Lowest Cost</span>
                    ) : (
                      <span className="text-risk">
                        +{formatMoney(row.deltaVsCheapestUsd ?? 0)} (+
                        {(row.deltaVsCheapestPct ?? 0).toFixed(0)}%)
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="text-foreground">
                      {row.model.contextTokens >= 1_000_000
                        ? `${(row.model.contextTokens / 1_000_000).toFixed(1)}M`
                        : `${Math.round(row.model.contextTokens / 1000)}K`}{" "}
                      ctx ·{" "}
                      <span className={row.model.zdrEligible ? "text-saving" : "text-risk"}>
                        {row.model.zdrEligible ? "ZDR" : "30d ret."}
                      </span>
                    </div>
                    {row.cliffTriggered && (
                      <div className="font-semibold text-risk">Long-context cliff active</div>
                    )}
                    {row.exceedsContextWindow && (
                      <div className="font-semibold text-risk">Exceeds context window</div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  Copy,
  Download,
  Layers,
  Scissors,
  Sparkles,
  Wrench,
} from "lucide-react";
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
  MCP_SERVER_PRESETS,
  auditMcpToolSchemas,
  parseMcpToolJson,
  type McpToolSchema,
} from "@/lib/mcp-tool-auditor";
import { createPromptHandoffSearch } from "@/lib/prompt-handoff";

type SortField = "rawTokens" | "savedTokens" | "descriptionChars" | "toolName";

export function McpToolBloatAuditor() {
  const { profile, allPricedModels, formatMoney, formatRate } = useWorkspace();
  const chart = useChartTheme();
  const navigate = useNavigate();

  const pricedModels = useMemo(
    () => allPricedModels.filter((m) => m.inputPrice > 0),
    [allPricedModels],
  );
  const [modelId, setModelId] = useState(
    () =>
      pricedModels.find((m) => m.name.toLowerCase().includes("sonnet"))?.id ??
      pricedModels[0]?.id ??
      "",
  );
  const [inputMode, setInputMode] = useState<"presets" | "custom">("presets");
  const [selectedPresetIds, setSelectedPresetIds] = useState<string[]>([
    "github-mcp",
    "slack-mcp",
    "postgres-mcp",
    "playwright-mcp",
  ]);
  const [customJson, setCustomJson] = useState(() =>
    JSON.stringify(
      MCP_SERVER_PRESETS.slice(0, 2).flatMap((p) => p.tools),
      null,
      2,
    ),
  );
  const [turnsPerSession, setTurnsPerSession] = useState(14);
  const [monthlySessions, setMonthlySessions] = useState(40_000);
  const [deferredActiveTools, setDeferredActiveTools] = useState(3);
  const [sortBy, setSortBy] = useState<SortField>("rawTokens");
  const [sortDesc, setSortDesc] = useState(true);
  const [copiedCompact, setCopiedCompact] = useState(false);

  const selectedModel = useMemo(
    () => pricedModels.find((m) => m.id === modelId) ?? pricedModels[0],
    [pricedModels, modelId],
  );

  const parsedSource = useMemo<{ tools: McpToolSchema[]; error: string | null }>(() => {
    if (inputMode === "presets") {
      const tools = MCP_SERVER_PRESETS.filter((p) => selectedPresetIds.includes(p.id)).flatMap(
        (p) => p.tools,
      );
      return {
        tools,
        error: tools.length === 0 ? "Select at least one MCP server preset to audit." : null,
      };
    }
    return parseMcpToolJson(customJson);
  }, [inputMode, selectedPresetIds, customJson]);

  const audit = useMemo(() => {
    if (!selectedModel || parsedSource.tools.length === 0) return null;
    const cachedRate = selectedModel.cachedInputPrice ?? selectedModel.inputPrice * 0.15;
    const writeRate = selectedModel.cacheWriteShortPrice ?? selectedModel.inputPrice * 1.25;
    return auditMcpToolSchemas({
      tools: parsedSource.tools,
      turnsPerSession,
      monthlySessions,
      inputPricePerMtok: selectedModel.inputPrice,
      cachedInputPricePerMtok: cachedRate,
      cacheWritePricePerMtok: writeRate,
      cacheHitRatePct: Math.max(20, profile.cacheHitRatePct),
      deferredActiveTools,
      toolSearchIndexTokens: 165,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    });
  }, [
    selectedModel,
    parsedSource.tools,
    turnsPerSession,
    monthlySessions,
    deferredActiveTools,
    profile.cacheHitRatePct,
    profile.enterpriseDiscountPct,
  ]);

  const sortedFindings = useMemo(() => {
    if (!audit) return [];
    const list = [...audit.findings];
    list.sort((a, b) => {
      if (sortBy === "toolName") {
        return sortDesc
          ? b.toolName.localeCompare(a.toolName)
          : a.toolName.localeCompare(b.toolName);
      }
      return sortDesc ? b[sortBy] - a[sortBy] : a[sortBy] - b[sortBy];
    });
    return list;
  }, [audit, sortBy, sortDesc]);

  const togglePreset = (id: string) => {
    setSelectedPresetIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSort = (field: SortField) => {
    if (sortBy === field) setSortDesc((prev) => !prev);
    else {
      setSortBy(field);
      setSortDesc(field !== "toolName");
    }
  };

  const copyCompactedManifest = async () => {
    if (!audit) return;
    try {
      await navigator.clipboard.writeText(audit.compactedJson);
      setCopiedCompact(true);
      setTimeout(() => setCopiedCompact(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  const downloadCompactedManifest = () => {
    if (!audit) return;
    const blob = new Blob([audit.compactedJson], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "mcp-tools-compacted.json";
    link.click();
    URL.revokeObjectURL(url);
  };

  const sendSummaryToCaveman = () => {
    if (!audit) return;
    const sampleProse = audit.findings
      .slice(0, 6)
      .map(
        (f) =>
          `${f.toolName}: ${parsedSource.tools.find((t) => t.name === f.toolName)?.description ?? ""}`,
      )
      .join("\n\n");
    void navigate({
      to: "/caveman",
      search: createPromptHandoffSearch(sampleProse),
    });
  };

  const chartData = useMemo(() => {
    if (!audit) return [];
    return [
      {
        mode: "Naive Always-Loaded",
        monthlyUsd: Number(audit.naiveMonthlyUsd.toFixed(2)),
        tokensPerTurn: audit.totalRawTokens,
      },
      {
        mode: "Frozen Prefix Cache",
        monthlyUsd: Number(audit.cachedPrefixMonthlyUsd.toFixed(2)),
        tokensPerTurn: audit.totalRawTokens,
      },
      {
        mode: "Deferred + Pruned",
        monthlyUsd: Number(audit.deferredPrunedMonthlyUsd.toFixed(2)),
        tokensPerTurn: audit.deferredTokensPerTurn,
      },
    ];
  }, [audit]);

  return (
    <section
      id="mcp-auditor"
      aria-labelledby="mcp-auditor-heading"
      className="mt-10 rounded-xl border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5" aria-hidden="true" />
            MCP &amp; Tool-Schema Token Bloat Auditor
          </p>
          <h2
            id="mcp-auditor-heading"
            className="text-2xl font-bold tracking-tight text-foreground"
          >
            Measure &amp; prune MCP tool-definition tax per agent turn
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Connected MCP servers inject thousands of JSON schema tokens on every turn before your
            agent even reads the user request. Toggle common MCP stacks or paste your live OpenAI /
            Anthropic / MCP tool JSON to quantify bloat and export a compacted manifest.
          </p>
        </div>
        {audit && (
          <div className="rounded-lg border border-saving/40 bg-saving/10 px-3.5 py-2 text-right tabular-nums">
            <p className="text-xs font-medium text-muted-foreground">
              Deferred + Pruned Monthly Savings
            </p>
            <p className="text-lg font-bold text-saving">
              {formatMoney(audit.savingsVsNaiveUsd, { applyDiscount: false })}{" "}
              <span className="text-xs font-semibold">
                (-{audit.savingsVsNaivePct.toFixed(0)}%)
              </span>
            </p>
          </div>
        )}
      </div>

      {/* Mode Switch & Preset Selector */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="filter-tabs" role="tablist" aria-label="MCP schema input source">
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "presets"}
            className={`filter-tab ${inputMode === "presets" ? "active" : ""}`}
            onClick={() => setInputMode("presets")}
          >
            Preset MCP Server Stack ({selectedPresetIds.length}/{MCP_SERVER_PRESETS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={inputMode === "custom"}
            className={`filter-tab ${inputMode === "custom" ? "active" : ""}`}
            onClick={() => setInputMode("custom")}
          >
            Paste Custom Tool JSON
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label className="flex items-center gap-2 text-muted-foreground">
            <span>Priced model:</span>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 text-xs font-medium text-foreground"
            >
              {pricedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({formatRate(m.inputPrice)}/M in)
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {inputMode === "presets" ? (
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {MCP_SERVER_PRESETS.map((preset) => {
            const active = selectedPresetIds.includes(preset.id);
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => togglePreset(preset.id)}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  active
                    ? "border-saving/60 bg-saving/10 text-foreground"
                    : "border-border bg-surface-1 text-muted-foreground hover:border-foreground/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-foreground">{preset.name}</span>
                  <span className="font-mono text-xs tabular-nums">
                    {preset.tools.length} tools
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{preset.summary}</p>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-4">
          <label className="block text-xs font-medium text-muted-foreground">
            Paste MCP `tools[]`, OpenAI `tools[]`, or `{`{ servers: [...] }`}` JSON
            <textarea
              rows={8}
              value={customJson}
              onChange={(e) => setCustomJson(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground"
              spellCheck={false}
            />
          </label>
        </div>
      )}

      {parsedSource.error && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-risk/50 bg-risk/10 px-3.5 py-2.5 text-xs text-risk">
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{parsedSource.error}</span>
        </div>
      )}

      {/* Workload Multipliers */}
      <div className="mt-5 grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-3">
        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Turns per agent session</span>
          <input
            type="number"
            min={1}
            max={200}
            value={turnsPerSession}
            onChange={(e) => setTurnsPerSession(Math.max(1, Number(e.target.value) || 1))}
            className="mt-1.5 w-full rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">Monthly agent sessions</span>
          <input
            type="number"
            min={100}
            step={1000}
            value={monthlySessions}
            onChange={(e) => setMonthlySessions(Math.max(100, Number(e.target.value) || 100))}
            className="mt-1.5 w-full rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          <span className="block font-medium text-foreground">
            Active tools loaded via deferred search
          </span>
          <input
            type="number"
            min={1}
            max={Math.max(1, parsedSource.tools.length)}
            value={deferredActiveTools}
            onChange={(e) => setDeferredActiveTools(Math.max(1, Number(e.target.value) || 1))}
            className="mt-1.5 w-full rounded-md border border-border bg-card px-2.5 py-1.5 font-mono text-xs text-foreground"
          />
        </label>
      </div>

      {audit && (
        <>
          {/* Summary KPI Strip */}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">Raw Schema Overhead / Turn</p>
              <p className="mt-1 text-xl font-bold text-foreground">
                {audit.totalRawTokens.toLocaleString()} tok
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Across {audit.totalTools} tools ({audit.servers.length} servers)
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">After Description Pruning</p>
              <p className="mt-1 text-xl font-bold text-money-text">
                {audit.totalCompactedTokens.toLocaleString()} tok
              </p>
              <p className="mt-0.5 text-xs text-saving">
                -{audit.pruningSavedTokens.toLocaleString()} tok (-
                {audit.pruningSavingsPct.toFixed(1)}%)
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">Deferred Tool-Search Footprint</p>
              <p className="mt-1 text-xl font-bold text-saving">
                {audit.deferredTokensPerTurn.toLocaleString()} tok / turn
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                -{audit.deferredSavingsPct.toFixed(1)}% vs always-loaded
              </p>
            </div>
            <div className="rounded-lg border border-border bg-surface-1 p-3.5">
              <p className="text-xs text-muted-foreground">Naive Monthly Schema Tax</p>
              <p className="mt-1 text-xl font-bold text-risk">
                {formatMoney(audit.naiveMonthlyUsd, { applyDiscount: false })}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Drops to {formatMoney(audit.deferredPrunedMonthlyUsd, { applyDiscount: false })}{" "}
                deferred
              </p>
            </div>
          </div>

          {/* Chart + Server Share Breakdown */}
          <div className="mt-6 grid gap-5 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface-1 p-4">
              <h3 className="text-sm font-semibold text-foreground">
                Monthly Tool-Schema Spend Comparison ({profile.currency})
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {(turnsPerSession * monthlySessions).toLocaleString()} monthly turns ·{" "}
                {profile.cacheHitRatePct}% workspace cache hit rate
              </p>
              <div className="mt-3 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke={chart.grid} vertical={false} />
                    <XAxis
                      dataKey="mode"
                      stroke={chart.axis}
                      tick={{ fill: chart.axis, fontSize: 11 }}
                    />
                    <YAxis
                      stroke={chart.axis}
                      tick={{ fill: chart.axis, fontSize: 11, fontFamily: chart.mono }}
                    />
                    <Tooltip contentStyle={chart.tooltip} />
                    <Legend />
                    <Bar
                      dataKey="monthlyUsd"
                      name="Monthly USD (net)"
                      fill={chart.saving}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-1 p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <Layers className="h-4 w-4 text-saving" aria-hidden="true" />
                  Token Share by MCP Server
                </h3>
                <span className="font-mono text-xs text-muted-foreground">
                  {audit.servers.length} connected
                </span>
              </div>
              <div className="mt-3 space-y-2.5">
                {audit.servers.map((srv) => (
                  <div
                    key={srv.serverName}
                    className="rounded-md border border-border bg-card p-3 tabular-nums"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-foreground">
                        {srv.serverName}{" "}
                        <span className="font-normal text-muted-foreground">
                          ({srv.toolCount} tools)
                        </span>
                      </span>
                      <span className="font-mono text-foreground">
                        {srv.rawTokens.toLocaleString()} → {srv.compactedTokens.toLocaleString()}{" "}
                        tok ({srv.sharePct.toFixed(0)}%)
                      </span>
                    </div>
                    <svg
                      viewBox="0 0 100 4"
                      preserveAspectRatio="none"
                      className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-1"
                      aria-hidden="true"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={Math.min(100, Math.max(2, srv.sharePct))}
                        height={4}
                        className="fill-primary"
                      />
                    </svg>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Sortable Per-Tool Findings Table */}
          <div className="mt-6 overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-border bg-surface-1 text-muted-foreground">
                  <th className="px-3 py-2.5 font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("toolName")}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      Tool / Server <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("rawTokens")}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      Raw Tok <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">Pruned Tok</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    <button
                      type="button"
                      onClick={() => handleSort("savedTokens")}
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      Saved <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </th>
                  <th className="px-3 py-2.5 font-medium">Bloat Flags</th>
                </tr>
              </thead>
              <tbody>
                {sortedFindings.map((row) => (
                  <tr
                    key={`${row.serverName}-${row.toolName}`}
                    className="border-b border-border/60"
                  >
                    <td className="px-3 py-2.5">
                      <span className="font-mono font-medium text-foreground">{row.toolName}</span>
                      <span className="block text-muted-foreground">{row.serverName}</span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                      {row.rawTokens}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                      {row.compactedTokens}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-saving">
                      -{row.savedTokens}
                    </td>
                    <td className="px-3 py-2.5">
                      {row.issues.length > 0 ? (
                        <span
                          className={
                            row.severity === "high" ? "font-medium text-risk" : "text-money-text"
                          }
                        >
                          {row.issues.join(" · ")}
                        </span>
                      ) : (
                        <span className="text-saving">Lean schema</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Export & Handoff Actions */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void copyCompactedManifest()}
                className="secondary-action !py-1.5 !px-3 text-xs"
              >
                {copiedCompact ? (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{copiedCompact ? "Copied Compacted JSON" : "Copy Compacted JSON"}</span>
              </button>
              <button
                type="button"
                onClick={downloadCompactedManifest}
                className="secondary-action !py-1.5 !px-3 text-xs"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Pruned Manifest (.json)</span>
              </button>
              <button
                type="button"
                onClick={sendSummaryToCaveman}
                className="secondary-action !py-1.5 !px-3 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Compress Tool Docs in Caveman</span>
              </button>
            </div>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
              100% browser-local schema compaction — zero payloads leave this device.
            </span>
          </div>
        </>
      )}
    </section>
  );
}

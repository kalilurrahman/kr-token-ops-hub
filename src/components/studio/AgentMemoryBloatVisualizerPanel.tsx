import { useMemo, useState } from "react";
import { AlertTriangle, Briefcase, Check, Copy, FileText } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  PRICING_REVIEWED_DATE,
  buildCompactionPolicyMarkdown,
  calculateAgentMemoryCompaction,
  getHostedStudioModels,
} from "@/lib/studio-labs-economics";

export function AgentMemoryBloatVisualizerPanel() {
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const hostedModels = useMemo(() => getHostedStudioModels(), []);

  const [modelId, setModelId] = useState("anthropic/claude-haiku-5-5");
  const [dailySessions, setDailySessions] = useState(2_500);
  const [turnsPerSession, setTurnsPerSession] = useState(20);
  const [systemPromptTokens, setSystemPromptTokens] = useState(2_500);
  const [avgTokensPerTurn, setAvgTokensPerTurn] = useState(4_500);
  const [windowTurnsKept, setWindowTurnsKept] = useState(4);
  const [compactionRatioPct, setCompactionRatioPct] = useState(70);
  const [showPolicy, setShowPolicy] = useState(false);
  const [copiedPolicy, setCopiedPolicy] = useState(false);
  const [addedTray, setAddedTray] = useState(false);

  const input = useMemo(
    () => ({
      modelId,
      dailySessions,
      turnsPerSession,
      systemPromptTokens,
      avgTokensPerTurn,
      avgOutputTokensPerTurn: 450,
      windowTurnsKept,
      compactionRatioPct,
      cacheHitRatePct: profile.cacheHitRatePct,
      enterpriseDiscountPct: profile.enterpriseDiscountPct,
    }),
    [
      modelId,
      dailySessions,
      turnsPerSession,
      systemPromptTokens,
      avgTokensPerTurn,
      windowTurnsKept,
      compactionRatioPct,
      profile.cacheHitRatePct,
      profile.enterpriseDiscountPct,
    ],
  );

  const result = useMemo(() => calculateAgentMemoryCompaction(input), [input]);
  const policyMarkdown = useMemo(
    () => buildCompactionPolicyMarkdown(input, result),
    [input, result],
  );

  const handleCopyPolicy = async () => {
    try {
      await navigator.clipboard.writeText(policyMarkdown);
      setCopiedPolicy(true);
      window.setTimeout(() => setCopiedPolicy(false), 1800);
    } catch {
      setShowPolicy(true);
    }
  };

  const handlePushToTray = () => {
    const impact = Math.max(0, Math.round(result.monthlySavingsUsd));
    addBusinessCaseItem({
      id: `agent-memory-compaction-${result.model.id}-${compactionRatioPct}pct`,
      title: `Agent Memory Compaction (${result.model.displayName} · -${result.tokenReductionPct}% tokens)`,
      sourceTool: "Ops Studio Agent Memory Bloat",
      sourcePath: "/studio?view=agents",
      monthlyImpactUsd: impact,
      implementationCostUsd: 3_200,
      category: "savings",
      notes: `${dailySessions.toLocaleString()} sessions/day × ${turnsPerSession} turns · saves ${result.dailySavedTokensM}M tokens/day${result.rawLongContextCliffTurns > 0 ? ` and avoids ${result.rawLongContextCliffTurns} long-context cliff turns/session` : ""}.`,
    });
    setAddedTray(true);
    window.setTimeout(() => setAddedTray(false), 1800);
  };

  return (
    <section className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div className="min-w-0">
            <p className="m-0 text-xs text-muted-foreground">
              <span>Ops Studio</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>Agent Memory Compaction &amp; Long-Context Cliffs</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="font-mono">Pricing verified {PRICING_REVIEWED_DATE}</span>
            </p>
            <h2 className="mt-1 m-0 text-xl font-bold tracking-tight text-foreground">
              Agentic Multi-Turn Memory Compaction &amp; Token Bloat Visualizer
            </h2>
            <p className="mt-1 m-0 max-w-2xl text-sm text-muted-foreground">
              Model quadratic O(N²) context replay in multi-turn agent loops, detect exact December
              2026 long-context pricing cliffs, and quantify sliding-window summarization savings.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPolicy((v) => !v)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{showPolicy ? "Hide Policy" : "Preview Policy"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyPolicy()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3.5 text-xs font-semibold text-foreground whitespace-nowrap transition-colors hover:border-primary/50"
            >
              {copiedPolicy ? (
                <Check className="h-3.5 w-3.5 text-saving" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedPolicy ? "Copied Policy" : "Copy Policy (.md)"}</span>
            </button>
            <button
              type="button"
              onClick={handlePushToTray}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground whitespace-nowrap transition-colors hover:bg-primary/90"
            >
              {addedTray ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{addedTray ? "Pushed to Tray" : "Push to Case Tray"}</span>
            </button>
          </div>
        </div>

        {/* 2x2 Mobile / 4-col Desktop KPI Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Monthly Savings</div>
            <div className="mt-1 font-mono text-xl font-bold text-saving">
              {formatMoney(result.monthlySavingsUsd, { maximumFractionDigits: 0 })}
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              {formatMoney(result.monthlyCompactedCostUsd, { maximumFractionDigits: 0 })} vs{" "}
              {formatMoney(result.monthlyRawCostUsd, { maximumFractionDigits: 0 })} raw
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Daily Token Volume</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {result.dailyCompactedTokensM}M
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-saving">
              -{result.tokenReductionPct}% vs {result.dailyRawTokensM}M raw/day
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Per-Session Replay</div>
            <div className="mt-1 font-mono text-xl font-bold text-foreground">
              {(result.compactedTokensPerSession / 1_000).toFixed(0)}k
            </div>
            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
              vs {(result.rawTokensPerSession / 1_000).toFixed(0)}k raw tokens
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface-1 p-3.5">
            <div className="text-xs text-muted-foreground">Long-Context Cliff Turns</div>
            <div
              className={`mt-1 font-mono text-xl font-bold ${
                result.compactedLongContextCliffTurns > 0
                  ? "text-risk"
                  : result.rawLongContextCliffTurns > 0
                    ? "text-saving"
                    : "text-foreground"
              }`}
            >
              {result.compactedLongContextCliffTurns} / {result.rawLongContextCliffTurns}
            </div>
            <div className="mt-0.5 text-[11px] text-muted-foreground">
              {result.model.longContextThresholdTokens
                ? `Cliff at ${(result.model.longContextThresholdTokens / 1_000).toFixed(0)}k tokens`
                : "Flat pricing across context"}
            </div>
          </div>
        </div>
      </div>

      {/* Controls + Turn-by-Turn Growth Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-border bg-card p-5 space-y-4 lg:col-span-5">
          <h3 className="m-0 text-sm font-semibold text-foreground">
            Session &amp; Compaction Parameters
          </h3>

          <div>
            <label className="mb-1.5 block text-xs text-muted-foreground">
              Agent Model (Dec 2026)
            </label>
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="min-h-10 w-full rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground"
            >
              {hostedModels.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.providerLabel} · {m.displayName} (${m.inputPerMtok}/${m.outputPerMtok}
                  {m.longContextThresholdTokens
                    ? `, >${Math.round(m.longContextThresholdTokens / 1000)}k cliff`
                    : ""}
                  )
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted-foreground">Daily Agent Sessions</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {dailySessions.toLocaleString()}
              </span>
            </div>
            <input
              type="range"
              min={250}
              max={20_000}
              step={250}
              value={dailySessions}
              onChange={(e) => setDailySessions(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">Turns / Session</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {turnsPerSession}
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={40}
                step={2}
                value={turnsPerSession}
                onChange={(e) => setTurnsPerSession(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">Tokens / Turn</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {(avgTokensPerTurn / 1000).toFixed(1)}k
                </span>
              </div>
              <input
                type="range"
                min={1_000}
                max={12_000}
                step={500}
                value={avgTokensPerTurn}
                onChange={(e) => setAvgTokensPerTurn(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">Verbatim Window</span>
                <span className="font-mono font-semibold text-foreground tabular-nums">
                  {windowTurnsKept} turns
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={windowTurnsKept}
                onChange={(e) => setWindowTurnsKept(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted-foreground">Compaction Ratio</span>
                <span className="font-mono font-semibold text-saving tabular-nums">
                  {compactionRatioPct}%
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={90}
                step={5}
                value={compactionRatioPct}
                onChange={(e) => setCompactionRatioPct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted-foreground">Pinned System + Tool Schema Prompt</span>
              <span className="font-mono font-semibold text-foreground tabular-nums">
                {systemPromptTokens.toLocaleString()} tok
              </span>
            </div>
            <input
              type="range"
              min={500}
              max={15_000}
              step={500}
              value={systemPromptTokens}
              onChange={(e) => setSystemPromptTokens(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          {result.rawLongContextCliffTurns > 0 && (
            <p className="m-0 flex items-start gap-2 rounded-lg border border-money/40 bg-surface-1 p-3 text-xs text-money-text">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Raw uncompacted history triggers {result.model.displayName}&apos;s{" "}
                {result.model.longContextThresholdTokens?.toLocaleString()}-token pricing cliff on{" "}
                {result.rawLongContextCliffTurns} turn
                {result.rawLongContextCliffTurns === 1 ? "" : "s"} per session.
              </span>
            </p>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-5 lg:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-sm font-semibold text-foreground">
                Turn-by-Turn Input Context Growth (Tokens)
              </h3>
              <p className="mt-0.5 m-0 text-xs text-muted-foreground">
                Raw quadratic replay vs. sliding-window + summarized state
              </p>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              Cache hit {profile.cacheHitRatePct}% · EDP -{profile.enterpriseDiscountPct}%
            </span>
          </div>

          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={result.turnCurve} margin={{ left: 8, right: 14, top: 10 }}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis
                  dataKey="turn"
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                  tickFormatter={(v) => `T${v}`}
                />
                <YAxis
                  stroke={t.axis}
                  tick={{ fontFamily: t.mono, fontSize: 11 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  contentStyle={t.tooltip}
                  labelFormatter={(l) => `Turn ${l}`}
                  formatter={(value: number, name: string) => [
                    `${value.toLocaleString()} tokens`,
                    name === "rawInputTokens" ? "Raw Replay Context" : "Compacted Context",
                  ]}
                />
                {result.model.longContextThresholdTokens !== null && (
                  <ReferenceLine
                    y={result.model.longContextThresholdTokens}
                    stroke={t.risk}
                    strokeDasharray="4 4"
                    label={{
                      value: `Cliff ${(result.model.longContextThresholdTokens / 1000).toFixed(0)}k`,
                      fill: t.risk,
                      fontSize: 11,
                      fontFamily: t.mono,
                      position: "insideTopRight",
                    }}
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="rawInputTokens"
                  stroke={t.risk}
                  fill={t.baselineFill}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="compactedInputTokens"
                  stroke={t.saving}
                  fill={t.savingFill}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {showPolicy && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-foreground">
              Agent Compaction Guardrail Specification (Markdown)
            </span>
            <button
              type="button"
              onClick={() => void handleCopyPolicy()}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-foreground hover:border-primary/50"
            >
              {copiedPolicy ? (
                <Check className="h-3.5 w-3.5 text-saving" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copiedPolicy ? "Copied" : "Copy"}</span>
            </button>
          </div>
          <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-surface-1 p-3.5 font-mono text-xs text-foreground">
            {policyMarkdown}
          </pre>
        </div>
      )}
    </section>
  );
}

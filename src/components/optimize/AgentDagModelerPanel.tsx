import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  Briefcase,
  Check,
  GitBranch,
  Link2,
  Plus,
  RotateCcw,
  Trash2,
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
import { AGENT_DAG_PRESETS, evaluateAgentDag, type AgentDagNode } from "@/lib/agent-dag-modeler";
import { saveDeployConfigHandoff, saveGatewaySimHandoff } from "@/lib/tool-handoff";
import { buildShareableToolUrl, readScenarioFromWindow } from "@/lib/url-scenario-state";
import { hostedModelOptions } from "@/tokenops/data";

export function AgentDagModelerPanel() {
  const navigate = useNavigate();
  const { profile, formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const modelChoices = useMemo(() => hostedModelOptions.filter((m) => m.outputPrice > 0), []);

  const [presetId, setPresetId] = useState(AGENT_DAG_PRESETS[0].id);
  const [monthlyRuns, setMonthlyRuns] = useState<number>(AGENT_DAG_PRESETS[0].monthlyRuns);
  const [nodes, setNodes] = useState<AgentDagNode[]>(() =>
    AGENT_DAG_PRESETS[0].nodes.map((n) => ({ ...n })),
  );
  const [added, setAdded] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    const shared = readScenarioFromWindow("dag", (raw) => {
      const pId = typeof raw.presetId === "string" ? raw.presetId : AGENT_DAG_PRESETS[0].id;
      const runs =
        typeof raw.monthlyRuns === "number" && Number.isFinite(raw.monthlyRuns)
          ? Math.max(100, Math.round(raw.monthlyRuns))
          : AGENT_DAG_PRESETS[0].monthlyRuns;
      const overrides = Array.isArray(raw.nodes) ? raw.nodes : [];
      return { presetId: pId, monthlyRuns: runs, overrides };
    });
    if (!shared) return;
    const preset = AGENT_DAG_PRESETS.find((p) => p.id === shared.presetId) ?? AGENT_DAG_PRESETS[0];
    setPresetId(preset.id);
    setMonthlyRuns(shared.monthlyRuns);
    setNodes(
      preset.nodes.map((base, idx) => {
        const patch = shared.overrides[idx] as Record<string, unknown> | undefined;
        if (!patch || typeof patch !== "object") return { ...base };
        const matchedModel =
          typeof patch.m === "string" ? modelChoices.find((mc) => mc.id === patch.m) : undefined;
        return {
          ...base,
          ...(matchedModel
            ? {
                modelName: matchedModel.name,
                inputPricePerMtok: matchedModel.inputPrice,
                outputPricePerMtok: matchedModel.outputPrice,
                cachedInputPricePerMtok:
                  matchedModel.cachedInputPrice ?? matchedModel.inputPrice * 0.1,
              }
            : {}),
          ...(typeof patch.in === "number" && Number.isFinite(patch.in)
            ? { inputTokens: Math.max(200, Math.round(patch.in)) }
            : {}),
          ...(typeof patch.fo === "number" && Number.isFinite(patch.fo)
            ? { fanOut: Math.min(12, Math.max(1, Math.round(patch.fo))) }
            : {}),
          ...(typeof patch.rr === "number" && Number.isFinite(patch.rr)
            ? { retryRatePct: Math.min(70, Math.max(0, Math.round(patch.rr))) }
            : {}),
        };
      }),
    );
  }, [modelChoices]);

  const handleCopyShareLink = async () => {
    const url = buildShareableToolUrl({
      origin: window.location.origin,
      pathname: "/optimize",
      hash: "agent-dag-modeler",
      paramKey: "dag",
      payload: {
        presetId,
        monthlyRuns,
        nodes: nodes.slice(0, 8).map((n) => ({
          m: modelChoices.find((mc) => mc.name === n.modelName)?.id ?? "",
          in: n.inputTokens,
          fo: n.fanOut,
          rr: n.retryRatePct,
        })),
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

  const evaluation = useMemo(
    () => evaluateAgentDag(nodes, monthlyRuns, profile.enterpriseDiscountPct),
    [nodes, monthlyRuns, profile.enterpriseDiscountPct],
  );

  const chartData = useMemo(
    () =>
      evaluation.nodes.map((node) => ({
        stage: node.name.split(" ")[0],
        BaseCost: Number(
          ((node.expectedCostPerRunUsd - node.retryWastePerRunUsd) * 1000).toFixed(2),
        ),
        RetryWaste: Number((node.retryWastePerRunUsd * 1000).toFixed(2)),
      })),
    [evaluation.nodes],
  );

  const selectPreset = (nextId: string) => {
    const found = AGENT_DAG_PRESETS.find((p) => p.id === nextId);
    if (!found) return;
    setPresetId(found.id);
    setMonthlyRuns(found.monthlyRuns);
    setNodes(found.nodes.map((n) => ({ ...n })));
  };

  const updateNode = (id: string, patch: Partial<AgentDagNode>) => {
    setNodes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
  };

  const updateNodeModel = (id: string, modelId: string) => {
    const model = modelChoices.find((m) => m.id === modelId);
    if (!model) return;
    updateNode(id, {
      modelName: model.name,
      inputPricePerMtok: model.inputPrice,
      outputPricePerMtok: model.outputPrice,
      cachedInputPricePerMtok: model.cachedInputPrice ?? model.inputPrice * 0.1,
    });
  };

  const addStageNode = () => {
    const nextOrder = Math.max(1, ...nodes.map((n) => n.stageOrder)) + 1;
    const defaultModel = modelChoices.find((m) => m.id.includes("mini")) ?? modelChoices[0];
    setNodes((prev) => [
      ...prev,
      {
        id: `custom-node-${Date.now().toString(36)}`,
        name: `Stage ${nextOrder} Verifier`,
        stage: "verifier",
        stageOrder: nextOrder,
        modelName: defaultModel?.name ?? "Small Tier",
        inputPricePerMtok: defaultModel?.inputPrice ?? 0.75,
        outputPricePerMtok: defaultModel?.outputPrice ?? 4.5,
        cachedInputPricePerMtok: defaultModel?.cachedInputPrice ?? 0.075,
        inputTokens: 6_000,
        outputTokens: 450,
        cacheHitPct: 50,
        fanOut: 1,
        retryRatePct: 6,
        latencyMs: 650,
      },
    ]);
  };

  const removeNode = (id: string) => {
    if (nodes.length <= 1) return;
    setNodes((prev) => prev.filter((n) => n.id !== id));
  };

  const handleAddToTray = () => {
    if (evaluation.optimizedMonthlySavingsUsd <= 0) return;
    const activePreset = AGENT_DAG_PRESETS.find((p) => p.id === presetId);
    addBusinessCaseItem({
      id: "agent-dag-tiering-optimization",
      title: `Multi-Agent DAG Tiering & Retry Cap (${activePreset?.name ?? "Custom DAG"})`,
      sourceTool: "Multi-Agent DAG Cost Modeler",
      sourcePath: "/optimize#agent-dag-modeler",
      monthlyImpactUsd: Math.round(evaluation.optimizedMonthlySavingsUsd),
      implementationCostUsd: 3_000,
      category: "savings",
      notes: `Cuts ${evaluation.nodes.length}-stage workflow spend by ${evaluation.optimizedSavingsPct.toFixed(1)}% (saves ${formatMoney(evaluation.monthlyRetryWasteUsd)}/mo retry amplification).`,
    });
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1800);
  };

  const handleHandoffToDeployConfig = () => {
    const totalTurns = Math.max(4, Math.ceil(evaluation.totalExpectedLlmCalls * 2));
    saveDeployConfigHandoff({
      subTab: "gateway",
      sourceLabel: `Multi-Agent DAG Modeler (${nodes.length} nodes)`,
      maxAgentTurns: totalTurns,
      monthlyHardCapUsd: Math.max(1_000, Math.round(evaluation.monthlyCostUsd * 1.15)),
      breakerUsdPerMin: Math.max(
        0.2,
        Number((evaluation.monthlyP95ExposureUsd / 43_800).toFixed(2)),
      ),
      targetCacheHitPct: 70,
    });
    void navigate({ to: "/governance", search: { tab: "deploy" } });
  };

  const handleHandoffToGatewaySim = () => {
    const avgIn = Math.round(
      nodes.reduce((sum, n) => sum + n.inputTokens * n.fanOut, 0) / Math.max(1, nodes.length),
    );
    const avgOut = Math.round(
      nodes.reduce((sum, n) => sum + n.outputTokens * n.fanOut, 0) / Math.max(1, nodes.length),
    );
    saveGatewaySimHandoff({
      sourceLabel: `Multi-Agent DAG Modeler (${nodes.length} stages)`,
      avgInputTokensPerReq: avgIn,
      avgOutputTokensPerReq: avgOut,
      circuitBreakerThresholdUsdPerMinute: Math.max(
        0.2,
        Number((evaluation.monthlyP95ExposureUsd / 43_800).toFixed(2)),
      ),
    });
    void navigate({ to: "/governance", search: { tab: "gateway" } });
  };

  return (
    <section
      id="agent-dag-modeler"
      className="mt-10 stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="agent-dag-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-saving">Multi-Agent DAG Modeler</p>
          <h2 id="agent-dag-heading" className="mt-1 text-xl font-semibold text-foreground">
            Interactive Multi-Agent Node Cost, Fan-Out &amp; Retry Modeler
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Model per-stage LLM routing, parallel tool fan-out, and geometric retry loops to measure
            P50 vs. P95 tail cost per run and critical-path latency.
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
            onClick={() => selectPreset(presetId)}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            disabled={evaluation.optimizedMonthlySavingsUsd <= 0}
            onClick={handleAddToTray}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Tiering Savings to Tray"}</span>
          </button>
          <button
            type="button"
            onClick={handleHandoffToDeployConfig}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Export Guardrail YAML</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div
          className="flex flex-wrap gap-1.5"
          role="tablist"
          aria-label="Multi-agent DAG architecture presets"
        >
          {AGENT_DAG_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              role="tab"
              aria-selected={presetId === preset.id}
              onClick={() => selectPreset(preset.id)}
              className={`min-h-11 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                presetId === preset.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Monthly Workflow Runs
            <input
              type="number"
              min={100}
              step={5000}
              value={monthlyRuns}
              onChange={(e) => setMonthlyRuns(Math.max(100, Number(e.target.value) || 100))}
              className="min-h-11 w-36 rounded-md border border-border bg-surface-1 px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <button
            type="button"
            onClick={addStageNode}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add Node</span>
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Expected Cost / Run</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            ${evaluation.expectedCostPerRunUsd.toFixed(4)}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {evaluation.totalExpectedLlmCalls.toFixed(1)} avg LLM calls · P95 $
            {evaluation.p95CostPerRunUsd.toFixed(4)}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Monthly Fleet Cost</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-money-text">
            {formatMoney(evaluation.monthlyCostUsd)}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            P95 tail exposure: {formatMoney(evaluation.monthlyP95ExposureUsd)}/mo
          </div>
        </div>
        <div className="rounded-lg border border-risk/30 bg-risk/10 p-3.5">
          <div className="text-xs text-risk">Retry Amplification Waste</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-risk">
            {formatMoney(evaluation.monthlyRetryWasteUsd)}/mo
          </div>
          <div className="mt-0.5 text-xs text-risk">
            {evaluation.retryWasteSharePct.toFixed(1)}% of total token spend
          </div>
        </div>
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-3.5">
          <div className="text-xs text-saving">Tiered + Cached Potential</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-saving">
            -{formatMoney(evaluation.optimizedMonthlySavingsUsd)}/mo
          </div>
          <div className="mt-0.5 text-xs text-saving">
            -{evaluation.optimizedSavingsPct.toFixed(1)}% · Critical path{" "}
            {(evaluation.criticalPathLatencyMs / 1000).toFixed(2)}s
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 lg:col-span-7">
          {nodes.map((node, index) => {
            const evaluated = evaluation.nodes[index];
            return (
              <div
                key={node.id}
                className="grid gap-3 rounded-lg border border-border bg-surface-1 p-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <GitBranch size={14} className="text-saving" aria-hidden="true" />
                    <span>
                      0{index + 1}. {node.name}
                    </span>
                    <span className="text-xs font-normal text-muted-foreground">
                      · {node.stage} ·{" "}
                      {evaluated ? `${evaluated.costSharePct.toFixed(0)}% share` : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="font-mono text-xs font-semibold text-foreground">
                      ${evaluated ? evaluated.expectedCostPerRunUsd.toFixed(4) : "0.0000"}/run
                    </span>
                    {nodes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeNode(node.id)}
                        aria-label={`Remove ${node.name}`}
                        className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-border text-muted-foreground hover:border-risk/50 hover:text-risk"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                  <label className="grid gap-1 text-xs text-muted-foreground sm:col-span-2">
                    Model Tier
                    <select
                      value={
                        modelChoices.find((m) => m.name === node.modelName)?.id ??
                        modelChoices[0]?.id ??
                        ""
                      }
                      onChange={(e) => updateNodeModel(node.id, e.target.value)}
                      className="min-h-10 rounded-md border border-border bg-card px-2 text-xs text-foreground"
                    >
                      {modelChoices.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} (${m.inputPrice}/${m.outputPrice})
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Input / Output
                    <input
                      type="number"
                      min={200}
                      step={500}
                      aria-label={`${node.name} input tokens`}
                      value={node.inputTokens}
                      onChange={(e) =>
                        updateNode(node.id, {
                          inputTokens: Math.max(200, Number(e.target.value) || 200),
                        })
                      }
                      className="min-h-10 rounded-md border border-border bg-card px-2 font-mono text-xs text-foreground"
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Fan-Out (×)
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={node.fanOut}
                      onChange={(e) =>
                        updateNode(node.id, {
                          fanOut: Math.min(12, Math.max(1, Number(e.target.value) || 1)),
                        })
                      }
                      className="min-h-10 rounded-md border border-border bg-card px-2 font-mono text-xs text-foreground"
                    />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">
                    Retry Rate (%)
                    <input
                      type="number"
                      min={0}
                      max={70}
                      value={node.retryRatePct}
                      onChange={(e) =>
                        updateNode(node.id, {
                          retryRatePct: Math.min(70, Math.max(0, Number(e.target.value) || 0)),
                        })
                      }
                      className="min-h-10 rounded-md border border-border bg-card px-2 font-mono text-xs text-foreground"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="h-[280px] rounded-lg border border-border bg-surface-1 p-3">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Cost per 1,000 runs ($) — Base Execution vs. Retry Waste
            </p>
            <ResponsiveContainer width="100%" height="88%">
              <BarChart data={chartData}>
                <CartesianGrid stroke={t.grid} vertical={false} />
                <XAxis dataKey="stage" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                <Tooltip contentStyle={t.tooltip} />
                <Legend />
                <Bar dataKey="BaseCost" stackId="a" name="Base Cost / 1k ($)" fill={t.saving} />
                <Bar dataKey="RetryWaste" stackId="a" name="Retry Waste / 1k ($)" fill={t.risk} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-surface-1 p-4 text-xs">
            <div className="font-semibold text-foreground">One-Click Cross-Tool Handoffs</div>
            <p className="text-muted-foreground">
              Carry this {nodes.length}-stage DAG’s token profile and P95 tail spend straight into
              Gateway circuit-breaker simulation or production YAML generation.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={handleHandoffToGatewaySim}
                className="secondary-action min-h-11 whitespace-nowrap text-xs"
              >
                <span>Simulate Multi-Tenant Breakers</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleHandoffToDeployConfig}
                className="secondary-action min-h-11 whitespace-nowrap text-xs"
              >
                <span>Generate LiteLLM + CI Config</span>
                <ArrowRight size={13} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

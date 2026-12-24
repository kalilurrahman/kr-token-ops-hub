import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, Code2, Cpu, Database, Download, LineChart, Ruler, Zap } from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  ToolkitReadinessPanel,
  computeToolkitReadinessScore,
} from "@/components/toolkit/ToolkitReadinessPanel";
import {
  hostedModelOptions,
  modelPricingData,
  compressPrompt,
  downloadTemplate,
  type CompressionResult,
} from "@/tokenops/data";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/toolkit")({
  component: ToolkitPage,
  head: () => ({
    meta: [
      { title: "Toolkit — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Live prompt compressor, model cost comparator, and reference implementation downloads.",
      },
      { property: "og:title", content: "Toolkit — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Live prompt compressor, model cost comparator, and reference implementation downloads.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function ToolkitPage() {
  const { profile, formatMoney, formatRate } = useWorkspace();
  const [promptInput, setPromptInput] = useState(
    "Please kindly analyze the following data and could you provide a comprehensive summary. It is important that you include all relevant details. Thank you for your help, I would appreciate it if you could also just basically identify the key trends in order to support our decision making process.",
  );
  const [compressionResult, setCompressionResult] = useState<CompressionResult | null>(null);
  const [compInputTokens, setCompInputTokens] = useState(2000);
  const [compOutputTokens, setCompOutputTokens] = useState(500);
  const [compDailyRequests, setCompDailyRequests] = useState(100_000);
  const [fitInputTokens, setFitInputTokens] = useState(110_000);
  const [fitOutputTokens, setFitOutputTokens] = useState(8_000);

  const comparisonData = useMemo(() => {
    return Object.entries(modelPricingData)
      .map(([name, pricing]) => {
        const costPerRequest =
          (compInputTokens * pricing.input + compOutputTokens * pricing.output) / 1_000_000;
        const monthlyCost = costPerRequest * compDailyRequests * 30;
        return {
          name,
          costPerRequest,
          monthlyCost,
          inputRate: pricing.input,
          outputRate: pricing.output,
        };
      })
      .sort((a, b) => a.monthlyCost - b.monthlyCost);
  }, [compInputTokens, compOutputTokens, compDailyRequests]);

  const contextFitData = useMemo(() => {
    const totalTokens = Math.max(0, fitInputTokens) + Math.max(0, fitOutputTokens);
    return hostedModelOptions.map((m) => {
      const fits = totalTokens <= m.contextTokens;
      const cliffTriggered =
        m.longContextThreshold !== null && fitInputTokens > m.longContextThreshold;
      const inRate =
        cliffTriggered && m.longContextInputPrice !== null
          ? m.longContextInputPrice
          : (m.inputPrice ?? 0);
      const outRate =
        cliffTriggered && m.longContextOutputPrice !== null
          ? m.longContextOutputPrice
          : (m.outputPrice ?? 0);
      const singleCallUsd =
        (Math.max(0, fitInputTokens) * inRate + Math.max(0, fitOutputTokens) * outRate) / 1_000_000;
      const headroomPct =
        m.contextTokens > 0
          ? Math.max(0, ((m.contextTokens - totalTokens) / m.contextTokens) * 100)
          : 0;
      return {
        id: m.id,
        name: m.name,
        provider: m.provider,
        contextTokens: m.contextTokens,
        fits,
        cliffTriggered,
        cliffThreshold: m.longContextThreshold,
        singleCallUsd,
        headroomPct,
      };
    });
  }, [fitInputTokens, fitOutputTokens]);

  const cheapest = comparisonData[0];
  const mostExpensive = comparisonData[comparisonData.length - 1];
  const readiness = useMemo(
    () => computeToolkitReadinessScore(profile.checkedPlaybookItems),
    [profile.checkedPlaybookItems],
  );
  const modelsFitCount = contextFitData.filter((row) => row.fits).length;

  return (
    <section className="stack">
      <div className="page-heading">
        <h1>Toolkit</h1>
        <p>
          Interactive tools to audit readiness, test prompt compression, compare model costs, and
          check context-window fit.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Readiness Score</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">{readiness.pct}%</div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Lowest Model / mo</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {cheapest
                ? formatMoney(cheapest.monthlyCost, {
                    applyDiscount: true,
                    maximumFractionDigits: 0,
                  })
                : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Max Spread</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-money-text">
              {cheapest && mostExpensive && cheapest.monthlyCost > 0
                ? `${(mostExpensive.monthlyCost / cheapest.monthlyCost).toFixed(1)}×`
                : "—"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Context Fit</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {modelsFitCount}/{contextFitData.length}
            </div>
          </div>
        </div>
        <LastReviewed page="/toolkit" />
      </div>

      {/* Single-row sticky mobile jumper */}
      <nav
        aria-label="Toolkit section jumper"
        className="sticky top-[var(--header-h,56px)] z-20 -mx-1 flex items-center gap-1.5 overflow-x-auto border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden no-print"
      >
        {[
          { href: "#readiness-checklist", label: "Readiness" },
          { href: "#prompt-compressor", label: "Compress" },
          { href: "#model-comparator", label: "Compare" },
          { href: "#context-fit", label: "Context Fit" },
          { href: "#reference-files", label: "Templates" },
        ].map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="inline-flex min-h-9 shrink-0 items-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground whitespace-nowrap"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <ToolkitReadinessPanel />

      <div className="rounded-xl border border-money/40 bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="eyebrow mb-1">Full Interactive Workbench · 40 Modules</p>
            <h2 className="mb-1 text-lg font-semibold text-foreground">
              Need full-lifecycle FinOps, Routing &amp; Governance labs?
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              Launch Ops Studio for interactive Prompt Registry canaries, Gateway &amp; Smart Router
              policies, Shadow Replay benchmarks, and 30-day Token Waste Audits.
            </p>
          </div>
          <Link
            to="/studio"
            search={{ section: "router" }}
            className="secondary-action self-start whitespace-nowrap sm:self-center"
          >
            <Cpu size={16} aria-hidden="true" />
            <span>Launch Ops Studio</span>
            <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 border-t border-border pt-3 text-xs">
          {[
            { section: "prompts" as const, label: "Prompt Registry & Canaries" },
            { section: "router" as const, label: "Gateway & Router Lab" },
            { section: "replay" as const, label: "Shadow Replay Lab" },
            { section: "audit" as const, label: "Token Waste Audit" },
          ].map((item) => (
            <Link
              key={item.section}
              to="/studio"
              search={{ section: item.section }}
              className="font-medium text-money-text underline-offset-4 hover:underline"
            >
              {item.label} →
            </Link>
          ))}
        </div>
      </div>

      <div id="prompt-compressor" className="toolkit-panel scroll-mt-24">
        <div className="toolkit-panel-header">
          <Zap size={20} />
          <div>
            <h3>Prompt Compressor</h3>
            <p>
              Paste a system prompt or query to see how compression reduces token count without
              losing meaning.
            </p>
          </div>
        </div>
        <div className="toolkit-split">
          <div>
            <label>
              Input prompt
              <textarea
                className="toolkit-textarea"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                rows={6}
              />
            </label>
            <div className="mt-1 flex items-center justify-between">
              <span className="text-xs text-muted-foreground tabular-nums">
                ~{Math.ceil(promptInput.length / 4)} tokens ({promptInput.length} chars)
              </span>
              <button
                className="download-btn primary"
                onClick={() => setCompressionResult(compressPrompt(promptInput))}
              >
                <Zap size={14} /> Compress
              </button>
            </div>
          </div>
          <div>
            {compressionResult ? (
              <>
                <label>
                  Compressed output
                  <textarea
                    className="toolkit-textarea compressed"
                    value={compressionResult.compressed}
                    readOnly
                    rows={6}
                  />
                </label>
                <div className="compression-stats">
                  <div className="compression-stat">
                    <strong>{compressionResult.savingsPercent.toFixed(1)}%</strong>
                    <span>reduction</span>
                  </div>
                  <div className="compression-stat">
                    <strong>
                      {compressionResult.originalLength - compressionResult.compressedLength}
                    </strong>
                    <span>chars saved</span>
                  </div>
                  <div className="compression-stat">
                    <strong>~{Math.ceil(compressionResult.compressedLength / 4)}</strong>
                    <span>tokens after</span>
                  </div>
                </div>
                {compressionResult.changes.length > 0 && (
                  <div className="compression-changes">
                    {compressionResult.changes.map((change, i) => (
                      <div key={i}>✓ {change}</div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="toolkit-placeholder">
                <Zap size={32} />
                <p>Click "Compress" to see the optimized version of your prompt.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      <div id="model-comparator" className="toolkit-panel scroll-mt-24">
        <div className="toolkit-panel-header">
          <LineChart size={20} />
          <div>
            <h3>Model Cost Comparator</h3>
            <p>
              Compare monthly costs across all major models for your workload parameters.
              {(profile.currency !== "USD" || profile.enterpriseDiscountPct > 0) && (
                <span className="ml-1.5 font-mono text-xs font-semibold text-money-text">
                  Showing {profile.currency}
                  {profile.enterpriseDiscountPct > 0
                    ? ` · -${profile.enterpriseDiscountPct}% enterprise discount`
                    : ""}
                  .
                </span>
              )}
            </p>
          </div>
        </div>
        <div className="comparator-controls">
          <label>
            Input tokens / request
            <input
              type="number"
              value={compInputTokens}
              onChange={(e) => setCompInputTokens(Number(e.target.value))}
            />
          </label>
          <label>
            Output tokens / request
            <input
              type="number"
              value={compOutputTokens}
              onChange={(e) => setCompOutputTokens(Number(e.target.value))}
            />
          </label>
          <label>
            Daily requests
            <input
              type="number"
              value={compDailyRequests}
              onChange={(e) => setCompDailyRequests(Number(e.target.value))}
            />
          </label>
        </div>
        <div className="comparator-table tabular-nums">
          <div className="comparator-header">
            <span>Model</span>
            <span>Input rate</span>
            <span>Output rate</span>
            <span>Cost/request</span>
            <span>Monthly ({profile.currency})</span>
            <span>vs. cheapest</span>
          </div>
          {comparisonData.map((model, i) => {
            const multiplier =
              cheapest.monthlyCost > 0 ? model.monthlyCost / cheapest.monthlyCost : 1;
            const barWidth =
              mostExpensive.monthlyCost > 0
                ? (model.monthlyCost / mostExpensive.monthlyCost) * 100
                : 0;
            return (
              <div className={`comparator-row ${i === 0 ? "cheapest" : ""}`} key={model.name}>
                <span className="comparator-model">
                  {model.name}
                  {i === 0 && (
                    <span className="ml-1.5 font-mono text-xs text-saving">(Lowest)</span>
                  )}
                </span>
                <span className="font-mono">{formatRate(model.inputRate)}/1M</span>
                <span className="font-mono">{formatRate(model.outputRate)}/1M</span>
                <span className="font-mono">
                  {formatMoney(model.costPerRequest, {
                    applyDiscount: true,
                    maximumFractionDigits: 6,
                    minimumFractionDigits: 4,
                  })}
                </span>
                <span className="comparator-cost font-mono">
                  {formatMoney(model.monthlyCost, { applyDiscount: true })}
                  <svg
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-surface-2"
                    aria-hidden="true"
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(100, Math.max(0, barWidth))}
                      height={6}
                      rx={3}
                      className={i === 0 ? "fill-saving" : "fill-money"}
                    />
                  </svg>
                </span>
                <span className="comparator-mult font-mono">{multiplier.toFixed(1)}x</span>
              </div>
            );
          })}
        </div>
        {cheapest && mostExpensive && cheapest.name !== mostExpensive.name && (
          <div className="executive-note tabular-nums">
            Routing from {mostExpensive.name} to {cheapest.name} would save{" "}
            {formatMoney(mostExpensive.monthlyCost - cheapest.monthlyCost, {
              applyDiscount: true,
            })}
            /month ({((1 - cheapest.monthlyCost / mostExpensive.monthlyCost) * 100).toFixed(0)}%
            reduction) at {compDailyRequests.toLocaleString()} daily requests.
          </div>
        )}
      </div>

      <div id="context-fit" className="toolkit-panel scroll-mt-24">
        <div className="toolkit-panel-header">
          <Ruler size={20} />
          <div>
            <h3>Context-Window Fit &amp; Output-Budget Estimator</h3>
            <p>
              Check which hosted models fit your input plus output budget without truncation, spot
              long-context cliff repricing, and estimate single-call cost ({profile.currency}
              {profile.enterpriseDiscountPct > 0 ? ` · -${profile.enterpriseDiscountPct}% EDP` : ""}
              ).
            </p>
          </div>
        </div>
        <div className="comparator-controls">
          <label>
            Input prompt + history (tokens)
            <input
              type="number"
              min={0}
              step={5_000}
              value={fitInputTokens}
              onChange={(e) => setFitInputTokens(Number(e.target.value) || 0)}
            />
          </label>
          <label>
            Max output reserve (tokens)
            <input
              type="number"
              min={0}
              step={1_000}
              value={fitOutputTokens}
              onChange={(e) => setFitOutputTokens(Number(e.target.value) || 0)}
            />
          </label>
          <div className="flex flex-col justify-end text-xs text-muted-foreground tabular-nums">
            <span>Total envelope</span>
            <strong className="text-base font-bold text-foreground">
              {(Math.max(0, fitInputTokens) + Math.max(0, fitOutputTokens)).toLocaleString()} tokens
            </strong>
          </div>
        </div>
        {/* Mobile card layout for Context-Window Fit */}
        <div className="mt-4 grid gap-2.5 md:hidden tabular-nums">
          {contextFitData.map((row) => (
            <article
              key={row.id}
              className="rounded-lg border border-border bg-surface-1 p-3.5 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <strong className="text-sm text-foreground">{row.name}</strong>
                  <span className="ml-1.5 text-muted-foreground">{row.provider}</span>
                </div>
                <span className="font-mono text-muted-foreground">
                  {Math.round(row.contextTokens / 1000)}K
                </span>
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                {!row.fits ? (
                  <span className="font-semibold text-risk">Exceeds window</span>
                ) : row.cliffTriggered ? (
                  <span className="font-semibold text-money-text">
                    Fits · &gt;{Math.round((row.cliffThreshold ?? 0) / 1000)}K cliff active
                  </span>
                ) : (
                  <span className="font-semibold text-saving">Fits (standard tier)</span>
                )}
                <span className="font-mono text-foreground">
                  {row.fits
                    ? `${formatMoney(row.singleCallUsd, {
                        applyDiscount: true,
                        maximumFractionDigits: 4,
                        minimumFractionDigits: 3,
                      })} · ${row.headroomPct.toFixed(0)}% free`
                    : "—"}
                </span>
              </div>
            </article>
          ))}
        </div>

        {/* Desktop table for Context-Window Fit */}
        <div className="mt-4 hidden overflow-x-auto rounded-lg border border-border md:block">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Model</th>
                <th className="p-3 font-medium">Window</th>
                <th className="p-3 font-medium">Fit status</th>
                <th className="p-3 font-medium">Headroom</th>
                <th className="p-3 font-medium">Est. call cost</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {contextFitData.map((row) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="p-3">
                    <div className="font-medium text-foreground">{row.name}</div>
                    <div className="text-xs text-muted-foreground">{row.provider}</div>
                  </td>
                  <td className="p-3 text-xs">{Math.round(row.contextTokens / 1000)}K</td>
                  <td className="p-3 text-xs">
                    {!row.fits ? (
                      <span className="font-semibold text-risk">Exceeds window</span>
                    ) : row.cliffTriggered ? (
                      <span className="font-semibold text-money-text">
                        Fits · &gt;{Math.round((row.cliffThreshold ?? 0) / 1000)}K cliff active
                      </span>
                    ) : (
                      <span className="font-semibold text-saving">Fits (standard tier)</span>
                    )}
                  </td>
                  <td className="p-3 text-xs text-muted-foreground">
                    {row.fits ? `${row.headroomPct.toFixed(0)}% free` : "—"}
                  </td>
                  <td className="p-3 font-mono text-xs">
                    {row.fits
                      ? formatMoney(row.singleCallUsd, {
                          applyDiscount: true,
                          maximumFractionDigits: 4,
                          minimumFractionDigits: 3,
                        })
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div id="reference-files" className="toolkit-panel scroll-mt-24">
        <div className="toolkit-panel-header">
          <Code2 size={20} />
          <div>
            <h3>Reference Implementation</h3>
            <p>Download starter source files for building your own TokenOps infrastructure.</p>
          </div>
        </div>
        <div className="section-grid three">
          {[
            {
              title: "Database Schema",
              desc: "PostgreSQL tables for usage logging, teams, and budgets.",
              file: "supabase-schema.sql",
              format: "SQL",
            },
            {
              title: "Budget Guardrails",
              desc: "YAML config for token budget enforcement with alerts.",
              file: "budget-guardrails.yaml",
              format: "YAML",
            },
            {
              title: "Tagging Schema",
              desc: "LLM gateway configuration with metadata tagging.",
              file: "request-tagging-schema.yaml",
              format: "YAML",
            },
          ].map((item) => (
            <article className={cn("tile flex flex-col gap-2.5")} key={item.title}>
              <Database size={20} />
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
              <button
                type="button"
                className="download-btn mt-auto self-start"
                onClick={() => downloadTemplate(item.file)}
              >
                <Download size={14} /> {item.format}
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ArrowRight, Code2, Cpu, Database, Download, LineChart, Zap } from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  modelPricingData,
  compressPrompt,
  downloadTemplate,
  type CompressionResult,
} from "@/tokenops/data";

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

  const cheapest = comparisonData[0];
  const mostExpensive = comparisonData[comparisonData.length - 1];

  return (
    <section className="stack">
      <div className="page-heading">
        <h1>Toolkit</h1>
        <p>
          Interactive tools to test TokenOps optimization strategies. Try prompt compression and
          model cost comparison live.
        </p>
        <LastReviewed page="/toolkit" />
      </div>

      <div className="rounded-xl border border-money/40 bg-card p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="eyebrow" style={{ marginBottom: 4 }}>
              Full Interactive Workbench · 40 Modules
            </p>
            <h2 className="text-lg font-semibold text-foreground" style={{ marginBottom: 4 }}>
              Need full-lifecycle FinOps, Routing &amp; Governance labs?
            </h2>
            <p className="text-sm text-muted-foreground" style={{ margin: 0 }}>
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

      <div className="toolkit-panel">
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
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginTop: 4,
              }}
            >
              <span style={{ color: "var(--muted)", fontSize: "0.82rem" }}>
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

      <div className="toolkit-panel">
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
                  <span className="comparator-bar" style={{ width: `${barWidth}%` }} />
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

      <div className="toolkit-panel">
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
            <article
              className="tile"
              key={item.title}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <Database size={20} />
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
              <button
                className="download-btn"
                style={{ marginTop: "auto", alignSelf: "flex-start" }}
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

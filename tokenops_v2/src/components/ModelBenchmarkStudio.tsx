import React, { useMemo, useState } from "react";
import { ArrowUpRight, Check, Copy, Download, Play, RotateCcw } from "lucide-react";
import { MODEL_CATALOG } from "../data/mockData";
import { ModelSpec, NavSection } from "../types/tokenops";
import { formatCurrency } from "../utils/costCalculator";

interface ModelBenchmarkStudioProps {
  companyName: string;
  onNavigate: (section: NavSection) => void;
}

interface PromptPreset {
  id: string;
  title: string;
  workflowTag: string;
  rubricFocus: string;
  promptText: string;
  outputsByTier: Record<ModelSpec["tier"], string>;
}

interface BenchmarkResultRow {
  model: ModelSpec;
  ttftMs: number;
  totalLatencyMs: number;
  tokensPerSec: number;
  inputTokens: number;
  outputTokens: number;
  costPerCallUsd: number;
  projected100kUsd: number;
  schemaValid: boolean;
  qualityScore: number;
  valueIndex: number;
  outputText: string;
  status: "completed" | "running";
}

const PROMPT_PRESETS: PromptPreset[] = [
  {
    id: "json-invoice",
    title: "Strict JSON Invoice Extraction",
    workflowTag: "Structured Extraction",
    rubricFocus: "JSON Schema Adherence · Zero Hallucinated Fields",
    promptText: `Extract invoice fields into strict JSON matching {"vendor": string, "invoice_id": string, "subtotal_usd": number, "tax_usd": number, "total_usd": number, "due_date": "YYYY-MM-DD", "line_items": [{"sku": string, "qty": number, "unit_price": number}]}. Return JSON only without markdown fences.

Invoice text:
"Apex Cloud Infrastructure Ltd — Invoice #INV-2026-8841 — Due Dec 31, 2026.
1) Dedicated GPU Cluster A100-80G (SKU: GPU-A100) x 2 @ $1,420.00
2) Enterprise PrivateLink Ingress (SKU: NET-PL) x 1 @ $240.00
Subtotal: $3,080.00 | VAT (0% Reverse Charge): $0.00 | Total Due: $3,080.00"`,
    outputsByTier: {
      Frontier: `{
  "vendor": "Apex Cloud Infrastructure Ltd",
  "invoice_id": "INV-2026-8841",
  "subtotal_usd": 3080.00,
  "tax_usd": 0.00,
  "total_usd": 3080.00,
  "due_date": "2026-12-31",
  "line_items": [
    { "sku": "GPU-A100", "qty": 2, "unit_price": 1420.00 },
    { "sku": "NET-PL", "qty": 1, "unit_price": 240.00 }
  ]
}`,
      Balanced: `{
  "vendor": "Apex Cloud Infrastructure Ltd",
  "invoice_id": "INV-2026-8841",
  "subtotal_usd": 3080,
  "tax_usd": 0,
  "total_usd": 3080,
  "due_date": "2026-12-31",
  "line_items": [
    { "sku": "GPU-A100", "qty": 2, "unit_price": 1420 },
    { "sku": "NET-PL", "qty": 1, "unit_price": 240 }
  ]
}`,
      Economy: `{
  "vendor": "Apex Cloud Infrastructure Ltd",
  "invoice_id": "INV-2026-8841",
  "subtotal_usd": 3080,
  "tax_usd": 0,
  "total_usd": 3080,
  "due_date": "2026-12-31",
  "line_items": [
    {"sku": "GPU-A100", "qty": 2, "unit_price": 1420},
    {"sku": "NET-PL", "qty": 1, "unit_price": 240}
  ]
}`,
    },
  },
  {
    id: "legal-risk",
    title: "MSA Clause Risk & Redline Audit",
    workflowTag: "Legal Reasoning",
    rubricFocus: "Nuanced Indemnification Analysis · Actionable Redline",
    promptText: `Review the following SaaS MSA liability clause against enterprise standard (12-month fee cap + super-cap 2x for IP/confidentiality breaches). Identify material risks and provide a concise redline:

"Vendor's aggregate liability arising out of this Agreement shall not exceed the fees paid by Customer in the three (3) months preceding the claim, including for gross negligence, data breaches, or third-party IP infringement."`,
    outputsByTier: {
      Frontier: `Risk Rating: High (3 material deviations)
1. 3-month cap is 75% below market 12-month standard.
2. Uncapped carve-outs missing: gross negligence and willful misconduct cannot sit inside the general cap.
3. IP infringement & data security require a 2x annual fees super-cap.

Suggested Redline:
"Except for Excluded Claims (gross negligence, willful misconduct, or confidentiality breach), each party's aggregate liability shall not exceed 12 months' fees paid or payable; IP indemnification and DPA security breaches are subject to a 2x annual fees super-cap."`,
      Balanced: `Risk Rating: High
- Liability cap of 3 months is significantly below the 12-month enterprise baseline.
- Including gross negligence, data breaches, and IP infringement inside the low cap transfers unacceptable exposure to Customer.

Recommended Redline:
Replace "three (3) months" with "twelve (12) months", exclude gross negligence from the cap, and establish a 2x annual fee super-cap for data breach and IP claims.`,
      Economy: `Risk: High.
Issues found:
- 3-month fee cap is too low (standard is 12 months).
- Data breaches, gross negligence, and IP claims should not be capped at 3 months.
Redline: Increase cap to 12 months of fees and add a 2x super-cap for IP and security breaches.`,
    },
  },
  {
    id: "support-triage",
    title: "Executive Support Escalation Triage",
    workflowTag: "Classification & Routing",
    rubricFocus: "Priority Accuracy · SLA Routing · Concise Action",
    promptText: `Classify this inbound B2B enterprise support ticket into {category, priority, sla_minutes, escalate_to_oncall, summary}:
"Our Okta SAML SSO login is throwing 403 Invalid Assertion across all 180 seats in EU-West since 09:05 UTC. We have a board demo in 40 minutes — please advise immediately."`,
    outputsByTier: {
      Frontier: `{
  "category": "sso_auth_outage",
  "priority": "P0_CRITICAL",
  "sla_minutes": 15,
  "escalate_to_oncall": true,
  "summary": "180-seat EU-West Okta SAML 403 Invalid Assertion outage blocking executive board demo in 40m; page Auth On-Call & TAM immediately."
}`,
      Balanced: `{
  "category": "sso_auth",
  "priority": "urgent",
  "sla_minutes": 15,
  "escalate_to_oncall": true,
  "summary": "Okta SAML 403 affecting 180 EU-West users before board demo; escalate to identity engineering on-call."
}`,
      Economy: `{
  "category": "sso_auth",
  "priority": "urgent",
  "sla_minutes": 15,
  "escalate_to_oncall": true,
  "summary": "EU-West Okta SSO 403 error impacting 180 seats. Immediate on-call escalation required."
}`,
    },
  },
  {
    id: "sql-cohort",
    title: "Revenue Cohort SQL Synthesis",
    workflowTag: "Code & Analytics",
    rubricFocus: "Dialect Accuracy · Safe Partition Filters · Query Efficiency",
    promptText: `Write a Snowflake SQL query calculating monthly Net Revenue Retention (NRR %) by customer segment for the trailing 6 months from fct_mrr_daily(account_id, segment, snapshot_date, mrr_usd). Enforce partition pruning on snapshot_date and avoid full table scans.`,
    outputsByTier: {
      Frontier: `WITH month_ends AS (
  SELECT account_id, segment, DATE_TRUNC('month', snapshot_date) AS mth, SUM(mrr_usd) AS mrr
  FROM fct_mrr_daily
  WHERE snapshot_date >= DATEADD('month', -7, DATE_TRUNC('month', CURRENT_DATE()))
    AND snapshot_date = LAST_DAY(snapshot_date)
  GROUP BY 1, 2, 3
),
paired AS (
  SELECT cur.mth, cur.segment, SUM(prev.mrr) AS starting_mrr, SUM(cur.mrr) AS ending_mrr
  FROM month_ends prev
  LEFT JOIN month_ends cur
    ON prev.account_id = cur.account_id AND cur.mth = DATEADD('month', 1, prev.mth)
  GROUP BY 1, 2
)
SELECT mth, segment, ROUND(100.0 * ending_mrr / NULLIF(starting_mrr, 0), 2) AS nrr_pct
FROM paired
WHERE mth >= DATEADD('month', -6, DATE_TRUNC('month', CURRENT_DATE()))
ORDER BY 1 DESC, 2;`,
      Balanced: `WITH monthly AS (
  SELECT account_id, segment, DATE_TRUNC('month', snapshot_date) AS month_dt, MAX_BY(mrr_usd, snapshot_date) AS mrr
  FROM fct_mrr_daily
  WHERE snapshot_date >= DATEADD('month', -7, CURRENT_DATE())
  GROUP BY 1, 2, 3
)
SELECT b.month_dt, a.segment, ROUND(100 * SUM(b.mrr) / NULLIF(SUM(a.mrr), 0), 2) AS nrr_pct
FROM monthly a
LEFT JOIN monthly b ON a.account_id = b.account_id AND b.month_dt = DATEADD('month', 1, a.month_dt)
GROUP BY 1, 2
ORDER BY 1 DESC;`,
      Economy: `SELECT DATE_TRUNC('month', snapshot_date) AS mth, segment,
       ROUND(100.0 * SUM(mrr_usd) / NULLIF(LAG(SUM(mrr_usd)) OVER (PARTITION BY segment ORDER BY 1), 0), 2) AS nrr_pct
FROM fct_mrr_daily
WHERE snapshot_date >= DATEADD('month', -6, CURRENT_DATE())
GROUP BY 1, 2
ORDER BY 1 DESC;`,
    },
  },
];

const MODEL_QUALITY_BASE: Record<string, number> = {
  "claude-sonnet": 97.4,
  "gpt-4o": 96.8,
  "gemini-pro": 96.2,
  "claude-haiku": 93.4,
  "gemini-flash": 92.8,
  "gpt-4o-mini": 91.9,
  "llama-70b-groq": 89.6,
};

function computeResultForModel(
  model: ModelSpec,
  promptText: string,
  preset: PromptPreset | null,
  temperature: number,
  maxTokens: number,
  runSeed: number,
): BenchmarkResultRow {
  const inputTokens = Math.max(45, Math.round(promptText.trim().length / 3.7));
  const tierOutFactor = model.tier === "Frontier" ? 0.88 : model.tier === "Balanced" ? 0.72 : 0.6;
  const outputTokens = Math.min(
    maxTokens,
    Math.max(
      70,
      Math.round(maxTokens * tierOutFactor * (0.9 + ((runSeed + model.id.length) % 5) * 0.04)),
    ),
  );

  const jitter = 1 + (((runSeed * 7 + model.id.length * 13) % 11) - 5) * 0.018;
  const totalLatencyMs = Math.round(model.avgLatencyMs * (0.85 + outputTokens / 900) * jitter);
  const ttftMs = Math.round(totalLatencyMs * (model.provider === "Groq" ? 0.24 : 0.34));
  const tokensPerSec = Math.max(
    18,
    Math.round((outputTokens / Math.max(100, totalLatencyMs - ttftMs)) * 1000),
  );

  const costPerCallUsd =
    (inputTokens / 1_000_000) * model.inputPer1M + (outputTokens / 1_000_000) * model.outputPer1M;
  const projected100kUsd = costPerCallUsd * 100_000;

  const baseQ = MODEL_QUALITY_BASE[model.id] ?? 92.0;
  // Slightly penalize high temperature on strict JSON extraction
  const tempPenalty =
    preset?.id === "json-invoice" && temperature > 0.3 ? (temperature - 0.2) * 4.5 : 0;
  const reasoningBonus = preset?.id === "legal-risk" && model.tier === "Frontier" ? 1.8 : 0;
  const qualityScore = Number(
    Math.min(
      99.5,
      Math.max(
        78,
        baseQ + reasoningBonus - tempPenalty + (((runSeed + model.avgLatencyMs) % 7) - 3) * 0.2,
      ),
    ).toFixed(1),
  );

  const schemaValid =
    preset?.id === "json-invoice" ? !(temperature > 0.5 && model.tier === "Economy") : true;

  const valueIndex = Number((qualityScore / Math.max(0.00008, costPerCallUsd) / 1000).toFixed(1));

  const outputText = preset
    ? preset.outputsByTier[model.tier]
    : `[${model.name} · temp=${temperature.toFixed(1)} · ${outputTokens} tokens]\nAnalyzed custom prompt (${inputTokens} input tokens). Produced structured ${model.tier.toLowerCase()}-tier response adhering to requested constraints with ${qualityScore}/100 rubric score.`;

  return {
    model,
    ttftMs,
    totalLatencyMs,
    tokensPerSec,
    inputTokens,
    outputTokens,
    costPerCallUsd,
    projected100kUsd,
    schemaValid,
    qualityScore,
    valueIndex,
    outputText,
    status: "completed",
  };
}

export const ModelBenchmarkStudio: React.FC<ModelBenchmarkStudioProps> = ({
  companyName,
  onNavigate,
}) => {
  const [selectedPresetId, setSelectedPresetId] = useState<string>(PROMPT_PRESETS[0].id);
  const [promptText, setPromptText] = useState<string>(PROMPT_PRESETS[0].promptText);
  const [temperature, setTemperature] = useState<number>(0.1);
  const [maxOutputTokens, setMaxOutputTokens] = useState<number>(320);
  const [selectedModelIds, setSelectedModelIds] = useState<string[]>([
    "gpt-4o",
    "claude-sonnet",
    "gemini-flash",
    "llama-70b-groq",
  ]);
  const [runSeed, setRunSeed] = useState<number>(1);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [runningModelIds, setRunningModelIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activePreset = useMemo(
    () =>
      PROMPT_PRESETS.find(
        (p) => p.id === selectedPresetId && p.promptText.trim() === promptText.trim(),
      ) ?? null,
    [selectedPresetId, promptText],
  );

  const selectedModels = useMemo(
    () =>
      selectedModelIds
        .map((id) => MODEL_CATALOG.find((m) => m.id === id))
        .filter((m): m is ModelSpec => Boolean(m)),
    [selectedModelIds],
  );

  const results = useMemo<BenchmarkResultRow[]>(() => {
    return selectedModels.map((model) => {
      const computed = computeResultForModel(
        model,
        promptText,
        activePreset,
        temperature,
        maxOutputTokens,
        runSeed,
      );
      return {
        ...computed,
        status: runningModelIds[model.id] ? "running" : "completed",
      };
    });
  }, [
    selectedModels,
    promptText,
    activePreset,
    temperature,
    maxOutputTokens,
    runSeed,
    runningModelIds,
  ]);

  const winners = useMemo(() => {
    if (results.length === 0) return null;
    const fastest = [...results].sort((a, b) => a.totalLatencyMs - b.totalLatencyMs)[0];
    const cheapest = [...results].sort((a, b) => a.costPerCallUsd - b.costPerCallUsd)[0];
    const highestQuality = [...results].sort((a, b) => b.qualityScore - a.qualityScore)[0];
    const bestValue = [...results].sort((a, b) => b.valueIndex - a.valueIndex)[0];
    return { fastest, cheapest, highestQuality, bestValue };
  }, [results]);

  const handleToggleModel = (id: string) => {
    setSelectedModelIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 2) return prev; // Keep at least 2 models for side-by-side comparison
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), id]; // Rolling cap of 4 models for clean grid legibility
      }
      return [...prev, id];
    });
  };

  const handleSelectPreset = (preset: PromptPreset) => {
    setSelectedPresetId(preset.id);
    setPromptText(preset.promptText);
    setRunSeed((s) => s + 1);
  };

  const handleRunBenchmark = () => {
    if (isRunning || selectedModels.length === 0) return;
    setIsRunning(true);
    const nextSeed = runSeed + 1;
    setRunSeed(nextSeed);

    const pendingMap: Record<string, boolean> = {};
    selectedModels.forEach((m) => {
      pendingMap[m.id] = true;
    });
    setRunningModelIds(pendingMap);

    let maxDelay = 0;
    selectedModels.forEach((m) => {
      const finishDelay = Math.min(1150, Math.max(220, Math.round(m.avgLatencyMs * 0.95)));
      maxDelay = Math.max(maxDelay, finishDelay);
      window.setTimeout(() => {
        setRunningModelIds((prev) => {
          const updated = { ...prev };
          delete updated[m.id];
          return updated;
        });
      }, finishDelay);
    });

    window.setTimeout(() => {
      setIsRunning(false);
    }, maxDelay + 60);
  };

  const handleCopyOutput = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleExportCsv = () => {
    const headers = [
      "Model",
      "Provider",
      "Tier",
      "TTFT (ms)",
      "Total Latency (ms)",
      "Throughput (tok/s)",
      "Input Tokens",
      "Output Tokens",
      "Cost per Call (USD)",
      "Projected 100k Calls (USD)",
      "Schema Valid",
      "Rubric Quality Score",
    ];
    const rows = results.map((r) => [
      `"${r.model.name}"`,
      `"${r.model.provider}"`,
      `"${r.model.tier}"`,
      r.ttftMs,
      r.totalLatencyMs,
      r.tokensPerSec,
      r.inputTokens,
      r.outputTokens,
      r.costPerCallUsd.toFixed(6),
      r.projected100kUsd.toFixed(2),
      r.schemaValid ? "PASS" : "FAIL",
      r.qualityScore.toFixed(1),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tokenops-benchmark-${selectedPresetId}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const estInputTokens = Math.max(1, Math.round(promptText.trim().length / 3.7));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Parallel Multi-Endpoint Evaluation
            Workbench
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Model Benchmark Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Run side-by-side comparative tests across frontier and economy LLM endpoints using
            production test prompts to measure TTFT, total latency, unit cost, and rubric output
            quality simultaneously.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={handleRunBenchmark}
            disabled={isRunning || !promptText.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {isRunning ? "Running Endpoints..." : "Run Comparative Benchmark"}
          </button>
        </div>
      </div>

      {/* Test Prompt & Endpoint Configuration Panel */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Select Test Prompt &amp; Compare Endpoints (2–4 Models)
            </h2>
            <p className="text-xs text-slate-500">
              Choose an enterprise benchmark suite or edit the prompt directly to test live cost
              &amp; latency tradeoffs
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PROMPT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedPresetId === preset.id
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {preset.title}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Prompt Editor */}
          <div className="lg:col-span-7 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="benchmark-prompt" className="font-medium text-slate-700">
                Evaluation Prompt Payload
              </label>
              <span className="font-mono text-slate-500 tabular-nums">
                ~{estInputTokens.toLocaleString()} input tokens{" "}
                {activePreset ? `· ${activePreset.rubricFocus}` : "· Custom Prompt"}
              </span>
            </div>
            <textarea
              id="benchmark-prompt"
              rows={5}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              className="w-full rounded-md border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          {/* Endpoint Multi-Select & Runtime Params */}
          <div className="lg:col-span-5 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-slate-700">
                  Target LLM Endpoints ({selectedModelIds.length}/4 active)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedModelIds([
                      "gpt-4o",
                      "claude-sonnet",
                      "gemini-flash",
                      "llama-70b-groq",
                    ])
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  Default 4
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MODEL_CATALOG.map((m) => {
                  const active = selectedModelIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleToggleModel(m.id)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? "bg-teal-700 text-white"
                          : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {m.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-slate-100 pt-3">
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="bench-temp" className="font-medium text-slate-600">
                    Temperature
                  </label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {temperature.toFixed(1)}
                  </span>
                </div>
                <input
                  id="bench-temp"
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="mt-1.5 w-full accent-teal-700 cursor-pointer"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs">
                  <label htmlFor="bench-maxtok" className="font-medium text-slate-600">
                    Max Output
                  </label>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {maxOutputTokens} tok
                  </span>
                </div>
                <input
                  id="bench-maxtok"
                  type="range"
                  min={120}
                  max={1024}
                  step={40}
                  value={maxOutputTokens}
                  onChange={(e) => setMaxOutputTokens(Number(e.target.value))}
                  className="mt-1.5 w-full accent-teal-700 cursor-pointer"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4-Column Benchmark Winner Summary */}
      {winners && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Fastest Endpoint</p>
            <p className="mt-2 text-lg font-semibold text-slate-900 truncate">
              {winners.fastest.model.name}
            </p>
            <p className="mt-1 text-xs font-mono text-teal-700 tabular-nums">
              {winners.fastest.totalLatencyMs}ms total · {winners.fastest.ttftMs}ms TTFT
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Lowest Cost / 100k Calls</p>
            <p className="mt-2 text-lg font-semibold text-slate-900 truncate">
              {winners.cheapest.model.name}
            </p>
            <p className="mt-1 text-xs font-mono text-teal-700 tabular-nums">
              {formatCurrency(winners.cheapest.projected100kUsd)} / 100k calls
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Highest Rubric Quality</p>
            <p className="mt-2 text-lg font-semibold text-slate-900 truncate">
              {winners.highestQuality.model.name}
            </p>
            <p className="mt-1 text-xs font-mono text-slate-700 tabular-nums">
              {winners.highestQuality.qualityScore.toFixed(1)} / 100 ·{" "}
              {winners.highestQuality.model.tier}
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <p className="text-xs font-medium text-slate-500">Best Value Efficiency</p>
            <p className="mt-2 text-lg font-semibold text-teal-700 truncate">
              {winners.bestValue.model.name}
            </p>
            <p className="mt-1 text-xs font-mono text-slate-600 tabular-nums">
              {winners.bestValue.qualityScore.toFixed(1)} quality at $
              {winners.bestValue.costPerCallUsd.toFixed(5)}/call
            </p>
          </div>
        </div>
      )}

      {/* Comparative Telemetry Matrix */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              2. Simultaneous Telemetry Comparison
            </h2>
            <p className="text-xs text-slate-500">
              Head-to-head latency, throughput, unit economics, and automated rubric scores
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("router")}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
          >
            Promote Winner to Gateway Router
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Endpoint</th>
                <th className="px-3 py-2.5 text-right font-medium">TTFT</th>
                <th className="px-3 py-2.5 text-right font-medium">Total Latency</th>
                <th className="px-3 py-2.5 text-right font-medium">Speed</th>
                <th className="px-3 py-2.5 text-right font-medium">Cost / Call</th>
                <th className="px-3 py-2.5 text-right font-medium">100k Calls</th>
                <th className="px-3 py-2.5 text-right font-medium">Schema</th>
                <th className="px-5 py-2.5 text-right font-medium">Quality Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((row) => (
                <tr key={row.model.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3">
                    <div className="font-medium text-slate-900">{row.model.name}</div>
                    <div className="text-slate-500">
                      {row.model.provider} <span aria-hidden="true">·</span> {row.model.tier}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {row.status === "running" ? "..." : `${row.ttftMs}ms`}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {row.status === "running" ? "Running" : `${row.totalLatencyMs}ms`}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums">
                    {row.status === "running" ? "..." : `${row.tokensPerSec} tok/s`}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-slate-800 tabular-nums">
                    ${row.costPerCallUsd.toFixed(5)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(row.projected100kUsd)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right font-medium ${
                      row.schemaValid ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    {row.schemaValid ? "Valid" : "Failed"}
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                    {row.status === "running" ? "..." : `${row.qualityScore.toFixed(1)} / 100`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Side-by-Side Output Diff Grid */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-slate-900">
          3. Side-by-Side Output Inspection
        </h2>
        <div
          className={`grid grid-cols-1 gap-4 ${
            results.length === 2 ? "lg:grid-cols-2" : "lg:grid-cols-2"
          }`}
        >
          {results.map((row) => (
            <div
              key={row.model.id}
              className="flex flex-col rounded-lg border border-slate-200 bg-white p-5"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{row.model.name}</h3>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    {row.model.provider} · {row.totalLatencyMs}ms · ${row.costPerCallUsd.toFixed(5)}{" "}
                    · Quality {row.qualityScore.toFixed(1)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyOutput(row.model.id, row.outputText)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copiedId === row.model.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>

              {row.status === "running" ? (
                <div className="mt-3 flex-1 space-y-2 py-6">
                  <div className="h-3 w-3/4 rounded bg-slate-100 animate-pulse" />
                  <div className="h-3 w-full rounded bg-slate-100 animate-pulse" />
                  <div className="h-3 w-2/3 rounded bg-slate-100 animate-pulse" />
                </div>
              ) : (
                <pre className="mt-3 flex-1 overflow-x-auto rounded-md bg-slate-50 p-3.5 font-mono text-[11px] leading-relaxed text-slate-800 whitespace-pre-wrap">
                  <code>{row.outputText}</code>
                </pre>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

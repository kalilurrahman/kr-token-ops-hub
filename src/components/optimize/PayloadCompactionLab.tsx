import { useMemo, useState } from "react";
import { Briefcase, Check, Copy, FileCode2 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  PAYLOAD_PRESETS,
  comparePayloadFormats,
  type PayloadFormatId,
} from "@/lib/payload-compaction";

export function PayloadCompactionLab() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();
  const [rawJson, setRawJson] = useState(PAYLOAD_PRESETS.orders.json);
  const [monthlyCalls, setMonthlyCalls] = useState(500_000);
  const [inputPricePerMtok, setInputPricePerMtok] = useState(3);
  const [selectedId, setSelectedId] = useState<PayloadFormatId>("toon-kv");
  const [copied, setCopied] = useState(false);
  const [added, setAdded] = useState(false);

  const report = useMemo(
    () =>
      comparePayloadFormats({
        rawJson,
        monthlyCalls,
        inputPricePerMtok,
      }),
    [rawJson, monthlyCalls, inputPricePerMtok],
  );

  const prettyFormat = report.formats.find((f) => f.id === "pretty-json");
  const selectedFormat =
    report.formats.find((f) => f.id === selectedId) ?? report.bestFormat ?? prettyFormat;
  const maxSavingsUsd =
    prettyFormat && report.bestFormat
      ? Math.max(0, prettyFormat.monthlyCostUsd - report.bestFormat.monthlyCostUsd)
      : 0;

  const chartData = useMemo(
    () =>
      report.formats
        .filter((f) => f.supported)
        .map((f) => ({
          format: f.label.replace(" (Baseline)", ""),
          Tokens: f.estimatedTokens,
          MonthlyCost: Math.round(f.monthlyCostUsd),
        })),
    [report.formats],
  );

  const handleCopy = async () => {
    if (!selectedFormat?.supported) return;
    try {
      await navigator.clipboard.writeText(selectedFormat.output);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const handleAddToTray = () => {
    if (!report.bestFormat || maxSavingsUsd <= 0) return;
    addBusinessCaseItem({
      id: "payload-format-compaction",
      title: `Switch Tool Payloads to ${report.bestFormat.label}`,
      sourceTool: "Payload Compaction Lab",
      sourcePath: "/optimize#payload-compaction",
      monthlyImpactUsd: Math.round(maxSavingsUsd),
      implementationCostUsd: 1_500,
      category: "savings",
      notes: `Cuts payload tokens by ${report.bestFormat.savingsVsPrettyPct.toFixed(0)}% vs pretty JSON across ${monthlyCalls.toLocaleString()} calls/mo.`,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 1800);
  };

  return (
    <section
      id="payload-compaction"
      className="mt-12 stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="payload-compaction-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <FileCode2 size={13} aria-hidden="true" />
            <span>Optimize Lab · Structural Token Slimming</span>
          </div>
          <h2
            id="payload-compaction-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Payload Format Compaction Diff (JSON · YAML · CSV · TOON)
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Paste any API response or tool-call JSON to measure structural punctuation bloat across
            five formats — runs 100% locally in your browser.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {Object.entries(PAYLOAD_PRESETS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRawJson(preset.json)}
              className="secondary-action whitespace-nowrap py-1.5 px-3 text-xs"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            disabled={maxSavingsUsd <= 0}
            onClick={handleAddToTray}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            {added ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{added ? "Added to Tray" : "Add Savings to Tray"}</span>
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-5">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Source JSON Payload
            <textarea
              rows={9}
              value={rawJson}
              onChange={(e) => setRawJson(e.target.value)}
              className="rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Monthly Calls
              <input
                type="number"
                min={0}
                value={monthlyCalls}
                onChange={(e) => setMonthlyCalls(Math.max(0, Number(e.target.value)))}
                className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
              />
            </label>
            <label className="grid gap-1 text-xs font-medium text-muted-foreground">
              Input Rate ($/1M tok)
              <input
                type="number"
                min={0}
                step={0.1}
                value={inputPricePerMtok}
                onChange={(e) => setInputPricePerMtok(Math.max(0, Number(e.target.value)))}
                className="rounded-md border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-sm text-foreground"
              />
            </label>
          </div>
          {!report.ok && (
            <p className="m-0 rounded-lg border border-risk/40 bg-risk/10 p-3 text-xs text-risk">
              {report.error}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-4 lg:col-span-7">
          {report.ok && (
            <>
              <div className="grid gap-2.5 sm:grid-cols-3 tabular-nums">
                <div className="rounded-lg border border-border bg-surface-1 p-3">
                  <div className="text-xs text-muted-foreground">Pretty JSON Baseline</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-foreground">
                    {prettyFormat?.estimatedTokens} tok
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatMoney(prettyFormat?.monthlyCostUsd ?? 0)}/mo
                  </div>
                </div>
                <div className="rounded-lg border border-saving/40 bg-saving/10 p-3">
                  <div className="text-xs text-saving">Leanest Format</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-saving">
                    {report.bestFormat?.label}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {report.bestFormat?.estimatedTokens} tok (-
                    {report.bestFormat?.savingsVsPrettyPct.toFixed(1)}%)
                  </div>
                </div>
                <div className="rounded-lg border border-money/40 bg-money-fill p-3">
                  <div className="text-xs text-money-text">Max Monthly Savings</div>
                  <div className="mt-1 font-mono text-lg font-semibold text-money-text">
                    {formatMoney(maxSavingsUsd)}/mo
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {formatMoney(maxSavingsUsd * 12)}/yr run-rate
                  </div>
                </div>
              </div>

              <div className="h-[190px] rounded-lg border border-border bg-surface-1 p-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid stroke={t.grid} vertical={false} />
                    <XAxis dataKey="format" stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                    <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 11 }} />
                    <Tooltip contentStyle={t.tooltip} />
                    <Bar dataKey="Tokens" name="Est. Tokens / Payload" fill={t.saving} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-lg border border-border bg-surface-1 p-3">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {report.formats.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setSelectedId(f.id)}
                        className={`filter-tab text-xs py-1 px-2.5 ${
                          selectedFormat?.id === f.id ? "active" : ""
                        }`}
                      >
                        {f.label.replace(" (Baseline)", "")}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-foreground hover:border-primary/50"
                  >
                    {copied ? (
                      <Check size={12} className="text-saving" aria-hidden="true" />
                    ) : (
                      <Copy size={12} aria-hidden="true" />
                    )}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <pre className="m-0 max-h-40 overflow-auto rounded-md border border-border bg-card p-3 font-mono text-xs text-foreground">
                  <code>{selectedFormat?.output}</code>
                </pre>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

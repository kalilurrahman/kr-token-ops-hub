import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Copy, Lock, RotateCcw, ShieldAlert, ShieldCheck } from "lucide-react";
import { SAMPLE_RISKY_PROMPT, scanAndSanitizePrompt } from "@/lib/prompt-sanitizer";
import { createPromptHandoffSearch } from "@/lib/prompt-handoff";

const CATEGORY_LABEL: Record<"secret" | "pii" | "cost-injection", string> = {
  secret: "Secret Leak",
  pii: "PII Exposure",
  "cost-injection": "Cost Injection",
};

export function PromptSanitizerPanel() {
  const [rawPrompt, setRawPrompt] = useState<string>(SAMPLE_RISKY_PROMPT);
  const [copiedSanitized, setCopiedSanitized] = useState(false);

  const report = useMemo(() => scanAndSanitizePrompt(rawPrompt), [rawPrompt]);

  const handleCopySanitized = async () => {
    try {
      await navigator.clipboard.writeText(report.sanitizedText);
      setCopiedSanitized(true);
      setTimeout(() => setCopiedSanitized(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const riskToneClass =
    report.riskScore >= 60
      ? "border-risk/40 bg-risk/10 text-risk"
      : report.riskScore > 0
        ? "border-money/40 bg-money-fill text-money-text"
        : "border-saving/40 bg-saving/10 text-saving";

  return (
    <section
      id="prompt-sanitizer"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="prompt-sanitizer-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Lock size={13} aria-hidden="true" />
            <span>Zero-Upload Browser DLP &amp; Adversarial Defense</span>
          </div>
          <h2 id="prompt-sanitizer-heading" className="mt-1 text-xl font-semibold text-foreground">
            Prompt PII, Secret Leak &amp; Cost-Injection Sanitizer
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Detects AWS/LLM keys, JWTs, customer PII, and Denial-of-Wallet prompt overrides locally
            in memory, then outputs a redacted prompt ready for safe execution or cache-prefix
            linting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRawPrompt(SAMPLE_RISKY_PROMPT)}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Load Sample Risky Prompt</span>
          </button>
          <button
            type="button"
            onClick={() => setRawPrompt("")}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <span>Clear</span>
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-4 tabular-nums">
        <div className={`rounded-lg border p-3.5 ${riskToneClass}`}>
          <div className="text-xs opacity-90">Prompt Risk Score</div>
          <div className="mt-1 font-mono text-2xl font-semibold">{report.riskScore}/100</div>
          <div className="mt-0.5 text-xs opacity-80">
            {report.hasBlockers
              ? "Release Gate: BLOCKED"
              : report.findings.length > 0
                ? "Release Gate: WARN"
                : "Release Gate: CLEAN"}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Critical Secrets / IDs</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-risk">
            {report.criticalCount}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">API keys, PEM blocks, SSNs</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">High Severity (PII / DoW)</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-money-text">
            {report.highCount}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">JWTs, cards, injection flood</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3.5">
          <div className="text-xs text-muted-foreground">Medium Warnings</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {report.mediumCount}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">Emails &amp; recursive loops</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <label
            htmlFor="raw-sanitizer-prompt"
            className="text-xs font-medium text-muted-foreground"
          >
            Untrusted System Prompt, Context, or Tool Input
          </label>
          <textarea
            id="raw-sanitizer-prompt"
            rows={10}
            value={rawPrompt}
            onChange={(e) => setRawPrompt(e.target.value)}
            spellCheck={false}
            className="w-full rounded-lg border border-border bg-surface-1 p-3 font-mono text-xs text-foreground"
            placeholder="Paste any system prompt, few-shot example, or tool output to scan locally..."
          />
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Sanitized &amp; Redacted Output
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopySanitized()}
                className="secondary-action whitespace-nowrap text-xs"
              >
                {copiedSanitized ? (
                  <Check size={13} className="text-saving" aria-hidden="true" />
                ) : (
                  <Copy size={13} aria-hidden="true" />
                )}
                <span>{copiedSanitized ? "Copied" : "Copy Sanitized"}</span>
              </button>
              <Link
                to="/governance"
                search={{ tab: "linter", ...createPromptHandoffSearch(report.sanitizedText) }}
                className="secondary-action whitespace-nowrap text-xs"
              >
                <span>Lint Sanitized Prompt</span>
                <ArrowRight size={12} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <pre className="min-h-[224px] w-full overflow-auto whitespace-pre-wrap rounded-lg border border-saving/40 bg-saving/5 p-3 font-mono text-xs text-foreground">
            {report.sanitizedText || "Sanitized output appears here..."}
          </pre>
        </div>
      </div>

      {report.findings.length === 0 ? (
        <div className="flex items-center gap-2 rounded-lg border border-saving/40 bg-saving/10 p-4 text-sm text-saving">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>No secrets, customer PII, or Denial-of-Wallet injections detected.</span>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="border-b border-border bg-surface-1 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Severity</th>
                <th className="px-3 py-2 font-medium">Category</th>
                <th className="px-3 py-2 font-medium">Rule Match</th>
                <th className="px-3 py-2 font-medium">Line</th>
                <th className="px-3 py-2 font-medium">Masked Preview</th>
                <th className="px-3 py-2 font-medium">Recommended Mitigation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {report.findings.map((finding) => (
                <tr key={finding.id} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                        finding.severity === "critical"
                          ? "border-risk/40 bg-risk/10 text-risk"
                          : finding.severity === "high"
                            ? "border-money/40 bg-money-fill text-money-text"
                            : "border-border bg-surface-1 text-foreground"
                      }`}
                    >
                      <ShieldAlert size={11} aria-hidden="true" />
                      {finding.severity}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium text-foreground">
                    {CATEGORY_LABEL[finding.category]}
                  </td>
                  <td className="px-3 py-2 font-medium text-foreground">{finding.label}</td>
                  <td className="px-3 py-2 font-mono text-muted-foreground">L{finding.line}</td>
                  <td className="px-3 py-2 font-mono text-risk">{finding.maskedMatch}</td>
                  <td className="px-3 py-2 text-muted-foreground">{finding.remediation}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

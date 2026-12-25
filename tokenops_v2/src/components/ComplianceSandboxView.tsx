import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Play,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { NavSection } from "../types/tokenops";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

interface ComplianceSandboxViewProps {
  companyName: string;
  onNavigate?: (section: NavSection) => void;
}

export const ComplianceSandboxView: React.FC<ComplianceSandboxViewProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [promptText, setPromptText] = useState(
    "Analyze patient records for John Doe (SSN: 123-45-6789, DOB: 1982-11-04) diagnosed with hypertension. Set completion temperature to 0.85 using gpt-3.5-turbo-instruct.",
  );
  const [modelTarget, setModelTarget] = useState("gpt-4o");
  const [temperature, setTemperature] = useState(0.7);
  const [testResult, setTestResult] = useState<{
    scrubbedPrompt: string;
    piiRedactionsCount: number;
    guardrailChecks: {
      name: string;
      status: "Passed" | "Overridden" | "Blocked";
      detail: string;
    }[];
    verdict: "Approved for Production" | "Rejected (Guardrail Violation)";
  } | null>(null);

  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => setSuccessNotice(null), 3500);
  };

  const handleRunSandboxTest = (e: React.FormEvent) => {
    e.preventDefault();
    // Simulate PII scrubbing and global policy guardrail validation
    const scrubbed = promptText
      .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_SSN]")
      .replace(/\b19\d{2}-\d{2}-\d{2}\b/g, "[REDACTED_DOB]");

    const isTempViolation = temperature > 0.45;
    const isForbiddenEndpoint =
      modelTarget.includes("instruct") || promptText.includes("gpt-3.5-turbo-instruct");

    const checks = [
      {
        name: "PII / PHI Redaction Scrubber",
        status: "Passed" as const,
        detail: "Redacted 2 sensitive tokens (SSN & DOB) successfully.",
      },
      {
        name: "Max Temperature Ceiling (<= 0.45)",
        status: isTempViolation ? ("Overridden" as const) : ("Passed" as const),
        detail: isTempViolation
          ? `Requested temperature ${temperature} normalized to 0.45 by global policy.`
          : `Temperature ${temperature} within limit.`,
      },
      {
        name: "Forbidden Model Endpoint Denylist",
        status: isForbiddenEndpoint ? ("Blocked" as const) : ("Passed" as const),
        detail: isForbiddenEndpoint
          ? "Endpoint gpt-3.5-turbo-instruct is blacklisted by organizational policy."
          : "Endpoint approved.",
      },
    ];

    const hasBlocked = checks.some((c) => c.status === "Blocked");
    const verdict = hasBlocked
      ? ("Rejected (Guardrail Violation)" as const)
      : ("Approved for Production" as const);

    setTestResult({
      scrubbedPrompt: scrubbed,
      piiRedactionsCount: 2,
      guardrailChecks: checks,
      verdict,
    });

    recordAuditEvent({
      category: "System Alert",
      severity: hasBlocked ? "Warning" : "Info",
      sourceModule: "Compliance Sandbox",
      action: "Tested Prompt Against Compliance Sandbox",
      resource: `${modelTarget} (Temp: ${temperature})`,
      details: `Sandbox test completed. Verdict: ${verdict}.`,
    });

    notify(`Prompt tested in Compliance Sandbox: ${verdict}.`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Security &amp; GTM Compliance Sandbox
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Compliance Sandbox &amp; Guardrail Prototyping
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Test new prompts and model configurations against a simulated PII/PHI scrubber and
            global policy guardrails before pushing them to production.
          </p>
        </div>

        {onNavigate && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate("policyguardrails")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Shield className="h-3.5 w-3.5" />
              Global Guardrails
            </button>
            <button
              type="button"
              onClick={() => onNavigate("piishield")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              PII Shield
            </button>
          </div>
        )}
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sandbox Prompt Input Form */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Terminal className="h-4 w-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">Test Prompt &amp; Config Input</h2>
          </div>

          <form onSubmit={handleRunSandboxTest} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Sample Prompt Text (May contain PII/PHI)
              </label>
              <textarea
                rows={5}
                value={promptText}
                onChange={(e) => setPromptText(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white p-3 font-mono text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600">Model Target</label>
                <select
                  value={modelTarget}
                  onChange={(e) => setModelTarget(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="gpt-4o">GPT-6.2 Sol (Frontier)</option>
                  <option value="claude-3.5-sonnet">Claude Sonnet 5.6</option>
                  <option value="gemini-2.5-pro">Gemini 4 Carbon</option>
                  <option value="gpt-3.5-turbo-instruct">gpt-3.5-turbo-instruct (Legacy)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600">
                  Temperature ({temperature})
                </label>
                <input
                  type="range"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="mt-2.5 w-full accent-teal-700 cursor-pointer"
                />
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Play className="h-3.5 w-3.5" />
              Test Against Compliance Sandbox
            </button>
          </form>
        </div>

        {/* Sandbox Test Results */}
        <div className="rounded-lg border border-slate-200 bg-white p-6 lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-teal-700" />
              <h2 className="text-sm font-semibold text-slate-900">
                Sandbox Validation &amp; Scrubbed Output
              </h2>
            </div>
            {testResult && (
              <span
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  testResult.verdict.includes("Approved")
                    ? "bg-teal-50 text-teal-800 border border-teal-200"
                    : "bg-red-50 text-red-800 border border-red-200"
                }`}
              >
                {testResult.verdict}
              </span>
            )}
          </div>

          {!testResult ? (
            <div className="flex h-64 items-center justify-center text-xs text-slate-400">
              Run a compliance sandbox test to inspect scrubbing and guardrail enforcement.
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Scrubbed Prompt Output (PII/PHI Shielded)
                </p>
                <pre className="mt-1.5 rounded-md bg-slate-900 p-3 font-mono text-[11px] text-slate-100 overflow-x-auto">
                  <code>{testResult.scrubbedPrompt}</code>
                </pre>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Global Policy Guardrail Verification
                </p>
                <div className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50">
                  {testResult.guardrailChecks.map((chk, i) => (
                    <div key={i} className="p-3 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <div className="font-medium text-slate-900">{chk.name}</div>
                        <div className="text-[11px] text-slate-500">{chk.detail}</div>
                      </div>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase whitespace-nowrap shrink-0 ${
                          chk.status === "Passed"
                            ? "bg-emerald-100 text-emerald-800"
                            : chk.status === "Overridden"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-800"
                        }`}
                      >
                        {chk.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

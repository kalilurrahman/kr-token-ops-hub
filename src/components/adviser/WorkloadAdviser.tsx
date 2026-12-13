import { useState } from "react";
import type { ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BrainCircuit, LoaderCircle, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { recommendWorkload } from "@/lib/workload-adviser.functions";
import { renderAdviceMarkdown } from "@/lib/advice-markdown";
import { AdviserSignIn, useSupabaseUser } from "./AdviserSignIn";
import { adviserOptions } from "./adviser-options";
import { TraceTrackerHandoff } from "./TraceTrackerHandoff";

const ADVISER_SIGN_IN_ERROR =
  "Your sign-in could not be verified. Sign in again to use the adviser.";

function AdviserSection({ children }: { children: ReactNode }) {
  return (
    <section
      className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 shadow-[var(--shadow)]"
      aria-labelledby="adviser-title"
    >
      <div className="mb-5 flex items-start gap-3">
        <BrainCircuit className="mt-1 shrink-0 text-[var(--blue)]" />
        <div>
          <p className="eyebrow">AI workload adviser</p>
          <h2 id="adviser-title">Ask TokenOps</h2>
          <p className="m-0 text-[var(--muted)]">
            Describe a real workload to receive a model portfolio, routing policy, and cost controls
            grounded in the current briefings.
          </p>
        </div>
      </div>
      {children}
    </section>
  );
}

export function WorkloadAdviser({ currentBriefing }: { currentBriefing: string }) {
  const { signedIn, email } = useSupabaseUser();
  const recommend = useServerFn(recommendWorkload);
  const [workload, setWorkload] = useState("");
  const [volume, setVolume] = useState<(typeof adviserOptions.volume)[number][0]>("moderate");
  const [contextSize, setContextSize] =
    useState<(typeof adviserOptions.contextSize)[number][0]>("medium");
  const [latency, setLatency] = useState<(typeof adviserOptions.latency)[number][0]>("seconds");
  const [risk, setRisk] = useState<(typeof adviserOptions.risk)[number][0]>("medium");
  const [priority, setPriority] = useState<(typeof adviserOptions.priority)[number][0]>("balanced");
  const [advice, setAdvice] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [trace, setTrace] = useState("");
  const [lastMode, setLastMode] = useState<"portfolio" | "strategies" | "trace">("portfolio");

  const loadTrace = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 60000) {
      setError("Trace files must be under 60 KB. Trim the run or keep the most expensive turns.");
      return;
    }
    setTrace(await file.text());
  };

  const submit = async (mode: "portfolio" | "strategies" | "trace") => {
    if (mode === "trace" && trace.trim().length < 50) {
      setError("Upload or paste an agent-run trace (at least 50 characters).");
      return;
    }
    if (workload.trim().length < 20) {
      setError("Describe the workload in at least 20 characters.");
      return;
    }
    setLoading(true);
    setAdvice("");
    setError("");
    try {
      const result = await recommend({
        data: {
          workload,
          volume,
          contextSize,
          latency,
          risk,
          priority,
          currentBriefing,
          mode,
          ...(mode === "trace" ? { trace } : {}),
        },
      });
      setAdvice(result.advice);
      setLastMode(mode);
    } catch (caught) {
      const message =
        caught instanceof Error ? caught.message : "The recommendation could not be generated.";
      setError(message.startsWith("Unauthorized") ? ADVISER_SIGN_IN_ERROR : message);
    } finally {
      setLoading(false);
    }
  };

  if (!signedIn)
    return (
      <AdviserSection>
        <AdviserSignIn />
      </AdviserSection>
    );

  return (
    <AdviserSection>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-[var(--muted)]">
        <span className="min-w-0 break-all">
          Signed in{email ? " as " : ""}
          {email && <strong className="text-[var(--ink)]">{email}</strong>}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void supabase.auth.signOut()}
        >
          <LogOut aria-hidden="true" /> Sign out
        </Button>
      </div>
      <label className="grid gap-2 font-semibold text-[var(--ink)]">
        Workload description
        <textarea
          className="min-h-32 rounded-md p-3 font-normal"
          value={workload}
          onChange={(event) => setWorkload(event.target.value)}
          maxLength={4000}
          placeholder="Example: Review 20,000 support conversations monthly, classify themes, draft summaries, and escalate regulated cases for human review."
        />
      </label>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <AdviserSelect
          label="Monthly volume"
          value={volume}
          options={adviserOptions.volume}
          onChange={(value) => setVolume(value as typeof volume)}
        />
        <AdviserSelect
          label="Context size"
          value={contextSize}
          options={adviserOptions.contextSize}
          onChange={(value) => setContextSize(value as typeof contextSize)}
        />
        <AdviserSelect
          label="Latency"
          value={latency}
          options={adviserOptions.latency}
          onChange={(value) => setLatency(value as typeof latency)}
        />
        <AdviserSelect
          label="Risk"
          value={risk}
          options={adviserOptions.risk}
          onChange={(value) => setRisk(value as typeof risk)}
        />
        <AdviserSelect
          label="Priority"
          value={priority}
          options={adviserOptions.priority}
          onChange={(value) => setPriority(value as typeof priority)}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={() => void submit("portfolio")} disabled={loading}>
          {loading ? <LoaderCircle className="animate-spin" /> : <BrainCircuit />}{" "}
          {loading ? "Analysing workload" : "Recommend a strategy"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => void submit("strategies")}
          disabled={loading}
        >
          Compare optimization strategies
        </Button>
      </div>
      <div className="mt-6 grid gap-2">
        <label className="grid gap-2 font-semibold text-[var(--ink)]">
          Agent-run trace (JSON, JSONL or text log, up to 60 KB)
          <input
            type="file"
            accept=".json,.jsonl,.txt,.log,.md"
            onChange={(event) => void loadTrace(event.target.files?.[0])}
          />
        </label>
        <textarea
          aria-label="Agent-run trace"
          className="min-h-28 rounded-md p-3 font-mono text-sm"
          value={trace}
          onChange={(event) => setTrace(event.target.value)}
          maxLength={60000}
          placeholder="Or paste turns, tool calls and token usage here. Remove secrets and personal data first."
        />
        <p className="text-xs text-[var(--muted)]">
          The trace is sent to the AI model for this analysis only and is not stored.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          onClick={() => void submit("trace")}
          disabled={loading}
        >
          Find token waste in trace
        </Button>
        <span className="text-xs text-[var(--muted)]">
          AI-assisted guidance; validate with provider terms and controlled evaluation.
        </span>
      </div>
      {error && (
        <p
          className="mt-4 rounded-md border border-[var(--line)] p-3 text-[var(--red)]"
          role="alert"
        >
          {error}
        </p>
      )}
      {advice && (
        <>
          <div
            className="guide advice-output mt-5 rounded-md border border-[var(--line)] p-5"
            aria-live="polite"
            dangerouslySetInnerHTML={{ __html: renderAdviceMarkdown(advice) }}
          />
          {lastMode === "trace" && (
            <TraceTrackerHandoff
              trace={trace}
              advice={advice}
              workload={workload}
              currentBriefing={currentBriefing}
            />
          )}
        </>
      )}
    </AdviserSection>
  );
}

function AdviserSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<readonly [string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-[var(--ink)]">
      {label}
      <select
        className="min-h-11 rounded-md px-3 font-normal"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([optionValue, optionLabel]) => (
          <option value={optionValue} key={optionValue}>
            {optionLabel}
          </option>
        ))}
      </select>
    </label>
  );
}

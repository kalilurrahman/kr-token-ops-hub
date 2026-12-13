import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChartLine, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { extractTraceUsage } from "@/lib/trace-usage";
import { createEmptyTokenRun } from "@/lib/token-tracker";
import { saveTraceDraft } from "@/lib/token-tracker-storage";

export function TraceTrackerHandoff({
  trace,
  advice,
  workload,
  currentBriefing,
}: {
  trace: string;
  advice: string;
  workload: string;
  currentBriefing: string;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const openTracker = async () => {
    setBusy(true);
    setError("");
    try {
      const usage = extractTraceUsage(trace);
      const draft = {
        ...createEmptyTokenRun(),
        id: crypto.randomUUID(),
        name: `${currentBriefing} trace review`,
        workload: workload.trim(),
        actual: usage ?? { input: 0, cachedInput: 0, output: 0 },
        findings: advice,
        source: "trace-adviser" as const,
      };
      await saveTraceDraft(draft);
      await navigate({ to: "/token-tracker", search: { draft: draft.id } });
    } catch {
      setError("The findings could not be handed off. Check that browser storage is available.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-4">
      <Button type="button" variant="outline" onClick={() => void openTracker()} disabled={busy}>
        {busy ? <LoaderCircle className="animate-spin" /> : <ChartLine />}
        {busy ? "Opening tracker" : "Log this run and findings"}
      </Button>
      <span className="text-xs text-[var(--muted)]">
        Detected usage and findings are carried over; the raw trace is not saved. Add the baseline
        to measure savings.
      </span>
      {error && (
        <p role="alert" className="m-0 w-full text-[var(--red)]">
          {error}
        </p>
      )}
    </div>
  );
}

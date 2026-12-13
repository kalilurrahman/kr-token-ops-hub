import { useState } from "react";
import { getWorkloadBaseline } from "@/lib/token-tracker-storage";
import { EMPTY_USAGE, previousRunBaseline } from "@/lib/token-tracker";
import type { BaselineMode, TokenRun } from "@/types/token-tracker.types";
import { NumberField, UsageFields } from "./TokenRunFields";

export function BaselineSection({
  run,
  runs,
  onChange,
}: {
  run: TokenRun;
  runs: TokenRun[];
  onChange: (run: TokenRun) => void;
}) {
  const [notice, setNotice] = useState("");
  const mode = run.baselineMode ?? "per-run";
  const previousRuns = runs
    .filter((candidate) => candidate.id !== run.id && candidate.workload === run.workload.trim())
    .sort((a, b) => b.runDate.localeCompare(a.runDate) || b.createdAt.localeCompare(a.createdAt));

  const applyPrevious = (id: string) => {
    const previous = previousRuns.find((candidate) => candidate.id === id);
    if (!previous) {
      onChange({
        ...run,
        baselineMode: "previous-run",
        baseline: { ...EMPTY_USAGE },
        baselineCostUsd: 0,
        baselineReference: undefined,
      });
      setNotice("Log another run in this workload before using a previous-run baseline.");
      return;
    }
    onChange({ ...run, ...previousRunBaseline(previous) });
    setNotice(`Using actual usage and cost from “${previous.name}” (${previous.runDate}).`);
  };

  const loadFixed = async (currentRun: TokenRun) => {
    const workload = currentRun.workload.trim();
    if (!workload) {
      setNotice("Enter a workload group before loading its fixed baseline.");
      return;
    }
    try {
      const saved = await getWorkloadBaseline(workload);
      onChange({
        ...currentRun,
        baselineMode: "workload",
        baseline: saved ? { ...saved.usage } : { ...EMPTY_USAGE },
        baselineCostUsd: saved?.costUsd ?? 0,
        baselineReference: workload,
      });
      setNotice(
        saved
          ? `Loaded the fixed baseline saved for ${workload}.`
          : `No fixed baseline exists for ${workload} yet. Enter one below; saving this run will reuse it later.`,
      );
    } catch {
      setNotice("The fixed workload baseline could not be loaded from this device.");
    }
  };

  const changeMode = (next: BaselineMode) => {
    if (next === "previous-run") {
      applyPrevious(previousRuns[0]?.id ?? "");
    } else if (next === "workload") {
      void loadFixed({ ...run, baselineMode: next });
    } else {
      onChange({ ...run, baselineMode: next, baselineReference: undefined });
      setNotice("Custom baseline values belong only to this run.");
    }
  };

  return (
    <div className="grid gap-4 rounded-lg border border-[var(--line)] p-4">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="grid gap-2 text-sm font-semibold">
          Savings baseline method
          <select
            className="min-h-11 rounded-md px-3 font-normal"
            value={mode}
            onChange={(event) => changeMode(event.target.value as BaselineMode)}
          >
            <option value="per-run">Custom per-run baseline</option>
            <option value="previous-run">Previous similar run</option>
            <option value="workload">Fixed workload baseline</option>
          </select>
        </label>
        {mode === "previous-run" && (
          <label className="grid gap-2 text-sm font-semibold">
            Previous run in this workload
            <select
              className="min-h-11 rounded-md px-3 font-normal"
              value={run.baselineReference ?? ""}
              onChange={(event) => applyPrevious(event.target.value)}
            >
              {previousRuns.length === 0 && <option value="">No previous run available</option>}
              {previousRuns.map((candidate) => (
                <option value={candidate.id} key={candidate.id}>
                  {candidate.runDate} · {candidate.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {mode === "workload" && (
          <div className="flex items-end">
            <button type="button" className="secondary-action" onClick={() => void loadFixed(run)}>
              Load saved workload baseline
            </button>
          </div>
        )}
      </div>
      <p className="m-0 text-sm text-[var(--muted)]">
        {mode === "per-run" &&
          "Enter a measured or estimated unoptimized comparator specific to this run."}
        {mode === "previous-run" &&
          "Baseline fields are locked to the selected run’s actual tokens and provider cost."}
        {mode === "workload" &&
          "Saving this run creates or updates the reusable baseline for its workload on this device."}
      </p>
      {notice && (
        <p role="status" className="m-0 text-sm text-saving">
          {notice}
        </p>
      )}
      <UsageFields
        title="Comparison baseline"
        usage={run.baseline}
        disabled={mode === "previous-run"}
        onChange={(baseline) => onChange({ ...run, baseline })}
      />
      <NumberField
        label="Baseline provider cost (USD)"
        value={run.baselineCostUsd}
        step={0.000001}
        max={1_000_000_000}
        disabled={mode === "previous-run"}
        onChange={(baselineCostUsd) => onChange({ ...run, baselineCostUsd })}
      />
    </div>
  );
}

import { useState, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { LoaderCircle, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { saveTokenRun } from "@/lib/token-tracker-storage";
import { EMPTY_USAGE, totalTokens } from "@/lib/token-tracker";
import type { TokenRun } from "@/types/token-tracker.types";
import { NumberField, UsageFields } from "./TokenRunFields";
import { BaselineSection } from "./BaselineSection";

export function TokenRunForm({
  initialRun,
  runs,
  onSaved,
  onCancel,
}: {
  initialRun: TokenRun;
  runs: TokenRun[];
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const { profile, formatMoney } = useWorkspace();
  const [run, setRun] = useState(initialRun);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const tokenSavings = totalTokens(run.baseline) - totalTokens(run.actual);
  const costSavings = run.baselineCostUsd - run.actualCostUsd;

  const changeWorkload = (workload: string) => {
    const resetBaseline = (run.baselineMode ?? "per-run") !== "per-run";
    setRun({
      ...run,
      workload,
      ...(resetBaseline
        ? { baseline: { ...EMPTY_USAGE }, baselineCostUsd: 0, baselineReference: undefined }
        : {}),
    });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setSaved(false);
    if (totalTokens(run.actual) <= 0) {
      setError("Enter the actual input or output tokens recorded for this run.");
      return;
    }
    if (totalTokens(run.baseline) <= 0 || run.baselineCostUsd <= 0) {
      setError("Add a token baseline and a baseline provider cost above zero.");
      return;
    }
    if (
      run.actual.cachedInput > run.actual.input ||
      run.baseline.cachedInput > run.baseline.input
    ) {
      setError("Cached input cannot exceed total input tokens.");
      return;
    }
    setBusy(true);
    const now = new Date().toISOString();
    try {
      await saveTokenRun({
        ...run,
        id: run.id || crypto.randomUUID(),
        name: run.name.trim(),
        workload: run.workload.trim(),
        model: run.model.trim(),
        baselineMode: run.baselineMode ?? "per-run",
        baselineReference:
          run.baselineMode === "workload" ? run.workload.trim() : run.baselineReference,
        initiativeId: run.initiativeId?.trim() ? run.initiativeId.trim() : undefined,
        createdAt: run.createdAt || now,
        updatedAt: now,
      });
      setSaved(true);
      onSaved();
    } catch {
      setError("This run could not be saved. Check that browser storage is available.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="calc-card" id="log-run" aria-labelledby="log-run-title">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">
            {run.source === "trace-adviser" ? "Trace adviser handoff" : "New measurement"}
          </p>
          <h2 id="log-run-title">
            {initialRun.id ? "Review and save agent run" : "Log an agent run"}
          </h2>
          <p className="m-0 text-[var(--muted)]">
            Compare actual usage with a custom, previous-run, or fixed workload baseline. Costs are
            your provider charges in USD, including retries or tool-model calls you attribute.
          </p>
        </div>
        {onCancel && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Cancel editing"
            onClick={onCancel}
          >
            <X />
          </Button>
        )}
      </div>
      <form className="grid gap-5" onSubmit={(event) => void submit(event)}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <label className="grid gap-2 text-sm font-semibold">
            Run name
            <input
              className="min-h-11 rounded-md px-3 font-normal"
              value={run.name}
              maxLength={100}
              required
              onChange={(event) => setRun({ ...run, name: event.target.value })}
              placeholder="Support triage after compaction"
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Workload group
            <input
              className="min-h-11 rounded-md px-3 font-normal"
              value={run.workload}
              maxLength={80}
              required
              onChange={(event) => changeWorkload(event.target.value)}
              placeholder="Support triage"
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Run date
            <input
              className="min-h-11 rounded-md px-3 font-mono font-normal"
              type="date"
              value={run.runDate}
              required
              onChange={(event) => setRun({ ...run, runDate: event.target.value })}
            />
          </label>
          <label className="grid gap-2 text-sm font-semibold">
            Model or route (optional)
            <input
              className="min-h-11 rounded-md px-3 font-normal"
              value={run.model}
              maxLength={100}
              onChange={(event) => setRun({ ...run, model: event.target.value })}
              placeholder="Router → Sonnet 5"
            />
          </label>
        </div>
        <UsageFields
          title="Actual run"
          usage={run.actual}
          onChange={(actual) => setRun({ ...run, actual })}
        />
        <NumberField
          label="Actual provider cost (USD)"
          value={run.actualCostUsd}
          step={0.000001}
          max={1_000_000_000}
          onChange={(actualCostUsd) => setRun({ ...run, actualCostUsd })}
        />
        <BaselineSection run={run} runs={runs} onChange={setRun} />
        <label className="grid gap-2 text-sm font-semibold">
          Linked Business Case initiative (optional)
          {profile.businessCaseItems.length > 0 ? (
            <select
              className="min-h-11 rounded-md border border-border bg-surface-1 px-3 font-normal text-foreground"
              value={run.initiativeId ?? ""}
              onChange={(event) =>
                setRun({
                  ...run,
                  initiativeId: event.target.value || undefined,
                })
              }
            >
              <option value="">Unlinked run (general telemetry)</option>
              {profile.businessCaseItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} (projected{" "}
                  {formatMoney(item.monthlyImpactUsd, { maximumFractionDigits: 0 })}/mo)
                </option>
              ))}
            </select>
          ) : (
            <span className="text-xs font-normal text-muted-foreground">
              No initiatives in your Business Case Tray yet. Add one from{" "}
              <Link
                to="/calculator"
                className="font-semibold text-money-text underline-offset-4 hover:underline"
              >
                Calculators
              </Link>{" "}
              or{" "}
              <Link
                to="/studio"
                search={{ section: "overview" }}
                className="font-semibold text-money-text underline-offset-4 hover:underline"
              >
                Ops Studio
              </Link>{" "}
              to track projected vs realized ROI.
            </span>
          )}
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Controls applied (optional)
          <input
            className="min-h-11 rounded-md px-3 font-normal"
            value={run.controls}
            maxLength={300}
            onChange={(event) => setRun({ ...run, controls: event.target.value })}
            placeholder="Tool-result trimming, prompt caching, 12-turn budget"
          />
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Findings and measurement notes (optional)
          <textarea
            className="min-h-32 rounded-md p-3 font-normal"
            value={run.findings}
            maxLength={60000}
            onChange={(event) => setRun({ ...run, findings: event.target.value })}
            placeholder="Evidence, adviser findings, quality checks, and what to change next."
          />
        </label>
        <div
          className="grid gap-3 rounded-lg bg-[var(--surface-2)] p-4 sm:grid-cols-2"
          aria-live="polite"
        >
          <p className="m-0">
            Token savings:{" "}
            <strong className={`to-metric ${tokenSavings >= 0 ? "text-saving" : "text-risk"}`}>
              {tokenSavings.toLocaleString()}
            </strong>
          </p>
          <p className="m-0">
            Cost savings:{" "}
            <strong className={`to-metric ${costSavings >= 0 ? "text-saving" : "text-risk"}`}>
              ${costSavings.toLocaleString(undefined, { maximumFractionDigits: 6 })}
            </strong>
          </p>
        </div>
        {error && (
          <p role="alert" className="m-0 text-[var(--red)]">
            {error}
          </p>
        )}
        {saved && (
          <p role="status" className="m-0 text-saving">
            Run saved privately on this device.
          </p>
        )}
        <Button type="submit" className="w-fit" disabled={busy}>
          {busy ? <LoaderCircle className="animate-spin" /> : <Save />}{" "}
          {busy ? "Saving run" : "Save run"}
        </Button>
      </form>
    </section>
  );
}

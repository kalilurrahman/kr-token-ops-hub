import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TokenRunForm } from "@/components/tracker/TokenRunForm";
import { TrackerDashboard } from "@/components/tracker/TrackerDashboard";
import { TokenRunHistory } from "@/components/tracker/TokenRunHistory";
import { UsageImportPanel } from "@/components/tracker/UsageImportPanel";
import { FocusChargebackPanel } from "@/components/tracker/FocusChargebackPanel";
import { InvoiceReconcilerPanel } from "@/components/tracker/InvoiceReconcilerPanel";
import { createEmptyTokenRun, tokenRunsToCsv } from "@/lib/token-tracker";
import {
  deleteTokenRun,
  getTraceDraft,
  listTokenRuns,
  TOKEN_TRACKER_CHANGED,
} from "@/lib/token-tracker-storage";
import type { TokenRun } from "@/types/token-tracker.types";

export const Route = createFileRoute("/token-tracker")({
  validateSearch: (search: Record<string, unknown>): { draft?: string } => ({
    ...(typeof search.draft === "string" ? { draft: search.draft } : {}),
  }),
  component: TokenTrackerPage,
  head: () => ({
    meta: [
      { title: "My agent run and token savings tracker — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Log your own agent runs, compare actual tokens and costs with custom, previous-run, or fixed workload baselines, and track savings privately on your device.",
      },
      { property: "og:title", content: "My agent run and token savings tracker — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Turn agent usage and trace-adviser findings into an auditable, private record of token and cost savings over time.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function TokenTrackerPage() {
  const { draft } = Route.useSearch();
  const navigate = useNavigate();
  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [formRun, setFormRun] = useState<TokenRun>(() => createEmptyTokenRun());
  const [range, setRange] = useState<"all" | "30" | "90">("all");
  const [workload, setWorkload] = useState("all");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    try {
      setRuns(await listTokenRuns());
      setError("");
    } catch {
      setError("Your saved runs could not be loaded. Check that browser storage is available.");
    }
  }, []);

  useEffect(() => {
    void refresh();
    window.addEventListener(TOKEN_TRACKER_CHANGED, refresh);
    return () => window.removeEventListener(TOKEN_TRACKER_CHANGED, refresh);
  }, [refresh]);

  useEffect(() => {
    if (!draft) return;
    void getTraceDraft(draft)
      .then((imported) => {
        if (!imported) {
          setError("That trace handoff is unavailable or has already been saved.");
          return;
        }
        setFormRun(imported);
        setNotice(
          "Trace findings imported. Review the detected usage, then add actual cost and an unoptimized baseline before saving.",
        );
        document.getElementById("log-run")?.scrollIntoView({ block: "start" });
      })
      .catch(() => setError("The trace handoff could not be opened."));
  }, [draft]);

  const workloads = useMemo(
    () => [...new Set(runs.map((run) => run.workload))].sort((a, b) => a.localeCompare(b)),
    [runs],
  );
  const filteredRuns = useMemo(() => {
    const cutoff = range === "all" ? null : Date.now() - Number(range) * 86_400_000;
    return runs.filter((run) => {
      const inRange = cutoff === null || Date.parse(`${run.runDate}T23:59:59Z`) >= cutoff;
      return inRange && (workload === "all" || run.workload === workload);
    });
  }, [range, runs, workload]);

  const editRun = (run: TokenRun) => {
    setFormRun({ ...run, actual: { ...run.actual }, baseline: { ...run.baseline } });
    setNotice("");
    document.getElementById("log-run")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const removeRun = async (run: TokenRun) => {
    if (!window.confirm(`Delete “${run.name}” from this device?`)) return;
    try {
      await deleteTokenRun(run.id);
      if (formRun.id === run.id) setFormRun(createEmptyTokenRun());
    } catch {
      setError("The run could not be deleted.");
    }
  };

  const exportCsv = () => {
    const blob = new Blob([tokenRunsToCsv(filteredRuns)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `tokenops-runs-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="stack min-w-0">
      <div className="page-heading">
        <p className="eyebrow">Your measurements, not sample data</p>
        <h1>Agent run tracker</h1>
        <p>
          Log actual token usage and provider cost against a custom per-run, previous similar run,
          or reusable fixed workload baseline. See savings accumulate, preserve trace-adviser
          findings, and spot optimizations that regress.
        </p>
        <p className="badge w-fit">
          <ShieldCheck size={15} aria-hidden="true" /> Private on this device · no account or cloud
          sync
        </p>
      </div>

      {notice && (
        <p
          role="status"
          className="m-0 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 text-saving"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 text-[var(--red)]"
        >
          {error}
        </p>
      )}

      <UsageImportPanel
        onImported={(_count, message) => {
          setNotice(message);
          void refresh();
        }}
        onPrefillRun={(run) => {
          setFormRun(run);
          setNotice(
            "Trace totals prefilled below. Review the cost and baseline, then save to your device.",
          );
          document
            .getElementById("log-run")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }}
      />

      <TokenRunForm
        key={`${formRun.id || "new"}-${formRun.updatedAt}`}
        initialRun={formRun}
        runs={runs}
        onSaved={() => {
          setNotice("Run saved. Its token and cost savings now appear below.");
          setFormRun(createEmptyTokenRun());
          if (draft)
            void navigate({ to: "/token-tracker", search: { draft: undefined }, replace: true });
        }}
        onCancel={formRun.id ? () => setFormRun(createEmptyTokenRun()) : undefined}
      />

      <div className="flex flex-col gap-4 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 xl:flex-row xl:items-end">
        <div className="flex flex-wrap gap-2" aria-label="Filter run date range">
          {(
            [
              ["all", "All time"],
              ["30", "Last 30 days"],
              ["90", "Last 90 days"],
            ] as const
          ).map(([value, label]) => (
            <button
              type="button"
              key={value}
              className={`filter-tab ${range === value ? "active" : ""}`}
              aria-pressed={range === value}
              onClick={() => setRange(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="grid gap-2 text-sm font-semibold xl:ml-auto">
          Workload
          <select
            aria-label="Filter by workload"
            className="min-h-11 rounded-md px-3 font-normal"
            value={workload}
            onChange={(event) => setWorkload(event.target.value)}
          >
            <option value="all">All workloads</option>
            {workloads.map((item) => (
              <option value={item} key={item}>
                {item}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          variant="outline"
          onClick={exportCsv}
          disabled={filteredRuns.length === 0}
        >
          <Download /> Export filtered CSV
        </Button>
      </div>

      {runs.length === 0 ? (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6">
          <h2>No runs logged yet</h2>
          <p className="text-[var(--muted)]">
            Use the form above, or open a model or technique briefing, analyze a trace, and choose
            “Log this run and findings”.
          </p>
          <Link to="/library" className="secondary-action w-fit">
            Open the library
          </Link>
        </div>
      ) : (
        <>
          <TrackerDashboard runs={filteredRuns} />
          <TokenRunHistory
            runs={filteredRuns}
            onEdit={editRun}
            onDelete={(run) => void removeRun(run)}
          />
        </>
      )}

      <InvoiceReconcilerPanel runs={filteredRuns} />
      <FocusChargebackPanel runs={filteredRuns} />
    </section>
  );
}

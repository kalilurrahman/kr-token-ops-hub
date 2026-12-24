import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Database,
  Download,
  FileSpreadsheet,
  History,
  Scale,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { TokenRunForm } from "@/components/tracker/TokenRunForm";
import { TrackerDashboard } from "@/components/tracker/TrackerDashboard";
import { TokenRunHistory } from "@/components/tracker/TokenRunHistory";
import { UsageImportPanel } from "@/components/tracker/UsageImportPanel";
import { TraceWaterfallDebugger } from "@/components/tracker/TraceWaterfallDebugger";
import { FocusChargebackPanel } from "@/components/tracker/FocusChargebackPanel";
import { InvoiceReconcilerPanel } from "@/components/tracker/InvoiceReconcilerPanel";
import { CounterfactualReplayPanel } from "@/components/tracker/CounterfactualReplayPanel";
import { createEmptyTokenRun, summarizeTokenRuns, tokenRunsToCsv } from "@/lib/token-tracker";
import { SAMPLE_COUNTERFACTUAL_RUNS } from "@/lib/counterfactual-replay";
import {
  deleteTokenRun,
  getTraceDraft,
  listTokenRuns,
  saveTokenRun,
  TOKEN_TRACKER_CHANGED,
} from "@/lib/token-tracker-storage";
import type { TokenRun } from "@/types/token-tracker.types";

export type TrackerTab = "overview" | "import" | "replay" | "trace" | "reconcile";

const TRACKER_TABS: readonly { id: TrackerTab; label: string; shortLabel: string }[] = [
  { id: "overview", label: "Overview & Log Run", shortLabel: "Overview" },
  { id: "import", label: "Import CSV/JSON & History", shortLabel: "Import" },
  { id: "replay", label: "Counterfactual Replay", shortLabel: "Replay" },
  { id: "trace", label: "Trace Waterfall Debugger", shortLabel: "Trace Lab" },
  { id: "reconcile", label: "Invoice & FOCUS 1.2", shortLabel: "FOCUS & Bill" },
];

const TRACKER_HASH_TO_TAB: Record<string, TrackerTab> = {
  "log-run": "overview",
  "counterfactual-replay": "replay",
  "trace-debugger": "trace",
  "invoice-reconciler": "reconcile",
  "focus-chargeback-heading": "reconcile",
};

function parseTrackerTab(val: unknown): TrackerTab | undefined {
  if (
    val === "overview" ||
    val === "import" ||
    val === "replay" ||
    val === "trace" ||
    val === "reconcile"
  ) {
    return val;
  }
  return undefined;
}

export const Route = createFileRoute("/token-tracker")({
  validateSearch: (search: Record<string, unknown>): { draft?: string; tab?: TrackerTab } => ({
    ...(typeof search.draft === "string" ? { draft: search.draft } : {}),
    ...(parseTrackerTab(search.tab) ? { tab: parseTrackerTab(search.tab) } : {}),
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
  const { draft, tab: searchTab } = Route.useSearch();
  const navigate = useNavigate();
  const { formatMoney } = useWorkspace();
  const [runs, setRuns] = useState<TokenRun[]>([]);
  const [formRun, setFormRun] = useState<TokenRun>(() => createEmptyTokenRun());
  const [range, setRange] = useState<"all" | "30" | "90">("all");
  const [workload, setWorkload] = useState("all");
  const [activeTab, setActiveTab] = useState<TrackerTab>(searchTab ?? "overview");
  const [loadingSample, setLoadingSample] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (searchTab) setActiveTab(searchTab);
  }, [searchTab]);

  useEffect(() => {
    const syncHash = () => {
      const hashId = window.location.hash.replace(/^#/, "");
      const mapped = TRACKER_HASH_TO_TAB[hashId];
      if (mapped) {
        setActiveTab(mapped);
        window.setTimeout(() => {
          document.getElementById(hashId)?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 80);
      }
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, []);

  const selectTab = (next: TrackerTab) => {
    setActiveTab(next);
    void navigate({
      to: "/token-tracker",
      search: {
        draft,
        tab: next === "overview" ? undefined : next,
      },
      replace: true,
      resetScroll: false,
    });
  };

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
        setActiveTab("overview");
        setFormRun(imported);
        setNotice(
          "Trace findings imported. Review the detected usage, then add actual cost and an unoptimized baseline before saving.",
        );
        window.setTimeout(() => {
          document.getElementById("log-run")?.scrollIntoView({ block: "start" });
        }, 80);
      })
      .catch(() => setError("The trace handoff could not be opened."));
  }, [draft]);

  const handleLoadSampleDataset = async () => {
    setLoadingSample(true);
    setError("");
    try {
      const nowIso = new Date().toISOString();
      for (const sample of SAMPLE_COUNTERFACTUAL_RUNS) {
        await saveTokenRun({
          ...sample,
          id: `sample-fleet-${sample.id}`,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      await refresh();
      setNotice(
        `Loaded ${SAMPLE_COUNTERFACTUAL_RUNS.length} realistic multi-provider runs into device-local IndexedDB. Dashboard Live Mode, Replay, Reconciler, and FOCUS 1.2 export are now active.`,
      );
    } catch {
      setError("Could not write sample dataset to browser IndexedDB.");
    } finally {
      setLoadingSample(false);
    }
  };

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

  const summary = useMemo(() => summarizeTokenRuns(filteredRuns), [filteredRuns]);
  const observedCacheHitPct = useMemo(() => {
    const totalIn = filteredRuns.reduce((s, r) => s + r.actual.input, 0);
    const totalCached = filteredRuns.reduce((s, r) => s + r.actual.cachedInput, 0);
    return totalIn > 0 ? (totalCached / totalIn) * 100 : 0;
  }, [filteredRuns]);

  const editRun = (run: TokenRun) => {
    setActiveTab("overview");
    setFormRun({ ...run, actual: { ...run.actual }, baseline: { ...run.baseline } });
    setNotice("");
    window.setTimeout(() => {
      document.getElementById("log-run")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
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
          or reusable fixed workload baseline. Replay runs against alternate models, debug trace
          waterfalls, reconcile invoices, and export FOCUS 1.2 chargeback privately on your device.
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="badge m-0 w-fit">
            <ShieldCheck size={15} aria-hidden="true" /> Private on this device · zero cloud sync
          </p>
          <button
            type="button"
            disabled={loadingSample}
            onClick={() => void handleLoadSampleDataset()}
            className="secondary-action min-h-10 whitespace-nowrap text-xs"
          >
            <Database size={14} aria-hidden="true" />
            <span>
              {loadingSample
                ? "Loading sample fleet…"
                : `Load Sample Dataset (${SAMPLE_COUNTERFACTUAL_RUNS.length} runs)`}
            </span>
          </button>
          <Button
            type="button"
            variant="outline"
            onClick={exportCsv}
            disabled={filteredRuns.length === 0}
            className="min-h-10 text-xs"
          >
            <Download size={14} aria-hidden="true" /> Export CSV ({filteredRuns.length})
          </Button>
        </div>
      </div>

      {/* Sticky Hub Sub-Navigation (Mobile Dropdown + Scroll Chips, Desktop Tabs) */}
      <div
        className="sticky top-[var(--to-header-h)] z-20 -mx-4 border-y border-border bg-background/95 px-4 py-2.5 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
        role="navigation"
        aria-label="Tracker sections"
      >
        <div className="md:hidden">
          <label className="sr-only" htmlFor="tracker-mobile-jumper">
            Jump to tracker section
          </label>
          <select
            id="tracker-mobile-jumper"
            value={activeTab}
            onChange={(e) => selectTab(e.target.value as TrackerTab)}
            className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground"
          >
            {TRACKER_TABS.map((tab) => (
              <option key={tab.id} value={tab.id}>
                {tab.label}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 md:hidden">
          {TRACKER_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => selectTab(tab.id)}
              className={`min-h-9 shrink-0 rounded-md border px-2.5 text-xs font-semibold whitespace-nowrap ${
                activeTab === tab.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground"
              }`}
            >
              {tab.shortLabel}
            </button>
          ))}
        </div>

        <div className="hidden flex-wrap gap-1.5 md:flex" role="tablist" aria-label="Tracker tabs">
          {TRACKER_TABS.map((tab) => {
            const TabIcon =
              tab.id === "overview"
                ? BarChart3
                : tab.id === "import"
                  ? Upload
                  : tab.id === "replay"
                    ? History
                    : tab.id === "trace"
                      ? Activity
                      : tab.id === "reconcile"
                        ? Scale
                        : FileSpreadsheet;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => selectTab(tab.id)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-surface-1 hover:text-foreground"
                }`}
              >
                <TabIcon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Logged Runs</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
            {summary.runs}
          </div>
          <div className="text-[11px] text-muted-foreground">{workloads.length} workloads</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Actual Net Spend</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-xl">
            {formatMoney(summary.actualCostUsd, { maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-muted-foreground">
            Baseline {formatMoney(summary.baselineCostUsd, { maximumFractionDigits: 2 })}
          </div>
        </div>
        <div className="rounded-xl border border-saving/40 bg-saving/10 p-3">
          <div className="text-[11px] font-medium text-saving">Measured Savings</div>
          <div className="mt-1 font-mono text-lg font-semibold text-saving sm:text-xl">
            {formatMoney(summary.savingsUsd, { maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-saving">
            {summary.savingsPercent !== null
              ? `${summary.savingsPercent.toFixed(1)}% vs baseline`
              : "—"}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Observed Cache Hit</div>
          <div className="mt-1 font-mono text-lg font-semibold text-money-text sm:text-xl">
            {observedCacheHitPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-muted-foreground">
            {summary.actualTokens.toLocaleString()} total tok
          </div>
        </div>
      </div>

      {notice && (
        <p
          role="status"
          className="m-0 rounded-lg border border-saving/40 bg-saving/10 p-3.5 text-xs font-medium text-saving"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-risk/40 bg-risk/10 p-3.5 text-xs font-medium text-risk"
        >
          {error}
        </p>
      )}

      {/* Global range & workload filter bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5 xl:flex-row xl:items-end">
        <div className="flex flex-wrap gap-1.5" aria-label="Filter run date range">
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
              className={`min-h-10 rounded-md border px-3 text-xs font-semibold whitespace-nowrap ${
                range === value
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-surface-1 text-muted-foreground hover:text-foreground"
              }`}
              aria-pressed={range === value}
              onClick={() => setRange(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="grid gap-1 text-xs font-semibold text-muted-foreground xl:ml-auto">
          Workload Filter
          <select
            aria-label="Filter by workload"
            className="min-h-10 rounded-md border border-border bg-surface-1 px-3 text-xs font-medium text-foreground"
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
      </div>

      {activeTab === "overview" && (
        <div className="stack">
          {runs.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-5">
              <div className="max-w-xl">
                <h2 className="text-base font-semibold text-foreground">No runs logged yet</h2>
                <p className="mt-1 m-0 text-sm text-muted-foreground">
                  Load our realistic multi-provider sample dataset in one click to test live charts,
                  counterfactual replay, and FOCUS 1.2 exports — or log your own run below.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={loadingSample}
                  onClick={() => void handleLoadSampleDataset()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 whitespace-nowrap"
                >
                  <Database size={14} aria-hidden="true" />
                  <span>Load Realistic Sample Fleet</span>
                </button>
                <Link to="/library" className="secondary-action min-h-11 whitespace-nowrap text-xs">
                  Open Library
                </Link>
              </div>
            </div>
          ) : (
            <TrackerDashboard runs={filteredRuns} />
          )}

          <TokenRunForm
            key={`${formRun.id || "new"}-${formRun.updatedAt}`}
            initialRun={formRun}
            runs={runs}
            onSaved={() => {
              setNotice("Run saved. Its token and cost savings now appear in your metrics.");
              setFormRun(createEmptyTokenRun());
              if (draft)
                void navigate({
                  to: "/token-tracker",
                  search: { draft: undefined, tab: undefined },
                  replace: true,
                });
            }}
            onCancel={formRun.id ? () => setFormRun(createEmptyTokenRun()) : undefined}
          />

          {runs.length > 0 && (
            <TokenRunHistory
              runs={filteredRuns}
              onEdit={editRun}
              onDelete={(run) => void removeRun(run)}
            />
          )}
        </div>
      )}

      {activeTab === "import" && (
        <div className="stack">
          <UsageImportPanel
            onImported={(_count, message) => {
              setNotice(message);
              void refresh();
            }}
            onPrefillRun={(run) => {
              setFormRun(run);
              setActiveTab("overview");
              setNotice(
                "Trace totals prefilled in the Overview form. Review cost and baseline, then save.",
              );
              window.setTimeout(() => {
                document
                  .getElementById("log-run")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" });
              }, 80);
            }}
          />
          {runs.length > 0 && (
            <TokenRunHistory
              runs={filteredRuns}
              onEdit={editRun}
              onDelete={(run) => void removeRun(run)}
            />
          )}
        </div>
      )}

      {activeTab === "replay" && <CounterfactualReplayPanel runs={filteredRuns} />}

      {activeTab === "trace" && (
        <TraceWaterfallDebugger
          onPrefillRun={(run) => {
            setFormRun(run);
            setActiveTab("overview");
            setNotice(
              "Trace waterfall run prefilled in Overview. Review the cost and baseline, then save.",
            );
            window.setTimeout(() => {
              document
                .getElementById("log-run")
                ?.scrollIntoView({ behavior: "smooth", block: "start" });
            }, 80);
          }}
        />
      )}

      {activeTab === "reconcile" && (
        <div className="stack">
          <InvoiceReconcilerPanel runs={filteredRuns} />
          <FocusChargebackPanel runs={filteredRuns} />
        </div>
      )}
    </section>
  );
}

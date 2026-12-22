import { useEffect, useMemo, useState } from "react";
import { Download, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Snapshot = {
  id: string;
  name: string;
  calculator: string;
  inputs: [string, string][];
  results: [string, string][];
};

function parseSnapshotNumber(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.\-+]/g, "");
  if (!cleaned || cleaned === "-" || cleaned === "+") return null;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatDiffDelta(aRaw: string, bRaw: string): { label: string; changed: boolean } {
  if (aRaw === bRaw) return { label: "No change", changed: false };
  const a = parseSnapshotNumber(aRaw);
  const b = parseSnapshotNumber(bRaw);
  if (a === null || b === null) return { label: "Changed", changed: true };
  const delta = b - a;
  const pct = a !== 0 ? ((delta / Math.abs(a)) * 100).toFixed(1) : null;
  const sign = delta > 0 ? "+" : "";
  const formatted =
    Math.abs(delta) >= 100
      ? Math.round(delta).toLocaleString()
      : Number(delta.toFixed(2)).toString();
  const unit = aRaw.includes("%") ? "%" : "";
  return {
    label: `${sign}${formatted}${unit}${pct !== null ? ` (${sign}${pct}%)` : ""}`,
    changed: delta !== 0,
  };
}

async function storage(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("tokenops-calculator-scenarios", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("snapshots", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function snapshots(change?: Snapshot | string): Promise<Snapshot[]> {
  const db = await storage();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("snapshots", change ? "readwrite" : "readonly");
      const store = transaction.objectStore("snapshots");
      if (typeof change === "string") store.delete(change);
      else if (change) store.put(change);
      const request = store.getAll();
      transaction.oncomplete = () => resolve(request.result as Snapshot[]);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

export function ScenarioComparison() {
  const [saved, setSaved] = useState<Snapshot[]>([]);
  const [options, setOptions] = useState<string[]>([]);
  const [calculator, setCalculator] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    const headings = Array.from(document.querySelectorAll(".calc-card h2")).map(
      (node) => node.textContent ?? "",
    );
    setOptions(["Blended savings", ...headings]);
    setCalculator("Blended savings");
    void snapshots()
      .then(setSaved)
      .catch(() =>
        setError("Device storage is unavailable. Allow site storage to save scenarios."),
      );
  }, []);

  const save = async () => {
    if (!name.trim() || busy) return;
    const root =
      calculator === "Blended savings"
        ? document.querySelector(".calculator-layout")
        : Array.from(document.querySelectorAll(".calc-card")).find(
            (node) => node.querySelector("h2")?.textContent === calculator,
          );
    if (!root) return;
    const inputs: [string, string][] = Array.from(root.querySelectorAll("form label")).map(
      (label) => {
        const field = label.querySelector("input, select");
        const title = Array.from(label.childNodes)
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent)
          .join("")
          .trim();
        const value =
          field instanceof HTMLSelectElement
            ? (field.selectedOptions[0]?.textContent ?? field.value)
            : field instanceof HTMLInputElement
              ? field.value
              : "";
        return [title, value];
      },
    );
    const results: [string, string][] = Array.from(root.querySelectorAll(".row, .metric-row")).map(
      (row) => [
        row.querySelector("span")?.textContent ?? "",
        row.querySelector("strong")?.textContent?.trim() ?? "",
      ],
    );
    setBusy(true);
    setError("");
    try {
      const entry = { id: crypto.randomUUID(), name: name.trim(), calculator, inputs, results };
      setSaved(await snapshots(entry));
      setSelected((current) => [...current, entry.id]);
      setName("");
    } catch {
      setError("Could not save this scenario. Check available device storage.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    try {
      setSaved(await snapshots(id));
      setSelected((current) => current.filter((value) => value !== id));
    } catch {
      setError("Could not delete this saved scenario.");
    }
  };

  const selectedEntries = useMemo(
    () => saved.filter((entry) => selected.includes(entry.id)),
    [saved, selected],
  );

  const pairDiff = useMemo(() => {
    if (selectedEntries.length !== 2) return null;
    const [a, b] = selectedEntries;
    const mapB = new Map(b.results);
    const resultKeys = Array.from(
      new Set([...a.results.map(([k]) => k), ...b.results.map(([k]) => k)]),
    );
    const mapA = new Map(a.results);
    const inputMapA = new Map(a.inputs);
    const inputMapB = new Map(b.inputs);
    const inputKeys = Array.from(
      new Set([...a.inputs.map(([k]) => k), ...b.inputs.map(([k]) => k)]),
    );

    const resultsRows = resultKeys.map((key) => {
      const va = mapA.get(key) ?? "—";
      const vb = mapB.get(key) ?? "—";
      return { key, va, vb, diff: formatDiffDelta(va, vb) };
    });

    const inputRows = inputKeys
      .map((key) => {
        const va = inputMapA.get(key) ?? "—";
        const vb = inputMapB.get(key) ?? "—";
        return { key, va, vb, changed: va !== vb };
      })
      .filter((row) => row.changed);

    return { a, b, resultsRows, inputRows };
  }, [selectedEntries]);

  const exportDiffMarkdown = () => {
    if (!pairDiff) return;
    const lines = [
      `# Scenario Comparison: ${pairDiff.a.name} vs ${pairDiff.b.name}`,
      "",
      `- **Baseline (A):** ${pairDiff.a.name} (${pairDiff.a.calculator})`,
      `- **Candidate (B):** ${pairDiff.b.name} (${pairDiff.b.calculator})`,
      "",
      "## Result Diff",
      "| Metric | Baseline (A) | Candidate (B) | Delta |",
      "| --- | --- | --- | --- |",
      ...pairDiff.resultsRows.map((r) => `| ${r.key} | ${r.va} | ${r.vb} | ${r.diff.label} |`),
      "",
      ...(pairDiff.inputRows.length > 0
        ? [
            "## Changed Inputs",
            "| Input | Baseline (A) | Candidate (B) |",
            "| --- | --- | --- |",
            ...pairDiff.inputRows.map((r) => `| ${r.key} | ${r.va} | ${r.vb} |`),
          ]
        : ["_No differing input labels detected._"]),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `scenario-diff-${pairDiff.a.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="stack" aria-labelledby="scenario-heading">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="scenario-heading">Saved scenario comparison</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Private on this device. Select any two saved snapshots to inspect a side-by-side numeric
            diff and export Markdown.
          </p>
        </div>
        {saved.length >= 2 && selectedEntries.length !== 2 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setSelected([saved[0].id, saved[1].id])}
          >
            Compare first 2 snapshots
          </Button>
        )}
      </div>

      <form
        className="grid gap-4 md:grid-cols-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          Calculator
          <select value={calculator} onChange={(event) => setCalculator(event.target.value)}>
            {options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
        <label>
          Scenario name
          <input
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <Button
          type="submit"
          variant="outline"
          className="self-end"
          disabled={busy || !name.trim()}
        >
          <Save aria-hidden="true" />
          Save current results
        </Button>
      </form>

      {error && <p role="alert">{error}</p>}
      {saved.length === 0 && (
        <p className="text-sm text-muted-foreground">No saved scenarios yet.</p>
      )}

      <div className="flex flex-wrap gap-4">
        {saved.map((entry) => (
          <label key={entry.id} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={selected.includes(entry.id)}
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked
                    ? [...current, entry.id]
                    : current.filter((id) => id !== entry.id),
                )
              }
            />
            <span>
              {entry.name}{" "}
              <span className="text-xs text-muted-foreground">({entry.calculator})</span>
            </span>
          </label>
        ))}
      </div>

      {/* Automatic 2-snapshot numeric diff table */}
      {pairDiff && (
        <div className="rounded-xl border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div>
              <p className="eyebrow mb-0.5">Side-by-Side Diff</p>
              <h3 className="m-0 text-base font-semibold">
                {pairDiff.a.name} vs {pairDiff.b.name}
              </h3>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={exportDiffMarkdown}>
              <Download className="h-3.5 w-3.5" />
              Export diff (.md)
            </Button>
          </div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="bg-surface-2 text-xs text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">Result metric</th>
                  <th className="p-3 font-medium">A: {pairDiff.a.name}</th>
                  <th className="p-3 font-medium">B: {pairDiff.b.name}</th>
                  <th className="p-3 font-medium">Delta (B − A)</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {pairDiff.resultsRows.map((row) => (
                  <tr key={row.key} className="border-t border-border">
                    <td className="p-3 text-muted-foreground">{row.key}</td>
                    <td className="p-3 font-mono">{row.va}</td>
                    <td className="p-3 font-mono">{row.vb}</td>
                    <td
                      className={cn(
                        "p-3 font-mono font-medium",
                        row.diff.changed ? "text-money-text" : "text-muted-foreground",
                      )}
                    >
                      {row.diff.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pairDiff.inputRows.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-semibold text-muted-foreground">Changed inputs</p>
              <ul className="mt-2 space-y-1 text-xs tabular-nums">
                {pairDiff.inputRows.map((row) => (
                  <li key={row.key}>
                    <span className="font-medium text-foreground">{row.key}:</span>{" "}
                    <span className="text-muted-foreground">{row.va}</span> →{" "}
                    <span className="font-mono text-foreground">{row.vb}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {selectedEntries.map((entry) => (
          <article key={entry.id} className="resource-card min-w-0 break-words">
            <div className="flex items-start justify-between gap-2">
              <h3>{entry.name}</h3>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Delete ${entry.name}`}
                title="Delete scenario"
                onClick={() => void remove(entry.id)}
              >
                <Trash2 />
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">{entry.calculator}</p>
            <dl className="space-y-3">
              {entry.results.map(([label, value], index) => (
                <div key={index}>
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-mono tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <details className="mt-4">
              <summary>Saved inputs</summary>
              <dl>
                {entry.inputs.map(([label, value], index) => (
                  <div key={index} className="mt-2">
                    <dt>{label}</dt>
                    <dd className="font-mono tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </article>
        ))}
      </div>
    </section>
  );
}

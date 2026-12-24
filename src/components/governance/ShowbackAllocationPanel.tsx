import { useMemo, useState } from "react";
import { Check, Copy, Download, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  DEFAULT_SHOWBACK_TEAMS,
  buildShowbackStatementMarkdown,
  computeShowbackAllocation,
  type AllocationMethod,
  type ShowbackTeamInput,
} from "@/lib/showback-allocation";

function safeCsv(v: string | number): string {
  const raw = String(v);
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function ShowbackAllocationPanel() {
  const { profile, formatMoney } = useWorkspace();
  const t = useChartTheme();

  const [periodLabel, setPeriodLabel] = useState("Dec 2026");
  const [sharedOverheadUsd, setSharedOverheadUsd] = useState(14_500);
  const [method, setMethod] = useState<AllocationMethod>("proportional");
  const [teams, setTeams] = useState<ShowbackTeamInput[]>(() =>
    DEFAULT_SHOWBACK_TEAMS.map((row) => ({ ...row })),
  );
  const [copied, setCopied] = useState(false);

  const result = useMemo(
    () =>
      computeShowbackAllocation({
        teams,
        sharedOverheadUsd,
        method,
      }),
    [teams, sharedOverheadUsd, method],
  );

  const chartData = useMemo(
    () =>
      result.rows.map((r) => ({
        team: r.teamName,
        DirectSpend: Math.round(r.directAiSpendUsd),
        SharedOverhead: Math.round(r.allocatedOverheadUsd),
      })),
    [result.rows],
  );

  const updateTeam = (id: string, field: keyof ShowbackTeamInput, value: string) => {
    setTeams((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        if (field === "teamName" || field === "costCenter") {
          return { ...row, [field]: value };
        }
        const num = Number(value);
        return { ...row, [field]: Number.isFinite(num) ? Math.max(0, num) : 0 };
      }),
    );
  };

  const addTeam = () => {
    const id = `tm-${Date.now().toString(36)}`;
    setTeams((prev) => [
      ...prev,
      {
        id,
        teamName: `Team ${prev.length + 1}`,
        costCenter: `CC-${7000 + prev.length * 100}`,
        directAiSpendUsd: 6_000,
        peakTpmSharePct: 10,
        monthlyBudgetUsd: 8_000,
      },
    ]);
  };

  const removeTeam = (id: string) => {
    setTeams((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const handleCopyMarkdown = async () => {
    const md = buildShowbackStatementMarkdown({
      orgName: profile.orgName,
      periodLabel,
      result,
      formatMoney,
    });
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Period",
      "Team",
      "CostCenter",
      "AllocationRule",
      "DirectSpend_USD",
      "OverheadSharePct",
      "AllocatedOverhead_USD",
      "TotalShowback_USD",
      "MonthlyBudget_USD",
      "BudgetVariance_USD",
    ];
    const rows = result.rows.map((r) => [
      periodLabel,
      r.teamName,
      r.costCenter,
      method,
      Math.round(r.directAiSpendUsd),
      r.overheadSharePct.toFixed(1),
      Math.round(r.allocatedOverheadUsd),
      Math.round(r.totalShowbackUsd),
      Math.round(r.monthlyBudgetUsd),
      Math.round(r.budgetVarianceUsd),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.map(safeCsv).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `showback-statement-${periodLabel.toLowerCase().replace(/\s+/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="showback-allocation"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="showback-allocation-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <FileSpreadsheet size={13} aria-hidden="true" />
            <span>Finance Chargeback · Shared Overhead Rules</span>
          </div>
          <h2
            id="showback-allocation-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Internal Team Showback Invoice &amp; Allocation Rule Builder
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Allocate shared platform overhead (idle PTU reservations, AI gateway hosting, vector
            indexes, observability) across engineering cost centers using proportional, equal, or
            peak-TPM weighted rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copied ? (
              <Check size={13} aria-hidden="true" />
            ) : (
              <Copy size={13} aria-hidden="true" />
            )}
            <span>{copied ? "Copied Statement" : "Copy Statement (.md)"}</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <Download size={13} aria-hidden="true" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4 sm:grid-cols-3 lg:grid-cols-4 lg:items-end">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Billing Period
          <input
            type="text"
            value={periodLabel}
            onChange={(e) => setPeriodLabel(e.target.value)}
            className="rounded-md border border-border bg-card px-3 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Shared Platform Overhead ($)
          <input
            type="number"
            min={0}
            value={sharedOverheadUsd}
            onChange={(e) => setSharedOverheadUsd(Math.max(0, Number(e.target.value)))}
            className="rounded-md border border-border bg-card px-3 py-1.5 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Allocation Rule
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as AllocationMethod)}
            className="rounded-md border border-border bg-card px-3 py-1.5 text-sm text-foreground"
          >
            <option value="proportional">Proportional to Direct Spend</option>
            <option value="peak-weighted">Peak TPM Capacity-Weighted</option>
            <option value="equal">Equal Split Across Teams</option>
          </select>
        </label>
        <button
          type="button"
          onClick={addTeam}
          className="secondary-action justify-center whitespace-nowrap text-xs"
        >
          <Plus size={13} aria-hidden="true" />
          <span>Add Cost Center</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-3 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="text-xs text-muted-foreground">Total Direct Token Spend</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatMoney(result.totalDirectSpendUsd)}
          </div>
        </div>
        <div className="rounded-lg border border-money/40 bg-money-fill p-4">
          <div className="text-xs text-money-text">Shared Overhead Pool</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-money-text">
            {formatMoney(result.totalSharedOverheadUsd)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {result.effectiveAvgBurdenPct.toFixed(1)}% effective platform burden
          </div>
        </div>
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="text-xs text-saving">Grand Total Showback</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-saving">
            {formatMoney(result.grandTotalShowbackUsd)}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            100% reconciled across {result.rows.length} teams
          </div>
        </div>
      </div>

      {/* Stacked Bar Chart */}
      <div className="rounded-lg border border-border bg-surface-1 p-4">
        <h3 className="mb-3 text-sm font-semibold text-foreground">
          Direct Spend vs. Allocated Platform Overhead
        </h3>
        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid stroke={t.grid} vertical={false} />
              <XAxis dataKey="team" stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
              <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 12 }} />
              <Tooltip contentStyle={t.tooltip} />
              <Legend />
              <Bar dataKey="DirectSpend" name="Direct AI Spend ($)" stackId="a" fill={t.saving} />
              <Bar
                dataKey="SharedOverhead"
                name="Allocated Overhead ($)"
                stackId="a"
                fill={t.money}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Editable Allocation Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface-1">
        <table className="w-full min-w-[840px] border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-border bg-card text-muted-foreground">
              <th className="p-3 font-semibold text-foreground">Team</th>
              <th className="p-3 font-semibold text-foreground">Cost Center</th>
              <th className="p-3 font-semibold text-foreground">Direct Spend ($)</th>
              <th className="p-3 font-semibold text-foreground">Peak TPM Wt</th>
              <th className="p-3 font-semibold text-foreground">Overhead Share</th>
              <th className="p-3 font-semibold text-foreground">Total Showback</th>
              <th className="p-3 font-semibold text-foreground">Budget ($)</th>
              <th className="p-3 font-semibold text-foreground">Variance</th>
              <th className="p-3 font-semibold text-foreground text-right">Remove</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-b-0">
                <td className="p-3">
                  <input
                    type="text"
                    aria-label={`Team name ${row.teamName}`}
                    value={row.teamName}
                    onChange={(e) => updateTeam(row.id, "teamName", e.target.value)}
                    className="w-36 rounded-md border border-border bg-card px-2 py-1 text-foreground"
                  />
                </td>
                <td className="p-3">
                  <input
                    type="text"
                    aria-label={`Cost center for ${row.teamName}`}
                    value={row.costCenter}
                    onChange={(e) => updateTeam(row.id, "costCenter", e.target.value)}
                    className="w-24 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                  />
                </td>
                <td className="p-3">
                  <input
                    type="number"
                    min={0}
                    aria-label={`Direct spend for ${row.teamName}`}
                    value={row.directAiSpendUsd}
                    onChange={(e) => updateTeam(row.id, "directAiSpendUsd", e.target.value)}
                    className="w-24 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                  />
                </td>
                <td className="p-3">
                  <input
                    type="number"
                    min={0}
                    aria-label={`Peak TPM weight for ${row.teamName}`}
                    value={row.peakTpmSharePct}
                    onChange={(e) => updateTeam(row.id, "peakTpmSharePct", e.target.value)}
                    className="w-16 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                  />
                </td>
                <td className="p-3 font-mono text-muted-foreground">
                  {row.overheadSharePct.toFixed(1)}% ({formatMoney(row.allocatedOverheadUsd)})
                </td>
                <td className="p-3 font-mono font-semibold text-foreground">
                  {formatMoney(row.totalShowbackUsd)}
                </td>
                <td className="p-3">
                  <input
                    type="number"
                    min={0}
                    aria-label={`Budget for ${row.teamName}`}
                    value={row.monthlyBudgetUsd}
                    onChange={(e) => updateTeam(row.id, "monthlyBudgetUsd", e.target.value)}
                    className="w-24 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                  />
                </td>
                <td
                  className={`p-3 font-mono font-semibold ${
                    row.budgetVarianceUsd > 0 ? "text-risk" : "text-saving"
                  }`}
                >
                  {row.budgetVarianceUsd >= 0 ? "+" : ""}
                  {formatMoney(row.budgetVarianceUsd)}
                </td>
                <td className="p-3 text-right">
                  <button
                    type="button"
                    onClick={() => removeTeam(row.id)}
                    className="inline-flex rounded-md border border-border bg-card p-1.5 text-muted-foreground hover:border-risk/50 hover:text-risk"
                    aria-label={`Remove ${row.teamName}`}
                  >
                    <Trash2 size={12} aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

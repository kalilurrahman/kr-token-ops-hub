import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  Check,
  Download,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  SAMPLE_TENANT_PORTFOLIO,
  evaluateTenantMarginPortfolio,
  type TenantMarginInput,
  type TenantMarginStatus,
} from "@/lib/tenant-margin";

const STATUS_STYLE: Record<TenantMarginStatus, { label: string; cell: string; badge: string }> = {
  healthy: {
    label: "Healthy",
    cell: "border-saving/40 bg-saving/10",
    badge: "border-saving/40 bg-saving/10 text-saving",
  },
  watch: {
    label: "Watch",
    cell: "border-money/40 bg-money-fill",
    badge: "border-money/40 bg-money-fill text-money-text",
  },
  underwater: {
    label: "Underwater",
    cell: "border-risk/40 bg-risk/10",
    badge: "border-risk/40 bg-risk/10 text-risk",
  },
};

function safeCsv(v: string | number): string {
  const raw = String(v);
  const safe = typeof v === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function TenantMarginHeatmapPanel() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const [tenants, setTenants] = useState<TenantMarginInput[]>(() =>
    SAMPLE_TENANT_PORTFOLIO.map((t) => ({ ...t })),
  );
  const [targetMarginPct, setTargetMarginPct] = useState(70);
  const [filter, setFilter] = useState<TenantMarginStatus | "all">("all");
  const [addedToTray, setAddedToTray] = useState(false);

  const summary = useMemo(
    () => evaluateTenantMarginPortfolio(tenants, targetMarginPct),
    [tenants, targetMarginPct],
  );

  const visibleTenants = useMemo(
    () => (filter === "all" ? summary.tenants : summary.tenants.filter((t) => t.status === filter)),
    [summary.tenants, filter],
  );

  const updateTenantField = (
    id: string,
    field: "monthlyMrrUsd" | "monthlyAiCostUsd" | "activeSeats" | "cacheHitRatePct",
    raw: string,
  ) => {
    const val = Number(raw);
    if (!Number.isFinite(val)) return;
    setTenants((prev) => prev.map((t) => (t.id === id ? { ...t, [field]: Math.max(0, val) } : t)));
  };

  const addTenant = () => {
    const id = `ten-${Date.now().toString(36)}`;
    setTenants((prev) => [
      ...prev,
      {
        id,
        name: `New Tenant ${prev.length + 1}`,
        tier: "Growth",
        monthlyMrrUsd: 5_000,
        activeSeats: 50,
        monthlyAiCostUsd: 1_800,
        monthlyTokensMillions: 650,
        cacheHitRatePct: 50,
      },
    ]);
  };

  const removeTenant = (id: string) => {
    setTenants((prev) => (prev.length > 1 ? prev.filter((t) => t.id !== id) : prev));
  };

  const handleAddToTray = () => {
    if (summary.totalRecoverableSurchargeUsd <= 0) return;
    addBusinessCaseItem({
      id: "tenant-margin-recovery",
      title: `Reprice / Cap ${summary.underwaterCount + summary.watchCount} Low-Margin Tenants`,
      sourceTool: "Tenant Margin Heatmap",
      sourcePath: "/dashboard#tenant-margin-heatmap",
      monthlyImpactUsd: summary.totalRecoverableSurchargeUsd,
      implementationCostUsd: 4_000,
      category: "margin-lift",
      notes: `Target ${targetMarginPct}% GM across ${tenants.length} tenants (current blended ${summary.blendedGrossMarginPct.toFixed(1)}%).`,
    });
    setAddedToTray(true);
    setTimeout(() => setAddedToTray(false), 2000);
  };

  const handleExportCsv = () => {
    const headers = [
      "Tenant",
      "Tier",
      "MRR_USD",
      "AI_Cost_USD",
      "GrossMarginPct",
      "ActiveSeats",
      "CostPerSeat_USD",
      "OutlierFactor",
      "Status",
      "SuggestedSurcharge_USD",
      "RecommendedAction",
    ];
    const rows = summary.tenants.map((t) => [
      t.name,
      t.tier,
      Math.round(t.monthlyMrrUsd),
      Math.round(t.monthlyAiCostUsd),
      t.grossMarginPct.toFixed(1),
      t.activeSeats,
      t.aiCostPerSeatUsd.toFixed(2),
      t.outlierFactor.toFixed(2),
      t.status.toUpperCase(),
      t.suggestedMonthlySurchargeUsd,
      t.recommendedAction,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.map(safeCsv).join(","))].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tenant-margin-heatmap-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section
      id="tenant-margin-heatmap"
      className="stack rounded-xl border border-border bg-card p-6"
      aria-labelledby="tenant-margin-heatmap-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Flame size={13} aria-hidden="true" />
            <span>SaaS Unit Economics · Sample Portfolio</span>
          </div>
          <h2
            id="tenant-margin-heatmap-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            Noisy-Neighbor Tenant COGS &amp; Gross-Margin Heatmap
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Spot which customers erode AI gross margins through broken caching or heavy power-user
            loops. Edit tenant MRR or AI spend live to size renewal surcharges and fair-use caps.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAddToTray}
            disabled={summary.totalRecoverableSurchargeUsd <= 0}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {addedToTray ? (
              <Check size={13} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={13} aria-hidden="true" />
            )}
            <span>{addedToTray ? "Added to Tray" : "Add Margin Lift to Tray"}</span>
          </button>
          <button
            type="button"
            onClick={() => setTenants(SAMPLE_TENANT_PORTFOLIO.map((t) => ({ ...t })))}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset Sample</span>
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
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface-1 px-4 py-3 text-xs">
        <label className="flex flex-wrap items-center gap-3 font-medium text-muted-foreground">
          <span>Target Gross Margin:</span>
          <input
            type="range"
            min={35}
            max={90}
            step={5}
            value={targetMarginPct}
            onChange={(e) => setTargetMarginPct(Number(e.target.value))}
            className="w-40 accent-primary"
          />
          <strong className="font-mono text-sm text-foreground">{targetMarginPct}%</strong>
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={addTenant}
            className="secondary-action whitespace-nowrap py-1.5 px-3 text-xs"
          >
            <Plus size={13} aria-hidden="true" />
            <span>Add Tenant</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="text-xs text-muted-foreground">Blended AI Gross Margin</div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold ${
              summary.blendedGrossMarginPct >= targetMarginPct
                ? "text-saving"
                : summary.blendedGrossMarginPct >= 45
                  ? "text-money-text"
                  : "text-risk"
            }`}
          >
            {summary.blendedGrossMarginPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            {formatMoney(summary.totalGrossProfitUsd)} GP on {formatMoney(summary.totalMrrUsd)} MRR
          </div>
        </div>
        <div className="rounded-lg border border-risk/40 bg-risk/10 p-4">
          <div className="flex items-center gap-1 text-xs text-risk">
            <AlertTriangle size={12} aria-hidden="true" />
            <span>Underwater Tenants (&lt;30% GM)</span>
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold text-risk">
            {summary.underwaterCount}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Consume {summary.noisyNeighborCostSharePct.toFixed(1)}% of total AI spend
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-4">
          <div className="text-xs text-muted-foreground">Median AI Cost / Active Seat</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-foreground">
            {formatMoney(summary.medianCostPerSeatUsd, { maximumFractionDigits: 2 })}
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            Watch list: {summary.watchCount} · Healthy: {summary.healthyCount}
          </div>
        </div>
        <div className="rounded-lg border border-saving/40 bg-saving/10 p-4">
          <div className="text-xs text-saving">Recoverable Monthly Surcharge</div>
          <div className="mt-1 font-mono text-2xl font-semibold text-saving">
            {formatMoney(summary.totalRecoverableSurchargeUsd)}/mo
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            To lift portfolio to {targetMarginPct}% GM floor
          </div>
        </div>
      </div>

      {/* Heatmap Tile Grid */}
      <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 tabular-nums">
        {summary.tenants.map((tenant) => {
          const style = STATUS_STYLE[tenant.status];
          return (
            <div key={tenant.id} className={`rounded-lg border p-3 ${style.cell}`}>
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-semibold text-foreground">
                  {tenant.name}
                </span>
                <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                  {tenant.outlierFactor.toFixed(1)}×
                </span>
              </div>
              <div
                className={`mt-1.5 font-mono text-lg font-semibold ${
                  tenant.status === "healthy"
                    ? "text-saving"
                    : tenant.status === "watch"
                      ? "text-money-text"
                      : "text-risk"
                }`}
              >
                {tenant.grossMarginPct.toFixed(0)}% GM
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                AI {formatMoney(tenant.monthlyAiCostUsd)} / {formatMoney(tenant.monthlyMrrUsd)} MRR
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Pills */}
      <div className="filter-tabs" role="tablist" aria-label="Filter tenants by margin status">
        {(
          [
            ["all", `All (${summary.tenants.length})`],
            ["underwater", `Underwater (${summary.underwaterCount})`],
            ["watch", `Watch (${summary.watchCount})`],
            ["healthy", `Healthy (${summary.healthyCount})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={filter === id}
            className={`filter-tab whitespace-nowrap ${filter === id ? "active" : ""}`}
            onClick={() => setFilter(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Editable Tenant Table */}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface-1">
        <table className="w-full min-w-[920px] border-collapse text-left text-xs tabular-nums">
          <thead>
            <tr className="border-b border-border bg-card text-muted-foreground">
              <th className="p-3 font-semibold text-foreground">Tenant / Tier</th>
              <th className="p-3 font-semibold text-foreground">MRR ($)</th>
              <th className="p-3 font-semibold text-foreground">AI Cost ($)</th>
              <th className="p-3 font-semibold text-foreground">Seats</th>
              <th className="p-3 font-semibold text-foreground">Cache %</th>
              <th className="p-3 font-semibold text-foreground">Gross Margin</th>
              <th className="p-3 font-semibold text-foreground">$/Seat</th>
              <th className="p-3 font-semibold text-foreground">Recommended Action</th>
              <th className="p-3 font-semibold text-foreground text-right">Remove</th>
            </tr>
          </thead>
          <tbody>
            {visibleTenants.map((tenant) => {
              const style = STATUS_STYLE[tenant.status];
              return (
                <tr key={tenant.id} className="border-b border-border last:border-b-0">
                  <td className="p-3">
                    <div className="font-semibold text-foreground">{tenant.name}</div>
                    <span className="text-muted-foreground">{tenant.tier}</span>
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      aria-label={`MRR for ${tenant.name}`}
                      value={tenant.monthlyMrrUsd}
                      onChange={(e) =>
                        updateTenantField(tenant.id, "monthlyMrrUsd", e.target.value)
                      }
                      className="w-24 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      aria-label={`AI cost for ${tenant.name}`}
                      value={tenant.monthlyAiCostUsd}
                      onChange={(e) =>
                        updateTenantField(tenant.id, "monthlyAiCostUsd", e.target.value)
                      }
                      className="w-24 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      aria-label={`Active seats for ${tenant.name}`}
                      value={tenant.activeSeats}
                      onChange={(e) => updateTenantField(tenant.id, "activeSeats", e.target.value)}
                      className="w-16 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                    />
                  </td>
                  <td className="p-3">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      aria-label={`Cache hit rate for ${tenant.name}`}
                      value={tenant.cacheHitRatePct}
                      onChange={(e) =>
                        updateTenantField(tenant.id, "cacheHitRatePct", e.target.value)
                      }
                      className="w-16 rounded-md border border-border bg-card px-2 py-1 font-mono text-foreground"
                    />
                  </td>
                  <td className="p-3">
                    <span
                      className={`inline-block rounded-md border px-2 py-0.5 font-mono font-semibold ${style.badge}`}
                    >
                      {tenant.grossMarginPct.toFixed(1)}%
                    </span>
                  </td>
                  <td className="p-3 font-mono text-foreground">
                    {formatMoney(tenant.aiCostPerSeatUsd, { maximumFractionDigits: 0 })}
                    <span className="ml-1 text-muted-foreground">
                      ({tenant.outlierFactor.toFixed(1)}×)
                    </span>
                  </td>
                  <td className="p-3 text-muted-foreground">
                    <div>{tenant.recommendedAction}</div>
                    {tenant.suggestedMonthlySurchargeUsd > 0 && (
                      <div className="mt-0.5 font-mono font-semibold text-money-text">
                        +{formatMoney(tenant.suggestedMonthlySurchargeUsd)}/mo gap
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      onClick={() => removeTenant(tenant.id)}
                      className="inline-flex rounded-md border border-border bg-card p-1.5 text-muted-foreground hover:border-risk/50 hover:text-risk"
                      aria-label={`Remove ${tenant.name}`}
                    >
                      <Trash2 size={12} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

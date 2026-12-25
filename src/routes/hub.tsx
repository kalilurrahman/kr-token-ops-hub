import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { SavingsCalc } from "@/components/hub/SavingsCalc";
import { UnitEconomics } from "@/components/hub/UnitEconomics";
import { ModelComparer } from "@/components/hub/ModelComparer";
import { MaturityChecker } from "@/components/hub/MaturityChecker";
import { GlossaryPointer, KeyConcepts } from "@/components/hub/HubConcepts";
import { BackupHealthPanel } from "@/components/hub/BackupHealthPanel";
import { ExecutiveReportBuilderPanel } from "@/components/hub/ExecutiveReportBuilderPanel";
import { PriceShockStressTestPanel } from "@/components/hub/PriceShockStressTestPanel";
import { OfflineSyncPanel } from "@/components/hub/OfflineSyncPanel";

const TABS = [
  { id: "calc", label: "Savings calculator" },
  { id: "unit", label: "Unit economics" },
  { id: "models", label: "Model comparer" },
  { id: "maturity", label: "Maturity checker" },
  { id: "backup", label: "Backup & Health" },
  { id: "sync", label: "Offline Sync & Backup" },
  { id: "report", label: "Executive Report" },
  { id: "stress", label: "Price-Shock Test" },
  { id: "glossary", label: "Glossary" },
  { id: "summary", label: "Key concepts" },
] as const;

type TabId = (typeof TABS)[number]["id"];
const VALID_TABS = new Set<string>(TABS.map((t) => t.id));

export const Route = createFileRoute("/hub")({
  validateSearch: (search: Record<string, unknown>): { tab?: TabId; shock?: string } => ({
    ...(typeof search.tab === "string" && VALID_TABS.has(search.tab)
      ? { tab: search.tab as TabId }
      : {}),
    ...(typeof search.shock === "string" ? { shock: search.shock } : {}),
  }),
  head: () => ({
    meta: [
      { title: "TokenOps Workspace Hub — Backup, Reports, Stress Test & Calculators" },
      {
        name: "description",
        content:
          "Unified TokenOps workspace hub with full local backup & health audit, executive report builder, price-shock stress test, calculators, and maturity checker.",
      },
      {
        property: "og:title",
        content: "TokenOps Workspace Hub — Backup, Reports, Stress Test & Calculators",
      },
      {
        property: "og:description",
        content:
          "Unified TokenOps workspace hub with full local backup & health audit, executive report builder, price-shock stress test, calculators, and maturity checker.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HubPage,
});

function HubPage() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { profile, formatMoney } = useWorkspace();
  const [tab, setTabState] = useState<TabId>(search.tab ?? "calc");

  useEffect(() => {
    if (search.tab && search.tab !== tab) {
      setTabState(search.tab);
    }
  }, [search.tab, tab]);

  const setTab = (next: TabId) => {
    setTabState(next);
    void navigate({
      search: {
        ...(next === "calc" ? {} : { tab: next }),
        ...(next === "stress" && search.shock ? { shock: search.shock } : {}),
      },
      replace: true,
    });
  };

  const handleShockUrlChange = (encoded: string) => {
    void navigate({
      search: { tab: "stress", shock: encoded },
      replace: true,
    });
  };

  const budgetPct =
    profile.monthlyAiBudgetUsd > 0
      ? Math.round((profile.monthlyAiSpendUsd / profile.monthlyAiBudgetUsd) * 100)
      : 0;
  const trayMonthly = profile.businessCaseItems.reduce((s, i) => s + i.monthlyImpactUsd, 0);

  return (
    <div className="hub-page">
      <header className="hub-hero">
        <div className="hub-kicker">TokenOps · Workspace Hub &amp; Export Center</div>
        <h1>Workspace backup, executive exports, stress testing, and core calculators</h1>
        <p>
          Manage device-local backups, assemble board-ready reports, stress-test vendor price hikes,
          and run core unit-economics checks across the{" "}
          <Link to="/guide" className="hub-link">
            TokenOps Atlas
          </Link>
          .
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Monthly Run-Rate</div>
            <div className="mt-0.5 font-mono text-base font-bold text-foreground">
              {formatMoney(profile.monthlyAiSpendUsd, { maximumFractionDigits: 0 })}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Budget Used</div>
            <div
              className={`mt-0.5 font-mono text-base font-bold ${
                budgetPct > 100 ? "text-risk" : "text-foreground"
              }`}
            >
              {profile.monthlyAiBudgetUsd > 0 ? `${budgetPct}%` : "Not set"}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Case Tray Value</div>
            <div className="mt-0.5 font-mono text-base font-bold text-saving">
              {formatMoney(trayMonthly, { maximumFractionDigits: 0 })}/mo
            </div>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Workspace</div>
            <div className="mt-0.5 truncate text-sm font-semibold text-foreground">
              {profile.orgName} · {profile.currency}
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground tabular-nums">
          {profile.enterpriseDiscountPct > 0 && (
            <span>Active EDP discount: -{profile.enterpriseDiscountPct}%</span>
          )}
          <Link
            to="/models"
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            Migration &amp; EDP/PTU <ArrowRight className="h-3 w-3" />
          </Link>
          <Link
            to="/governance"
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            Executive QBR Deck <ArrowRight className="h-3 w-3" />
          </Link>
          <Link
            to="/reading-lists"
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            Reading Lists &amp; Notes <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <LastReviewed page="/hub" />
      </header>

      {/* Single-row sticky mobile tab jumper */}
      <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 mb-3 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden">
        <label className="flex items-center gap-2 text-xs">
          <span className="shrink-0 font-semibold text-muted-foreground">Section</span>
          <select
            aria-label="Jump to Hub section"
            value={tab}
            onChange={(e) => setTab(e.target.value as TabId)}
            className="min-h-10 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground"
          >
            {TABS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <nav className="hub-tabs hidden md:flex" role="tablist" aria-label="Hub sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`hub-tab whitespace-nowrap ${tab === t.id ? "active" : ""}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {tab === "calc" && <SavingsCalc />}
      {tab === "unit" && <UnitEconomics />}
      {tab === "models" && <ModelComparer />}
      {tab === "maturity" && <MaturityChecker />}
      {tab === "backup" && <BackupHealthPanel />}
      {tab === "sync" && <OfflineSyncPanel />}
      {tab === "report" && <ExecutiveReportBuilderPanel />}
      {tab === "stress" && (
        <PriceShockStressTestPanel
          initialShock={search.shock}
          onShockUrlChange={handleShockUrlChange}
        />
      )}
      {tab === "glossary" && <GlossaryPointer />}
      {tab === "summary" && <KeyConcepts />}
    </div>
  );
}

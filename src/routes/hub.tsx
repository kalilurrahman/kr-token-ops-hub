import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { LastReviewed } from "@/components/LastReviewed";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { SavingsCalc } from "@/components/hub/SavingsCalc";
import { UnitEconomics } from "@/components/hub/UnitEconomics";
import { ModelComparer } from "@/components/hub/ModelComparer";
import { MaturityChecker } from "@/components/hub/MaturityChecker";
import { GlossaryPointer, KeyConcepts } from "@/components/hub/HubConcepts";

export const Route = createFileRoute("/hub")({
  head: () => ({
    meta: [
      { title: "TokenOps Professional Hub — Calculators, Glossary, Maturity" },
      {
        name: "description",
        content:
          "Interactive TokenOps calculators (savings, unit economics, model comparison), glossary, maturity self-check, and key concepts.",
      },
      {
        property: "og:title",
        content: "TokenOps Professional Hub — Calculators, Glossary, Maturity",
      },
      {
        property: "og:description",
        content:
          "Interactive TokenOps calculators (savings, unit economics, model comparison), glossary, maturity self-check, and key concepts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: HubPage,
});

const TABS = [
  { id: "calc", label: "Savings calculator" },
  { id: "unit", label: "Unit economics" },
  { id: "models", label: "Model comparer" },
  { id: "maturity", label: "Maturity checker" },
  { id: "glossary", label: "Glossary" },
  { id: "summary", label: "Key concepts" },
] as const;
type TabId = (typeof TABS)[number]["id"];

function HubPage() {
  const { profile } = useWorkspace();
  const [tab, setTab] = useState<TabId>("calc");

  return (
    <div className="hub-page">
      <header className="hub-hero">
        <div className="hub-kicker">TokenOps · Professional Hub</div>
        <h1>Calculators, glossary, and the operating manual for LLM token spend</h1>
        <p>
          Six quick interactive tools to size the prize, compare models, score your maturity, and
          learn the vocabulary — all backed by the same playbook used across the{" "}
          <Link to="/guide" className="hub-link">
            TokenOps Atlas
          </Link>
          .
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground tabular-nums">
          <span>
            Workspace: <strong className="text-foreground">{profile.orgName}</strong> ·{" "}
            {profile.currency}
            {profile.enterpriseDiscountPct > 0 ? ` · -${profile.enterpriseDiscountPct}% EDP` : ""}
          </span>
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
            to="/training"
            search={{ course: undefined, module: undefined }}
            className="inline-flex items-center gap-1 font-medium text-primary underline-offset-4 hover:underline"
          >
            Incident Drills <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <LastReviewed page="/hub" />
      </header>

      <nav className="hub-tabs" role="tablist" aria-label="Hub sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`hub-tab ${tab === t.id ? "active" : ""}`}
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
      {tab === "glossary" && <GlossaryPointer />}
      {tab === "summary" && <KeyConcepts />}
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { LastReviewed } from "@/components/LastReviewed";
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
  const [tab, setTab] = useState<TabId>("calc");
  return (
    <div className="hub-page">
      <header className="hub-hero">
        <div className="hub-kicker">TokenOps · Professional Hub</div>
        <h1>Calculators, glossary, and the operating manual for LLM token spend</h1>
        <p>
          Six interactive tools to size the prize, compare models, score your maturity, and learn
          the vocabulary — all backed by the same playbook used across the rest of the{" "}
          <Link to="/guide" className="hub-link">
            TokenOps Atlas
          </Link>
          .
        </p>
        <LastReviewed page="/hub" />
      </header>

      <nav className="hub-tabs" role="tablist" aria-label="Hub sections">
        {TABS.map((t) => (
          <button
            key={t.id}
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

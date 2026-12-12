import { createFileRoute } from "@tanstack/react-router";
import { SavingsCalculator } from "@/components/calculator/SavingsCalculator";
import { providerPresets } from "@/tokenops/data";
import { validateCalculatorSearch } from "@/lib/calculator-scenario";

export const Route = createFileRoute("/calculator")({
  // Shared scenario links (?r=…&cache=…): known, in-range values only; see calculator-scenario.ts.
  validateSearch: (search: Record<string, unknown>) =>
    validateCalculatorSearch(search, Object.keys(providerPresets)),
  component: SavingsCalculator,
  head: () => ({
    meta: [
      { title: "Savings Calculator — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Estimate quality-adjusted retry costs, tool-result trimming, batch break-even, model routing, caching, and self-hosted economics.",
      },
      { property: "og:title", content: "TokenOps model and knowledge cost calculators" },
      {
        property: "og:description",
        content:
          "Compare retries, tool-payload reduction, batch processing, decision routing, maintained knowledge and infrastructure costs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { ReviewCta } from "@/components/ReviewCta";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeFinOpsDiagnostic } from "@/components/home/HomeFinOpsDiagnostic";
import { HomeDiscovery } from "@/components/home/HomeDiscovery";
import { HomeInsights } from "@/components/home/HomeInsights";
import { HomeTrends } from "@/components/home/HomeTrends";
import { IndustryBlueprintBar } from "@/components/IndustryBlueprintBar";
import { TokenOpsProgressStrip } from "@/components/home/TokenOpsProgressStrip";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "TokenOps Atlas — Govern Every Token. Protect Every Margin." },
      {
        name: "description",
        content:
          "FinOps for the AI Era. Verified December 2026 model pricing, 38+ token economics calculators, policy-as-code guardrails, and a 40-module FinOps workbench.",
      },
      {
        property: "og:title",
        content: "TokenOps Atlas — Govern Every Token. Protect Every Margin.",
      },
      {
        property: "og:description",
        content:
          "Same intelligence, half the invoice. Verified model pricing, honest cache and reasoning math, policy-as-code guardrails, and a 40-module Ops Studio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function Index() {
  return (
    <div className="stack">
      <HomeHero
        primaryAction={
          <ReviewCta
            className="primary-action"
            after={<ArrowRight size={17} aria-hidden="true" />}
          />
        }
      />
      <IndustryBlueprintBar />
      <HomeFinOpsDiagnostic />
      <TokenOpsProgressStrip />
      <HomeDiscovery />
      <HomeInsights />
      <HomeTrends />
    </div>
  );
}

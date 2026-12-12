import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { ReviewCta } from "@/components/ReviewCta";
import { HomeHero } from "@/components/home/HomeHero";
import { HomeDiscovery } from "@/components/home/HomeDiscovery";
import { HomeInsights } from "@/components/home/HomeInsights";
import { HomeTrends } from "@/components/home/HomeTrends";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "TokenOps Atlas — FinOps for LLM Tokens" },
      { name: "description", content: "Run LLM spend like a professional operating discipline." },
      { property: "og:title", content: "TokenOps Atlas — FinOps for LLM Tokens" },
      {
        property: "og:description",
        content: "Run LLM spend like a professional operating discipline.",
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
      <HomeDiscovery />
      <HomeInsights />
      <HomeTrends />
    </div>
  );
}

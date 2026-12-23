import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { PracticeLink } from "@/components/ReviewCta";
import heroIllustration from "@/assets/hero-tokenops.png";
import heroIllustrationWebp from "@/assets/hero-tokenops.webp";

const NO_IMAGE = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";

export const HERO_PUNCHLINES = [
  {
    kicker: "FinOps for the AI Era",
    headline: "Govern every token. Protect every margin.",
    subline: "FinOps for the AI Era. Govern every token, protect every margin.",
  },
  {
    kicker: "Executive Discipline",
    headline: "Turn unpredictable AI spend into a governed engineering discipline.",
    subline: "Visibility, allocation, routing, and guardrails built on verified pricing.",
  },
  {
    kicker: "Category Architecture",
    headline: "The operating system for AI token economics.",
    subline: "One pricing truth across 28 calculators, Policy-as-Code, and Ops Studio.",
  },
  {
    kicker: "Unit Economics",
    headline: "Spend less per token. Earn more per outcome.",
    subline: "Price accepted tasks and customer gross margins — not raw API calls.",
  },
  {
    kicker: "Cost Leverage",
    headline: "Same intelligence. Half the invoice.",
    subline:
      "Cascade routing, cache-prefix discipline, and effort caps without quality regressions.",
  },
  {
    kicker: "Precision Engineering",
    headline: "Stop guessing your AI bill. Engineer it.",
    subline:
      "Account for cache-write TTLs, reasoning multipliers, and long-context cliffs up front.",
  },
  {
    kicker: "Margin Defense",
    headline: "Every token accounted for. Every margin defended.",
    subline: "Correlate per-tenant AI COGS with plan pricing before power users erode margin.",
  },
  {
    kicker: "Agentic Resilience",
    headline: "No runaway loops. No surprise invoices. Just engineered AI economics.",
    subline: "Turn caps, schema pruning, and circuit breakers exported straight to your gateway.",
  },
  {
    kicker: "Production Rigor",
    headline: "Verified model pricing, honest math, and policy-as-code for production AI.",
    subline:
      "Zero synthetic cache discounts. Export LiteLLM, Envoy, GitHub Actions, and OTel FOCUS.",
  },
  {
    kicker: "Operating Cadence",
    headline: "Measure tokens. Route smarter. Govern agents.",
    subline: "Benchmark models, simulate workloads, enforce policies, and track runs privately.",
  },
] as const;

export function HomeHero({ primaryAction }: { primaryAction: ReactNode }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % HERO_PUNCHLINES.length);
    }, 5200);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = HERO_PUNCHLINES[index];
  const prev = () =>
    setIndex((current) => (current - 1 + HERO_PUNCHLINES.length) % HERO_PUNCHLINES.length);
  const next = () => setIndex((current) => (current + 1) % HERO_PUNCHLINES.length);

  return (
    <section
      className="hero-band"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="flex flex-col justify-between">
        <div aria-live="polite" aria-atomic="true">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <p className="eyebrow m-0">{active.kicker}</p>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {String(index + 1).padStart(2, "0")} /{" "}
              {String(HERO_PUNCHLINES.length).padStart(2, "0")}
            </span>
          </div>

          <h1
            key={active.headline}
            className="mt-2 min-h-[3.2em] text-balance transition-opacity duration-200"
          >
            {active.headline}
          </h1>
          <p className="hero-copy min-h-[3.2em]">{active.subline}</p>
        </div>

        <div
          className="mt-4 flex flex-wrap items-center gap-3 border-y border-border/60 py-3"
          role="region"
          aria-roledescription="carousel"
          aria-label="TokenOps Atlas value propositions"
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={prev}
              aria-label="Previous tagline"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-1 text-foreground transition-colors hover:border-money/60 hover:text-money-text"
            >
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="Next tagline"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-1 text-foreground transition-colors hover:border-money/60 hover:text-money-text"
            >
              <ChevronRight size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? "Resume tagline rotation" : "Pause tagline rotation"}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-surface-1 text-muted-foreground transition-colors hover:border-money/60 hover:text-foreground"
            >
              {paused ? (
                <Play size={14} aria-hidden="true" />
              ) : (
                <Pause size={14} aria-hidden="true" />
              )}
            </button>
          </div>

          <div
            className="flex flex-1 items-center gap-1.5"
            role="tablist"
            aria-label="Select tagline"
          >
            {HERO_PUNCHLINES.map((item, i) => (
              <button
                key={item.kicker}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`${i + 1}. ${item.headline}`}
                title={item.headline}
                onClick={() => setIndex(i)}
                className={`h-1.5 flex-1 rounded-sm transition-colors ${
                  i === index ? "bg-money" : "bg-surface-3 hover:bg-muted-foreground/50"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="hero-actions mt-5">
          {primaryAction}
          <PracticeLink />
          <Link className="secondary-action" to="/governance">
            Policy &amp; Prompt Linter
          </Link>
          <Link className="secondary-action" to="/studio" search={{ section: undefined }}>
            Open Ops Studio
          </Link>
        </div>
      </div>

      <div className="hero-illustration">
        <picture>
          <source media="(max-width: 639px)" srcSet={NO_IMAGE} />
          <source type="image/webp" srcSet={heroIllustrationWebp} />
          <img
            src={heroIllustration}
            alt="TokenOps illustration: glowing gold token coin with a rising cost chart"
            width={1024}
            height={1024}
            decoding="async"
            fetchPriority="high"
          />
        </picture>
      </div>
    </section>
  );
}

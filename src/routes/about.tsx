import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  CalendarCheck,
  Cpu,
  Database,
  FolderDown,
  Gauge,
  LineChart,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { ReviewCta } from "@/components/ReviewCta";
import { GLOBAL_CALCULATORS } from "@/lib/global-search-index";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import content from "@/tokenops/content.json";
import { hostedModelOptions, type TokenOpsContent } from "@/tokenops/data";

const data = content as TokenOpsContent;

const features = [
  {
    icon: LineChart,
    title: `${GLOBAL_CALCULATORS.length}+ FinOps Calculators`,
    desc: "Model caching TTLs, reasoning-token tax, long-context cliffs, Batch APIs, MCP schema overhead, and GPU TCO break-evens.",
    to: "/calculator" as const,
  },
  {
    icon: Gauge,
    title: "FinOps Dashboard & Live Stream",
    desc: "Track budget pacing, P10–P90 forecasts, EDP/MACC utilization, variance bridges, and simulated token circuit breakers.",
    to: "/dashboard" as const,
  },
  {
    icon: Cpu,
    title: "Ops Studio & Invoice Auditor",
    desc: "Audit billing traps, model canary prompt rollouts, run shadow replay benchmarks, and inspect 30-day waste audits.",
    to: "/studio" as const,
  },
  {
    icon: Database,
    title: "Workspace Hub & Executive Exports",
    desc: "Run unified local JSON backups, assemble board-ready executive reports, and stress-test vendor price hikes and deprecations.",
    to: "/hub" as const,
  },
  {
    icon: ShieldCheck,
    title: "Governance, Config & QBR Deck",
    desc: "Generate gateway policies, CI/CD PR cost gates, OTel SDK instrumentation, and fullscreen executive QBR slide decks.",
    to: "/governance" as const,
  },
  {
    icon: BookOpen,
    title: "Operating Manual & Library",
    desc: `${data.library.length} reference briefings, Chapter 8 free prompt caching deep dive, and full-text searchable guides.`,
    to: "/library" as const,
  },
  {
    icon: Zap,
    title: "Interactive Toolkit & Caveman Lab",
    desc: "Verify production readiness checklists, compress prompt prefixes live, and run context-window fit analyses.",
    to: "/toolkit" as const,
  },
  {
    icon: FolderDown,
    title: "Starter Kits & Tool Playbooks",
    desc: "Download custom SQL/YAML/Markdown starter bundles alongside plan comparators for leading coding and chat tools.",
    to: "/resources" as const,
  },
];

export const Route = createFileRoute("/about")({
  component: AboutPage,
  head: () => ({
    meta: [
      { title: "About — TokenOps Atlas" },
      {
        name: "description",
        content:
          "The browser-local open reference and FinOps engineering workbench for LLM token consumption, governance, and cost optimization.",
      },
      { property: "og:title", content: "About — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "The browser-local open reference and FinOps engineering workbench for LLM token consumption, governance, and cost optimization.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AboutPage() {
  const starterArtifacts = data.resources.length + data.templates.length;

  return (
    <section className="stack">
      <div className="about-hero">
        <div>
          <p className="eyebrow">About TokenOps Atlas · 100% browser-local</p>
          <h1>Turn AI cost into an engineered system.</h1>
          <p className="about-hero-desc">
            TokenOps Atlas combines an interactive FinOps engineering workbench, live calculators,
            code/config generators, and a verified operating manual so engineering, finance, and
            leadership work from the same numbers without tracking or remote storage.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 tabular-nums">
          <div className="rounded-xl border border-border bg-card p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Calculators</div>
            <strong className="mt-0.5 block font-mono text-2xl font-bold text-foreground">
              {GLOBAL_CALCULATORS.length}+
            </strong>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Library Briefings</div>
            <strong className="mt-0.5 block font-mono text-2xl font-bold text-foreground">
              {data.library.length}
            </strong>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Verified Models</div>
            <strong className="mt-0.5 block font-mono text-2xl font-bold text-saving">
              {hostedModelOptions.length}
            </strong>
          </div>
          <div className="rounded-xl border border-border bg-card p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Patterns &amp; Kits</div>
            <strong className="mt-0.5 block font-mono text-2xl font-bold text-money-text">
              {FIFTEEN_PATTERNS.length} / {starterArtifacts}
            </strong>
          </div>
        </div>
      </div>

      <div className="about-features">
        {features.map(({ icon: Icon, title, desc, to }) => (
          <Link className="about-feature-card" to={to} key={title}>
            <Icon size={22} />
            <h2>{title}</h2>
            <p>{desc}</p>
            <ArrowRight size={16} className="card-arrow" />
          </Link>
        ))}
      </div>

      <div className="about-cta">
        <h2>Ready to get started?</h2>
        <p>
          Start with a 30-second diagnostic, benchmark your model mix, or assemble an executive
          roadmap and backup locally.
        </p>
        <div className="about-cta-actions">
          <ReviewCta
            className="primary-action button-action"
            before={<CalendarCheck size={17} aria-hidden="true" />}
          />
          <Link className="secondary-action" to="/guide">
            <BookOpen size={17} /> Read the Guide
          </Link>
          <Link className="secondary-action" to="/hub" search={{ tab: "report" }}>
            <Briefcase size={17} /> Executive Report Builder
          </Link>
        </div>
      </div>
    </section>
  );
}

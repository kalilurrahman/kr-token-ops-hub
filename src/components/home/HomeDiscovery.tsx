import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  Calculator,
  ClipboardList,
  Cpu,
  FileSearch,
  GitBranch,
  Layers,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Wrench,
} from "lucide-react";
import { ArchitectureIntakeWizard } from "@/components/ArchitectureIntakeWizard";

const OPERATING_FLOW = [
  {
    step: "01. Benchmark",
    to: "/models" as const,
    icon: Scale,
    title: "Models & Billing Traps",
    desc: "Compare December 2026 frontier and open-weight routes with cache-write TTLs, context cliffs, always-on thinking, and ZDR rules.",
  },
  {
    step: "02. Simulate",
    to: "/calculator" as const,
    icon: Calculator,
    title: "19 Economics Calculators",
    desc: "Model reasoning taxes, context cliffs, SaaS power-user margins, MCP fan-out, fine-tune break-even, and self-hosted GPU TCO.",
  },
  {
    step: "03. Govern",
    to: "/governance" as const,
    icon: ShieldCheck,
    title: "Policy-as-Code & Linter",
    desc: "Export LiteLLM, Envoy AI Gateway, GitHub PR cost gates, and OTel FOCUS specs — plus lint prompt cache prefixes locally.",
  },
  {
    step: "04. Track & Operate",
    to: "/token-tracker" as const,
    icon: TrendingUp,
    title: "Run Tracker & Ops Studio",
    desc: "Log real agent runs privately on-device or launch the 40-module commercial workbench synced to verified pricing.",
  },
] as const;

export function HomeDiscovery() {
  return (
    <>
      <section className="mx-auto w-full max-w-[1200px] px-4">
        <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Operating workflow</p>
            <h2 className="text-2xl font-semibold text-foreground">
              Benchmark, simulate, govern, and track in one system
            </h2>
          </div>
          <span className="text-xs text-muted-foreground">
            Single pricing source · Verified Dec 2026 · Zero tracking
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {OPERATING_FLOW.map((pillar) => (
            <Link
              key={pillar.to}
              to={pillar.to}
              className="group flex flex-col justify-between rounded-xl border border-border bg-card p-5 transition hover:border-money/60"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="font-mono">{pillar.step}</span>
                  <pillar.icon className="h-4 w-4 text-money" aria-hidden="true" />
                </div>
                <h3 className="mt-2.5 text-base font-semibold text-foreground">{pillar.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {pillar.desc}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-money-text">
                Open{" "}
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-4">
        <ArchitectureIntakeWizard />
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-4">
        <Link
          to="/optimize"
          className="group flex flex-col gap-3 rounded-2xl border border-saving/40 bg-gradient-to-br from-saving-fill via-transparent to-transparent p-6 transition hover:border-saving/70 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="text-xs font-semibold text-saving">
              Optimization playbook · 15 patterns · Tool guides
            </p>
            <h2 className="mt-1 text-2xl font-semibold">Token Optimization Playbook</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Techniques, tool-specific guides, Caveman compression, and copy-paste scaffolds —
              spend the fewest tokens for the best result.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 self-start whitespace-nowrap text-sm font-semibold text-saving sm:self-auto">
            Open Optimize{" "}
            <ArrowRight
              className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </span>
        </Link>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              to: "/techniques",
              icon: Layers,
              title: "Techniques",
              desc: "Caching, routing, compression, RAG.",
            },
            {
              to: "/tool-guides",
              icon: Wrench,
              title: "Tool Guides",
              desc: "Claude, Lovable, GPT, Gemini, Cursor.",
            },
            {
              to: "/caveman",
              icon: Sparkles,
              title: "Caveman",
              desc: "Telegram-style prompts: 14–45% savings.",
            },
            {
              to: "/prompt-templates",
              icon: ClipboardList,
              title: "Templates",
              desc: "Copy-paste prompts & checklists.",
            },
          ].map((t) => (
            <Link
              key={t.to}
              to={t.to}
              className="rounded-xl border border-border bg-card p-4 transition hover:border-saving/60"
            >
              <t.icon className="h-5 w-5 text-saving" aria-hidden="true" />
              <div className="mt-2 font-semibold">{t.title}</div>
              <div className="mt-1 text-xs text-muted-foreground">{t.desc}</div>
            </Link>
          ))}
        </div>
      </section>

      <section className="mx-auto w-full max-w-[1200px] px-4">
        <div className="rounded-2xl border border-money/40 bg-card p-6">
          <div className="flex flex-col gap-4 border-b border-border pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="eyebrow mb-1">
                Interactive subportal · 40 modules · Synced to Dec 2026 pricing
              </p>
              <h2 className="mt-1 text-2xl font-semibold text-foreground">
                Commercial TokenOps Ops Studio
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
                Hands-on FinOps &amp; AI Product Ops workbench for mid-market engineering teams.
                Model tenant margins, run 30-day waste audits, test smart routing cascades, govern
                agent loops, and audit PII guardrails live.
              </p>
            </div>
            <Link
              to="/studio"
              search={{ section: undefined }}
              className="secondary-action self-start whitespace-nowrap sm:self-center"
            >
              <Cpu size={16} aria-hidden="true" />
              <span>Launch Ops Studio</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                section: "audit" as const,
                icon: FileSearch,
                kicker: "FinOps & Attribution",
                title: "30-Day Token Waste Audit",
                desc: "Inspect model overspend by feature and apply recommended routing and cache policies in one click.",
              },
              {
                section: "router" as const,
                icon: GitBranch,
                kicker: "Routing & Resilience",
                title: "Gateway & Smart Router Lab",
                desc: "Toggle semantic caching, prefix caching, batch offload, and model tiering per workflow.",
              },
              {
                section: "whatifsimulator" as const,
                icon: Sparkles,
                kicker: "FinOps & Attribution",
                title: "What-If Cost Simulator",
                desc: "Compare on-demand spend against 1-year and 3-year PTU commits and hybrid batch branches.",
              },
              {
                section: "agents" as const,
                icon: Bot,
                kicker: "Routing & Resilience",
                title: "Agent & MCP Governance",
                desc: "Cap multi-step reasoning loops, tool-call retries, and runaway tenant token burn.",
              },
              {
                section: "benchmark" as const,
                icon: Scale,
                kicker: "Product Ops",
                title: "Model Benchmark & Shadow Replay",
                desc: "Validate quality parity and schema pass rates before promoting cheaper models to production.",
              },
              {
                section: "piishield" as const,
                icon: ShieldAlert,
                kicker: "Observability & Security",
                title: "Global PII/PHI Shield & Audit",
                desc: "Simulate redaction rules, compliance exports, live tracing telemetry, and SOC2 audit logs.",
              },
            ].map((mod) => (
              <Link
                key={mod.section}
                to="/studio"
                search={{ section: mod.section }}
                className="group flex flex-col rounded-xl border border-border bg-surface-1 p-4 transition hover:border-money/60"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span>{mod.kicker}</span>
                  <mod.icon className="h-4 w-4 shrink-0 text-money" aria-hidden="true" />
                </div>
                <div className="mt-2 font-semibold text-foreground">{mod.title}</div>
                <div className="mt-1 text-xs leading-relaxed text-muted-foreground">{mod.desc}</div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

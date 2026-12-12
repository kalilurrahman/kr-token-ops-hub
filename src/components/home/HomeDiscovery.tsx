import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  Bot,
  ClipboardList,
  Cpu,
  FileSearch,
  GitBranch,
  Layers,
  Scale,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";

export function HomeDiscovery() {
  return (
    <>
      <section className="mx-auto w-full max-w-[1200px] px-4">
        <Link
          to="/optimize"
          className="group flex flex-col gap-3 rounded-2xl border border-saving/40 bg-gradient-to-br from-saving-fill via-transparent to-transparent p-6 transition hover:border-saving/70 hover:shadow-lg sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-saving">
              <Sparkles className="h-4 w-4" /> New
            </div>
            <h2 className="mt-1 text-2xl font-semibold">Token Optimization Playbook</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Techniques, tool-specific guides, the Caveman method, and copy-paste templates — spend
              the fewest tokens for the best result.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 self-start rounded-full bg-saving-fill px-4 py-2 text-sm font-medium text-saving sm:self-auto">
            Open Optimize{" "}
            <ArrowRight className="h-4 w-4 transition-all group-hover:translate-x-0.5" />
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
              <t.icon className="h-5 w-5 text-saving" />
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
              <p className="eyebrow" style={{ marginBottom: 4 }}>
                Interactive subportal · 40 modules · 5 pillars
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

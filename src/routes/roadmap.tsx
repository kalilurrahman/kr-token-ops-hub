import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  Check,
  Compass,
  Copy,
  Download,
  Flag,
  Repeat,
  Ruler,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ReviewCta } from "@/components/ReviewCta";
import { ArchitectureIntakeWizard } from "@/components/ArchitectureIntakeWizard";
import { MaturityScorecard } from "@/components/MaturityScorecard";
import { IndustryBlueprintBar } from "@/components/IndustryBlueprintBar";
import {
  RoadmapProgressTracker,
  ROADMAP_PROGRESS_TASKS,
} from "@/components/RoadmapProgressTracker";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import {
  generateRoadmapPlan,
  type MaturityLevel,
  type PrimaryWorkload,
  type RoadmapBuilderInput,
  type SpendBand,
} from "@/lib/roadmap-wizard";

export const Route = createFileRoute("/roadmap")({
  component: RoadmapPage,
  head: () => ({
    meta: [
      { title: "TokenOps Implementation Roadmap — Discover, Measure, Govern, Optimize, Scale" },
      {
        name: "description",
        content:
          "A phased 90-day TokenOps roadmap: establish visibility, standardize measurement, set governance, optimize usage, and operationalize continuous improvement.",
      },
      {
        property: "og:title",
        content: "TokenOps Implementation Roadmap — Discover, Measure, Govern, Optimize, Scale",
      },
      {
        property: "og:description",
        content:
          "A phased 90-day TokenOps roadmap: establish visibility, standardize measurement, set governance, optimize usage, and operationalize continuous improvement.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const PHASES = [
  {
    icon: Flag,
    phase: "0. Align",
    goal: "Secure sponsor and scope",
    outputs: "Charter, objectives, success metrics",
    detail:
      "Frame TokenOps as a FinOps-style operating model for LLM token spend — not a reporting project. Name an executive sponsor, define in-scope products and teams, and agree on the success metrics you will track for the first 90 days.",
  },
  {
    icon: Compass,
    phase: "1. Discover & baseline",
    goal: "Build visibility",
    outputs: "Workload inventory, baseline dashboard",
    detail:
      "Inventory every model, app, team, prompt, and token-producing workflow. Capture baseline metrics: input/output tokens, cost per request, cost per workflow, cache hit rate, and spend by team or product.",
  },
  {
    icon: Ruler,
    phase: "2. Measure",
    goal: "Standardize cost data",
    outputs: "Token taxonomy, unit-cost model",
    detail:
      "Define one token taxonomy and one cost model across vendors so OpenAI, Anthropic, Google, and others are comparable. Include cached input, output, tool use, retries, and model-switching effects in the same measurement layer.",
  },
  {
    icon: ShieldCheck,
    phase: "3. Govern",
    goal: "Set controls",
    outputs: "Owners, budgets, alerts, policy rules",
    detail:
      "Assign ownership for each workload, team, or product line and decide how shared costs split. Add guardrails for budgets, approvals, alerting, and exceptions so spend is controlled before optimization starts.",
  },
  {
    icon: Sparkles,
    phase: "4. Optimize",
    goal: "Reduce spend",
    outputs: "Caching, routing, prompt tuning, model mix",
    detail:
      "Target the biggest cost drivers first: prompt compression, prompt caching, model right-sizing, routing to cheaper models, truncation control, and retry reduction. Use provider pricing mechanics as levers — token cost is not fixed.",
  },
  {
    icon: Repeat,
    phase: "5. Scale",
    goal: "Embed operating rhythm",
    outputs: "Playbooks, monthly reviews, continuous improvement",
    detail:
      "Move TokenOps into a recurring cadence: monthly reviews, anomaly detection, named action owners, dashboards, runbooks, and decision thresholds so the discipline survives after the initial rollout.",
  },
];

const TIMELINE = [
  {
    window: "Days 1–30",
    title: "Discover & baseline",
    body: "Inventory workloads, instrument tagging, stand up the baseline dashboard. Outcome: a single source of truth for who is spending what, on which models.",
  },
  {
    window: "Days 31–60",
    title: "Measure & govern",
    body: "Lock in the cross-vendor token taxonomy and unit-cost model. Publish budgets, owners, alert thresholds, and approval rules for new workloads.",
  },
  {
    window: "Days 61–90",
    title: "Optimize & operationalize",
    body: "Launch optimization pilots on the top spending workflows (caching, routing, prompt tuning) and lock in the monthly review cadence with named owners.",
  },
];

const ANTIPATTERNS = [
  "Starting with dashboards alone — visibility without ownership rarely changes behavior.",
  "Trying to optimize every model at once — prioritize the top few workflows by spend or growth rate.",
  "Treating token cost as fixed — provider pricing mechanics (cached input, batch, tiered models) are real levers.",
  "Skipping the taxonomy step — without one cost model across vendors, comparisons stay anecdotal.",
];

function RoadmapPage() {
  const { profile } = useWorkspace();
  const scorecard = useMemo(
    () => evaluateMaturityScorecard(profile.maturityScores, profile.orgName),
    [profile.maturityScores, profile.orgName],
  );
  const [maturityLevelOverride, setMaturityLevelOverride] = useState<MaturityLevel | null>(null);
  const activeMaturityLevel = maturityLevelOverride ?? scorecard.roadmapMaturityLevel;

  const checkedPlaybookSet = useMemo(
    () => new Set(profile.checkedPlaybookItems),
    [profile.checkedPlaybookItems],
  );
  const roadmapDoneCount = useMemo(
    () => ROADMAP_PROGRESS_TASKS.filter((t) => checkedPlaybookSet.has(t.id)).length,
    [checkedPlaybookSet],
  );

  const jumpTo = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="stack">
      <section className="hero-band">
        <div>
          <p className="eyebrow">Implementation roadmap</p>
          <h1>TokenOps roadmap: discover, measure, govern, optimize, scale.</h1>
          <p className="hero-copy">
            Complete the 60-second Architecture Intake, score your five TokenOps pillars, and
            generate a tailored 30/60/90-day rollout plan with one-click Business Case Tray export.
          </p>
          <div className="hero-actions">
            <ReviewCta
              className="primary-action"
              after={<ArrowRight size={17} aria-hidden="true" />}
            />
            <Link className="secondary-action" to="/governance">
              Policy-as-Code Hub
            </Link>
          </div>
        </div>
      </section>

      {/* Sticky Single-Row Mobile Section Jumper */}
      <div
        className="sticky top-[var(--to-header-h)] z-20 -mx-4 border-y border-border bg-background/95 px-4 py-2 backdrop-blur md:hidden no-print"
        role="navigation"
        aria-label="Roadmap sections"
      >
        <div className="flex items-center gap-2">
          <select
            aria-label="Jump to roadmap section"
            defaultValue="roadmap-progress-tracker"
            onChange={(e) => jumpTo(e.target.value)}
            className="min-h-11 flex-1 rounded-lg border border-border bg-card px-3 text-sm font-semibold text-foreground"
          >
            <option value="roadmap-progress-tracker">1. Execution Progress</option>
            <option value="roadmap-intake">2. Architecture Intake</option>
            <option value="maturity-scorecard">3. Maturity Scorecard</option>
            <option value="roadmap-builder">4. 30/60/90 Plan Builder</option>
            <option value="roadmap-phases">5. Six Rollout Phases</option>
          </select>
          <button
            type="button"
            onClick={() => jumpTo("roadmap-builder")}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground whitespace-nowrap"
          >
            <span>Plan</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Compact 2x2 Mobile / 4-col Desktop Roadmap KPIs */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <article className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Maturity Score
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-money-text sm:text-2xl">
            {scorecard.averageScore.toFixed(1)} / 5.0
          </strong>
        </article>
        <article className="rounded-xl border border-saving/40 bg-saving/10 p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-saving sm:text-xs">
            Est. Savings Band
          </span>
          <strong className="mt-1 block font-mono text-lg font-semibold text-saving sm:text-2xl">
            {scorecard.estimatedSavingsPotential}
          </strong>
        </article>
        <article className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Milestones Met
          </span>
          <strong className="mt-1 block font-mono text-lg font-bold text-foreground sm:text-2xl">
            {roadmapDoneCount}/{ROADMAP_PROGRESS_TASKS.length}
          </strong>
        </article>
        <article className="rounded-xl border border-border bg-card p-3 sm:p-4">
          <span className="block text-[11px] font-medium text-muted-foreground sm:text-xs">
            Retention Posture
          </span>
          <strong className="mt-1 block text-base font-semibold text-foreground sm:text-xl">
            {profile.zdrRequired ? "Strict ZDR" : "Standard"}
          </strong>
        </article>
      </div>

      <RoadmapProgressTracker />

      <IndustryBlueprintBar
        onApplied={() => {
          setMaturityLevelOverride(null);
        }}
      />

      <div id="roadmap-intake" className="scroll-mt-24">
        <ArchitectureIntakeWizard />
      </div>

      <div id="maturity-scorecard" className="scroll-mt-24">
        <MaturityScorecard
          onApplyMaturityLevel={(level) => {
            setMaturityLevelOverride(level);
          }}
        />
      </div>

      <div id="roadmap-builder" className="scroll-mt-24">
        <InteractiveRoadmapBuilder
          maturityLevel={activeMaturityLevel}
          onMaturityLevelChange={setMaturityLevelOverride}
        />
      </div>

      <section id="roadmap-phases" className="exec-summary scroll-mt-24">
        <div>
          <p className="eyebrow">Phased plan</p>
          <h2 className="mb-1.5">Six phases from charter to continuous improvement</h2>
          <p className="m-0 text-muted-foreground">
            Each phase has a clear goal and a concrete output. Run them in order — skipping ahead to
            optimization without ownership and measurement is the most common reason TokenOps
            programs stall.
          </p>
        </div>

        {/* Mobile Cards (no horizontal scroll) */}
        <div className="grid gap-2.5 md:hidden">
          {PHASES.map((p) => (
            <article
              key={p.phase}
              className="rounded-xl border border-border bg-surface-1 p-3.5 text-xs"
            >
              <div className="font-semibold text-foreground">{p.phase}</div>
              <div className="mt-1 text-muted-foreground">
                <strong className="text-foreground">Goal:</strong> {p.goal}
              </div>
              <div className="mt-0.5 text-muted-foreground">
                <strong className="text-foreground">Outputs:</strong> {p.outputs}
              </div>
            </article>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block">
          <table>
            <thead>
              <tr>
                <th>Phase</th>
                <th>Goal</th>
                <th>Typical outputs</th>
              </tr>
            </thead>
            <tbody>
              {PHASES.map((p) => (
                <tr key={p.phase}>
                  <td>
                    <strong>{p.phase}</strong>
                  </td>
                  <td>{p.goal}</td>
                  <td>{p.outputs}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="section-grid three">
        {PHASES.map(({ icon: Icon, phase, detail }) => (
          <article className="tile" key={phase}>
            <Icon size={22} />
            <h3>{phase}</h3>
            <p>{detail}</p>
          </article>
        ))}
      </section>

      <section className="split-section">
        <div>
          <p className="eyebrow">Suggested timeline</p>
          <h2>A 90-day first implementation.</h2>
          <p>
            This sequence matches the way FinOps practices mature: first visibility, then control,
            then optimization. Use it as a default cadence, then tune to your organization's
            appetite.
          </p>
        </div>
        <div className="timeline">
          {TIMELINE.map((item, index) => (
            <div className="timeline-item" key={item.window}>
              <span>{index + 1}</span>
              <div>
                <h3>
                  {item.window} — {item.title}
                </h3>
                <p>{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="exec-summary">
        <div>
          <p className="eyebrow">What to avoid</p>
          <h2 className="mb-1.5">Common anti-patterns</h2>
          <p className="m-0 text-muted-foreground">
            Most failed TokenOps rollouts share the same handful of mistakes. Watch for these early.
          </p>
        </div>
        <ul className="m-0 pl-5 leading-7">
          {ANTIPATTERNS.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function InteractiveRoadmapBuilder({
  maturityLevel,
  onMaturityLevelChange,
}: {
  maturityLevel: MaturityLevel;
  onMaturityLevelChange: (level: MaturityLevel) => void;
}) {
  const { profile, updateProfile, addBusinessCaseItem, setBusinessCaseTrayOpen } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const [pushedToTray, setPushedToTray] = useState(false);

  const input = useMemo<RoadmapBuilderInput>(
    () => ({
      teamName: profile.orgName,
      monthlySpendBand: profile.spendBand,
      maturityLevel,
      primaryWorkload: profile.primaryWorkload,
      zdrRequired: profile.zdrRequired,
    }),
    [
      profile.orgName,
      profile.spendBand,
      maturityLevel,
      profile.primaryWorkload,
      profile.zdrRequired,
    ],
  );

  const plan = useMemo(() => generateRoadmapPlan(input), [input]);

  const update = <K extends keyof RoadmapBuilderInput>(key: K, value: RoadmapBuilderInput[K]) => {
    if (key === "maturityLevel") onMaturityLevelChange(value as MaturityLevel);
    else if (key === "teamName") updateProfile({ orgName: String(value) });
    else if (key === "monthlySpendBand") updateProfile({ spendBand: value as SpendBand });
    else if (key === "primaryWorkload")
      updateProfile({ primaryWorkload: value as PrimaryWorkload });
    else if (key === "zdrRequired") updateProfile({ zdrRequired: Boolean(value) });
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(plan.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([plan.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = plan.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handlePushToTray = () => {
    const baseMonthlySpend = profile.monthlyAiSpendUsd > 0 ? profile.monthlyAiSpendUsd : 35_000;
    const phaseWeights = [0.09, 0.14, 0.12];
    const phaseImplCosts = [3_000, 6_500, 5_000];
    plan.phases.forEach((phase, idx) => {
      addBusinessCaseItem({
        id: `roadmap-${input.primaryWorkload}-phase-${idx + 1}`,
        title: `${phase.window}: ${phase.theme}`,
        sourceTool: "Roadmap Builder",
        sourcePath: "/roadmap#roadmap-builder",
        monthlyImpactUsd: Math.round(baseMonthlySpend * phaseWeights[idx]),
        implementationCostUsd: phaseImplCosts[idx],
        category: idx === 1 ? "risk-avoidance" : "savings",
        notes: `Owner: ${phase.owner}. Exit KPI: ${phase.targetKpi}`,
      });
    });
    setPushedToTray(true);
    setBusinessCaseTrayOpen(true);
    window.setTimeout(() => setPushedToTray(false), 2000);
  };

  return (
    <section
      className="rounded-2xl border border-border bg-card p-4 sm:p-6"
      aria-label="Interactive 30/60/90-day TokenOps Roadmap Builder"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">Interactive 30/60/90-day builder</p>
          <h2 className="text-2xl font-semibold text-foreground">
            Generate your tailored rollout plan
          </h2>
          <p className="mt-1 m-0 text-sm text-muted-foreground">
            Synced live with your Architecture Intake &amp; Scorecard. Push all 3 phases straight
            into your Business Case Tray for Jira CSV / Linear Markdown export.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePushToTray}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-primary/50 bg-primary/10 px-3 text-xs font-semibold text-primary whitespace-nowrap hover:bg-primary/15"
          >
            {pushedToTray ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{pushedToTray ? "Pushed to Tray" : "Push Plan to Case Tray"}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="secondary-action min-h-10 whitespace-nowrap !py-2 !px-3 text-xs"
          >
            {copied ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <Copy size={15} aria-hidden="true" />
            )}
            <span>{copied ? "Copied Markdown" : "Copy Markdown"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="primary-action button-action min-h-10 whitespace-nowrap !py-2 !px-3 text-xs"
          >
            <Download size={15} aria-hidden="true" />
            <span>Download .md</span>
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          Team / org label
          <input
            type="text"
            value={input.teamName}
            onChange={(e) => update("teamName", e.target.value)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          />
        </label>

        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          Monthly AI spend band
          <select
            value={input.monthlySpendBand}
            onChange={(e) => update("monthlySpendBand", e.target.value as SpendBand)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="under-10k">&lt;$10K / month</option>
            <option value="10k-50k">$10K – $50K / month</option>
            <option value="50k-250k">$50K – $250K / month</option>
            <option value="over-250k">$250K+ / month</option>
          </select>
        </label>

        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          Starting maturity
          <select
            value={input.maturityLevel}
            onChange={(e) => update("maturityLevel", e.target.value as MaturityLevel)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="ad-hoc">Ad-hoc (no gateway / tags)</option>
            <option value="tagged">Tagged (basic dashboards)</option>
            <option value="governed">Governed (ready to scale)</option>
          </select>
        </label>

        <label className="grid gap-1.5 text-xs font-medium text-muted-foreground">
          Primary workload
          <select
            value={input.primaryWorkload}
            onChange={(e) => update("primaryWorkload", e.target.value as PrimaryWorkload)}
            className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-sm text-foreground"
          >
            <option value="coding-mcp-agents">Coding &amp; MCP Agents</option>
            <option value="saas-copilot">SaaS Copilot (Seat-Priced)</option>
            <option value="rag-retrieval">Enterprise RAG &amp; Search</option>
            <option value="batch-extraction">Batch &amp; Document Extraction</option>
          </select>
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 text-xs text-muted-foreground">
        <label className="inline-flex cursor-pointer items-center gap-2 text-foreground">
          <input
            type="checkbox"
            className="h-4 w-4"
            checked={input.zdrRequired}
            onChange={(e) => update("zdrRequired", e.target.checked)}
          />
          <span>Require Zero Data Retention (ZDR) &amp; PII redaction milestones</span>
        </label>
        <div className="tabular-nums">
          Target impact: <strong className="text-saving">{plan.expectedSavingsBand}</strong> ·{" "}
          <span>{plan.recommendedCadence}</span>
        </div>
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        {plan.phases.map((phase) => (
          <article
            key={phase.window}
            className="flex flex-col justify-between rounded-xl border border-border bg-surface-1 p-4"
          >
            <div>
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span className="font-mono font-semibold text-money-text">{phase.window}</span>
                <span>{phase.owner}</span>
              </div>
              <h3 className="mt-1.5 text-base font-semibold text-foreground">{phase.theme}</h3>
              <ul className="mt-3 m-0 grid gap-2 pl-4 text-xs leading-5 text-muted-foreground">
                {phase.deliverables.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div className="mt-4 border-t border-border pt-2.5 text-xs text-muted-foreground">
              <strong className="text-foreground">Exit KPI:</strong> {phase.targetKpi}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

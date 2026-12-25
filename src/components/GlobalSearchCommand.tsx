import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  BookOpen,
  Briefcase,
  Calculator,
  Coins,
  Compass,
  Cpu,
  Download,
  Eye,
  FileText,
  GitCompareArrows,
  Keyboard,
  Layers,
  Leaf,
  Printer,
  Scale,
  Search,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  GLOBAL_CALCULATORS,
  GLOBAL_LIBRARY_DOCS,
  GLOBAL_MODELS,
  GLOBAL_STUDIO_MODULES,
} from "@/lib/global-search-index";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { INDUSTRY_BLUEPRINTS } from "@/lib/industry-blueprints";
import { exportFullBackupFile } from "@/lib/unified-backup";
import { WORKSPACE_LENS_OPTIONS } from "@/components/RoleLensBar";
import { dispatchOpenScenarioCompare } from "@/components/WorkspaceScenarioCompareModal";
import { dispatchOpenOnboardingTour } from "@/components/OnboardingTourModal";
import type { NavGroup, NavItem } from "@/components/SiteHeader";
import type { WorkspaceCurrency } from "@/lib/workspace-context";

/** ⌘K / Ctrl+K global launcher with quick-actions, routes, calculators, Studio, models, and docs. */
export function GlobalSearchCommand({
  navGroups,
  navByGroup,
  totalRoutes,
}: {
  navGroups: readonly NavGroup[];
  navByGroup: (group: NavGroup) => readonly NavItem[];
  totalRoutes: number;
}) {
  const { profile, updateProfile, setBusinessCaseTrayOpen } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hasQuery = query.trim().length > 0;
  const totalIndexed =
    totalRoutes +
    GLOBAL_CALCULATORS.length +
    GLOBAL_STUDIO_MODULES.length +
    GLOBAL_MODELS.length +
    GLOBAL_LIBRARY_DOCS.length;

  const setCurrency = (currency: WorkspaceCurrency) => {
    updateProfile({ currency });
    setOpen(false);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <DialogTrigger asChild>
        <button
          type="button"
          className="to-search-trigger"
          aria-haspopup="dialog"
          aria-label="Search Atlas"
          title="Search actions, sections, calculators, models, Studio, and library (⌘K)"
          aria-keyshortcuts="Meta+K Control+K"
        >
          <Search size={16} strokeWidth={1.75} aria-hidden="true" />
          <span className="to-search-label" aria-hidden="true">
            Search Atlas
          </span>
          <kbd className="to-kbd" aria-hidden="true">
            ⌘K
          </kbd>
        </button>
      </DialogTrigger>
      <DialogContent className="to-command overflow-hidden p-0">
        <DialogTitle className="sr-only">Search TokenOps Atlas</DialogTitle>
        <DialogDescription className="sr-only">
          Run quick actions or search across {totalIndexed} routes, calculators, Ops Studio modules,
          models, and library guides.
        </DialogDescription>
        <Command>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder="Run action or search routes, calculators, models, docs..."
          />
          <CommandList>
            <CommandEmpty>No matching action, route, calculator, model, or guide.</CommandEmpty>

            <CommandGroup heading="Quick Actions">
              <CommandItem
                value="export full backup json workspace reading lists snapshots"
                onSelect={() => {
                  setOpen(false);
                  void exportFullBackupFile(profile);
                }}
              >
                <Download strokeWidth={1.75} aria-hidden="true" />
                <span>Export full backup (Workspace + Lists + Snapshots + Runs)</span>
              </CommandItem>
              <CommandItem
                value="keyboard shortcuts help modal ?"
                onSelect={() => {
                  setOpen(false);
                  window.dispatchEvent(new Event("tokenops-open-shortcuts"));
                }}
              >
                <Keyboard strokeWidth={1.75} aria-hidden="true" />
                <span>Show keyboard shortcuts (?)</span>
              </CommandItem>
              <CommandItem
                value="print save pdf current page qbr report"
                onSelect={() => {
                  setOpen(false);
                  setTimeout(() => window.print(), 100);
                }}
              >
                <Printer strokeWidth={1.75} aria-hidden="true" />
                <span>Print / Save current page as PDF</span>
              </CommandItem>
              <CommandItem
                value="open persistent business case tray bundle savings executive export"
                onSelect={() => {
                  setOpen(false);
                  setBusinessCaseTrayOpen(true);
                }}
              >
                <Briefcase strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Open Persistent Business Case Tray ({profile.businessCaseItems.length} item
                  {profile.businessCaseItems.length === 1 ? "" : "s"})
                </span>
              </CommandItem>
              <CommandItem
                value="compare saved workspace scenarios side by side diff snapshot restore"
                onSelect={() => {
                  setOpen(false);
                  dispatchOpenScenarioCompare();
                }}
              >
                <GitCompareArrows strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Compare Saved Workspace Scenarios ({profile.savedScenarios.length} saved)
                </span>
              </CommandItem>
              <CommandItem
                value="home 30 second finops roi diagnostic savings estimator payback"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/", hash: "finops-diagnostic" });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Home → 30-Second FinOps ROI Diagnostic</span>
              </CommandItem>
              <CommandItem
                value="dashboard live simulated token stream circuit breaker feed velocity"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "gateway" },
                    hash: "live-token-stream",
                  });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Live Simulated Token Stream &amp; Circuit Breaker Feed</span>
              </CommandItem>
              <CommandItem
                value="dashboard forecast commits p10 p90 variance bridge edp macc cud alerts"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", search: { tab: "forecast" } });
                }}
              >
                <BarChart3 strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Forecast, Variance Bridge &amp; Cloud Commits</span>
              </CommandItem>
              <CommandItem
                value="dashboard close pack month end greenops esg carbon emissions"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", search: { tab: "ops" } });
                }}
              >
                <Leaf strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Month-End Close Pack &amp; GreenOps Carbon</span>
              </CommandItem>
              <CommandItem
                value="calculator goal cut api bill fast caching cascade batch billing traps"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", search: { goal: "cut-bill" } });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator Goal → Cut API Bill Fast (Caching, Cascade &amp; Batch)</span>
              </CommandItem>
              <CommandItem
                value="calculator goal protect saas margins tier pricing credit pack noisy neighbor"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", search: { goal: "saas-margins" } });
                }}
              >
                <Coins strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator Goal → Protect SaaS Margins &amp; Pricing Tiers</span>
              </CommandItem>
              <CommandItem
                value="calculator goal control agent loops reasoning effort schema evals gateway"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", search: { goal: "agent-loops" } });
                }}
              >
                <Cpu strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator Goal → Control Agent Loops &amp; Reasoning Effort</span>
              </CommandItem>
              <CommandItem
                value="calculator goal infra gpu sizing ptu gsu kv cache vram finetune rag tco"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", search: { goal: "infra-gpu" } });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator Goal → Infra, PTU/GSU &amp; GPU Sizing</span>
              </CommandItem>
              <CommandItem
                value="calculator goal multimodal seats voice ocr image video tts coding agent byok"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", search: { goal: "multimodal-seats" } });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator Goal → Multimodal Media &amp; Coding Agent Seats</span>
              </CommandItem>
              <CommandItem
                value="studio invoice anomaly billing trap auditor csv json recoverable waste"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/studio", search: { view: "auditor" } });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Ops Studio → Invoice Anomaly &amp; Billing-Trap Auditor</span>
              </CommandItem>
              <CommandItem
                value="roadmap architecture intake 30 60 90 plan builder business case tray"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/roadmap", hash: "roadmap-intake" });
                }}
              >
                <Compass strokeWidth={1.75} aria-hidden="true" />
                <span>Roadmap → Architecture Intake &amp; 30/60/90 Plan Builder</span>
              </CommandItem>
              <CommandItem
                value="prompt pattern template workbench copy lint prefix caveman checklists"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/prompt-templates", search: { tab: "templates" } });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Workbench → Prompt Templates, 15 Patterns &amp; Checklists</span>
              </CommandItem>
              <CommandItem
                value="governance executive qbr deck fullscreen slides presentation mode keyboard"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "qbr" } });
                }}
              >
                <BarChart3 strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Executive QBR Deck &amp; Fullscreen Slide Mode</span>
              </CommandItem>
              <CommandItem
                value="governance litellm kong gateway yaml github actions pr cost gate otel focus sdk deploy config generator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "deploy" } });
                }}
              >
                <Terminal strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → LiteLLM YAML, GitHub PR Cost-Gate &amp; OTel SDK Generator</span>
              </CommandItem>
              <CommandItem
                value="governance agentic multi tenant llm gateway circuit breaker simulator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "gateway" } });
                }}
              >
                <Cpu strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Agentic Multi-Tenant Gateway Simulator</span>
              </CommandItem>
              <CommandItem
                value="models head to head side by side 2 to 4 model workload comparator pricing cliff zdr"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "compare" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Side-by-Side 2–4 Model Workload Comparator</span>
              </CommandItem>
              <CommandItem
                value="optimize before after prompt diff token prefix cache breaker monthly cost estimator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/optimize",
                    search: { tab: "prompt-diff" },
                    hash: "prompt-diff",
                  });
                }}
              >
                <Layers strokeWidth={1.75} aria-hidden="true" />
                <span>Optimize → Before vs. After Prompt Diff Cost Estimator</span>
              </CommandItem>
              <CommandItem
                value="training tokenops finops certification quiz exam local certificate badge"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/training",
                    search: { course: undefined, module: undefined, tab: "exam" },
                    hash: "certification-exam",
                  });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Training → Interactive TokenOps Certification Exam (10 Qs)</span>
              </CommandItem>
              <CommandItem
                value="tracker historical run counterfactual replay alternate models batch savings"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/token-tracker",
                    search: { tab: "replay" },
                    hash: "counterfactual-replay",
                  });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Tracker → Historical Run Counterfactual Replay</span>
              </CommandItem>
              <CommandItem
                value="optimize multi agent dag node cost fan out retry modeler workflow"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/optimize",
                    search: { tab: "dag" },
                    hash: "agent-dag-modeler",
                  });
                }}
              >
                <Layers strokeWidth={1.75} aria-hidden="true" />
                <span>Optimize → Multi-Agent DAG Cost &amp; Retry Modeler</span>
              </CommandItem>
              <CommandItem
                value="open noisy neighbor tenant cogs gross margin heatmap dashboard saas"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "margins" },
                    hash: "tenant-margin-heatmap",
                  });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Noisy-Neighbor Tenant COGS &amp; Margin Heatmap</span>
              </CommandItem>
              <CommandItem
                value="open internal team showback invoice allocation rule builder governance"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "showback" } });
                }}
              >
                <BarChart3 strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Internal Team Showback &amp; Allocation Builder</span>
              </CommandItem>
              <CommandItem
                value="open executive board packet builder markdown print pdf governance"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "packet" } });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Executive Board Packet Builder</span>
              </CommandItem>
              <CommandItem
                value="open payload format compaction diff json yaml csv toon optimize"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/optimize", hash: "payload-compaction" });
                }}
              >
                <Layers strokeWidth={1.75} aria-hidden="true" />
                <span>Optimize → Payload Format Compaction Diff (JSON/YAML/CSV/TOON)</span>
              </CommandItem>
              <CommandItem
                value="open agent memory compaction curve 5 to 60 turns optimize"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/optimize", hash: "memory-compaction" });
                }}
              >
                <Layers strokeWidth={1.75} aria-hidden="true" />
                <span>Optimize → Agent Memory Compaction Curve (5–60 Turns)</span>
              </CommandItem>
              <CommandItem
                value="open gateway failover 429 retry storm latency slo simulator calculator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", hash: "gateway-resilience" });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator → Gateway Failover, 429 Retry &amp; SLO Simulator</span>
              </CommandItem>
              <CommandItem
                value="open cache ttl arrival pattern keep alive ping roi simulator calculator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", hash: "cache-warmup-sim" });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator → Cache TTL Warmup &amp; Keep-Alive Ping Lab</span>
              </CommandItem>
              <CommandItem
                value="coding agent seat flat license byok roi engineering calculator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", hash: "coding-agent-roi" });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator → Coding Agent Seat vs. API BYOK ROI</span>
              </CommandItem>
              <CommandItem
                value="image video tts media generation multimodal cost estimator calculator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/calculator", hash: "media-generation-cost" });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator → Image, Video &amp; Neural TTS Cost Estimator</span>
              </CommandItem>
              <CommandItem
                value="finops telemetry tag focus completeness auditor unallocated spend governance"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "tags" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → FinOps Telemetry Tag &amp; FOCUS Auditor</span>
              </CommandItem>
              <CommandItem
                value="prompt pii secret leak denial of wallet cost injection sanitizer governance"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "sanitizer" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Prompt PII, Secret &amp; Cost-Injection Sanitizer</span>
              </CommandItem>
              <CommandItem
                value="interactive onboarding workflow tour walkthrough guide help"
                onSelect={() => {
                  setOpen(false);
                  dispatchOpenOnboardingTour();
                }}
              >
                <Compass strokeWidth={1.75} aria-hidden="true" />
                <span>Launch Interactive Onboarding Tour (6 Key Workflows)</span>
              </CommandItem>
              <CommandItem
                value="open otel langfuse trace waterfall cost debugger tracker span waste"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/token-tracker", hash: "trace-debugger" });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Tracker → OTel &amp; Langfuse Trace Waterfall Cost Debugger</span>
              </CommandItem>
              <CommandItem
                value="open multi cloud edp macc cud commit optimizer dashboard portfolio"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "forecast" },
                    hash: "cloud-commit-optimizer",
                  });
                }}
              >
                <Coins strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Multi-Cloud EDP, MACC &amp; CUD Commit Optimizer</span>
              </CommandItem>
              <CommandItem
                value="open 12 month probabilistic budget forecast p10 p90 bands dashboard"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "forecast" },
                    hash: "budget-forecast-bands",
                  });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → 12-Month Budget Forecast (P10–P90 Bands)</span>
              </CommandItem>
              <CommandItem
                value="open cost variance bridge waterfall chart qbr dashboard cfo"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "forecast" },
                    hash: "variance-bridge",
                  });
                }}
              >
                <BarChart3 strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Cost Variance Bridge Waterfall Chart</span>
              </CommandItem>
              <CommandItem
                value="open enterprise ai contract clause sla checklist auditor redline memo governance"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "contracts" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Enterprise AI Contract &amp; SLA Auditor</span>
              </CommandItem>
              {WORKSPACE_LENS_OPTIONS.map((lens) => (
                <CommandItem
                  key={lens.value}
                  value={`switch role lens ${lens.label.toLowerCase()} cfo engineer finops`}
                  onSelect={() => {
                    updateProfile({ activeLens: lens.value });
                    setOpen(false);
                  }}
                >
                  <Eye strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Switch role lens to {lens.label}
                    {profile.activeLens === lens.value ? " (active)" : ""}
                  </span>
                </CommandItem>
              ))}
              <CommandItem
                value="open pareto model migration eval matrix scatter cost quality models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "eval" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Cost-vs-Quality Pareto Migration Eval Matrix</span>
              </CommandItem>
              <CommandItem
                value="open pricing shock promo expiry simulator stress test models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "shock" } });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Pricing Shock &amp; Promo-Expiry Impact Simulator</span>
              </CommandItem>
              <CommandItem
                value="open custom private model sku rate overrides enterprise contract models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "custom-skus" } });
                }}
              >
                <Coins strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Custom Private Model SKU Overrides</span>
              </CommandItem>
              <CommandItem
                value="open saas tier credit pack gross margin designer seat pricing calculator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/calculator",
                    search: { cat: "platform", focus: "saas-tier-designer" },
                    hash: "saas-tier-designer",
                  });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator → SaaS Tier, Credit-Pack &amp; Gross-Margin Designer</span>
              </CommandItem>
              <CommandItem
                value="open token incident post mortem blameless rca generator jira governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "rca" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Token Incident Post-Mortem &amp; Blameless RCA</span>
              </CommandItem>
              <CommandItem
                value="open executive qbr deck board brief governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "qbr" } });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Executive QBR Deck</span>
              </CommandItem>
              <CommandItem
                value="open mcp server tool schema token bloat auditor prune deferred optimize"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/optimize", hash: "mcp-auditor" });
                }}
              >
                <Terminal strokeWidth={1.75} aria-hidden="true" />
                <span>Optimize → MCP Server &amp; Tool-Schema Token Bloat Auditor</span>
              </CommandItem>
              <CommandItem
                value="open color coded prompt tokenizer context cliff visualizer optimize"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/optimize", hash: "prompt-tokenizer" });
                }}
              >
                <Layers strokeWidth={1.75} aria-hidden="true" />
                <span>Optimize → Prompt Tokenizer &amp; Context-Cliff Visualizer</span>
              </CommandItem>
              <CommandItem
                value="open ptu gsu paygo diurnal capacity spillover burst planner calculator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/calculator",
                    search: { cat: "infra", focus: "ptu-capacity" },
                    hash: "ptu-capacity",
                  });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Calculator → PTU / GSU vs. PayGo Diurnal Capacity Planner</span>
              </CommandItem>
              <CommandItem
                value="open live workspace finops health score action feed dashboard"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", hash: "finops-health" });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Live FinOps Health Score &amp; Quantified Action Feed</span>
              </CommandItem>
              <CommandItem
                value="open executive cfo one pager print pdf board brief dashboard"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/dashboard", hash: "cfo-brief" });
                }}
              >
                <Printer strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Print-Ready CFO One-Pager &amp; Board Brief</span>
              </CommandItem>
              <CommandItem
                value="open live multi agent token simulator swarm anomaly suite dashboard"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "gateway" },
                    hash: "live-anomaly-suite",
                  });
                }}
              >
                <Activity strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Live Multi-Agent Token Simulator &amp; Anomaly Suite</span>
              </CommandItem>
              <CommandItem
                value="open automated circuit breaker webhook rules slack pagerduty envoy dashboard"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "forecast" },
                    hash: "circuit-breaker-rules",
                  });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Automated Circuit-Breaker &amp; Webhook Rules</span>
              </CommandItem>
              <CommandItem
                value="open models billing traps sortable pricing matrix csv export"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "billing" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Billing Traps &amp; Sortable Pricing Matrix</span>
              </CommandItem>
              <CommandItem
                value="open governance zdr retention compliance matrix csv export"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "compliance" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → ZDR &amp; Retention Compliance Matrix</span>
              </CommandItem>
              <CommandItem
                value="open provider invoice vs token tracker reconciler audit"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/token-tracker", hash: "invoice-reconciler" });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Tracker → Provider Invoice vs. Token Tracker Reconciler</span>
              </CommandItem>
              <CommandItem
                value="open month-end finops close pack dashboard exporter"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "ops" },
                    hash: "month-end-close-pack",
                  });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Month-End FinOps Close Pack Exporter</span>
              </CommandItem>
              <CommandItem
                value="open central reader margin notes hub reading lists"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/reading-lists", hash: "margin-notes-hub" });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Reading Lists → Central Reader Margin Notes Hub</span>
              </CommandItem>
              <CommandItem
                value="open vendor rfq scorecard procurement governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "rfq" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Weighted Vendor RFQ Scorecard</span>
              </CommandItem>
              <CommandItem
                value="open prompt mcp token linter cache prefix governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "linter" } });
                }}
              >
                <Terminal strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → Prompt &amp; MCP Token Linter</span>
              </CommandItem>
              <CommandItem
                value="open pr prompt schema cost diff gate ci github governance tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/governance", search: { tab: "pr-gate" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Governance → PR Prompt &amp; Schema Cost Diff Gate</span>
              </CommandItem>
              <CommandItem
                value="open tool guides seat plan vs byok api cost comparator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/tool-guides", hash: "plan-comparator" });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Tool Guides → Seat vs. BYOK Plan Comparator</span>
              </CommandItem>
              <CommandItem
                value="open resources custom starter kit bundle builder preview"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/resources" });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Resources → Custom Starter Kit Bundle Builder</span>
              </CommandItem>
              <CommandItem
                value="open sources categorized citations bibtex markdown export"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/sources" });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Sources → Categorized Citations &amp; BibTeX Export</span>
              </CommandItem>
              <CommandItem
                value="open toolkit readiness checklist score summary audit"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/toolkit", hash: "readiness-checklist" });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Toolkit → Readiness Checklist &amp; Score</span>
              </CommandItem>
              <CommandItem
                value="open library unified reference finder tool guides sources"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/library" });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Library → Unified Reference Finder</span>
              </CommandItem>
              <CommandItem
                value="open hub backup restore data health audit indexeddb json"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/hub", search: { tab: "backup" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Hub → Full Backup &amp; Data Health Audit</span>
              </CommandItem>
              <CommandItem
                value="open hub unified executive report builder qbr roadmap case tray markdown pdf"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/hub", search: { tab: "report" } });
                }}
              >
                <FileText strokeWidth={1.75} aria-hidden="true" />
                <span>Hub → Unified Executive Report Builder</span>
              </CommandItem>
              <CommandItem
                value="open hub vendor price hike fx deprecation stress test simulator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/hub", search: { tab: "stress" } });
                }}
              >
                <BarChart3 strokeWidth={1.75} aria-hidden="true" />
                <span>Hub → Price-Shock &amp; Deprecation Stress Test</span>
              </CommandItem>
              <CommandItem
                value="open glossary flashcards mobile study mode flip deck"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/glossary", search: { mode: "flashcards" } });
                }}
              >
                <Layers strokeWidth={1.75} aria-hidden="true" />
                <span>Glossary → Mobile Flashcard Study Mode</span>
              </CommandItem>
              <CommandItem
                value="open glossary missed terms review quiz drill"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/glossary", search: { mode: "missed" } });
                }}
              >
                <BookOpen strokeWidth={1.75} aria-hidden="true" />
                <span>Glossary → Missed-Terms Review</span>
              </CommandItem>
              <CommandItem
                value="open model migration edp ptu burndown simulator models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "migration" } });
                }}
              >
                <Scale strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Migration &amp; EDP/PTU Planner</span>
              </CommandItem>
              <CommandItem
                value="open pricing freshness audit promo expiry warning models tab"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/models", search: { tab: "audit" } });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Models → Pricing.json Freshness &amp; Promo Audit</span>
              </CommandItem>
              <CommandItem
                value="open 5-min vs 1-hr cache ttl break even lab tool guides"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/tool-guides", hash: "cache-ttl-heading" });
                }}
              >
                <Calculator strokeWidth={1.75} aria-hidden="true" />
                <span>Tool Guides → 5-min vs 1-hr Cache TTL Lab</span>
              </CommandItem>
              <CommandItem
                value="open dashboard greenops carbon emissions estimator"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "ops" },
                    hash: "greenops-emissions",
                  });
                }}
              >
                <Leaf strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → GreenOps Carbon Estimator</span>
              </CommandItem>
              <CommandItem
                value="open dashboard team budget caps variance alerts"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/dashboard",
                    search: { tab: "margins" },
                    hash: "team-budgets-heading",
                  });
                }}
              >
                <Coins strokeWidth={1.75} aria-hidden="true" />
                <span>Dashboard → Team Budget Caps &amp; Variance</span>
              </CommandItem>
              <CommandItem
                value="open focus 1.2 chargeback csv json export token tracker"
                onSelect={() => {
                  setOpen(false);
                  void navigate({ to: "/token-tracker", hash: "focus-chargeback-heading" });
                }}
              >
                <Download strokeWidth={1.75} aria-hidden="true" />
                <span>Tracker → FOCUS 1.2 Chargeback Export</span>
              </CommandItem>
              <CommandItem
                value="open offline incident drills training certification"
                onSelect={() => {
                  setOpen(false);
                  void navigate({
                    to: "/training",
                    search: { course: undefined, module: undefined },
                  });
                }}
              >
                <ShieldCheck strokeWidth={1.75} aria-hidden="true" />
                <span>Run Offline Incident Drills</span>
              </CommandItem>
              {(["USD", "EUR", "GBP"] as const).map((currency) => (
                <CommandItem
                  key={currency}
                  value={`switch currency ${currency.toLowerCase()} fx`}
                  onSelect={() => setCurrency(currency)}
                >
                  <Coins strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Switch currency to {currency}
                    {profile.currency === currency ? " (active)" : ""}
                  </span>
                </CommandItem>
              ))}
              {INDUSTRY_BLUEPRINTS.map((bp) => (
                <CommandItem
                  key={bp.id}
                  value={`apply blueprint ${bp.label} ${bp.summary}`}
                  onSelect={() => {
                    updateProfile({ ...bp.profilePatch, activeBlueprintId: bp.id });
                    setOpen(false);
                  }}
                >
                  <Layers strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Apply blueprint: {bp.label}
                    {profile.activeBlueprintId === bp.id ? " (active)" : ""}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>

            <CommandGroup heading="Calculators & Simulators">
              {GLOBAL_CALCULATORS.map((calc) => (
                <CommandItem
                  key={calc.id}
                  value={`${calc.label} ${calc.keywords} calculator`}
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/calculator", hash: calc.hash });
                  }}
                >
                  <Calculator strokeWidth={1.75} aria-hidden="true" />
                  <span>{calc.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>

            {navGroups.map((group) => (
              <CommandGroup key={group} heading={`Sections · ${group}`}>
                {navByGroup(group).map((item) => (
                  <CommandItem
                    key={item.to}
                    value={`${item.label} ${group}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: item.to });
                    }}
                  >
                    <item.icon strokeWidth={1.75} aria-hidden="true" />
                    <span>{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}

            <CommandGroup heading="Ops Studio Modules (40)">
              {(hasQuery ? GLOBAL_STUDIO_MODULES : GLOBAL_STUDIO_MODULES.slice(0, 6)).map((mod) => (
                <CommandItem
                  key={mod.section}
                  value={`${mod.label} ${mod.category} studio ops`}
                  onSelect={() => {
                    setOpen(false);
                    void navigate({ to: "/studio", search: { section: mod.section } });
                  }}
                >
                  <Cpu strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {mod.label} <span className="text-muted-foreground">· {mod.category}</span>
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>

            {hasQuery && (
              <CommandGroup heading="Models & Multimodal Catalog">
                {GLOBAL_MODELS.map((model) => (
                  <CommandItem
                    key={model.id}
                    value={`${model.label} ${model.subtitle} model pricing`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/models" });
                    }}
                  >
                    <Scale strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {model.label}{" "}
                      <span className="text-muted-foreground">· {model.subtitle}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {hasQuery && (
              <CommandGroup heading="Library Guides & Templates">
                {GLOBAL_LIBRARY_DOCS.map((doc) => (
                  <CommandItem
                    key={doc.readPath}
                    value={`${doc.title} ${doc.category} ${doc.desc}`}
                    onSelect={() => {
                      setOpen(false);
                      void navigate({ to: "/read/$", params: { _splat: doc.readPath } });
                    }}
                  >
                    <BookOpen strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {doc.title} <span className="text-muted-foreground">· {doc.category}</span>
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

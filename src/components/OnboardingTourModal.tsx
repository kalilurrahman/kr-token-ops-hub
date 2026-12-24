import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Compass,
  Gauge,
  Layers,
  Scale,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { WORKSPACE_STORAGE_KEY, parseStoredWorkspace } from "@/lib/workspace-context";

export const OPEN_ONBOARDING_TOUR_EVENT = "tokenops-open-onboarding-tour";

export function dispatchOpenOnboardingTour() {
  window.dispatchEvent(new Event(OPEN_ONBOARDING_TOUR_EVENT));
}

interface TourStep {
  id: string;
  eyebrow: string;
  title: string;
  summary: string;
  highlights: readonly string[];
  actionLabel: string;
  to: string;
  search?: Record<string, string>;
  hash?: string;
  icon: typeof Compass;
}

const TOUR_STEPS: readonly TourStep[] = [
  {
    id: "workspace-lens",
    eyebrow: "Step 1 of 6 · Workspace & Role Lenses",
    title: "Configure Currency, EDP Discounts & Role Lenses",
    summary:
      "Every calculator, pricing table, and forecast reads your local Workspace Profile. Switch between CFO, Engineer, and FinOps views anytime without leaving the page.",
    highlights: [
      "Negotiated EDP discount (%) and custom FX rates propagate automatically.",
      "Zero Data Retention (ZDR) lock filters eligible hosted and private models.",
      "Save named scenario snapshots for side-by-side workspace diffing.",
    ],
    actionLabel: "Open Workspace Settings",
    to: "/dashboard",
    icon: Gauge,
  },
  {
    id: "models-eval",
    eyebrow: "Step 2 of 6 · Model Intelligence",
    title: "Benchmark Verified Rates, Pareto Frontiers & Rate Shocks",
    summary:
      "Compare proprietary and open-weight models by effective blended cost, thinking-token traps, promo expiry risks, or custom private negotiated SKUs.",
    highlights: [
      "All hosted pricing derives from verified catalog snapshots with source links.",
      "Cost-vs-Quality Pareto Matrix identifies cheaper migrations above your pass bar.",
      "Simulate provider price hikes before committing multi-year volume tiers.",
    ],
    actionLabel: "Explore Models & Traps",
    to: "/models",
    search: { tab: "eval" },
    icon: Scale,
  },
  {
    id: "optimize-sanitize",
    eyebrow: "Step 3 of 6 · Payload & Prompt Security",
    title: "Trim Payload Bloat & Sanitize Prompts 100% Locally",
    summary:
      "Cut serialized JSON bloat, audit MCP schema overhead, and scan untrusted prompts for leaked API keys, PII, or Denial-of-Wallet overrides right in your browser.",
    highlights: [
      "Payload Compaction compares JSON vs. compact JSON, YAML, CSV, and TOON.",
      "Agent Memory Compaction models summarization ROI across 5–60 turn threads.",
      "Prompt Sanitizer catches secrets, SSNs/emails, and recursive tool-loop bait.",
    ],
    actionLabel: "Open Prompt Sanitizer",
    to: "/governance",
    search: { tab: "sanitizer" },
    icon: Layers,
  },
  {
    id: "calculators-tray",
    eyebrow: "Step 4 of 6 · 38 FinOps Calculators",
    title: "Model Coding Agents, Media Gen, GPUs & Resilience",
    summary:
      "Use 38 interactive engineering and FinOps calculators—and push validated savings directly into your persistent Business Case Tray.",
    highlights: [
      "Compare flat developer seats vs. cached API BYOK across engineering cohorts.",
      "Estimate Image, Video, and Neural TTS workflows using verified catalog unit rates.",
      "Bundle initiatives with overlap haircuts and payback math in the Business Case Tray.",
    ],
    actionLabel: "Browse 38 Calculators",
    to: "/calculator",
    icon: Calculator,
  },
  {
    id: "tracker-traces",
    eyebrow: "Step 5 of 6 · Run & Span Telemetry",
    title: "Debug Agent Traces & Track Token Run Savings Locally",
    summary:
      "Inspect exported OpenTelemetry or Langfuse JSON spans in your browser to catch runaway retry loops and bloated tool schemas before shipping.",
    highlights: [
      "Waterfall timeline pinpoints the single span or loop turn driving excess cost.",
      "All tracker logs and baselines live privately in browser IndexedDB.",
      "One click sends your local runs straight into the FinOps Tag Completeness Auditor.",
    ],
    actionLabel: "Open Trace Debugger",
    to: "/token-tracker",
    hash: "trace-debugger",
    icon: TrendingUp,
  },
  {
    id: "governance-finops",
    eyebrow: "Step 6 of 6 · Governance & Board Packets",
    title: "Audit Telemetry Tags, Showback & Export Board Packets",
    summary:
      "Turn technical findings into executive artifacts: enforce FOCUS 1.2 cost allocation tags, build internal showback invoices, and compile board-ready packets.",
    highlights: [
      "Telemetry Tag Auditor flags missing team, cost center, environment, or tenant IDs.",
      "Contract Auditor tracks 10 mandatory ZDR, IP, and rate-lock clauses locally.",
      "Storage Inspector in Workspace Settings lets you view byte footprint or reset modules cleanly.",
    ],
    actionLabel: "Open FinOps Governance",
    to: "/governance",
    search: { tab: "tags" },
    icon: ShieldCheck,
  },
];

export function OnboardingTourModal() {
  const { updateProfile } = useWorkspace();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);

  useEffect(() => {
    let timerId: number | undefined;
    try {
      const stored = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
      const shouldOpen = !stored || !parseStoredWorkspace(stored).onboardingCompleted;
      if (shouldOpen) {
        timerId = window.setTimeout(() => {
          setOpen(true);
        }, 450);
      }
    } catch {
      // Ignore storage read restrictions
    }
    return () => {
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    const onManualOpen = () => {
      setStepIdx(0);
      setOpen(true);
    };
    window.addEventListener(OPEN_ONBOARDING_TOUR_EVENT, onManualOpen);
    return () => window.removeEventListener(OPEN_ONBOARDING_TOUR_EVENT, onManualOpen);
  }, []);

  const markCompletedAndClose = () => {
    updateProfile({ onboardingCompleted: true });
    setOpen(false);
  };

  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];
  const StepIcon = step.icon;
  const isLast = stepIdx === TOUR_STEPS.length - 1;

  const handleJump = () => {
    updateProfile({ onboardingCompleted: true });
    setOpen(false);
    void navigate({
      to: step.to,
      ...(step.search ? { search: step.search as never } : {}),
      ...(step.hash ? { hash: step.hash } : {}),
    });
  };

  return (
    <Dialog
      open={open}
      modal={false}
      onOpenChange={(next) => {
        if (!next) {
          markCompletedAndClose();
        } else {
          setOpen(true);
        }
      }}
    >
      <DialogContent className="max-w-xl border-2 border-primary/50 bg-card p-6 text-foreground shadow-2xl">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            <Compass size={13} aria-hidden="true" />
            <span>{step.eyebrow}</span>
          </span>
          <div className="flex items-center gap-1" aria-label="Tour progress">
            {TOUR_STEPS.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Jump to step ${idx + 1}: ${entry.title}`}
                className={`h-2 rounded-full transition-all ${
                  idx === stepIdx
                    ? "w-6 bg-primary"
                    : idx < stepIdx
                      ? "w-2.5 bg-saving"
                      : "w-2.5 bg-border hover:bg-muted-foreground"
                }`}
              />
            ))}
          </div>
        </div>

        <div className="mt-3 flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-primary/30 bg-primary/10 text-primary">
            <StepIcon size={20} aria-hidden="true" />
          </div>
          <div>
            <DialogTitle className="text-lg font-semibold text-foreground">
              {step.title}
            </DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted-foreground">
              {step.summary}
            </DialogDescription>
          </div>
        </div>

        <ul className="mt-4 grid gap-2 rounded-lg border border-border bg-surface-1 p-4 text-xs text-foreground">
          {step.highlights.map((bullet) => (
            <li key={bullet} className="flex items-start gap-2">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-saving" aria-hidden="true" />
              <span>{bullet}</span>
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={markCompletedAndClose}
              className="secondary-action text-xs text-muted-foreground"
            >
              Skip Tour
            </button>
            <button
              type="button"
              onClick={handleJump}
              className="secondary-action text-xs text-primary"
            >
              <span>{step.actionLabel}</span>
              <ArrowRight size={12} aria-hidden="true" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((prev) => Math.max(0, prev - 1))}
              className="secondary-action text-xs disabled:opacity-40"
            >
              <ArrowLeft size={12} aria-hidden="true" />
              <span>Back</span>
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={markCompletedAndClose}
                className="primary-action button-action text-xs"
              >
                <CheckCircle2 size={13} aria-hidden="true" />
                <span>Complete Tour</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStepIdx((prev) => Math.min(TOUR_STEPS.length - 1, prev + 1))}
                className="primary-action button-action text-xs"
              >
                <span>Next Step</span>
                <ArrowRight size={12} aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

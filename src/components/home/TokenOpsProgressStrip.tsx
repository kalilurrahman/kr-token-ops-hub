import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { evaluateMaturityScorecard } from "@/lib/maturity-scorecard";
import { FIFTEEN_PATTERNS } from "@/lib/pattern-tracker";
import { INCIDENT_DRILLS, summarizeDrillCertification } from "@/lib/incident-drills";
import { listTokenRuns, TOKEN_TRACKER_CHANGED } from "@/lib/token-tracker-storage";
import contentJson from "@/tokenops/content.json";

const TOTAL_LIBRARY_COUNT = (contentJson as { library?: unknown[] }).library?.length ?? 0;

export function TokenOpsProgressStrip() {
  const { profile } = useWorkspace();
  const [runCount, setRunCount] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => {
      void listTokenRuns()
        .then((runs) => {
          if (active) setRunCount(runs.length);
        })
        .catch(() => {
          if (active) setRunCount(0);
        });
    };
    load();
    window.addEventListener(TOKEN_TRACKER_CHANGED, load);
    return () => {
      active = false;
      window.removeEventListener(TOKEN_TRACKER_CHANGED, load);
    };
  }, []);

  const maturity = useMemo(
    () => evaluateMaturityScorecard(profile.maturityScores, profile.orgName),
    [profile.maturityScores, profile.orgName],
  );

  const drillCert = useMemo(
    () => summarizeDrillCertification(profile.drillBestScores),
    [profile.drillBestScores],
  );

  const patternsAdopted = profile.adoptedPatternIds.length;
  const totalPatterns = FIFTEEN_PATTERNS.length;
  const readCount = profile.readBriefingFiles.length;

  const nextAction = useMemo(() => {
    if (runCount === 0) {
      return {
        label: "Log your first run",
        hint: "Start local FOCUS chargeback & savings tracking",
        to: "/token-tracker" as const,
        training: false,
      };
    }
    if (patternsAdopted < 5) {
      return {
        label: "Adopt top patterns",
        hint: `${totalPatterns - patternsAdopted} optimization levers still open`,
        to: "/roadmap" as const,
        training: false,
      };
    }
    if (drillCert.passedCount < INCIDENT_DRILLS.length) {
      return {
        label: "Run incident drills",
        hint: `${INCIDENT_DRILLS.length - drillCert.passedCount} certification drills left`,
        to: "/training" as const,
        training: true,
      };
    }
    return {
      label: "Export Executive QBR",
      hint: "Package your TokenOps maturity & savings",
      to: "/governance" as const,
      training: false,
    };
  }, [drillCert.passedCount, patternsAdopted, runCount, totalPatterns]);

  return (
    <section
      aria-label="Local TokenOps progress hub"
      className="rounded-xl border border-border bg-card px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <div className="text-xs text-muted-foreground">Maturity</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-money-text">
              {maturity.averageScore.toFixed(1)}/5.0
            </div>
            <div className="text-xs text-muted-foreground">{maturity.levelLabel}</div>
          </div>

          <div>
            <div className="text-xs text-muted-foreground">Patterns</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
              {patternsAdopted}/{totalPatterns}
            </div>
            <div className="text-xs text-muted-foreground">adopted</div>
          </div>

          <div>
            <div className="text-xs text-muted-foreground">Drills Passed</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
              {drillCert.passedCount}/{INCIDENT_DRILLS.length}
            </div>
            <div className="text-xs text-muted-foreground">{drillCert.badgeLabel}</div>
          </div>

          <div>
            <div className="text-xs text-muted-foreground">Library Read</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
              {readCount}/{TOTAL_LIBRARY_COUNT}
            </div>
            <div className="text-xs text-muted-foreground">briefings</div>
          </div>

          <div>
            <div className="text-xs text-muted-foreground">Tracker Runs</div>
            <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-saving">
              {runCount}
            </div>
            <div className="text-xs text-muted-foreground">saved locally</div>
          </div>
        </div>

        <div className="flex flex-col items-start gap-1 border-t border-border pt-3 lg:items-end lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5">
          <span className="text-xs text-muted-foreground">{nextAction.hint}</span>
          {nextAction.training ? (
            <Link
              to="/training"
              search={{ course: undefined, module: undefined }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-money-text underline-offset-4 hover:underline"
            >
              <span>{nextAction.label}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          ) : (
            <Link
              to={nextAction.to}
              className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-money-text underline-offset-4 hover:underline"
            >
              <span>{nextAction.label}</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

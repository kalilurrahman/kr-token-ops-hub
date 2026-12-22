import { useMemo, useState } from "react";
import { ArrowRight, Check, Copy, Download, RotateCcw } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  DEFAULT_MATURITY_SCORES,
  MATURITY_PILLARS,
  evaluateMaturityScorecard,
  type MaturityPillarId,
} from "@/lib/maturity-scorecard";
import type { MaturityLevel } from "@/lib/roadmap-wizard";

export function MaturityScorecard({
  onApplyMaturityLevel,
}: {
  onApplyMaturityLevel?: (level: MaturityLevel) => void;
}) {
  const { profile, updateProfile } = useWorkspace();
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);

  const evaluation = useMemo(
    () => evaluateMaturityScorecard(profile.maturityScores, profile.orgName),
    [profile.maturityScores, profile.orgName],
  );

  const setPillarScore = (pillar: MaturityPillarId, score: number) => {
    const nextScores = { ...profile.maturityScores, [pillar]: score };
    updateProfile({ maturityScores: nextScores });
    const nextEval = evaluateMaturityScorecard(nextScores, profile.orgName);
    onApplyMaturityLevel?.(nextEval.roadmapMaturityLevel);
  };

  const handleReset = () => {
    updateProfile({ maturityScores: { ...DEFAULT_MATURITY_SCORES } });
    const nextEval = evaluateMaturityScorecard(DEFAULT_MATURITY_SCORES, profile.orgName);
    onApplyMaturityLevel?.(nextEval.roadmapMaturityLevel);
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(evaluation.markdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([evaluation.markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = evaluation.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyToRoadmap = () => {
    onApplyMaturityLevel?.(evaluation.roadmapMaturityLevel);
    setApplied(true);
    setTimeout(() => setApplied(false), 1800);
  };

  return (
    <section
      id="maturity-scorecard"
      className="scroll-mt-24 rounded-2xl border border-border bg-card p-6"
      aria-label="5-Pillar TokenOps Maturity Scorecard"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">5-pillar self-audit · saved locally</p>
          <h2 className="text-2xl font-semibold text-foreground">TokenOps Maturity Scorecard</h2>
          <p className="mt-1 m-0 max-w-2xl text-sm text-muted-foreground">
            Rate your current production posture across five operational pillars (1–5). Your score
            pinpoints the top three spend leaks and automatically configures your 90-day rollout
            track and CFO brief.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="secondary-action whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="secondary-action whitespace-nowrap text-xs"
          >
            {copied ? (
              <Check size={14} aria-hidden="true" />
            ) : (
              <Copy size={14} aria-hidden="true" />
            )}
            <span>{copied ? "Copied report" : "Copy Markdown"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="primary-action button-action whitespace-nowrap text-xs"
          >
            <Download size={14} aria-hidden="true" />
            <span>Export Scorecard</span>
          </button>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        <div className="grid gap-3 lg:col-span-7">
          {MATURITY_PILLARS.map((pillar) => {
            const current = profile.maturityScores[pillar.id];
            return (
              <div key={pillar.id} className="rounded-xl border border-border bg-surface-1 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">{pillar.title}</h3>
                    <p className="mt-0.5 m-0 text-xs text-muted-foreground">
                      {pillar.levels[current - 1]}
                    </p>
                  </div>
                  <div
                    className="flex items-center gap-1 rounded-lg border border-border bg-card p-1 tabular-nums"
                    role="radiogroup"
                    aria-label={`${pillar.title} maturity level`}
                  >
                    {[1, 2, 3, 4, 5].map((level) => (
                      <button
                        key={level}
                        type="button"
                        role="radio"
                        aria-checked={current === level}
                        onClick={() => setPillarScore(pillar.id, level)}
                        className={`h-8 w-8 rounded-md font-mono text-xs font-semibold transition-colors ${
                          current === level
                            ? "bg-primary text-primary-foreground"
                            : "text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-1 p-5 lg:col-span-5">
          <div>
            <div className="flex items-baseline justify-between gap-2 border-b border-border pb-4 tabular-nums">
              <div>
                <div className="text-xs text-muted-foreground">Overall maturity</div>
                <div className="mt-1 text-lg font-semibold text-foreground">
                  {evaluation.levelLabel}
                </div>
              </div>
              <div className="text-right">
                <div className="font-mono text-3xl font-bold text-money-text">
                  {evaluation.averageScore.toFixed(1)}
                  <span className="text-sm font-normal text-muted-foreground"> / 5.0</span>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 border-b border-border pb-4 text-xs tabular-nums">
              <div>
                <div className="text-muted-foreground">Roadmap track</div>
                <div className="mt-0.5 font-mono font-semibold text-foreground">
                  {evaluation.roadmapMaturityLevel}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Savings headroom</div>
                <div className="mt-0.5 font-semibold text-saving">
                  {evaluation.estimatedSavingsPotential}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <h3 className="text-xs font-semibold text-foreground">
                Top 3 concrete leaks to fix first
              </h3>
              <ol className="mt-2.5 m-0 grid gap-3 pl-0 list-none">
                {evaluation.topGaps.map((gap, index) => (
                  <li
                    key={gap.id}
                    className="border-b border-border pb-3 text-xs leading-5 last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        0{index + 1}. {gap.title}
                      </span>
                      <span className="font-mono tabular-nums text-risk">{gap.score}/5</span>
                    </div>
                    <p className="mt-1 m-0 text-muted-foreground">{gap.remediation}</p>
                    <a
                      href={gap.targetHref}
                      className="mt-1.5 inline-flex items-center gap-1 font-semibold text-money-text underline-offset-4 hover:underline"
                    >
                      <span>{gap.targetLabel}</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {onApplyMaturityLevel && (
            <button
              type="button"
              onClick={handleApplyToRoadmap}
              className="secondary-action w-full justify-center whitespace-nowrap text-xs"
            >
              {applied ? <Check size={14} aria-hidden="true" /> : null}
              <span>
                {applied
                  ? `Synced "${evaluation.roadmapMaturityLevel}" track to 90-Day Builder`
                  : `Sync "${evaluation.roadmapMaturityLevel}" track to 90-Day Builder`}
              </span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

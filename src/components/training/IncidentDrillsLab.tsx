import { useMemo, useState } from "react";
import { ArrowRight, CheckCircle2, RotateCcw, ShieldAlert, XCircle } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  INCIDENT_DRILLS,
  scoreDrillAttempt,
  summarizeDrillCertification,
  type IncidentDrill,
} from "@/lib/incident-drills";

export function IncidentDrillsLab() {
  const { profile, updateProfile, formatMoney } = useWorkspace();
  const [activeDrillId, setActiveDrillId] = useState<string>(INCIDENT_DRILLS[0]!.id);
  const [selections, setSelections] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<boolean>(false);

  const activeDrill: IncidentDrill =
    INCIDENT_DRILLS.find((d) => d.id === activeDrillId) ?? INCIDENT_DRILLS[0]!;

  const summary = useMemo(
    () => summarizeDrillCertification(profile.drillBestScores),
    [profile.drillBestScores],
  );

  const attemptResult = useMemo(
    () => scoreDrillAttempt(activeDrill, selections),
    [activeDrill, selections],
  );

  const allAnswered = activeDrill.questions.every((q) => Boolean(selections[q.id]));

  const selectDrill = (drillId: string) => {
    setActiveDrillId(drillId);
    setSelections({});
    setSubmitted(false);
  };

  const handleSubmit = () => {
    if (!allAnswered) return;
    setSubmitted(true);
    const prevBest = profile.drillBestScores[activeDrill.id] ?? 0;
    if (attemptResult.scorePct > prevBest) {
      updateProfile({
        drillBestScores: {
          ...profile.drillBestScores,
          [activeDrill.id]: attemptResult.scorePct,
        },
      });
    }
  };

  const handleResetDrill = () => {
    setSelections({});
    setSubmitted(false);
  };

  const handleResetAllProgress = () => {
    updateProfile({ drillBestScores: {} });
    setSelections({});
    setSubmitted(false);
  };

  return (
    <section
      className="rounded-2xl border border-border bg-card p-6"
      aria-label="Offline TokenOps Incident Drills and Certification"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
        <div>
          <p className="eyebrow mb-1">100% offline · saved in local Workspace backup</p>
          <h2 className="text-2xl font-semibold text-foreground">
            TokenOps Incident Drills &amp; Readiness Track
          </h2>
          <p className="mt-1 m-0 max-w-2xl text-sm text-muted-foreground">
            Diagnose realistic 2026 production spend spikes using telemetry snapshots, verify your
            remediation plan, and jump straight into the live calculator or linter.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 tabular-nums">
          <div>
            <div className="text-xs text-muted-foreground">Drills passed</div>
            <div className="font-mono text-xl font-semibold text-foreground">
              {summary.passedCount} / {summary.totalDrills}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Average best</div>
            <div className="font-mono text-xl font-semibold text-money-text">
              {summary.averageScorePct}%
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Status</div>
            <div className="text-sm font-semibold text-saving">{summary.badgeLabel}</div>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        <div className="grid gap-2 lg:col-span-4" role="tablist" aria-label="Incident scenarios">
          {INCIDENT_DRILLS.map((drill) => {
            const best = profile.drillBestScores[drill.id];
            const isActive = drill.id === activeDrill.id;
            const passed = best === 100;
            return (
              <button
                key={drill.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => selectDrill(drill.id)}
                className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-colors ${
                  isActive
                    ? "border-primary bg-surface-2"
                    : "border-border bg-surface-1 hover:bg-surface-2"
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                  <span className="font-mono font-semibold text-foreground">
                    {drill.code} · {drill.difficulty} · {drill.durationMin} min
                  </span>
                  {best !== undefined ? (
                    <span className={passed ? "font-semibold text-saving" : "text-money-text"}>
                      {passed ? "Passed 100%" : `Best ${best}%`}
                    </span>
                  ) : (
                    <span>Unstarted</span>
                  )}
                </div>
                <span className="text-sm font-semibold text-foreground">{drill.title}</span>
              </button>
            );
          })}

          {summary.passedCount > 0 && (
            <button
              type="button"
              onClick={handleResetAllProgress}
              className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface-1 px-3 py-2 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span>Reset saved drill scores</span>
            </button>
          )}
        </div>

        <div className="flex flex-col gap-5 rounded-xl border border-border bg-surface-1 p-5 lg:col-span-8">
          <div className="border-b border-border pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
              <span>
                {activeDrill.code} · {activeDrill.difficulty} scenario · {activeDrill.durationMin}{" "}
                min
              </span>
              <span className="font-mono font-semibold text-risk">
                Est. impact: {formatMoney(activeDrill.monthlyWasteUsd, { applyDiscount: true })}/mo
                waste
              </span>
            </div>
            <h3 className="mt-1.5 text-xl font-semibold text-foreground">{activeDrill.title}</h3>
            <p className="mt-1.5 m-0 text-sm text-muted-foreground">{activeDrill.symptomSummary}</p>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full min-w-[480px] border-collapse text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="p-3 font-semibold text-foreground">Telemetry metric</th>
                  <th className="p-3 font-semibold text-foreground">Baseline</th>
                  <th className="p-3 font-semibold text-foreground">Incident window</th>
                </tr>
              </thead>
              <tbody>
                {activeDrill.telemetry.map((row) => (
                  <tr key={row.metric} className="border-b border-border last:border-b-0">
                    <td className="p-3 font-medium text-foreground">{row.metric}</td>
                    <td className="p-3 font-mono text-muted-foreground">{row.baseline}</td>
                    <td className="p-3 font-mono font-semibold text-risk">{row.incident}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-5">
            {activeDrill.questions.map((question, qIndex) => {
              const selectedId = selections[question.id];
              return (
                <fieldset key={question.id} className="m-0 border-0 p-0">
                  <legend className="text-sm font-semibold text-foreground">
                    0{qIndex + 1}. {question.prompt}
                  </legend>
                  <div className="mt-2.5 grid gap-2">
                    {question.options.map((option) => {
                      const picked = selectedId === option.id;
                      const showRight = submitted && option.isOptimal;
                      const showWrong = submitted && picked && !option.isOptimal;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          onClick={() => {
                            if (submitted) return;
                            setSelections((prev) => ({ ...prev, [question.id]: option.id }));
                          }}
                          className={`flex flex-col items-start gap-1 rounded-lg border p-3 text-left text-xs transition-colors ${
                            showRight
                              ? "border-saving/60 bg-saving-fill text-foreground"
                              : showWrong
                                ? "border-risk/60 bg-card text-foreground"
                                : picked
                                  ? "border-primary bg-card text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          <span className="flex items-start gap-2 font-medium text-foreground">
                            {showRight ? (
                              <CheckCircle2
                                size={14}
                                className="mt-0.5 shrink-0 text-saving"
                                aria-hidden="true"
                              />
                            ) : showWrong ? (
                              <XCircle
                                size={14}
                                className="mt-0.5 shrink-0 text-risk"
                                aria-hidden="true"
                              />
                            ) : (
                              <span
                                className={`mt-0.5 inline-block h-3.5 w-3.5 shrink-0 rounded-full border ${
                                  picked ? "border-primary bg-primary" : "border-border"
                                }`}
                                aria-hidden="true"
                              />
                            )}
                            <span>{option.label}</span>
                          </span>
                          {submitted && (picked || option.isOptimal) && (
                            <span className="pl-5 leading-5 text-muted-foreground">
                              {option.rationale}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            {!submitted ? (
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!allAnswered}
                  onClick={handleSubmit}
                  className="primary-action button-action text-xs disabled:opacity-50"
                >
                  Check diagnosis
                </button>
                <span className="text-xs text-muted-foreground">
                  {allAnswered
                    ? "Ready to score your incident diagnosis."
                    : "Select an answer for each question to submit."}
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <span
                  className={`inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums ${
                    attemptResult.passed ? "text-saving" : "text-risk"
                  }`}
                >
                  {attemptResult.passed ? (
                    <CheckCircle2 size={16} aria-hidden="true" />
                  ) : (
                    <ShieldAlert size={16} aria-hidden="true" />
                  )}
                  <span>
                    {attemptResult.passed
                      ? `Passed — ${attemptResult.correct}/${attemptResult.total} optimal (${attemptResult.scorePct}%)`
                      : `Score ${attemptResult.correct}/${attemptResult.total} (${attemptResult.scorePct}%) — review the rationale above`}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleResetDrill}
                  className="secondary-action text-xs"
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Retry drill</span>
                </button>
              </div>
            )}

            <a
              href={activeDrill.remediationHref}
              className="inline-flex items-center gap-1 text-xs font-semibold text-money-text underline-offset-4 hover:underline whitespace-nowrap"
            >
              <span>{activeDrill.remediationLabel}</span>
              <ArrowRight size={13} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

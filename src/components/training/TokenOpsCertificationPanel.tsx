import { useEffect, useMemo, useState } from "react";
import { Award, Check, Copy, Printer, RotateCcw, ShieldCheck } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import {
  CERTIFICATION_QUESTIONS,
  gradeCertificationExam,
  loadCertificationRecord,
  saveCertificationRecord,
  type StoredCertificationRecord,
} from "@/lib/finops-certification";

export function TokenOpsCertificationPanel() {
  const { profile } = useWorkspace();
  const [learnerName, setLearnerName] = useState(profile.orgName || "TokenOps Practitioner");
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [bestRecord, setBestRecord] = useState<StoredCertificationRecord | null>(null);
  const [copiedCert, setCopiedCert] = useState(false);

  useEffect(() => {
    setBestRecord(loadCertificationRecord());
  }, []);

  const answeredCount = Object.keys(answers).length;
  const totalCount = CERTIFICATION_QUESTIONS.length;
  const allAnswered = answeredCount === totalCount;

  const result = useMemo(
    () => (submitted ? gradeCertificationExam(answers, learnerName) : null),
    [submitted, answers, learnerName],
  );

  const handleSelectOption = (questionId: string, optIndex: number) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optIndex }));
  };

  const handleGrade = () => {
    const graded = gradeCertificationExam(answers, learnerName);
    setSubmitted(true);
    if (!bestRecord || graded.pct >= bestRecord.bestPct) {
      const next: StoredCertificationRecord = {
        learnerName: learnerName.trim() || "TokenOps Practitioner",
        bestPct: graded.pct,
        bestScore: graded.score,
        total: graded.total,
        tier: graded.tier,
        certificateId: graded.certificateId,
        completedDate: graded.completedDate,
      };
      saveCertificationRecord(next);
      setBestRecord(next);
    }
  };

  const handleRetake = () => {
    setAnswers({});
    setSubmitted(false);
  };

  const handleCopyCertificate = async () => {
    if (!result) return;
    const text = [
      "TokenOps Atlas — Local FinOps Readiness Certificate",
      `Recipient: ${learnerName.trim() || "TokenOps Practitioner"}`,
      `Credential Tier: ${result.tier}`,
      `Score: ${result.score}/${result.total} (${result.pct}%)`,
      `Certificate ID: ${result.certificateId}`,
      `Completed: ${result.completedDate} (100% browser-local assessment)`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCert(true);
      window.setTimeout(() => setCopiedCert(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  return (
    <section
      id="certification-exam"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="certification-exam-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-saving uppercase">
            <Award size={13} aria-hidden="true" />
            <span>Interactive TokenOps Certification Exam</span>
          </div>
          <h2
            id="certification-exam-heading"
            className="mt-1 text-xl font-semibold text-foreground"
          >
            10-Question FinOps Mastery Assessment &amp; Local Certificate
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Test practical judgment across prefix caching, context cliffs, batch arbitrage,
            reasoning taxes, gateway breakers, FOCUS 1.2 attribution, and SaaS unit economics. Score
            70%+ to earn your printable local certificate.
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Name on Certificate
            <input
              type="text"
              value={learnerName}
              onChange={(e) => setLearnerName(e.target.value)}
              className="min-h-11 w-52 rounded-md border border-border bg-surface-1 px-3 text-sm text-foreground"
            />
          </label>
          <button
            type="button"
            onClick={handleRetake}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            <RotateCcw size={14} aria-hidden="true" />
            <span>Reset Exam</span>
          </button>
        </div>
      </div>

      {/* Best score & progress bar */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Progress</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground">
            {answeredCount} / {totalCount}
          </div>
          <div className="text-[11px] text-muted-foreground">questions answered</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Passing Bar</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground">70% / 90%</div>
          <div className="text-[11px] text-muted-foreground">Practitioner / Architect</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Device Best Score</div>
          <div className="mt-1 font-mono text-lg font-semibold text-saving">
            {bestRecord ? `${bestRecord.bestPct}%` : "Not taken"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {bestRecord ? bestRecord.tier : "Stored locally only"}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Latest Certificate ID</div>
          <div className="mt-1 truncate font-mono text-sm font-semibold text-money-text">
            {bestRecord ? bestRecord.certificateId : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {bestRecord ? bestRecord.completedDate : "Complete exam to issue"}
          </div>
        </div>
      </div>

      {/* Graded Certificate Banner */}
      {result && (
        <div
          className={`rounded-xl border p-5 ${
            result.passed ? "border-saving/50 bg-saving/10" : "border-risk/40 bg-risk/10"
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 font-mono text-xs font-semibold uppercase text-foreground">
                <ShieldCheck
                  size={16}
                  className={result.passed ? "text-saving" : "text-risk"}
                  aria-hidden="true"
                />
                <span>
                  {result.passed
                    ? `Certificate Issued · ${result.tier}`
                    : "Score below 70% — Review Rationales & Retake"}
                </span>
              </div>
              <h3 className="mt-2 text-2xl font-bold text-foreground">
                {learnerName.trim() || "TokenOps Practitioner"} — {result.score}/{result.total} (
                {result.pct}%)
              </h3>
              <p className="mt-1 font-mono text-xs text-muted-foreground">
                Certificate ID: {result.certificateId} · Completed {result.completedDate} · Verified
                offline in TokenOps Atlas
              </p>
            </div>

            {result.passed && (
              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => void handleCopyCertificate()}
                  className="secondary-action min-h-11 whitespace-nowrap text-xs"
                >
                  {copiedCert ? (
                    <Check size={14} className="text-saving" aria-hidden="true" />
                  ) : (
                    <Copy size={14} aria-hidden="true" />
                  )}
                  <span>{copiedCert ? "Copied" : "Copy Credential"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 whitespace-nowrap"
                >
                  <Printer size={14} aria-hidden="true" />
                  <span>Print / Save PDF</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Question Cards */}
      <div className="grid gap-4">
        {CERTIFICATION_QUESTIONS.map((q, idx) => {
          const picked = answers[q.id];
          const isCorrect = submitted && picked === q.correctIndex;
          const isWrong = submitted && picked !== undefined && picked !== q.correctIndex;
          return (
            <article
              key={q.id}
              className="grid gap-3 rounded-lg border border-border bg-surface-1 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono font-semibold text-muted-foreground">
                  Q{String(idx + 1).padStart(2, "0")} · {q.domain}
                </span>
                {submitted && (
                  <span
                    className={`font-mono font-semibold ${isCorrect ? "text-saving" : "text-risk"}`}
                  >
                    {isCorrect ? "Correct" : isWrong ? "Incorrect" : "Unanswered"}
                  </span>
                )}
              </div>
              <p className="m-0 text-sm font-semibold text-foreground">{q.prompt}</p>
              <div className="grid gap-2">
                {q.options.map((opt, optIdx) => {
                  const selected = picked === optIdx;
                  const showAsCorrect = submitted && optIdx === q.correctIndex;
                  const showAsWrong = submitted && selected && optIdx !== q.correctIndex;
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={submitted}
                      onClick={() => handleSelectOption(q.id, optIdx)}
                      className={`flex min-h-11 items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        showAsCorrect
                          ? "border-saving bg-saving/15 font-semibold text-foreground"
                          : showAsWrong
                            ? "border-risk bg-risk/15 font-semibold text-foreground"
                            : selected
                              ? "border-primary bg-primary/10 font-semibold text-foreground"
                              : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground"
                      }`}
                    >
                      <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-current font-mono text-[10px]">
                        {String.fromCharCode(65 + optIdx)}
                      </span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {submitted && (
                <p className="m-0 rounded-md border border-border bg-card p-2.5 text-xs text-muted-foreground">
                  <strong className="text-foreground">Rationale:</strong> {q.rationale}
                </p>
              )}
            </article>
          );
        })}
      </div>

      {!submitted && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <span className="text-xs text-muted-foreground">
            {allAnswered
              ? "All 10 questions answered. Ready to grade and issue local certificate."
              : `Answer ${totalCount - answeredCount} more question${totalCount - answeredCount === 1 ? "" : "s"} to submit.`}
          </span>
          <button
            type="button"
            disabled={!allAnswered}
            onClick={handleGrade}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 whitespace-nowrap"
          >
            <Award size={14} aria-hidden="true" />
            <span>Grade Exam &amp; Issue Certificate</span>
          </button>
        </div>
      )}
    </section>
  );
}

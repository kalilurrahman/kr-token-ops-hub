import { createFileRoute, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Award, Download, ExternalLink, GraduationCap, ShieldAlert } from "lucide-react";
import { IncidentDrillsLab } from "@/components/training/IncidentDrillsLab";
import { TokenOpsCertificationPanel } from "@/components/training/TokenOpsCertificationPanel";
import {
  COURSE_SITE,
  fetchCourses,
  formatBytes,
  moduleAvailability,
  moduleHtmlUrl,
  offlineFileName,
  recordEvent,
  type Course,
  type CourseModule,
} from "@/lib/courseForge";

// /training — TokenOps' interactive courses, generated in the OpenMAIC studio and stored by
// course-forge (site key "tokenops"). A lesson is one self-contained HTML file framed with
// sandbox="allow-scripts" only (never allow-same-origin), so it runs its simulation and quiz but
// cannot read this page's storage. Nothing AI-generated plays before a human review unless the
// deployment opts in with VITE_COURSE_SHOW_DRAFTS=1, and then it carries a visible draft note.

export const Route = createFileRoute("/training")({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    course?: string;
    module?: string;
    tab?: "drills" | "exam";
  } => ({
    course: typeof search["course"] === "string" ? search["course"] : undefined,
    module: typeof search["module"] === "string" ? search["module"] : undefined,
    tab:
      search["tab"] === "exam" || search["tab"] === "drills"
        ? (search["tab"] as "drills" | "exam")
        : undefined,
  }),
  component: TrainingPage,
  head: () => ({
    meta: [
      { title: "Training — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Short interactive TokenOps courses: a cost-cutting decision simulation, a knowledge check and a template you leave with. Plays in the browser; downloadable for offline use.",
      },
      { property: "og:title", content: "TokenOps Training" },
      {
        property: "og:description",
        content:
          "Interactive courses on cutting AI token costs without degrading quality. Plays in the browser; downloadable for offline use.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

type LoadState =
  { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; courses: Course[] };

function TrainingPage() {
  const search = useSearch({ from: "/training" });
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [activeLab, setActiveLab] = useState<"drills" | "exam">(search.tab ?? "drills");
  const courseSlug = search.course ?? "";
  const moduleParam = Number(search.module ?? "1");

  useEffect(() => {
    if (search.tab) setActiveLab(search.tab);
  }, [search.tab]);

  useEffect(() => {
    if (window.location.hash === "#certification-exam") {
      setActiveLab("exam");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchCourses()
      .then((courses) => {
        if (!cancelled) setState({ kind: "ready", courses });
      })
      .catch((e: unknown) => {
        if (!cancelled)
          setState({ kind: "error", message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const course = useMemo(
    () =>
      state.kind === "ready" ? (state.courses.find((c) => c.slug === courseSlug) ?? null) : null,
    [state, courseSlug],
  );
  const module = useMemo(
    () => course?.modules.find((m) => m.sequence === moduleParam) ?? course?.modules[0] ?? null,
    [course, moduleParam],
  );

  useEffect(() => {
    if (course && module)
      recordEvent("module_opened", {
        courseId: course.id,
        moduleId: module.id,
        version: module.version,
      });
  }, [course, module]);

  const open = (slug: string) =>
    void navigate({ to: "/training", search: { course: slug, module: "1" } });
  const back = () =>
    void navigate({ to: "/training", search: { course: undefined, module: undefined } });

  return (
    <section className="stack">
      <div className="page-heading">
        <p className="eyebrow">Training &amp; incident readiness</p>
        <h1>{course ? course.title : "Interactive TokenOps Training & Incident Drills"}</h1>
        <p>
          {course && module
            ? `Module ${module.sequence}: ${module.title}${module.durationMinutes ? ` · about ${module.durationMinutes} min` : ""}`
            : "Practice diagnosing real 2026 cost incidents completely offline with telemetry snapshots and instant rationales. Scores persist locally inside your Workspace JSON backup."}
        </p>
      </div>

      {!course && (
        <>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Training modules">
            <button
              type="button"
              role="tab"
              aria-selected={activeLab === "drills"}
              onClick={() => setActiveLab("drills")}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeLab === "drills"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <ShieldAlert size={14} aria-hidden="true" />
              <span>Offline Incident Drills</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeLab === "exam"}
              onClick={() => setActiveLab("exam")}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                activeLab === "exam"
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              <Award size={14} aria-hidden="true" />
              <span>FinOps Certification Exam (10 Qs)</span>
            </button>
          </div>

          {activeLab === "drills" ? <IncidentDrillsLab /> : <TokenOpsCertificationPanel />}
        </>
      )}

      <div className="border-t border-border pt-6">
        <h2 className="text-lg font-semibold text-foreground">External interactive courses</h2>
        <p className="mt-1 mb-4 text-xs text-muted-foreground">
          Optional self-contained HTML courseware hosted externally. Offline incident drills above
          always work with zero network access.
        </p>
        {state.kind === "loading" && (
          <p role="status" className="text-sm text-muted-foreground">
            Checking external course catalog…
          </p>
        )}
        {state.kind === "error" && (
          <p role="alert" className="text-sm text-muted-foreground">
            External course catalog is currently unreachable ({state.message}). All built-in offline
            incident drills above remain fully available.
          </p>
        )}
        {state.kind === "ready" && !course && <CourseList courses={state.courses} onOpen={open} />}
        {state.kind === "ready" && course && module && (
          <Player course={course} module={module} onBack={back} />
        )}
        {state.kind === "ready" && (
          <p className="mt-3 text-xs text-muted-foreground">Site key {COURSE_SITE}</p>
        )}
      </div>
    </section>
  );
}

function badge(availability: ReturnType<typeof moduleAvailability>): string {
  if (availability.kind === "approved") return "Reviewed";
  if (availability.kind === "generating") return "Generating";
  return "Draft · in review";
}

function CourseList({ courses, onOpen }: { courses: Course[]; onOpen: (slug: string) => void }) {
  if (courses.length === 0) return <p>No courses are listed for this site yet.</p>;
  return (
    <div className="section-grid two">
      {courses.map((c) => {
        const first = c.modules[0];
        const availability = first ? moduleAvailability(first) : ({ kind: "generating" } as const);
        const playable = "playable" in availability && availability.playable;
        return (
          <article className="resource-card" key={c.id}>
            <div className="resource-card-header">
              <div className="resource-card-icon">
                <GraduationCap size={22} />
              </div>
              <div>
                <h3>{c.title}</h3>
                {c.outcome && <p>{c.outcome}</p>}
              </div>
            </div>
            {c.primaryInteraction && (
              <p className="mt-3 text-sm">
                <strong>Practice:</strong> {c.primaryInteraction}
              </p>
            )}
            {c.deliverable && (
              <p className="mt-1 text-sm">
                <strong>You leave with:</strong> {c.deliverable}
              </p>
            )}
            <div className="resource-card-footer">
              <span className="text-xs text-muted-foreground">
                {badge(availability)}
                {first?.durationMinutes ? ` · about ${first.durationMinutes} min` : ""}
              </span>
              <button
                type="button"
                className="to-btn-gold ml-auto inline-flex items-center gap-1.5 text-xs"
                disabled={!playable}
                onClick={() => onOpen(c.slug)}
              >
                {availability.kind === "generating"
                  ? "Being generated"
                  : playable
                    ? "Start"
                    : "In review"}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function Player({
  course,
  module,
  onBack,
}: {
  course: Course;
  module: CourseModule;
  onBack: () => void;
}) {
  const availability = moduleAvailability(module);
  const src = moduleHtmlUrl(module);
  const playable = Boolean(src) && "playable" in availability && availability.playable;
  return (
    <article aria-label={`${course.title}, module ${module.sequence}`} className="stack">
      <p>
        <button
          type="button"
          className="to-btn-gold inline-flex items-center gap-1.5 text-xs"
          onClick={onBack}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All courses
        </button>
      </p>
      {availability.kind !== "approved" && (
        <p role="note" className="hero-copy text-[var(--muted)]">
          Draft. This module was generated with AI assistance and has not yet been reviewed by a
          subject expert. Treat its content as a starting point, not as advice.
        </p>
      )}
      {playable && src ? (
        <iframe
          title={`${course.title} — ${module.title}`}
          src={src}
          sandbox="allow-scripts"
          loading="lazy"
          className="aspect-video min-h-[28rem] w-full rounded-xl border border-border bg-background"
        />
      ) : (
        <p>This module is not available to play yet.</p>
      )}
      <p className="flex flex-wrap items-center gap-4 text-sm">
        {playable && src && (
          <>
            <a
              href={src}
              download={offlineFileName(course, module)}
              className="inline-flex items-center gap-1.5 hover:underline"
              onClick={() =>
                recordEvent("offline_download", {
                  courseId: course.id,
                  moduleId: module.id,
                  version: module.version,
                })
              }
            >
              <Download className="h-3.5 w-3.5" />
              Download for offline use{module.bytes ? ` (${formatBytes(module.bytes)})` : ""}
            </a>
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open full screen
            </a>
          </>
        )}
        {module.sha256 && (
          <span className="text-xs text-[var(--muted)]">
            version {module.version} · sha256 {module.sha256.slice(0, 12)}…
          </span>
        )}
        {module.review?.reviewer && module.review.reviewedOn && (
          <span className="text-xs text-[var(--muted)]">
            Reviewed by {module.review.reviewer} on {module.review.reviewedOn}
          </span>
        )}
      </p>
    </article>
  );
}

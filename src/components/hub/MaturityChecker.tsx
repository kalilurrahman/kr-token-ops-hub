import { useState } from "react";
import { CHECKLISTS, MATURITY } from "./hub-data";

export function MaturityChecker() {
  const [level, setLevel] = useState(0);
  const [done, setDone] = useState<boolean[]>(() => new Array(CHECKLISTS.length).fill(false));
  const m = MATURITY[level];
  const doneCount = done.filter(Boolean).length;

  return (
    <section className="hub-pane">
      <div className="hub-card">
        <div className="hub-sec-title">TokenOps maturity level</div>
        <div className="hub-maturity-row">
          {MATURITY.map((mm, i) => (
            <button
              key={mm.name}
              className={`hub-maturity-card ${i === level ? "active" : ""}`}
              onClick={() => setLevel(i)}
            >
              <div className="lvl">{i + 1}</div>
              <div className="name">{mm.name}</div>
            </button>
          ))}
        </div>
        <p className="hub-maturity-desc">{m.desc}</p>
        <div className="hub-tag-row">
          {m.checks.map((c) => (
            <span key={c} className="hub-tag">
              {c}
            </span>
          ))}
        </div>
      </div>

      <div className="hub-card">
        <div className="hub-sec-title">Implementation checklist</div>
        <svg
          viewBox="0 0 100 8"
          preserveAspectRatio="none"
          className="hub-progress-outer h-2 w-full overflow-hidden rounded-full bg-surface-2"
          aria-hidden="true"
        >
          <rect
            x={0}
            y={0}
            width={(doneCount / CHECKLISTS.length) * 100}
            height={8}
            rx={4}
            className="fill-saving"
          />
        </svg>
        <div className="hub-progress-label">
          {doneCount} of {CHECKLISTS.length} complete
        </div>
        {CHECKLISTS.map((item, i) => (
          <label key={item.t} className="hub-check-item">
            <input
              type="checkbox"
              checked={done[i]}
              onChange={() => setDone((prev) => prev.map((v, j) => (i === j ? !v : v)))}
            />
            <div>
              <div className={done[i] ? "done" : ""}>{item.t}</div>
              <div className="sub">
                Level {item.l} — {["Ad hoc", "Instrumented", "Optimized", "Governed"][item.l - 1]}
              </div>
            </div>
          </label>
        ))}
      </div>
    </section>
  );
}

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
        <div className="hub-progress-outer">
          <div
            className="hub-progress-inner"
            style={{ width: (doneCount / CHECKLISTS.length) * 100 + "%" }}
          />
        </div>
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

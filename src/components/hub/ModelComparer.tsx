import { useState } from "react";
import { fmt, fmtN, MODELS } from "./hub-data";
import { Slider } from "./hub-controls";

export function ModelComparer() {
  const [inp, setInp] = useState(2000);
  const [out, setOut] = useState(500);
  const [reqs, setReqs] = useState(500_000);
  const costs = MODELS.map((m) => ({
    ...m,
    monthly: reqs * ((inp * m.inp) / 1e6 + (out * m.out) / 1e6),
  }));
  const minCost = Math.min(...costs.map((c) => c.monthly));
  const maxCost = Math.max(...costs.map((c) => c.monthly));
  const best = costs.find((c) => c.monthly === minCost)!;
  const worst = costs.find((c) => c.monthly === maxCost)!;

  return (
    <section className="hub-pane">
      <div className="hub-card">
        <div className="hub-sec-title">Live cost estimator by model</div>
        <Slider
          label="Input tokens / request"
          v={inp}
          set={setInp}
          min={500}
          max={10_000}
          step={100}
          fmt={(n) => n.toLocaleString()}
        />
        <Slider
          label="Output tokens / request"
          v={out}
          set={setOut}
          min={100}
          max={3000}
          step={50}
          fmt={(n) => n.toLocaleString()}
        />
        <Slider
          label="Requests per month"
          v={reqs}
          set={setReqs}
          min={10_000}
          max={5_000_000}
          step={10_000}
          fmt={fmtN}
        />
      </div>

      <div className="hub-compare-grid">
        {costs.map((m) => {
          const cls = m.monthly === minCost ? "best" : m.monthly === maxCost ? "worst" : "";
          const tone = m.tier === "Frontier" ? "amber" : m.tier === "Mid" ? "blue" : "green";
          return (
            <div key={m.model} className={`hub-compare-card ${cls}`}>
              <div className="provider">{m.provider}</div>
              <div className="model">{m.model}</div>
              <div className="price">
                {fmt(m.monthly)}
                <span className="suffix">/mo</span>
              </div>
              <div className="price2">
                ${m.inp}/1M in · ${m.out}/1M out
              </div>
              <div className="meta">
                <span className={`hub-pill ${tone}`}>{m.tier}</span>
                <span className="hub-tag">{m.ctx}</span>
              </div>
              <div className="note">
                {m.monthly === minCost
                  ? "✓ Cheapest option"
                  : m.monthly === maxCost
                    ? "Most expensive"
                    : fmt(m.monthly - minCost) + " vs cheapest"}
              </div>
            </div>
          );
        })}
      </div>

      <div className="hub-insight">
        <b>At these parameters:</b> {best.provider} {best.model} costs{" "}
        <b>{fmt(best.monthly)}/month</b> —{" "}
        <b>{Math.round(worst.monthly / Math.max(best.monthly, 1))}×</b> cheaper than {worst.model}{" "}
        at {fmt(worst.monthly)}. For tasks where {best.model} meets quality bars, the savings are
        immediate.
      </div>
    </section>
  );
}

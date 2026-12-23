import { useId, useMemo, useState } from "react";
import { HUB_IMPLEMENTATION_COST, paybackMonths } from "@/lib/hub-payback";
import { fmt, fmtN, PRESETS, type PresetKey } from "./hub-data";
import { Metric, Slider } from "./hub-controls";

export function SavingsCalc() {
  const presetId = useId();
  const [preset, setPreset] = useState<PresetKey>("openai");
  const [reqs, setReqs] = useState(3_000_000);
  const [inp, setInp] = useState(2000);
  const [out, setOut] = useState(500);
  const [cache, setCache] = useState(40);
  const [batch, setBatch] = useState(25);
  const [compress, setCompress] = useState(30);
  const [tier, setTier] = useState(50);
  const [outopt, setOutopt] = useState(25);

  const calc = useMemo(() => {
    const p = PRESETS[preset];
    const inpRate = p.inp / 1e6;
    const outRate = p.out / 1e6;
    const baseline = reqs * (inp * inpRate + out * outRate);
    const cacheSave = (cache / 100) * baseline;
    const remain = baseline - cacheSave;
    const compressSave = (compress / 100) * 0.2 * remain;
    const batchSave = (batch / 100) * 0.5 * remain;
    const tierSave = (tier / 100) * 0.5 * remain * (1 - cache / 100);
    const outSave = (outopt / 100) * 0.35 * remain;
    const totalSave = Math.min(
      cacheSave + compressSave + batchSave + tierSave + outSave,
      baseline * 0.92,
    );
    const optimized = baseline - totalSave;
    const savePct = baseline ? totalSave / baseline : 0;
    const payback = paybackMonths(HUB_IMPLEMENTATION_COST, totalSave); // totalSave is monthly
    const levers = [
      { name: "Semantic caching", save: cacheSave, fillClass: "fill-saving" },
      { name: "Model tiering", save: tierSave, fillClass: "fill-money" },
      { name: "Batch API routing", save: batchSave, fillClass: "fill-info" },
      { name: "Prompt compression", save: compressSave, fillClass: "fill-primary" },
      { name: "Output constraints", save: outSave, fillClass: "fill-muted-foreground" },
    ].sort((a, b) => b.save - a.save);
    return { baseline, optimized, totalSave, savePct, payback, levers, preset: p };
  }, [preset, reqs, inp, out, cache, batch, compress, tier, outopt]);

  return (
    <section className="hub-pane">
      <div className="hub-card">
        <div className="hub-sec-title">Optimization savings calculator</div>
        <div className="hub-row">
          <label htmlFor={presetId}>Provider preset</label>
          <select
            id={presetId}
            value={preset}
            onChange={(e) => setPreset(e.target.value as PresetKey)}
          >
            {Object.entries(PRESETS).map(([key, p]) => (
              <option key={key} value={key}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <Slider
          label="Requests per month"
          v={reqs}
          set={setReqs}
          min={100_000}
          max={10_000_000}
          step={100_000}
          fmt={fmtN}
        />
        <Slider
          label="Avg input tokens / request"
          v={inp}
          set={setInp}
          min={500}
          max={8000}
          step={100}
          fmt={(n) => n.toLocaleString()}
        />
        <Slider
          label="Avg output tokens / request"
          v={out}
          set={setOut}
          min={100}
          max={2000}
          step={50}
          fmt={(n) => n.toLocaleString()}
        />
        <Slider
          label="Cache hit rate (%)"
          v={cache}
          set={setCache}
          min={0}
          max={90}
          step={1}
          fmt={(n) => n + "%"}
        />
        <Slider
          label="Batch processing share (%)"
          v={batch}
          set={setBatch}
          min={0}
          max={80}
          step={1}
          fmt={(n) => n + "%"}
        />
        <Slider
          label="Prompt compression (%)"
          v={compress}
          set={setCompress}
          min={0}
          max={60}
          step={1}
          fmt={(n) => n + "%"}
        />
        <Slider
          label="Model tiering share (%)"
          v={tier}
          set={setTier}
          min={0}
          max={80}
          step={1}
          fmt={(n) => n + "%"}
        />
        <Slider
          label="Output constraint savings (%)"
          v={outopt}
          set={setOutopt}
          min={0}
          max={40}
          step={1}
          fmt={(n) => n + "%"}
        />
      </div>

      <div className="hub-metrics">
        <Metric label="Baseline monthly" val={fmt(calc.baseline)} />
        <Metric label="Optimized monthly" val={fmt(calc.optimized)} tone="green" />
        <Metric label="Monthly savings" val={fmt(calc.totalSave)} tone="green" />
        <Metric label="Savings rate" val={(calc.savePct * 100).toFixed(1) + "%"} tone="blue" />
        <Metric label="Payback (months)" val={calc.payback.toFixed(1)} />
        <Metric label="Annual savings" val={fmt(calc.totalSave * 12)} tone="green" />
      </div>

      <div className="hub-card">
        <div className="hub-sec-title">Savings breakdown by lever</div>
        {calc.levers.map((l) => {
          const pct = calc.totalSave ? Math.round((l.save / calc.totalSave) * 100) : 0;
          return (
            <div key={l.name} className="hub-bar-row">
              <span className="hub-bar-lbl">{l.name}</span>
              <div className="hub-bar-wrap">
                <svg
                  viewBox="0 0 100 10"
                  preserveAspectRatio="none"
                  className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2"
                  aria-hidden="true"
                >
                  <rect
                    x={0}
                    y={0}
                    width={Math.min(pct, 100)}
                    height={10}
                    rx={5}
                    className={l.fillClass}
                  />
                </svg>
              </div>
              <span className="hub-bar-pct">{pct}%</span>
            </div>
          );
        })}
        <table className="hub-table">
          <thead>
            <tr>
              <th>Lever</th>
              <th>Monthly saving</th>
              <th>% of total</th>
              <th>Complexity</th>
            </tr>
          </thead>
          <tbody>
            {calc.levers.map((l) => {
              const pct = calc.totalSave ? Math.round((l.save / calc.totalSave) * 100) : 0;
              const tone =
                l.save > calc.totalSave * 0.35
                  ? "green"
                  : l.save > calc.totalSave * 0.15
                    ? "amber"
                    : "blue";
              const label =
                l.save > calc.totalSave * 0.35
                  ? "High ROI"
                  : l.save > calc.totalSave * 0.15
                    ? "Medium"
                    : "Lower ROI";
              return (
                <tr key={l.name}>
                  <td>{l.name}</td>
                  <td>{fmt(l.save)}</td>
                  <td>{pct}%</td>
                  <td>
                    <span className={`hub-pill ${tone}`}>{label}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="hub-insight">
        <b>Summary:</b> At {fmtN(reqs)} monthly requests on {calc.preset.name}, baseline is{" "}
        <b>{fmt(calc.baseline)}/month</b>. Applying all levers reduces this to {fmt(calc.optimized)}{" "}
        — a <b>{(calc.savePct * 100).toFixed(0)}% reduction</b> saving {fmt(calc.totalSave * 12)}{" "}
        annually. Biggest lever: <b>{calc.levers[0].name}</b>.
      </div>
    </section>
  );
}

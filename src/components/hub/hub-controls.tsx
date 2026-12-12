import { useId } from "react";

export function Slider({
  label,
  v,
  set,
  min,
  max,
  step,
  fmt,
}: {
  label: string;
  v: number;
  set: (n: number) => void;
  min: number;
  max: number;
  step: number;
  fmt: (n: number) => string;
}) {
  const id = useId();
  return (
    <div className="hub-row">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={v}
        onChange={(e) => set(+e.target.value)}
      />
      <span className="hub-val">{fmt(v)}</span>
    </div>
  );
}

export function Metric({
  label,
  val,
  tone,
}: {
  label: string;
  val: string;
  tone?: "green" | "blue" | "amber" | "red";
}) {
  return (
    <div className="hub-metric">
      <div className="hub-metric-label">{label}</div>
      <div className={`hub-metric-val ${tone ?? ""}`}>{val}</div>
    </div>
  );
}

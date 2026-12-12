import { hostedModelOptions } from "@/tokenops/data";

export const fmt = (n: number, d = 0) =>
  Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: d }) : "—";
export const usd = (n: number, d = 0) => "$" + fmt(n, d);

export function getHostedModel(id: string) {
  return hostedModelOptions.find((model) => model.id === id) ?? hostedModelOptions[0];
}

export function NumField({
  label,
  value,
  set,
  step,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  step?: number;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        value={value}
        step={step ?? 1}
        onChange={(e) => set(Number(e.target.value))}
      />
    </label>
  );
}

export function ModelField({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (id: string) => void;
}) {
  return (
    <label>
      {label}
      <select value={value} onChange={(event) => set(event.target.value)}>
        {hostedModelOptions.map((model) => (
          <option key={model.id} value={model.id}>
            {model.provider} · {model.name}
          </option>
        ))}
      </select>
    </label>
  );
}

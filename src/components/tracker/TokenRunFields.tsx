import { totalTokens } from "@/lib/token-tracker";
import type { TokenUsage } from "@/types/token-tracker.types";

export function NumberField({
  label,
  value,
  onChange,
  step = 1,
  max = 1_000_000_000_000,
  disabled = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  max?: number;
  disabled?: boolean;
}) {
  return (
    <label className="grid gap-2 text-sm font-semibold text-[var(--ink)]">
      {label}
      <input
        className="min-h-11 min-w-0 rounded-md px-3 font-mono font-normal tabular-nums"
        type="number"
        min="0"
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        disabled={disabled}
        required
      />
    </label>
  );
}

export function UsageFields({
  title,
  usage,
  onChange,
  disabled = false,
}: {
  title: string;
  usage: TokenUsage;
  onChange: (usage: TokenUsage) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="min-w-0 rounded-lg border border-[var(--line)] p-4">
      <legend className="px-2 font-display text-lg font-semibold">{title}</legend>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumberField
          label="Input tokens"
          value={usage.input}
          disabled={disabled}
          onChange={(input) => onChange({ ...usage, input })}
        />
        <NumberField
          label="Cached input (subset)"
          value={usage.cachedInput}
          disabled={disabled}
          onChange={(cachedInput) => onChange({ ...usage, cachedInput })}
        />
        <NumberField
          label="Output tokens"
          value={usage.output}
          disabled={disabled}
          onChange={(output) => onChange({ ...usage, output })}
        />
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">
        Total: <strong className="to-metric">{totalTokens(usage).toLocaleString()}</strong> tokens.
        Cached input is included in input, not added again.
      </p>
    </fieldset>
  );
}

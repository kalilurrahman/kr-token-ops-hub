import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Check, CheckCheck, Copy, ShieldCheck, X } from "lucide-react";
import { caveman } from "../data/tokenopsContent";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { createPromptHandoffSearch, resolvePromptHandoff } from "@/lib/prompt-handoff";
import {
  CAVEMAN_PRESETS,
  compressCavemanPrompt,
  type CompressionIntensity,
} from "@/lib/caveman-compressor";
import { hostedModelOptions } from "@/tokenops/data";

export const Route = createFileRoute("/caveman")({
  validateSearch: (search: Record<string, unknown>): { prompt?: string; handoff?: string } => ({
    ...(typeof search.prompt === "string" ? { prompt: search.prompt } : {}),
    ...(typeof search.handoff === "string" ? { handoff: search.handoff } : {}),
  }),
  component: CavemanPage,
  head: () => ({
    meta: [
      { title: "Caveman Compression & Live Prompt Diff Lab — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Apply concise, telegram-style prompting with our live browser-local Caveman Prompt Compressor, token diff viewer, and monthly dollar savings table.",
      },
      {
        property: "og:title",
        content: "Caveman Compression & Live Prompt Diff Lab — TokenOps Atlas",
      },
      {
        property: "og:description",
        content:
          "Compress prompts live in your browser, inspect removed filler tokens, and calculate monthly savings across verified models.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const INTENSITY_MODES: readonly { id: CompressionIntensity; label: string }[] = [
  { id: "light", label: "Light (Safe cleanup)" },
  { id: "balanced", label: "Balanced (Production default)" },
  { id: "caveman", label: "Caveman (Telegram max)" },
];

function CavemanPage() {
  const search = Route.useSearch();
  const { profile, formatMoney } = useWorkspace();
  const [prompt, setPrompt] = useState<string>(
    () => resolvePromptHandoff(search) ?? CAVEMAN_PRESETS.systemPrompt.prompt,
  );
  const [monthlyCalls, setMonthlyCalls] = useState<number>(
    CAVEMAN_PRESETS.systemPrompt.monthlyCalls,
  );
  const [intensity, setIntensity] = useState<CompressionIntensity>("balanced");
  const [copiedCompressed, setCopiedCompressed] = useState(false);
  const [copiedSkill, setCopiedSkill] = useState(false);

  useEffect(() => {
    const incoming = resolvePromptHandoff(search);
    if (incoming) setPrompt(incoming);
  }, [search]);

  const result = useMemo(() => compressCavemanPrompt(prompt, intensity), [prompt, intensity]);

  const benchmarkModels = useMemo(
    () => hostedModelOptions.filter((m) => m.outputPrice > 0).slice(0, 6),
    [],
  );

  const copyCompressed = async () => {
    try {
      await navigator.clipboard.writeText(result.compressed);
      setCopiedCompressed(true);
      setTimeout(() => setCopiedCompressed(false), 1600);
    } catch {
      setCopiedCompressed(false);
    }
  };

  const navigate = Route.useNavigate();
  const [copiedOptimize, setCopiedOptimize] = useState(false);

  const bestModelSavings = useMemo(() => {
    if (benchmarkModels.length === 0) return { name: "—", savedUsd: 0 };
    return benchmarkModels.reduce(
      (best, model) => {
        const savedUsd =
          Math.max(0, result.originalTokens - result.compressedTokens) *
          (monthlyCalls / 1_000_000) *
          model.inputPrice;
        return savedUsd > best.savedUsd ? { name: model.name, savedUsd } : best;
      },
      { name: benchmarkModels[0].name, savedUsd: 0 },
    );
  }, [benchmarkModels, result.originalTokens, result.compressedTokens, monthlyCalls]);

  const openInOptimize = async () => {
    try {
      await navigator.clipboard.writeText(result.compressed);
      setCopiedOptimize(true);
    } catch {
      setCopiedOptimize(false);
    }
    window.setTimeout(() => {
      void navigate({ to: "/optimize", search: { tab: "prompt-diff" } });
    }, 180);
  };

  const copySkill = async () => {
    try {
      await navigator.clipboard.writeText(caveman.skillSnippet);
      setCopiedSkill(true);
      setTimeout(() => setCopiedSkill(false), 1500);
    } catch {
      setCopiedSkill(false);
    }
  };

  const loadPreset = (key: keyof typeof CAVEMAN_PRESETS) => {
    setPrompt(CAVEMAN_PRESETS[key].prompt);
    setMonthlyCalls(CAVEMAN_PRESETS[key].monthlyCalls);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <p className="eyebrow">Prompt compression lab · 100% browser-local</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight text-foreground">
        Caveman Compression
      </h1>
      <p className="mt-3 max-w-3xl text-base text-muted-foreground">{caveman.what}</p>

      {/* Interactive Live Caveman Prompt Compressor & Diff Playground */}
      <section
        className="mt-8 rounded-2xl border border-border bg-card p-6"
        aria-label="Live Caveman Prompt Compressor"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div>
            <h2 className="text-xl font-semibold text-foreground">
              Live Prompt Compressor &amp; Token Diff Lab
            </h2>
            <p className="mt-1 m-0 text-xs text-muted-foreground">
              Paste any system prompt or agent instruction. Inspect stripped filler words and
              quantify monthly input savings across Dec 2026 models.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CAVEMAN_PRESETS) as (keyof typeof CAVEMAN_PRESETS)[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => loadPreset(key)}
                className="secondary-action whitespace-nowrap text-xs"
              >
                {CAVEMAN_PRESETS[key].label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Original Tokens</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
              {result.originalTokens.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Compressed Tokens</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">
              {result.compressedTokens.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">Token Cut</div>
            <div className="mt-0.5 font-mono text-lg font-bold text-saving">
              -{result.savingsPct.toFixed(1)}%
            </div>
          </div>
          <div className="rounded-lg border border-border bg-surface-1 p-3">
            <div className="text-[11px] font-medium text-muted-foreground">
              Best Savings ({bestModelSavings.name})
            </div>
            <div className="mt-0.5 font-mono text-lg font-bold text-money-text">
              {formatMoney(bestModelSavings.savedUsd, {
                applyDiscount: true,
                maximumFractionDigits: 2,
              })}
              /mo
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="filter-tabs" role="tablist" aria-label="Compression intensity">
            {INTENSITY_MODES.map((mode) => (
              <button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={intensity === mode.id}
                onClick={() => setIntensity(mode.id)}
                className={`filter-tab min-h-10 whitespace-nowrap ${intensity === mode.id ? "active" : ""}`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <span>Monthly calls</span>
            <input
              type="number"
              min={1}
              value={monthlyCalls}
              onChange={(e) => setMonthlyCalls(Math.max(0, Number(e.target.value)))}
              className="min-h-10 w-32 rounded-lg border border-border bg-surface-1 px-2.5 py-1.5 font-mono text-xs text-foreground"
            />
          </label>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
              <label htmlFor="caveman-input" className="font-semibold text-foreground">
                Original prompt
              </label>
              <span className="font-mono">~{result.originalTokens.toLocaleString()} tokens</span>
            </div>
            <textarea
              id="caveman-input"
              rows={7}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border bg-surface-1 p-3.5 font-mono text-xs leading-6 text-foreground"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
              <span className="font-semibold text-saving">
                Compressed prompt (~{result.compressedTokens.toLocaleString()} tok, -
                {result.savingsPct.toFixed(1)}%)
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void openInOptimize()}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border bg-surface-1 px-2.5 text-xs font-semibold text-foreground whitespace-nowrap hover:border-primary/60"
                >
                  <span>{copiedOptimize ? "Copied — Opening…" : "Open in Optimize"}</span>
                  <ArrowRight size={13} aria-hidden="true" />
                </button>
                <Link
                  to="/governance"
                  search={{ tab: "linter", ...createPromptHandoffSearch(result.compressed) }}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border bg-surface-1 px-2.5 text-xs font-semibold text-primary whitespace-nowrap hover:border-primary/60"
                >
                  <ShieldCheck size={13} aria-hidden="true" />
                  <span>Lint Prefix</span>
                </Link>
                <button
                  type="button"
                  onClick={() => void copyCompressed()}
                  className="inline-flex min-h-9 items-center gap-1 rounded-md border border-border bg-surface-1 px-2.5 text-xs font-semibold text-money-text whitespace-nowrap hover:border-primary/60"
                >
                  {copiedCompressed ? <CheckCheck size={13} /> : <Copy size={13} />}
                  <span>{copiedCompressed ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>
            <textarea
              readOnly
              rows={7}
              aria-label="Compressed prompt output"
              value={result.compressed}
              className="mt-1.5 w-full rounded-xl border border-saving/40 bg-saving-fill p-3.5 font-mono text-xs leading-6 text-foreground"
            />
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-border bg-surface-1 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-foreground">
              Removed token diff (struck words stripped)
            </span>
            <span className="font-mono tabular-nums text-muted-foreground">
              Saved {result.tokensSaved} tok/call ·{" "}
              {((result.tokensSaved * monthlyCalls) / 1_000_000).toFixed(2)}M tokens/month
            </span>
          </div>
          <p className="mt-2 m-0 text-xs leading-6 text-foreground">
            {result.diffSegments.map((seg, idx) =>
              seg.removed ? (
                <del key={idx} className="text-risk line-through opacity-80">
                  {seg.text}
                </del>
              ) : (
                <span key={idx}>{seg.text}</span>
              ),
            )}
          </p>
          {result.appliedRules.length > 0 && (
            <p className="mt-2.5 m-0 border-t border-border pt-2 text-xs text-muted-foreground">
              Rules applied: {result.appliedRules.join(" · ")}
            </p>
          )}
        </div>

        {/* Mobile benchmark card layout */}
        <div className="mt-4 grid gap-2.5 md:hidden tabular-nums">
          {benchmarkModels.map((model) => {
            const origUsd = ((result.originalTokens * monthlyCalls) / 1_000_000) * model.inputPrice;
            const compUsd =
              ((result.compressedTokens * monthlyCalls) / 1_000_000) * model.inputPrice;
            const savedUsd = Math.max(0, origUsd - compUsd);
            return (
              <article
                key={model.id}
                className="rounded-xl border border-border bg-surface-1 p-3.5 text-xs"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <strong className="text-sm text-foreground">{model.name}</strong>
                    <span className="ml-1.5 text-muted-foreground">{model.provider}</span>
                  </div>
                  <strong className="font-mono text-sm text-saving">
                    -{formatMoney(savedUsd, { applyDiscount: true, maximumFractionDigits: 2 })}
                  </strong>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 border-t border-border pt-2 font-mono">
                  <div>
                    <span className="block text-[11px] font-sans text-muted-foreground">
                      Original / mo
                    </span>
                    <span className="text-foreground">
                      {formatMoney(origUsd, { applyDiscount: true, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[11px] font-sans text-muted-foreground">
                      Compressed / mo
                    </span>
                    <span className="text-foreground">
                      {formatMoney(compUsd, { applyDiscount: true, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Desktop benchmark table */}
        <div className="mt-4 hidden overflow-x-auto rounded-xl border border-border bg-surface-1 md:block">
          <table className="w-full border-collapse text-left text-xs tabular-nums">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="p-3 font-semibold text-foreground">Model</th>
                <th className="p-3 font-semibold text-foreground">Original / mo</th>
                <th className="p-3 font-semibold text-foreground">Compressed / mo</th>
                <th className="p-3 font-semibold text-foreground">
                  Monthly Savings ({profile.currency})
                </th>
              </tr>
            </thead>
            <tbody>
              {benchmarkModels.map((model) => {
                const origUsd =
                  ((result.originalTokens * monthlyCalls) / 1_000_000) * model.inputPrice;
                const compUsd =
                  ((result.compressedTokens * monthlyCalls) / 1_000_000) * model.inputPrice;
                const savedUsd = Math.max(0, origUsd - compUsd);
                return (
                  <tr key={model.id} className="border-b border-border last:border-b-0">
                    <td className="p-3">
                      <strong className="text-foreground">{model.name}</strong>
                      <span className="ml-1.5 text-muted-foreground">{model.provider}</span>
                    </td>
                    <td className="p-3 font-mono text-muted-foreground">
                      {formatMoney(origUsd, { applyDiscount: true, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 font-mono text-foreground">
                      {formatMoney(compUsd, { applyDiscount: true, maximumFractionDigits: 2 })}
                    </td>
                    <td className="p-3 font-mono font-semibold text-saving">
                      {formatMoney(savedUsd, { applyDiscount: true, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="mt-8 rounded-2xl border border-saving/40 bg-saving-fill p-5">
        <div className="text-sm font-semibold text-saving">Realistic savings</div>
        <p className="mt-1 text-sm">{caveman.savings}</p>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 font-semibold text-saving">
            <Check className="h-4 w-4" /> Keep
          </h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {caveman.keepList.map((k) => (
              <li key={k} className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-saving" />
                {k}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="flex items-center gap-2 font-semibold text-risk">
            <X className="h-4 w-4" /> Drop
          </h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {caveman.dropList.map((k) => (
              <li key={k} className="flex gap-2">
                <X className="mt-0.5 h-4 w-4 shrink-0 text-risk" />
                {k}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Before &rarr; after</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-muted/40 p-5">
          <div className="text-xs font-medium text-muted-foreground">Before</div>
          <p className="mt-2 text-sm">{caveman.example.before}</p>
        </div>
        <div className="rounded-2xl border border-saving/40 bg-saving-fill p-5">
          <div className="text-xs font-medium text-saving">After</div>
          <p className="mt-2 text-sm font-medium">{caveman.example.after}</p>
        </div>
      </div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Use it when</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
            {caveman.whenToUse.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-semibold">Skip it when</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm">
            {caveman.whenNotToUse.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      </div>

      <h2 className="mt-10 text-2xl font-semibold">Drop-in skill</h2>
      <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-background text-foreground">
        <div className="flex items-center justify-between border-b border-border px-4 py-2">
          <span className="text-xs text-ink-3">caveman-skill.txt</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void copySkill()}
            className="h-7 bg-surface-2 px-2.5 text-xs text-foreground hover:bg-surface-3 hover:text-foreground"
          >
            {copiedSkill ? (
              <CheckCheck className="h-3.5 w-3.5" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copiedSkill ? "Copied" : "Copy"}
          </Button>
        </div>
        <pre className="overflow-x-auto p-4 text-sm leading-relaxed" tabIndex={0}>
          <code>{caveman.skillSnippet}</code>
        </pre>
      </div>
    </div>
  );
}

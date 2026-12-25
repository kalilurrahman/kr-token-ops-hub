import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Check, X, Lightbulb } from "lucide-react";
import { toolGuides } from "../data/tokenopsContent";
import { hostedModelOptions, pricingReviewedDate } from "@/tokenops/data";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { CacheTtlBreakEvenCard } from "@/components/calculator/CacheTtlBreakEvenCard";
import { ToolPlanComparatorCard } from "@/components/toolkit/ToolPlanComparatorCard";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/tool-guides")({
  component: ToolGuidesPage,
  head: () => ({
    meta: [
      { title: "AI Tool Optimization Guides — TokenOps Atlas" },
      {
        name: "description",
        content:
          "Provider-specific guidance for reducing token, credit, character, request, and media-generation costs across major AI tools, with live pricing.json caching rates.",
      },
      { property: "og:title", content: "AI Tool Optimization Guides — TokenOps Atlas" },
      {
        property: "og:description",
        content:
          "Practical optimization playbooks for leading AI platforms, including live caching, TTL, and long-context cliff data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function formatDiscountPct(base: number | null, discounted: number | null): string {
  if (base === null || discounted === null || base <= 0) return "—";
  const pct = Math.round((1 - discounted / base) * 100);
  return pct > 0 ? `${pct}% off` : "0% off";
}

function ToolGuidesPage() {
  const { profile, formatRate } = useWorkspace();
  const [active, setActive] = useState(toolGuides[0].id);
  const guide = toolGuides.find((g) => g.id === active) ?? toolGuides[0];
  const hasDiscount = profile.enterpriseDiscountPct > 0;
  const maxCacheDiscountPct = useMemo(() => {
    return hostedModelOptions.reduce((best, m) => {
      if (!m.inputPrice || m.cachedInputPrice === null || m.inputPrice <= 0) return best;
      return Math.max(best, Math.round((1 - m.cachedInputPrice / m.inputPrice) * 100));
    }, 0);
  }, []);

  if (!guide) return null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12">
      <p className="eyebrow mb-1.5">Tool Playbooks</p>
      <h1 className="text-4xl font-bold tracking-tight">Tool-Specific Guides</h1>
      <p className="mt-3 max-w-3xl text-lg text-muted-foreground">
        How to spend the least on each major tool. Costs are billed in different units — tokens,
        credits, characters, requests — but the moves rhyme.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Playbooks</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {toolGuides.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Active Unit</div>
          <div className="mt-0.5 text-sm font-bold text-foreground capitalize">{guide.unit}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Models Indexed</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-foreground">
            {hostedModelOptions.length}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Max Cache Cut</div>
          <div className="mt-0.5 font-mono text-lg font-bold text-saving">
            {maxCacheDiscountPct}% off
          </div>
        </div>
      </div>

      {/* Single-row sticky mobile tool selector */}
      <div className="sticky top-[var(--header-h,56px)] z-20 -mx-1 mt-4 border-b border-border bg-background/95 px-1 py-2 backdrop-blur md:hidden no-print">
        <label className="flex items-center gap-2 text-xs">
          <span className="shrink-0 font-semibold text-muted-foreground">Tool</span>
          <select
            aria-label="Select AI tool playbook"
            value={active}
            onChange={(e) => setActive(e.target.value)}
            className="min-h-10 w-full rounded-lg border border-border bg-card px-3 text-sm font-medium text-foreground"
          >
            {toolGuides.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.unit})
              </option>
            ))}
          </select>
        </label>
      </div>

      <div
        className="mt-6 hidden flex-wrap gap-2 md:flex no-print"
        role="tablist"
        aria-label="Select AI tool playbook"
      >
        {toolGuides.map((g) => (
          <Button
            key={g.id}
            type="button"
            size="sm"
            variant={active === g.id ? "default" : "outline"}
            onClick={() => setActive(g.id)}
            aria-pressed={active === g.id}
            className="rounded-lg whitespace-nowrap"
          >
            {g.name}
          </Button>
        ))}
      </div>

      <section className="mt-8 rounded-xl border border-border bg-card p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-2xl font-semibold">{guide.name}</h2>
          <p className="text-xs font-medium text-muted-foreground">Billed in {guide.unit}</p>
        </div>
        <p className="mt-1 text-saving">{guide.tagline}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">Best for:</span> {guide.bestFor}
        </p>

        <h3 className="mt-6 font-semibold">Key levers</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {guide.keyLevers.map((l) => (
            <div key={l.title} className="rounded-lg border border-border bg-surface-1 p-4">
              <div className="font-medium">{l.title}</div>
              <div className="mt-1 text-sm text-muted-foreground">{l.detail}</div>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="font-semibold text-saving">Do this</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {guide.doThis.map((d, i) => (
                <li key={i} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-saving" />
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-risk">Avoid this</h3>
            <ul className="mt-2 space-y-2 text-sm">
              {guide.avoidThis.map((d, i) => (
                <li key={i} className="flex gap-2">
                  <X className="mt-0.5 h-4 w-4 shrink-0 text-risk" />
                  <span>{d}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mt-6 flex gap-2 rounded-lg border border-saving/40 bg-saving-fill p-4 text-sm">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-saving" />
          <span>
            <span className="font-semibold">Pro tip: </span>
            {guide.proTip}
          </span>
        </p>
      </section>

      <ToolPlanComparatorCard toolName={guide.name} />

      <div className="mt-12 flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="eyebrow mb-1">Live from pricing.json</p>
          <h2 id="caching-batch-heading" className="text-2xl font-semibold">
            Caching & long-context cliff rates
          </h2>
        </div>
        <p className="text-xs text-muted-foreground tabular-nums">
          Currency: {profile.currency}
          {hasDiscount ? ` · ${profile.enterpriseDiscountPct}% EDP applied` : " · List pricing"} ·
          Verified {pricingReviewedDate}
        </p>
      </div>

      {/* Mobile card layout for caching & cliff rates */}
      <div className="mt-4 grid gap-2.5 md:hidden tabular-nums">
        {hostedModelOptions.map((m) => (
          <article key={m.id} className="rounded-xl border border-border bg-card p-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <strong className="text-sm text-foreground">{m.name}</strong>
                <div className="text-muted-foreground">
                  {m.provider} · {m.tier}
                </div>
              </div>
              <span
                className={m.zdrEligible ? "font-semibold text-saving" : "text-muted-foreground"}
              >
                {m.zdrEligible ? "ZDR Eligible" : "Standard"}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border pt-2">
              <div>
                <span className="block text-[11px] text-muted-foreground">Base in / out (/M)</span>
                <span className="font-mono text-foreground">
                  {m.inputPrice !== null ? formatRate(m.inputPrice, true) : "—"} /{" "}
                  {m.outputPrice !== null ? formatRate(m.outputPrice, true) : "—"}
                </span>
              </div>
              <div>
                <span className="block text-[11px] text-muted-foreground">Cached read</span>
                <span className="font-mono font-semibold text-saving">
                  {m.cachedInputPrice !== null
                    ? `${formatRate(m.cachedInputPrice, true)} (${formatDiscountPct(m.inputPrice, m.cachedInputPrice)})`
                    : "—"}
                </span>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-[11px] text-muted-foreground">
              <span>
                {m.longContextThreshold
                  ? `Cliff >${Math.round(m.longContextThreshold / 1000)}K`
                  : "Flat up to context"}
              </span>
              <span>
                {m.cacheWriteShortPrice !== null
                  ? `Write: ${formatRate(m.cacheWriteShortPrice, true)}`
                  : "No write surcharge"}
              </span>
            </div>
          </article>
        ))}
      </div>

      <div
        className="mt-4 hidden overflow-x-auto rounded-xl border border-border bg-card md:block"
        role="region"
        aria-labelledby="caching-batch-heading"
        tabIndex={0}
      >
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-2 text-xs text-muted-foreground">
            <tr>
              <th className="p-3 font-medium">Model</th>
              <th className="p-3 font-medium">Base in / out (/M)</th>
              <th className="p-3 font-medium">Cached read</th>
              <th className="p-3 font-medium">Cache write & TTL</th>
              <th className="p-3 font-medium">Long-context cliff</th>
              <th className="p-3 font-medium">ZDR</th>
            </tr>
          </thead>
          <tbody>
            {hostedModelOptions.map((m) => {
              const hasCacheWrite =
                m.cacheWriteShortPrice !== null || m.cacheWriteLongPrice !== null;
              return (
                <tr key={m.id} className="border-t border-border">
                  <td className="p-3">
                    <div className="font-medium text-foreground">{m.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {m.provider} · {m.tier}
                    </div>
                  </td>
                  <td className="p-3 tabular-nums">
                    {m.inputPrice !== null ? formatRate(m.inputPrice, true) : "—"} /{" "}
                    {m.outputPrice !== null ? formatRate(m.outputPrice, true) : "—"}
                  </td>
                  <td className="p-3 tabular-nums">
                    {m.cachedInputPrice !== null ? (
                      <div>
                        <span className="font-medium text-saving">
                          {formatRate(m.cachedInputPrice, true)}
                        </span>
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          ({formatDiscountPct(m.inputPrice, m.cachedInputPrice)})
                        </span>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-3 text-xs tabular-nums">
                    {hasCacheWrite ? (
                      <div className="space-y-0.5">
                        {m.cacheWriteShortPrice !== null && (
                          <div>
                            {formatRate(m.cacheWriteShortPrice, true)}{" "}
                            <span className="text-muted-foreground">
                              ({m.cacheWriteShortLabel ?? "short"})
                            </span>
                          </div>
                        )}
                        {m.cacheWriteLongPrice !== null && (
                          <div>
                            {formatRate(m.cacheWriteLongPrice, true)}{" "}
                            <span className="text-muted-foreground">
                              ({m.cacheWriteLongLabel ?? "long"})
                            </span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-muted-foreground">No write surcharge</span>
                    )}
                  </td>
                  <td className="p-3 text-xs tabular-nums">
                    {m.longContextThreshold ? (
                      <div>
                        <div className="font-medium text-money-text">
                          &gt;{Math.round(m.longContextThreshold / 1000)}K tokens
                        </div>
                        <div className="text-muted-foreground">
                          {m.longContextInputPrice !== null
                            ? formatRate(m.longContextInputPrice, true)
                            : "—"}{" "}
                          /{" "}
                          {m.longContextOutputPrice !== null
                            ? formatRate(m.longContextOutputPrice, true)
                            : "—"}
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground">Flat up to context</span>
                    )}
                  </td>
                  <td className="p-3 text-xs">
                    <span
                      className={
                        m.zdrEligible ? "font-medium text-saving" : "text-muted-foreground"
                      }
                    >
                      {m.zdrEligible ? "Eligible" : "Standard"}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Async Batch APIs across Anthropic, OpenAI, and Gemini typically offer ~50% off standard
        input/output rates (24h SLA). Confirm negotiated enterprise terms and cache TTLs against
        each provider&apos;s current billing docs before budgeting.
      </p>

      <CacheTtlBreakEvenCard />
    </div>
  );
}

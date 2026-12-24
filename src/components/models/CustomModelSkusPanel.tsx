import { useState, type FormEvent } from "react";
import { Check, Plus, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";
import type { CustomModelSku } from "@/lib/workspace-context";

const PRESET_ENTERPRISE_SKUS: Omit<CustomModelSku, "id">[] = [
  {
    name: "Negotiated Frontier Enterprise SKU",
    provider: "Private Enterprise",
    inputPrice: 1.85,
    cachedInputPrice: 0.18,
    outputPrice: 7.4,
    contextTokens: 256_000,
    zdrEligible: true,
    notes: "Committed annual contract rate with ZDR addendum.",
  },
  {
    name: "Fine-Tuned Llama 4 70B (Internal vLLM)",
    provider: "Self-Hosted Cluster",
    inputPrice: 0.38,
    cachedInputPrice: 0.12,
    outputPrice: 0.92,
    contextTokens: 128_000,
    zdrEligible: true,
    notes: "Amortized 8x H200 cluster at 68% average utilization.",
  },
  {
    name: "Distilled Domain Classifier 8B",
    provider: "Self-Hosted Cluster",
    inputPrice: 0.06,
    cachedInputPrice: 0.02,
    outputPrice: 0.14,
    contextTokens: 32_000,
    zdrEligible: true,
    notes: "Internal LoRA triage & JSON extraction model.",
  },
];

export function CustomModelSkusPanel() {
  const { profile, updateProfile, formatRate } = useWorkspace();

  const [name, setName] = useState("");
  const [provider, setProvider] = useState("Private Enterprise");
  const [inputPrice, setInputPrice] = useState("1.50");
  const [cachedInputPrice, setCachedInputPrice] = useState("0.15");
  const [outputPrice, setOutputPrice] = useState("6.00");
  const [contextTokens, setContextTokens] = useState("200000");
  const [zdrEligible, setZdrEligible] = useState(true);
  const [notes, setNotes] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleAddSku = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const parsedIn = Number(inputPrice);
    const parsedOut = Number(outputPrice);
    const parsedCached = cachedInputPrice.trim() === "" ? null : Number(cachedInputPrice);
    const parsedContext = Number(contextTokens);

    const newSku: CustomModelSku = {
      id: `custom/${trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now().toString(36).slice(-4)}`,
      name: trimmedName,
      provider: provider.trim() || "Private Enterprise",
      inputPrice: Number.isFinite(parsedIn) ? Math.max(0, parsedIn) : 0,
      cachedInputPrice:
        parsedCached !== null && Number.isFinite(parsedCached) ? Math.max(0, parsedCached) : null,
      outputPrice: Number.isFinite(parsedOut) ? Math.max(0, parsedOut) : 0,
      contextTokens: Number.isFinite(parsedContext)
        ? Math.max(4_096, Math.round(parsedContext))
        : 128_000,
      zdrEligible,
      notes: notes.trim(),
    };

    updateProfile({ customModels: [newSku, ...profile.customModels].slice(0, 24) });
    setName("");
    setNotes("");
    setStatusMessage(
      `Added "${newSku.name}" — now active across Pareto Eval, SaaS Tier Designer, PTU Planner, and MCP Auditor.`,
    );
  };

  const handleAddPreset = (preset: Omit<CustomModelSku, "id">) => {
    const exists = profile.customModels.some(
      (m) => m.name.toLowerCase() === preset.name.toLowerCase(),
    );
    if (exists) {
      setStatusMessage(`"${preset.name}" is already in your workspace custom SKUs.`);
      return;
    }
    const sku: CustomModelSku = {
      ...preset,
      id: `custom/${preset.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
    };
    updateProfile({ customModels: [sku, ...profile.customModels].slice(0, 24) });
    setStatusMessage(`Loaded preset SKU "${sku.name}" into all compatible calculators.`);
  };

  const handleDeleteSku = (id: string) => {
    updateProfile({ customModels: profile.customModels.filter((sku) => sku.id !== id) });
    setStatusMessage("Removed custom model SKU from workspace.");
  };

  return (
    <section
      id="custom-skus"
      className="rounded-xl border border-border bg-card p-6"
      aria-labelledby="custom-skus-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">
            Private Rate Overrides · Browser-Local
          </div>
          <h2 id="custom-skus-heading" className="mt-1 text-xl font-semibold text-foreground">
            Custom Private Model SKU Overrides
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Define negotiated enterprise SKUs, fine-tuned internal endpoints, or amortized GPU
            cluster rates. Custom SKUs bypass global list-price EDP discounts and automatically
            populate model pickers across Pareto Eval Matrix, SaaS Tier Designer, PTU Planner, and
            MCP Tool-Bloat Auditor.
          </p>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 px-3 py-2 text-right font-mono text-xs">
          <div className="text-muted-foreground">Active custom SKUs</div>
          <div className="mt-0.5 text-lg font-semibold text-foreground">
            {profile.customModels.length} / 24
          </div>
        </div>
      </div>

      {/* Quick enterprise presets */}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
          <Sparkles size={13} aria-hidden="true" />
          Quick presets:
        </span>
        {PRESET_ENTERPRISE_SKUS.map((preset) => (
          <button
            key={preset.name}
            type="button"
            onClick={() => handleAddPreset(preset)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-1 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Plus size={12} aria-hidden="true" />
            <span>{preset.name}</span>
          </button>
        ))}
      </div>

      {/* Add SKU form */}
      <form
        onSubmit={handleAddSku}
        className="mt-5 grid gap-3 rounded-lg border border-border bg-surface-1 p-4 md:grid-cols-6"
      >
        <label className="grid gap-1 text-xs font-medium text-muted-foreground md:col-span-2">
          SKU / Model Name
          <input
            type="text"
            required
            placeholder="e.g. Fine-Tuned Claude Haiku Contract"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Provider / Host
          <input
            type="text"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Input ($ / Mtok)
          <input
            type="number"
            step="0.01"
            min={0}
            max={500}
            value={inputPrice}
            onChange={(e) => setInputPrice(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Cached In ($ / Mtok)
          <input
            type="number"
            step="0.01"
            min={0}
            max={500}
            placeholder="optional"
            value={cachedInputPrice}
            onChange={(e) => setCachedInputPrice(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Output ($ / Mtok)
          <input
            type="number"
            step="0.01"
            min={0}
            max={2000}
            value={outputPrice}
            onChange={(e) => setOutputPrice(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm text-foreground"
          />
        </label>

        <label className="grid gap-1 text-xs font-medium text-muted-foreground md:col-span-2">
          Contract / Cluster Notes
          <input
            type="text"
            placeholder="EDP term, GPU cluster assumptions, or routing tier..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">
          Context Window
          <input
            type="number"
            step={1000}
            min={4096}
            max={10000000}
            value={contextTokens}
            onChange={(e) => setContextTokens(e.target.value)}
            className="rounded-lg border border-border bg-card px-3 py-2 font-mono text-sm text-foreground"
          />
        </label>
        <label className="flex cursor-pointer items-center gap-2 self-end pb-2 text-xs font-medium text-foreground md:col-span-2">
          <input
            type="checkbox"
            checked={zdrEligible}
            onChange={(e) => setZdrEligible(e.target.checked)}
            className="h-4 w-4"
          />
          <span>Zero Data Retention (ZDR) compliant</span>
        </label>
        <div className="flex items-end">
          <button
            type="submit"
            className="primary-action button-action w-full justify-center text-xs"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Save Custom SKU</span>
          </button>
        </div>
      </form>

      {statusMessage && (
        <div
          role="status"
          className="mt-3 flex items-center gap-2 rounded-lg border border-saving/40 bg-saving/10 px-3 py-2 text-xs text-saving"
        >
          <Check size={14} aria-hidden="true" />
          <span>{statusMessage}</span>
        </div>
      )}

      {/* Existing Custom SKUs table */}
      <div className="mt-5">
        {profile.customModels.length === 0 ? (
          <div className="rounded-lg border border-dashed border-border bg-surface-1 p-6 text-center text-sm text-muted-foreground">
            No custom private SKUs configured yet. Add your negotiated enterprise contract rate or
            load a preset above to benchmark it side-by-side against public models.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-border bg-surface-1 font-mono text-muted-foreground uppercase">
                <tr>
                  <th className="px-3 py-2.5">Custom SKU</th>
                  <th className="px-3 py-2.5">Provider</th>
                  <th className="px-3 py-2.5 text-right">Input / Mtok</th>
                  <th className="px-3 py-2.5 text-right">Cached In</th>
                  <th className="px-3 py-2.5 text-right">Output / Mtok</th>
                  <th className="px-3 py-2.5 text-right">Context</th>
                  <th className="px-3 py-2.5">Compliance</th>
                  <th className="px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {profile.customModels.map((sku) => (
                  <tr key={sku.id} className="hover:bg-surface-1/60">
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-foreground">{sku.name}</div>
                      {sku.notes && <div className="mt-0.5 text-muted-foreground">{sku.notes}</div>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-muted-foreground">{sku.provider}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                      {formatRate(sku.inputPrice, false)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                      {sku.cachedInputPrice !== null
                        ? formatRate(sku.cachedInputPrice, false)
                        : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-semibold text-foreground">
                      {formatRate(sku.outputPrice, false)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-muted-foreground">
                      {Math.round(sku.contextTokens / 1000).toLocaleString()}K
                    </td>
                    <td className="px-3 py-2.5">
                      {sku.zdrEligible ? (
                        <span className="inline-flex items-center gap-1 rounded border border-saving/40 bg-saving/10 px-1.5 py-0.5 font-mono text-saving">
                          <ShieldCheck size={11} aria-hidden="true" />
                          ZDR
                        </span>
                      ) : (
                        <span className="font-mono text-muted-foreground">Standard</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteSku(sku.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-muted-foreground transition-colors hover:border-risk/50 hover:text-risk"
                        aria-label={`Delete ${sku.name}`}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                        <span>Remove</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

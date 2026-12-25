import { useState, useMemo } from "react";
import {
  Cloud,
  DollarSign,
  TrendingDown,
  CheckCircle2,
  Sliders,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

export function MultiCloudCommitOptimizerPanel() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const [monthlySpendUsd, setMonthlySpendUsd] = useState(45_000);
  const [anthropicCommitPct, setAnthropicCommitPct] = useState(40);
  const [openaiCommitPct, setOpenaiCommitPct] = useState(35);
  const [googleCommitPct, setGoogleCommitPct] = useState(25);
  const [addedItem, setAddedItem] = useState(false);

  const totalCommitPct = anthropicCommitPct + openaiCommitPct + googleCommitPct;

  // Blended discount calculations based on upfront commitments
  const blendedDiscountRate = useMemo(() => {
    const commitmentWeight = Math.min(100, totalCommitPct) / 100;
    return Math.round((0.08 + commitmentWeight * 0.22) * 100) / 100;
  }, [totalCommitPct]);

  const annualSpendBefore = monthlySpendUsd * 12;
  const annualSpendAfter = annualSpendBefore * (1 - blendedDiscountRate);
  const annualSavings = annualSpendBefore - annualSpendAfter;

  const handlePushToTray = () => {
    addBusinessCaseItem({
      id: `multicloud-commit-${Date.now()}`,
      title: `Multi-Cloud Token Commitment & Amortized Discount Optimization (${Math.round(blendedDiscountRate * 100)}% Blended)`,
      sourceTool: "Ops Studio Multi-Cloud Optimizer",
      sourcePath: "/studio?section=commitments",
      monthlyImpactUsd: Math.round(annualSavings / 12),
      implementationCostUsd: 5000,
      category: "savings",
      notes: `Allocated commitments across Anthropic (${anthropicCommitPct}%), OpenAI (${openaiCommitPct}%), and Google (${googleCommitPct}%). Achieved ${Math.round(blendedDiscountRate * 100)}% blended discount, saving $${Math.round(annualSavings).toLocaleString()}/year.`,
    });
    setAddedItem(true);
    setTimeout(() => setAddedItem(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary mb-2">
              <Cloud className="w-3.5 h-3.5" /> Studio Multi-Cloud Commitment Optimizer
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Multi-Cloud Token Commitment Pool & Amortized Discount Optimizer
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Optimize upfront commitments and annual spend pools across Anthropic PTUs, OpenAI
              EDPs, and Google flexible tiers to maximize blended volume discounts.
            </p>
          </div>
          <button
            onClick={handlePushToTray}
            disabled={addedItem}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm shadow hover:bg-primary/90 transition disabled:opacity-50"
          >
            {addedItem ? <CheckCircle2 className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            {addedItem ? "Pushed to Case Tray!" : "Push to Business Case Tray"}
          </button>
        </div>
      </div>

      {/* Sliders Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <h3 className="text-base font-semibold text-foreground">Monthly Uncommitted AI Spend</h3>
          <div>
            <div className="text-sm font-semibold text-foreground tabular-nums mb-2">
              ${monthlySpendUsd.toLocaleString()} / month ($
              {(monthlySpendUsd * 12).toLocaleString()} / year)
            </div>
            <input
              type="range"
              min="5000"
              max="250000"
              step="5000"
              value={monthlySpendUsd}
              onChange={(e) => setMonthlySpendUsd(Number(e.target.value))}
              className="w-full accent-primary cursor-pointer"
            />
          </div>

          <div className="pt-4 border-t border-border space-y-3">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Commitment Allocation Split
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Anthropic PTU Pool ({anthropicCommitPct}%)</span>
                <span className="tabular-nums font-semibold">
                  ${Math.round((monthlySpendUsd * anthropicCommitPct) / 100).toLocaleString()}/mo
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={anthropicCommitPct}
                onChange={(e) => setAnthropicCommitPct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>OpenAI EDP Pool ({openaiCommitPct}%)</span>
                <span className="tabular-nums font-semibold">
                  ${Math.round((monthlySpendUsd * openaiCommitPct) / 100).toLocaleString()}/mo
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={openaiCommitPct}
                onChange={(e) => setOpenaiCommitPct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Google Cloud Flex Pool ({googleCommitPct}%)</span>
                <span className="tabular-nums font-semibold">
                  ${Math.round((monthlySpendUsd * googleCommitPct) / 100).toLocaleString()}/mo
                </span>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={googleCommitPct}
                onChange={(e) => setGoogleCommitPct(Number(e.target.value))}
                className="w-full accent-primary cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Results Summary Box */}
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6 flex flex-col justify-between space-y-4">
          <div>
            <div className="text-xs font-semibold text-primary uppercase tracking-wider">
              Amortized Savings Summary
            </div>
            <div className="text-3xl font-black text-foreground tabular-nums mt-1">
              ${Math.round(annualSavings).toLocaleString()}{" "}
              <span className="text-sm font-normal text-muted-foreground">saved / year</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Achieves a blended volume discount of{" "}
              <strong className="text-foreground">{Math.round(blendedDiscountRate * 100)}%</strong>{" "}
              across multi-cloud provider commitments.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="bg-card rounded-xl p-3 border border-border">
              <div className="text-xs text-muted-foreground">Annual Spend Before</div>
              <div className="text-base font-bold text-foreground tabular-nums">
                ${Math.round(annualSpendBefore).toLocaleString()}
              </div>
            </div>
            <div className="bg-card rounded-xl p-3 border border-border">
              <div className="text-xs text-muted-foreground">Discounted Annual Spend</div>
              <div className="text-base font-bold text-saving tabular-nums">
                ${Math.round(annualSpendAfter).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-card border border-border text-xs text-muted-foreground flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" /> Commitments structured with
            flexible overage caps and quarterly true-up rights.
          </div>
        </div>
      </div>
    </div>
  );
}

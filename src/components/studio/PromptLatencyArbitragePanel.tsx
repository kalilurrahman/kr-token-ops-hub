import { useState, useMemo } from "react";
import {
  Globe,
  Zap,
  TrendingUp,
  CheckCircle2,
  Sliders,
  DollarSign,
  Clock,
  ArrowRight,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

interface RegionArbitrageOption {
  region: string;
  location: string;
  latencyMs: number;
  inputCostPerMUsd: number;
  outputCostPerMUsd: number;
  renewableEnergyPct: number;
  complianceCert: string;
}

const REGIONS: RegionArbitrageOption[] = [
  {
    region: "us-east-1",
    location: "N. Virginia, USA",
    latencyMs: 220,
    inputCostPerMUsd: 3.0,
    outputCostPerMUsd: 15.0,
    renewableEnergyPct: 45,
    complianceCert: "SOC2 / HIPAA",
  },
  {
    region: "us-west-2",
    location: "Oregon, USA",
    latencyMs: 190,
    inputCostPerMUsd: 3.0,
    outputCostPerMUsd: 15.0,
    renewableEnergyPct: 88,
    complianceCert: "SOC2 / FedRAMP",
  },
  {
    region: "eu-central-1",
    location: "Frankfurt, Germany",
    latencyMs: 380,
    inputCostPerMUsd: 3.2,
    outputCostPerMUsd: 16.0,
    renewableEnergyPct: 75,
    complianceCert: "GDPR / ISO27001",
  },
  {
    region: "ap-northeast-1",
    location: "Tokyo, Japan",
    latencyMs: 440,
    inputCostPerMUsd: 3.4,
    outputCostPerMUsd: 17.0,
    renewableEnergyPct: 60,
    complianceCert: "APPI / SOC2",
  },
  {
    region: "eu-west-3",
    location: "Paris, France (Discounted Spot)",
    latencyMs: 350,
    inputCostPerMUsd: 1.8,
    outputCostPerMUsd: 9.0,
    renewableEnergyPct: 92,
    complianceCert: "GDPR / EU Sovereign",
  },
];

export function PromptLatencyArbitragePanel() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const [monthlyTokenVolumeMillions, setMonthlyTokenVolumeMillions] = useState(150);
  const [selectedPrimaryRegion, setSelectedPrimaryRegion] = useState("us-west-2");
  const [selectedArbitrageRegion, setSelectedArbitrageRegion] = useState("eu-west-3");
  const [addedId, setAddedId] = useState(false);

  const primaryObj = REGIONS.find((r) => r.region === selectedPrimaryRegion) || REGIONS[1];
  const arbitrageObj = REGIONS.find((r) => r.region === selectedArbitrageRegion) || REGIONS[4];

  const primaryMonthlySpend =
    monthlyTokenVolumeMillions *
    (0.75 * primaryObj.inputCostPerMUsd + 0.25 * primaryObj.outputCostPerMUsd);
  const arbitrageMonthlySpend =
    monthlyTokenVolumeMillions *
    (0.75 * arbitrageObj.inputCostPerMUsd + 0.25 * arbitrageObj.outputCostPerMUsd);
  const monthlySavingsUsd = Math.max(0, primaryMonthlySpend - arbitrageMonthlySpend);

  const handlePushToTray = () => {
    addBusinessCaseItem({
      id: `latency-arbitrage-${Date.now()}`,
      title: `Regional Cost Arbitrage (${arbitrageObj.location} vs ${primaryObj.location})`,
      sourceTool: "Studio Latency & Cost Arbitrage Analyzer",
      sourcePath: "/studio?section=latency",
      monthlyImpactUsd: Math.round(monthlySavingsUsd),
      implementationCostUsd: 2800,
      category: "savings",
      notes: `Rerouted ${monthlyTokenVolumeMillions}M monthly tokens to ${arbitrageObj.location}. Latency delta: ${arbitrageObj.latencyMs - primaryObj.latencyMs}ms, saving $${Math.round(monthlySavingsUsd).toLocaleString()}/mo.`,
    });
    setAddedId(true);
    setTimeout(() => setAddedId(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary mb-2">
              <Globe className="w-3.5 h-3.5" /> Studio Analytics Labs
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              LLM Prompt Latency & Regional Cost Arbitrage Analyzer
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Compare global cloud region pricing, carbon greenops scores, compliance
              certifications, and TTFT/TPOT latencies to optimize multi-region LLM dispatch.
            </p>
          </div>
          <button
            onClick={handlePushToTray}
            disabled={addedId}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm shadow hover:bg-primary/90 transition disabled:opacity-50"
          >
            {addedId ? <CheckCircle2 className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
            {addedId ? "Added to Case Tray!" : "Push Arbitrage to Tray"}
          </button>
        </div>
      </div>

      {/* Sliders */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Monthly Token Volume:{" "}
            <span className="text-foreground font-semibold tabular-nums">
              {monthlyTokenVolumeMillions}M tokens
            </span>
          </label>
          <input
            type="range"
            min="10"
            max="1000"
            step="10"
            value={monthlyTokenVolumeMillions}
            onChange={(e) => setMonthlyTokenVolumeMillions(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Standard Primary Region
          </label>
          <select
            value={selectedPrimaryRegion}
            onChange={(e) => setSelectedPrimaryRegion(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {REGIONS.map((r) => (
              <option key={r.region} value={r.region}>
                {r.location} (${r.inputCostPerMUsd}/M in)
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Arbitrage Target Region
          </label>
          <select
            value={selectedArbitrageRegion}
            onChange={(e) => setSelectedArbitrageRegion(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {REGIONS.map((r) => (
              <option key={r.region} value={r.region}>
                {r.location} (${r.inputCostPerMUsd}/M in)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Comparison Highlights */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Primary Region
          </div>
          <div className="text-lg font-bold text-foreground">{primaryObj.location}</div>
          <div className="space-y-1.5 text-sm text-muted-foreground pt-2 border-t border-border">
            <div className="flex justify-between">
              <span>Monthly Spend:</span>
              <span className="font-semibold text-foreground tabular-nums">
                ${Math.round(primaryMonthlySpend).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Avg Latency:</span>
              <span className="font-semibold text-foreground tabular-nums">
                {primaryObj.latencyMs}ms
              </span>
            </div>
            <div className="flex justify-between">
              <span>Green Energy:</span>
              <span className="font-semibold text-foreground tabular-nums">
                {primaryObj.renewableEnergyPct}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>Compliance:</span>
              <span className="font-semibold text-foreground">{primaryObj.complianceCert}</span>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6 space-y-3">
          <div className="text-xs font-semibold text-primary uppercase tracking-wider">
            Arbitrage Savings Delta
          </div>
          <div className="text-2xl font-black text-foreground tabular-nums">
            ${Math.round(monthlySavingsUsd).toLocaleString()}/mo
          </div>
          <p className="text-xs text-muted-foreground">
            Switching {monthlyTokenVolumeMillions}M tokens from {primaryObj.region} to{" "}
            {arbitrageObj.region} reduces monthly token run cost by{" "}
            {((monthlySavingsUsd / (primaryMonthlySpend || 1)) * 100).toFixed(1)}%.
          </p>
          <div className="pt-2">
            <div className="w-full bg-border/60 rounded-full h-2 overflow-hidden">
              <div
                className="bg-primary h-full rounded-full"
                style={{
                  width: `${Math.min(100, (monthlySavingsUsd / (primaryMonthlySpend || 1)) * 200)}%`,
                }}
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
          <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Arbitrage Target
          </div>
          <div className="text-lg font-bold text-foreground">{arbitrageObj.location}</div>
          <div className="space-y-1.5 text-sm text-muted-foreground pt-2 border-t border-border">
            <div className="flex justify-between">
              <span>Monthly Spend:</span>
              <span className="font-semibold text-foreground tabular-nums">
                ${Math.round(arbitrageMonthlySpend).toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Avg Latency:</span>
              <span className="font-semibold text-foreground tabular-nums">
                {arbitrageObj.latencyMs}ms (
                {arbitrageObj.latencyMs >= primaryObj.latencyMs
                  ? `+${arbitrageObj.latencyMs - primaryObj.latencyMs}ms`
                  : `${arbitrageObj.latencyMs - primaryObj.latencyMs}ms`}
                )
              </span>
            </div>
            <div className="flex justify-between">
              <span>Green Energy:</span>
              <span className="font-semibold text-foreground tabular-nums">
                {arbitrageObj.renewableEnergyPct}%
              </span>
            </div>
            <div className="flex justify-between">
              <span>Compliance:</span>
              <span className="font-semibold text-foreground">{arbitrageObj.complianceCert}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Global Regions Table */}
      <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
        <h3 className="text-base font-semibold text-foreground mb-4">
          Global Cloud Region Arbitrage Matrix
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-border text-muted-foreground text-xs font-medium">
                <th className="pb-3 px-3">Cloud Region</th>
                <th className="pb-3 px-3">Location</th>
                <th className="pb-3 px-3">TTFT Latency</th>
                <th className="pb-3 px-3">Input Cost / M</th>
                <th className="pb-3 px-3">Output Cost / M</th>
                <th className="pb-3 px-3">Renewable %</th>
                <th className="pb-3 px-3">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {REGIONS.map((r) => (
                <tr key={r.region} className="hover:bg-muted/40 transition">
                  <td className="py-3 px-3 font-mono text-xs text-primary font-medium">
                    {r.region}
                  </td>
                  <td className="py-3 px-3 text-foreground font-medium">{r.location}</td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">{r.latencyMs}ms</td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">
                    ${r.inputCostPerMUsd.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">
                    ${r.outputCostPerMUsd.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">
                    <span className="inline-block px-2 py-0.5 rounded text-xs bg-saving/10 text-saving font-semibold">
                      {r.renewableEnergyPct}%
                    </span>
                  </td>
                  <td className="py-3 px-3 text-muted-foreground text-xs">{r.complianceCert}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

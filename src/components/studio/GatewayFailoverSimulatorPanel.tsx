import { useState, useMemo } from "react";
import {
  ShieldAlert,
  ArrowRight,
  RefreshCw,
  Zap,
  CheckCircle2,
  Server,
  Activity,
  Sliders,
  Play,
} from "lucide-react";
import { useWorkspace } from "@/components/WorkspaceProvider";

interface ProviderRouteConfig {
  id: string;
  name: string;
  region: string;
  baseLatencyMs: number;
  costPer1kInputUsd: number;
  costPer1kOutputUsd: number;
  healthStatus: "healthy" | "degraded" | "outage";
  currentLoadPct: number;
}

const DEFAULT_PROVIDERS: ProviderRouteConfig[] = [
  {
    id: "anthropic-us",
    name: "Anthropic Claude 3.5 Sonnet",
    region: "us-east-1",
    baseLatencyMs: 320,
    costPer1kInputUsd: 0.003,
    costPer1kOutputUsd: 0.015,
    healthStatus: "healthy",
    currentLoadPct: 42,
  },
  {
    id: "openai-us",
    name: "OpenAI GPT-4o",
    region: "us-west-2",
    baseLatencyMs: 280,
    costPer1kInputUsd: 0.0025,
    costPer1kOutputUsd: 0.01,
    healthStatus: "healthy",
    currentLoadPct: 68,
  },
  {
    id: "deepseek-eu",
    name: "DeepSeek V3 (Proxy)",
    region: "eu-central-1",
    baseLatencyMs: 450,
    costPer1kInputUsd: 0.00014,
    costPer1kOutputUsd: 0.00028,
    healthStatus: "healthy",
    currentLoadPct: 25,
  },
  {
    id: "google-global",
    name: "Google Gemini 1.5 Pro",
    region: "global",
    baseLatencyMs: 290,
    costPer1kInputUsd: 0.00125,
    costPer1kOutputUsd: 0.005,
    healthStatus: "degraded",
    currentLoadPct: 91,
  },
];

export function GatewayFailoverSimulatorPanel() {
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const [providers, setProviders] = useState<ProviderRouteConfig[]>(DEFAULT_PROVIDERS);
  const [simulationRunning, setSimulationRunning] = useState(false);
  const [simResults, setSimResults] = useState<{
    totalRequests: number;
    successRate: number;
    avgLatencyMs: number;
    totalCostUsd: number;
    failoverEvents: number;
  } | null>(null);
  const [addedItem, setAddedItem] = useState(false);

  const [maxLatencyThresholdMs, setMaxLatencyThresholdMs] = useState(500);
  const [enableCostRouting, setEnableCostRouting] = useState(true);
  const [circuitBreakerThreshold, setCircuitBreakerThreshold] = useState(85);

  const handleToggleHealth = (id: string) => {
    setProviders((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          const nextHealth =
            p.healthStatus === "healthy"
              ? "outage"
              : p.healthStatus === "outage"
                ? "degraded"
                : "healthy";
          return { ...p, healthStatus: nextHealth };
        }
        return p;
      }),
    );
  };

  const runSimulation = () => {
    setSimulationRunning(true);
    setTimeout(() => {
      const requestsCount = 10_000;
      let fails = 0;
      let totalLat = 0;
      let totalCost = 0;
      let failovers = 0;

      for (let i = 0; i < requestsCount; i++) {
        // pick primary provider based on cost or load
        const healthyProv = providers.filter((p) => p.healthStatus !== "outage");
        if (healthyProv.length === 0) {
          fails++;
          continue;
        }

        // sort by preference
        const sorted = [...healthyProv].sort((a, b) => {
          if (enableCostRouting) {
            return a.costPer1kOutputUsd - b.costPer1kOutputUsd;
          }
          return a.baseLatencyMs - b.baseLatencyMs;
        });

        let chosen = sorted[0];
        if (
          chosen.healthStatus === "degraded" ||
          chosen.currentLoadPct >= circuitBreakerThreshold
        ) {
          failovers++;
          if (sorted.length > 1) {
            chosen = sorted[1];
          }
        }

        const lat = chosen.baseLatencyMs + (chosen.currentLoadPct > 80 ? 150 : 20);
        totalLat += lat;
        totalCost += 1.5 * chosen.costPer1kInputUsd + 0.5 * chosen.costPer1kOutputUsd;
      }

      setSimResults({
        totalRequests: requestsCount,
        successRate: ((requestsCount - fails) / requestsCount) * 100,
        avgLatencyMs: Math.round(totalLat / requestsCount),
        totalCostUsd: Number(totalCost.toFixed(2)),
        failoverEvents: failovers,
      });
      setSimulationRunning(false);
    }, 450);
  };

  const handleAddToTray = () => {
    if (!simResults) return;
    addBusinessCaseItem({
      id: `gateway-failover-${Date.now()}`,
      title: `Gateway Multi-Region Failover & Cost-Routing Optimization`,
      sourceTool: "Ops Studio Gateway Simulator",
      sourcePath: "/studio?section=failover",
      monthlyImpactUsd: Math.round(simResults.totalCostUsd * 0.35),
      implementationCostUsd: 3500,
      category: "savings",
      notes: `Achieved ${simResults.successRate.toFixed(1)}% success rate with ${simResults.failoverEvents} automated failover triggers and smart regional cost routing.`,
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
              <Server className="w-3.5 h-3.5" /> Studio Gateway Resilience & Routing Lab
            </div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              Advanced LLM Gateway Proxy Routing & Failover Simulator
            </h2>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
              Simulate enterprise multi-provider failover, circuit breakers, and least-cost latency
              routing across Anthropic, OpenAI, DeepSeek, and Google endpoints.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={runSimulation}
              disabled={simulationRunning}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm shadow hover:bg-primary/90 transition disabled:opacity-50"
            >
              <Play className={`w-4 h-4 ${simulationRunning ? "animate-spin" : ""}`} />
              {simulationRunning ? "Simulating 10k Requests..." : "Run 10k Traffic Sim"}
            </button>
          </div>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Max Latency Threshold:{" "}
            <span className="text-foreground font-semibold tabular-nums">
              {maxLatencyThresholdMs}ms
            </span>
          </label>
          <input
            type="range"
            min="150"
            max="1000"
            step="50"
            value={maxLatencyThresholdMs}
            onChange={(e) => setMaxLatencyThresholdMs(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <label className="text-xs font-medium text-muted-foreground block mb-1">
            Circuit Breaker Load Trigger:{" "}
            <span className="text-foreground font-semibold tabular-nums">
              {circuitBreakerThreshold}%
            </span>
          </label>
          <input
            type="range"
            min="60"
            max="95"
            step="5"
            value={circuitBreakerThreshold}
            onChange={(e) => setCircuitBreakerThreshold(Number(e.target.value))}
            className="w-full accent-primary cursor-pointer"
          />
        </div>

        <div className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-foreground">Cost-First Routing Mode</div>
            <div className="text-xs text-muted-foreground">
              Prioritize cheapest viable model per prompt
            </div>
          </div>
          <button
            onClick={() => setEnableCostRouting(!enableCostRouting)}
            className={`w-12 h-6 rounded-full transition relative ${enableCostRouting ? "bg-primary" : "bg-muted"}`}
          >
            <div
              className={`w-5 h-5 rounded-full bg-white absolute top-0.5 transition ${enableCostRouting ? "right-0.5" : "left-0.5"}`}
            />
          </button>
        </div>
      </div>

      {/* Providers Status Table */}
      <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" /> Active Upstream Provider Endpoints (Click
            status to toggle failure)
          </h3>
          <span className="text-xs text-muted-foreground">4 Models Connected</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-border text-muted-foreground text-xs font-medium">
                <th className="pb-3 px-3">Provider & Model</th>
                <th className="pb-3 px-3">Region</th>
                <th className="pb-3 px-3">Base Latency</th>
                <th className="pb-3 px-3">Cost (In / Out per 1k)</th>
                <th className="pb-3 px-3">Current Load</th>
                <th className="pb-3 px-3">Health Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {providers.map((p) => (
                <tr key={p.id} className="hover:bg-muted/40 transition">
                  <td className="py-3 px-3 font-medium text-foreground">{p.name}</td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">{p.region}</td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">
                    {p.baseLatencyMs}ms
                  </td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">
                    ${p.costPer1kInputUsd.toFixed(5)} / ${p.costPer1kOutputUsd.toFixed(5)}
                  </td>
                  <td className="py-3 px-3 text-muted-foreground tabular-nums">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-xs ${p.currentLoadPct > 85 ? "bg-risk/10 text-risk font-semibold" : "bg-muted text-foreground"}`}
                    >
                      {p.currentLoadPct}%
                    </span>
                  </td>
                  <td className="py-3 px-3">
                    <button
                      onClick={() => handleToggleHealth(p.id)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium transition ${
                        p.healthStatus === "healthy"
                          ? "bg-saving/10 text-saving hover:bg-saving/20"
                          : p.healthStatus === "degraded"
                            ? "bg-risk/10 text-risk hover:bg-risk/20"
                            : "bg-destructive/10 text-destructive hover:bg-destructive/20"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${p.healthStatus === "healthy" ? "bg-saving" : p.healthStatus === "degraded" ? "bg-risk" : "bg-destructive"}`}
                      />
                      {p.healthStatus.toUpperCase()}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Simulation Results Box */}
      {simResults && (
        <div className="rounded-2xl border border-primary/40 bg-primary/5 p-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-primary" /> Traffic Failover & Routing
                Simulation Results
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Simulated {simResults.totalRequests.toLocaleString()} requests with auto-circuit
                breakers and least-cost failover.
              </p>
            </div>
            <button
              onClick={handleAddToTray}
              disabled={addedItem}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-medium shadow hover:bg-primary/90 transition"
            >
              {addedItem ? <CheckCircle2 className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
              {addedItem ? "Pushed to Case Tray!" : "Push to Business Case Tray"}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2">
            <div className="bg-card rounded-xl p-3 border border-border">
              <div className="text-xs text-muted-foreground">Success Rate</div>
              <div className="text-lg font-bold text-foreground tabular-nums">
                {simResults.successRate.toFixed(2)}%
              </div>
            </div>
            <div className="bg-card rounded-xl p-3 border border-border">
              <div className="text-xs text-muted-foreground">Avg Latency</div>
              <div className="text-lg font-bold text-foreground tabular-nums">
                {simResults.avgLatencyMs}ms
              </div>
            </div>
            <div className="bg-card rounded-xl p-3 border border-border">
              <div className="text-xs text-muted-foreground">Total API Cost</div>
              <div className="text-lg font-bold text-foreground tabular-nums">
                ${simResults.totalCostUsd.toLocaleString()}
              </div>
            </div>
            <div className="bg-card rounded-xl p-3 border border-border">
              <div className="text-xs text-muted-foreground">Failover Triggers</div>
              <div className="text-lg font-bold text-foreground tabular-nums">
                {simResults.failoverEvents.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

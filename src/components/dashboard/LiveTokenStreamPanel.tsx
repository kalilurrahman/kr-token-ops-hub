import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Activity, ArrowRight, Pause, Play, RotateCcw, ShieldAlert, Zap } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useWorkspace } from "@/components/WorkspaceProvider";
import { useChartTheme } from "@/lib/chart-theme";
import {
  createLiveTokenTick,
  summarizeLiveStreamWindow,
  type LiveTokenEvent,
  type StreamTrafficProfile,
} from "@/lib/live-token-stream";
import { saveDeployConfigHandoff } from "@/lib/tool-handoff";

const MAX_EVENTS = 16;

const PROFILE_OPTIONS: readonly { id: StreamTrafficProfile; label: string }[] = [
  { id: "calm", label: "Calm" },
  { id: "peak", label: "Peak Traffic" },
  { id: "retry-storm", label: "Retry Storm" },
];

export function LiveTokenStreamPanel() {
  const navigate = useNavigate();
  const { formatMoney } = useWorkspace();
  const t = useChartTheme();

  const [isStreaming, setIsStreaming] = useState(true);
  const [profile, setProfile] = useState<StreamTrafficProfile>("peak");
  const [breakerThreshold, setBreakerThreshold] = useState<number>(1.2);
  const [autoFallback, setAutoFallback] = useState<boolean>(true);
  const [events, setEvents] = useState<LiveTokenEvent[]>([]);
  const seqRef = useRef(1);

  const seedInitialWindow = useCallback(
    (nextProfile: StreamTrafficProfile, threshold: number, fallback: boolean) => {
      const baseMs = Date.now();
      const seeded: LiveTokenEvent[] = [];
      for (let i = 0; i < 8; i += 1) {
        seeded.push(
          createLiveTokenTick({
            seq: seqRef.current++,
            profile: nextProfile,
            breakerThresholdUsdPerMin: threshold,
            autoFallbackEnabled: fallback,
            timestampMs: baseMs - (8 - i) * 1200,
          }),
        );
      }
      setEvents(seeded.reverse());
    },
    [],
  );

  // Initialize client-side only to prevent SSR hydration mismatch on timestamps
  useEffect(() => {
    seedInitialWindow("peak", 1.2, true);
  }, [seedInitialWindow]);

  useEffect(() => {
    if (!isStreaming) return;
    const timer = window.setInterval(() => {
      const next = createLiveTokenTick({
        seq: seqRef.current++,
        profile,
        breakerThresholdUsdPerMin: breakerThreshold,
        autoFallbackEnabled: autoFallback,
      });
      setEvents((prev) => [next, ...prev].slice(0, MAX_EVENTS));
    }, 1250);
    return () => window.clearInterval(timer);
  }, [isStreaming, profile, breakerThreshold, autoFallback]);

  const handleInjectSurge = () => {
    const now = Date.now();
    const burst = [0, 1, 2].map((offset) =>
      createLiveTokenTick({
        seq: seqRef.current++,
        profile: "retry-storm",
        breakerThresholdUsdPerMin: breakerThreshold,
        autoFallbackEnabled: autoFallback,
        timestampMs: now + offset * 250,
      }),
    );
    setEvents((prev) => [...burst.reverse(), ...prev].slice(0, MAX_EVENTS));
  };

  const handleReset = () => {
    setProfile("peak");
    setBreakerThreshold(1.2);
    setAutoFallback(true);
    seedInitialWindow("peak", 1.2, true);
  };

  const handleExportBreakerYaml = () => {
    saveDeployConfigHandoff({
      subTab: "gateway",
      sourceLabel: `Live Token Stream ($${breakerThreshold.toFixed(2)}/min breaker)`,
      breakerUsdPerMin: breakerThreshold,
      autoFallbackOnTrip: autoFallback,
      targetCacheHitPct: Math.max(55, Math.round(summary.cacheHitPct)),
    });
    void navigate({ to: "/governance", search: { tab: "deploy" } });
  };

  const summary = useMemo(
    () => summarizeLiveStreamWindow(events, Math.max(1, events.length * 1.25)),
    [events],
  );

  const chartData = useMemo(
    () =>
      [...events]
        .reverse()
        .slice(-12)
        .map((ev) => ({
          time: ev.timeLabel.slice(3),
          BilledCents: Number((ev.billedCostUsd * 100).toFixed(2)),
          SavedCents: Number((ev.savedUsd * 100).toFixed(2)),
        })),
    [events],
  );

  return (
    <section
      id="live-token-stream"
      className="stack rounded-xl border border-border bg-card p-4 sm:p-6"
      aria-labelledby="live-token-stream-heading"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-saving uppercase">
            <Activity size={13} aria-hidden="true" />
            <span>Live Simulated Token Stream &amp; Circuit Breaker Feed</span>
          </div>
          <h2 id="live-token-stream-heading" className="mt-1 text-xl font-semibold text-foreground">
            Real-Time Token Velocity &amp; Breaker Interception Monitor
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Watch simulated multi-tenant LLM calls stream locally in your browser, test retry-storm
            surges, and tune minute-level circuit-breaker thresholds before deploying gateway YAML.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsStreaming((prev) => !prev)}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {isStreaming ? (
              <Pause size={14} aria-hidden="true" />
            ) : (
              <Play size={14} aria-hidden="true" />
            )}
            <span>{isStreaming ? "Pause Feed" : "Resume Feed"}</span>
          </button>
          <button
            type="button"
            onClick={handleInjectSurge}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-risk/50 bg-risk/10 px-3 text-xs font-semibold text-risk transition-colors hover:bg-risk/15 whitespace-nowrap"
          >
            <Zap size={14} aria-hidden="true" />
            <span>Inject Surge Burst</span>
          </button>
          <button
            type="button"
            onClick={handleExportBreakerYaml}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap"
          >
            <span>Export Breaker YAML</span>
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-surface-1 p-3.5">
        <div className="grid gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Traffic Regime</span>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Traffic regime">
            {PROFILE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={profile === opt.id}
                onClick={() => setProfile(opt.id)}
                className={`min-h-10 rounded-md border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                  profile === opt.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-xs font-medium text-muted-foreground">
            Breaker Cap ($/min)
            <input
              type="number"
              min={0.1}
              max={10}
              step={0.1}
              value={breakerThreshold}
              onChange={(e) =>
                setBreakerThreshold(Math.max(0.1, Math.min(10, Number(e.target.value) || 0.1)))
              }
              className="min-h-10 w-28 rounded-md border border-border bg-card px-2.5 font-mono text-sm text-foreground"
            />
          </label>
          <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              checked={autoFallback}
              onChange={(e) => setAutoFallback(e.target.checked)}
              className="h-4 w-4 rounded border-border text-primary"
            />
            <span>Auto-Fallback Tier</span>
          </label>
          <button
            type="button"
            onClick={handleReset}
            className="secondary-action min-h-10 whitespace-nowrap text-xs"
            aria-label="Reset stream parameters"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 tabular-nums">
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Live Throughput</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-2xl">
            {summary.tokensPerSec.toLocaleString()}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">tokens / sec</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Burn Velocity</div>
          <div className="mt-1 font-mono text-lg font-semibold text-money-text sm:text-2xl">
            {formatMoney(summary.burnRateUsdPerMin, { maximumFractionDigits: 2 })}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">per minute</div>
        </div>
        <div className="rounded-lg border border-border bg-surface-1 p-3">
          <div className="text-[11px] font-medium text-muted-foreground">Window Cache Hit</div>
          <div className="mt-1 font-mono text-lg font-semibold text-foreground sm:text-2xl">
            {summary.cacheHitPct.toFixed(1)}%
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            across {summary.eventCount} calls
          </div>
        </div>
        <div
          className={`rounded-lg border p-3 ${
            summary.breakerTrips > 0
              ? "border-saving/40 bg-saving/10"
              : "border-border bg-surface-1"
          }`}
        >
          <div className="flex items-center gap-1 text-[11px] font-medium text-saving">
            <ShieldAlert size={12} aria-hidden="true" />
            <span>Breaker Interceptions</span>
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-saving sm:text-2xl">
            {summary.breakerTrips} trips
          </div>
          <div className="mt-0.5 text-[11px] text-saving">
            Saved {formatMoney(summary.windowSavedUsd, { maximumFractionDigits: 3 })} in window
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="h-[230px] rounded-lg border border-border bg-surface-1 p-3 lg:col-span-5">
          <p className="mb-2 text-xs font-medium text-muted-foreground">
            Per-Call Cost vs. Breaker Savings (¢ / request)
          </p>
          <ResponsiveContainer width="100%" height="86%">
            <BarChart data={chartData}>
              <CartesianGrid stroke={t.grid} vertical={false} />
              <XAxis dataKey="time" stroke={t.axis} tick={{ fill: t.axis, fontSize: 10 }} />
              <YAxis stroke={t.axis} tick={{ fill: t.axis, fontSize: 10 }} />
              <Tooltip contentStyle={t.tooltip} />
              <Legend />
              <Bar
                dataKey="BilledCents"
                stackId="cost"
                name="Billed (¢)"
                fill={t.money}
                isAnimationActive={false}
              />
              <Bar
                dataKey="SavedCents"
                stackId="cost"
                name="Breaker Saved (¢)"
                fill={t.saving}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="max-h-[250px] overflow-auto rounded-lg border border-border lg:col-span-7">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-border bg-surface-1 text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Time</th>
                <th className="px-3 py-2 font-medium">Tenant &amp; Workload</th>
                <th className="px-3 py-2 font-medium">Route</th>
                <th className="px-3 py-2 text-right font-medium">Tokens</th>
                <th className="px-3 py-2 text-right font-medium">Billed</th>
                <th className="px-3 py-2 text-right font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {events.map((ev) => (
                <tr key={ev.id} className="hover:bg-surface-1/60">
                  <td className="px-3 py-2 font-mono text-muted-foreground">{ev.timeLabel}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-foreground">{ev.tenant}</div>
                    <div className="text-[11px] text-muted-foreground">{ev.workload}</div>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{ev.model}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {(ev.inputTokens + ev.outputTokens).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-foreground">
                    ${ev.billedCostUsd.toFixed(4)}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span
                      className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        ev.status === "fallback"
                          ? "border-saving/40 bg-saving/10 text-saving"
                          : ev.status === "breaker-tripped"
                            ? "border-risk/40 bg-risk/10 text-risk"
                            : ev.status === "cache-hit"
                              ? "border-money/40 bg-money-fill text-money-text"
                              : "border-border bg-surface-1 text-muted-foreground"
                      }`}
                    >
                      {ev.status === "fallback"
                        ? "Fallback"
                        : ev.status === "breaker-tripped"
                          ? "Tripped"
                          : ev.status === "cache-hit"
                            ? "Cached"
                            : "Nominal"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

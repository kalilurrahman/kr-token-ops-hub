import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Activity,
  ArrowRight,
  Briefcase,
  Check,
  Link2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Zap,
} from "lucide-react";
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
import { buildShareableToolUrl, readScenarioFromWindow } from "@/lib/url-scenario-state";

const MAX_EVENTS = 16;

const PROFILE_OPTIONS: readonly { id: StreamTrafficProfile; label: string }[] = [
  { id: "calm", label: "Calm" },
  { id: "peak", label: "Peak Traffic" },
  { id: "retry-storm", label: "Retry Storm" },
];

const VALID_PROFILES = new Set<string>(PROFILE_OPTIONS.map((p) => p.id));

export function LiveTokenStreamPanel() {
  const navigate = useNavigate();
  const { formatMoney, addBusinessCaseItem } = useWorkspace();
  const t = useChartTheme();

  const [isStreaming, setIsStreaming] = useState(true);
  const [profile, setProfile] = useState<StreamTrafficProfile>("peak");
  const [breakerThreshold, setBreakerThreshold] = useState<number>(1.2);
  const [autoFallback, setAutoFallback] = useState<boolean>(true);
  const [events, setEvents] = useState<LiveTokenEvent[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);
  const [addedToTray, setAddedToTray] = useState(false);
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

  // Initialize client-side only (and hydrate shared ?stream= params) to avoid SSR mismatch
  useEffect(() => {
    const shared = readScenarioFromWindow("stream", (raw) => {
      const nextProfile: StreamTrafficProfile =
        typeof raw.pr === "string" && VALID_PROFILES.has(raw.pr)
          ? (raw.pr as StreamTrafficProfile)
          : "peak";
      const nextCap =
        typeof raw.cb === "number" && Number.isFinite(raw.cb)
          ? Math.max(0.1, Math.min(10, raw.cb))
          : 1.2;
      const nextFb = typeof raw.fb === "boolean" ? raw.fb : true;
      return { profile: nextProfile, cap: nextCap, fb: nextFb };
    });
    if (shared) {
      setProfile(shared.profile);
      setBreakerThreshold(shared.cap);
      setAutoFallback(shared.fb);
      seedInitialWindow(shared.profile, shared.cap, shared.fb);
    } else {
      seedInitialWindow("peak", 1.2, true);
    }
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

  const summary = useMemo(
    () => summarizeLiveStreamWindow(events, Math.max(1, events.length * 1.25)),
    [events],
  );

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

  const handleCopyShareLink = async () => {
    const url = buildShareableToolUrl({
      origin: window.location.origin,
      pathname: "/dashboard",
      query: { tab: "gateway" },
      hash: "live-token-stream",
      paramKey: "stream",
      payload: {
        pr: profile,
        cb: breakerThreshold,
        fb: autoFallback,
      },
    });
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Clipboard blocked in sandboxed iframe
    }
  };

  const handleAddBreakerCase = () => {
    // Conservative monthly risk avoidance: assume 15 peak surge minutes/day intercepted
    const savedPerMinute = Math.max(
      breakerThreshold * 0.4,
      (summary.windowSavedUsd / Math.max(1, events.length * 1.25)) * 60,
    );
    const monthlyAvoidance = Math.round(savedPerMinute * 15 * 30);
    addBusinessCaseItem({
      id: `live-breaker-${profile}-${breakerThreshold.toFixed(1)}`,
      title: `Gateway Minute-Cap Breaker ($${breakerThreshold.toFixed(2)}/min, ${autoFallback ? "Auto-Fallback" : "Hard Throttle"})`,
      sourceTool: "Live Token Stream Feed",
      sourcePath: "/dashboard?tab=gateway#live-token-stream",
      monthlyImpactUsd: Math.max(450, monthlyAvoidance),
      implementationCostUsd: 3_500,
      category: "risk-avoidance",
      notes: `Simulated ${profile} regime (${summary.breakerTrips} trips in window). Extrapolated from 15 surge min/day.`,
    });
    setAddedToTray(true);
    window.setTimeout(() => setAddedToTray(false), 1800);
  };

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
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-saving">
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
            <span>Inject Surge</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyShareLink()}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {copiedLink ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Link2 size={14} aria-hidden="true" />
            )}
            <span>{copiedLink ? "Link Copied" : "Share Link"}</span>
          </button>
          <button
            type="button"
            onClick={handleAddBreakerCase}
            className="secondary-action min-h-11 whitespace-nowrap text-xs"
          >
            {addedToTray ? (
              <Check size={14} className="text-saving" aria-hidden="true" />
            ) : (
              <Briefcase size={14} aria-hidden="true" />
            )}
            <span>{addedToTray ? "Added to Tray" : "Add to Case"}</span>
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

        {/* Mobile Card Feed (no horizontal scroll) */}
        <div className="grid max-h-[280px] gap-2 overflow-y-auto md:hidden lg:col-span-7">
          {events.slice(0, 8).map((ev) => (
            <div
              key={ev.id}
              className="rounded-lg border border-border bg-surface-1 px-3 py-2.5 text-xs tabular-nums"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-foreground">{ev.tenant}</span>
                  <span className="mx-1.5 text-muted-foreground" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-muted-foreground">{ev.workload}</span>
                </div>
                <span
                  className={`shrink-0 font-mono text-[11px] font-semibold ${
                    ev.status === "fallback"
                      ? "text-saving"
                      : ev.status === "breaker-tripped"
                        ? "text-risk"
                        : ev.status === "cache-hit"
                          ? "text-money-text"
                          : "text-muted-foreground"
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
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="truncate">
                  {ev.timeLabel} · {ev.model}
                </span>
                <span className="shrink-0 font-mono text-foreground">
                  {(ev.inputTokens + ev.outputTokens).toLocaleString()} tok · $
                  {ev.billedCostUsd.toFixed(4)}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Telemetry Table */}
        <div className="hidden max-h-[250px] overflow-auto rounded-lg border border-border md:block lg:col-span-7">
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
                      className={`font-mono text-[11px] font-semibold ${
                        ev.status === "fallback"
                          ? "text-saving"
                          : ev.status === "breaker-tripped"
                            ? "text-risk"
                            : ev.status === "cache-hit"
                              ? "text-money-text"
                              : "text-muted-foreground"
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

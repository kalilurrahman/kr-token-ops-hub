import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Bell,
  Check,
  CheckCircle2,
  Copy,
  Plus,
  Send,
  Trash2,
  Webhook,
} from 'lucide-react';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import {
  computeFeatureCost,
  formatCompactNumber,
  formatCurrency,
} from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface BudgetWebhookConfigViewProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate?: (section: NavSection) => void;
}

type WebhookPlatform = 'slack' | 'pagerduty';
type TriggerSeverity = 'warning' | 'critical' | 'forecast_breach';
type ForecastMethod = 'rolling_7d' | 'linear_4wk';

interface BudgetWebhookEndpoint {
  id: string;
  name: string;
  platform: WebhookPlatform;
  targetUrl: string;
  channelOrService: string;
  routingKeyMasked?: string;
  triggers: TriggerSeverity[];
  cooldownMinutes: number;
  enabled: boolean;
  lastDeliveredAt: string | null;
}

interface WebhookDeliveryReceipt {
  id: string;
  timestamp: string;
  endpointName: string;
  platform: WebhookPlatform;
  triggerType: string;
  httpStatus: number;
  latencyMs: number;
  targetRef: string;
  summary: string;
}

const INITIAL_ENDPOINTS: BudgetWebhookEndpoint[] = [
  {
    id: 'wh-slack-finops',
    name: 'Engineering FinOps Channel',
    platform: 'slack',
    targetUrl: 'https://hooks.slack.com/services/T04TOKENOPS/B08FINOPS/k9mP2xQ8rL4v',
    channelOrService: '#eng-finops-alerts',
    triggers: ['warning', 'critical', 'forecast_breach'],
    cooldownMinutes: 30,
    enabled: true,
    lastDeliveredAt: 'Today 04:12 UTC',
  },
  {
    id: 'wh-pd-oncall',
    name: 'AI Platform On-Call Escalation',
    platform: 'pagerduty',
    targetUrl: 'https://events.pagerduty.com/v2/enqueue',
    channelOrService: 'TokenOps Production FinOps (P1)',
    routingKeyMasked: 'pd_rk_91f8••••••c42a',
    triggers: ['critical', 'forecast_breach'],
    cooldownMinutes: 15,
    enabled: true,
    lastDeliveredAt: '2026-12-06 18:45 UTC',
  },
  {
    id: 'wh-slack-exec',
    name: 'VP Engineering Weekly Digest Hook',
    platform: 'slack',
    targetUrl: 'https://hooks.slack.com/services/T04TOKENOPS/B08EXEC/a2zN7wC1pD9s',
    channelOrService: '#ai-margin-leadership',
    triggers: ['forecast_breach'],
    cooldownMinutes: 120,
    enabled: false,
    lastDeliveredAt: null,
  },
];

const INITIAL_RECEIPTS: WebhookDeliveryReceipt[] = [
  {
    id: 'DEL-9204',
    timestamp: '2026-12-08 04:12:08 UTC',
    endpointName: 'Engineering FinOps Channel',
    platform: 'slack',
    triggerType: 'Forecast Warning (85%)',
    httpStatus: 200,
    latencyMs: 142,
    targetRef: '#eng-finops-alerts',
    summary: 'Projected weekly token spend reached 87.4% of configured threshold.',
  },
  {
    id: 'DEL-9198',
    timestamp: '2026-12-06 18:45:31 UTC',
    endpointName: 'AI Platform On-Call Escalation',
    platform: 'pagerduty',
    triggerType: 'Forecast Breach (100%)',
    httpStatus: 202,
    latencyMs: 186,
    targetRef: 'TokenOps Production FinOps (P1)',
    summary: 'Events API v2 dedup_key=tokenops-weekly-budget-breach accepted.',
  },
];

const TRIGGER_LABELS: Record<TriggerSeverity, string> = {
  warning: 'Warning (85% Budget)',
  critical: 'Critical (100% Budget)',
  forecast_breach: 'Forecast Run-Rate Breach',
};

export const BudgetWebhookConfigView: React.FC<BudgetWebhookConfigViewProps> = ({
  companyName,
  features,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  // Compute live weekly spend and top feature from active policies
  const weeklySnapshot = useMemo(() => {
    const weekMultiplier = 0.25;
    let currentWeeklyUsd = 0;
    let weeklyTokens = 0;
    let topFeatureName = 'Inbound Ticket Triage';
    let topFeatureSpend = 0;

    features.forEach((f) => {
      const c = computeFeatureCost(f, weekMultiplier);
      currentWeeklyUsd += c.optimizedUsd;
      weeklyTokens +=
        f.monthlyCalls *
        weekMultiplier *
        (f.avgInputTokens + f.avgOutputTokens);
      if (c.optimizedUsd > topFeatureSpend) {
        topFeatureSpend = c.optimizedUsd;
        topFeatureName = f.featureName;
      }
    });

    return {
      currentWeeklyUsd,
      weeklyTokens,
      topFeatureName,
      topFeatureSpend,
    };
  }, [features]);

  const defaultBudget = useMemo(() => {
    const base = Math.max(500, Math.round((weeklySnapshot.currentWeeklyUsd * 1.15) / 100) * 100);
    return base;
  }, [weeklySnapshot.currentWeeklyUsd]);

  const [weeklyBudgetUsd, setWeeklyBudgetUsd] = useState<number>(defaultBudget);
  const [warningThresholdPct, setWarningThresholdPct] = useState<number>(85);
  const [criticalThresholdPct, setCriticalThresholdPct] = useState<number>(100);
  const [forecastMethod, setForecastMethod] = useState<ForecastMethod>('rolling_7d');
  const [simulateSurge, setSimulateSurge] = useState<boolean>(false);

  const [endpoints, setEndpoints] = useState<BudgetWebhookEndpoint[]>(INITIAL_ENDPOINTS);
  const [selectedEndpointId, setSelectedEndpointId] = useState<string>(
    INITIAL_ENDPOINTS[0].id
  );
  const [receipts, setReceipts] = useState<WebhookDeliveryReceipt[]>(INITIAL_RECEIPTS);

  // Add new endpoint form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPlatform, setNewPlatform] = useState<WebhookPlatform>('slack');
  const [newUrl, setNewUrl] = useState('');
  const [newChannelOrService, setNewChannelOrService] = useState('');
  const [newRoutingKey, setNewRoutingKey] = useState('');
  const [newCooldown, setNewCooldown] = useState(30);

  const [copiedPayload, setCopiedPayload] = useState(false);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const forecastedWeeklyUsd = useMemo(() => {
    const methodFactor = forecastMethod === 'linear_4wk' ? 1.12 : 1.06;
    const surgeFactor = simulateSurge ? 1.28 : 1.0;
    return weeklySnapshot.currentWeeklyUsd * methodFactor * surgeFactor;
  }, [weeklySnapshot.currentWeeklyUsd, forecastMethod, simulateSurge]);

  const utilizationPct =
    weeklyBudgetUsd > 0 ? (forecastedWeeklyUsd / weeklyBudgetUsd) * 100 : 0;

  const breachState: 'Nominal' | 'Warning' | 'Breach' =
    utilizationPct >= criticalThresholdPct
      ? 'Breach'
      : utilizationPct >= warningThresholdPct
      ? 'Warning'
      : 'Nominal';

  const selectedEndpoint =
    endpoints.find((e) => e.id === selectedEndpointId) ?? endpoints[0];

  const generatedPayload = useMemo(() => {
    if (!selectedEndpoint) return '{}';
    const deltaUsd = forecastedWeeklyUsd - weeklyBudgetUsd;

    if (selectedEndpoint.platform === 'slack') {
      return JSON.stringify(
        {
          channel: selectedEndpoint.channelOrService,
          username: 'TokenOps FinOps Guard',
          text: `[${breachState.toUpperCase()}] ${companyName} Weekly Token Spend Forecast: ${formatCurrency(
            forecastedWeeklyUsd
          )} vs ${formatCurrency(weeklyBudgetUsd)} budget (${utilizationPct.toFixed(1)}%)`,
          blocks: [
            {
              type: 'header',
              text: {
                type: 'plain_text',
                text: `Weekly Token Spend ${
                  breachState === 'Breach'
                    ? 'Budget Breach Alert'
                    : breachState === 'Warning'
                    ? 'Threshold Warning'
                    : 'Health Check'
                }`,
              },
            },
            {
              type: 'section',
              fields: [
                { type: 'mrkdwn', text: `*Workspace:*\n${companyName}` },
                {
                  type: 'mrkdwn',
                  text: `*Forecasted 7d Spend:*\n${formatCurrency(forecastedWeeklyUsd)}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Weekly Budget Ceiling:*\n${formatCurrency(weeklyBudgetUsd)}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Variance:*\n${deltaUsd >= 0 ? '+' : ''}${formatCurrency(deltaUsd)} (${utilizationPct.toFixed(1)}%)`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Top Spend Driver:*\n${weeklySnapshot.topFeatureName}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Weekly Volume:*\n${formatCompactNumber(weeklySnapshot.weeklyTokens)} tokens`,
                },
              ],
            },
          ],
        },
        null,
        2
      );
    }

    return JSON.stringify(
      {
        routing_key: selectedEndpoint.routingKeyMasked ?? 'pd_rk_live_configured',
        event_action: 'trigger',
        dedup_key: `tokenops-weekly-budget-${companyName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')}`,
        payload: {
          summary: `${companyName}: Forecasted weekly AI token spend (${formatCurrency(
            forecastedWeeklyUsd
          )}) reached ${utilizationPct.toFixed(1)}% of ${formatCurrency(
            weeklyBudgetUsd
          )} budget ceiling`,
          source: 'tokenops-atlas-finops-engine',
          severity: breachState === 'Breach' ? 'critical' : 'warning',
          component: selectedEndpoint.channelOrService,
          custom_details: {
            forecast_model:
              forecastMethod === 'rolling_7d'
                ? '7-Day Rolling Velocity'
                : '4-Week Linear Regression',
            current_weekly_spend_usd: Number(
              weeklySnapshot.currentWeeklyUsd.toFixed(2)
            ),
            forecasted_weekly_spend_usd: Number(forecastedWeeklyUsd.toFixed(2)),
            weekly_budget_usd: weeklyBudgetUsd,
            top_feature: weeklySnapshot.topFeatureName,
            weekly_tokens: Math.round(weeklySnapshot.weeklyTokens),
          },
        },
      },
      null,
      2
    );
  }, [
    selectedEndpoint,
    forecastedWeeklyUsd,
    weeklyBudgetUsd,
    breachState,
    companyName,
    utilizationPct,
    weeklySnapshot,
    forecastMethod,
  ]);

  const showNotice = (msg: string) => {
    setBannerNotice(msg);
  };

  const handleToggleEndpoint = (id: string) => {
    setEndpoints((prev) =>
      prev.map((ep) => (ep.id === id ? { ...ep, enabled: !ep.enabled } : ep))
    );
  };

  const handleToggleTrigger = (id: string, trigger: TriggerSeverity) => {
    setEndpoints((prev) =>
      prev.map((ep) => {
        if (ep.id !== id) return ep;
        const exists = ep.triggers.includes(trigger);
        const nextTriggers = exists
          ? ep.triggers.filter((t) => t !== trigger)
          : [...ep.triggers, trigger];
        return { ...ep, triggers: nextTriggers };
      })
    );
  };

  const handleDeleteEndpoint = (id: string) => {
    if (endpoints.length <= 1) return;
    const remaining = endpoints.filter((e) => e.id !== id);
    setEndpoints(remaining);
    if (selectedEndpointId === id) {
      setSelectedEndpointId(remaining[0].id);
    }
  };

  const dispatchToEndpoints = (
    targets: BudgetWebhookEndpoint[],
    triggerLabel: string
  ) => {
    const nowUtc = `${new Date().toISOString().replace('T', ' ').slice(0, 19)} UTC`;
    const newLogs: WebhookDeliveryReceipt[] = targets.map((ep, idx) => ({
      id: `DEL-${Math.floor(9300 + Math.random() * 699)}`,
      timestamp: nowUtc,
      endpointName: ep.name,
      platform: ep.platform,
      triggerType: triggerLabel,
      httpStatus: ep.platform === 'pagerduty' ? 202 : 200,
      latencyMs: 118 + idx * 29 + Math.floor(Math.random() * 45),
      targetRef: ep.channelOrService,
      summary: `Dispatched ${formatCurrency(forecastedWeeklyUsd)} forecast (${utilizationPct.toFixed(
        1
      )}% of ${formatCurrency(weeklyBudgetUsd)} budget).`,
    }));

    setReceipts((prev) => [...newLogs, ...prev.slice(0, 14)]);
    setEndpoints((prev) =>
      prev.map((ep) =>
        targets.some((t) => t.id === ep.id)
          ? { ...ep, lastDeliveredAt: nowUtc }
          : ep
      )
    );

    recordAuditEvent({
      category: 'System Alert',
      severity: breachState === 'Breach' ? 'Critical' : 'Warning',
      sourceModule: 'Budget Alert Webhooks',
      action: `Dispatched ${triggerLabel} (${targets.length} webhook${
        targets.length > 1 ? 's' : ''
      })`,
      resource: targets.map((t) => t.channelOrService).join(', '),
      details: `Forecasted weekly spend ${formatCurrency(
        forecastedWeeklyUsd
      )} vs ${formatCurrency(weeklyBudgetUsd)} ceiling (${utilizationPct.toFixed(1)}%).`,
    });

    showNotice(
      `Delivered ${triggerLabel} payload to ${targets
        .map((t) => `${t.name} (${t.platform === 'slack' ? 'HTTP 200' : 'HTTP 202'})`)
        .join(', ')}.`
    );
  };

  const handleTestSingleEndpoint = (ep: BudgetWebhookEndpoint) => {
    dispatchToEndpoints([ep], 'Manual Test Dispatch');
  };

  const handleEvaluateAndTriggerBreach = () => {
    const activeTargets = endpoints.filter((ep) => {
      if (!ep.enabled) return false;
      if (breachState === 'Breach') {
        return (
          ep.triggers.includes('critical') ||
          ep.triggers.includes('forecast_breach')
        );
      }
      if (breachState === 'Warning') {
        return ep.triggers.includes('warning');
      }
      return true;
    });

    if (activeTargets.length === 0) {
      showNotice(
        'No enabled webhooks match the current alert severity. Enable a Slack or PagerDuty destination below.'
      );
      return;
    }

    const label =
      breachState === 'Breach'
        ? `Forecast Breach (${utilizationPct.toFixed(0)}%)`
        : breachState === 'Warning'
        ? `Budget Warning (${utilizationPct.toFixed(0)}%)`
        : 'Scheduled Threshold Check';

    dispatchToEndpoints(activeTargets, label);
  };

  const handleCreateEndpoint = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = newName.trim();
    const cleanedChannel = newChannelOrService.trim();
    if (!cleanedName || !cleanedChannel) return;

    const defaultUrl =
      newPlatform === 'slack'
        ? 'https://hooks.slack.com/services/T04TOKENOPS/B09CUSTOM/x8Q2mK4nP9vR'
        : 'https://events.pagerduty.com/v2/enqueue';

    const created: BudgetWebhookEndpoint = {
      id: `wh-${Date.now()}`,
      name: cleanedName,
      platform: newPlatform,
      targetUrl: newUrl.trim() || defaultUrl,
      channelOrService: cleanedChannel,
      routingKeyMasked:
        newPlatform === 'pagerduty'
          ? newRoutingKey.trim()
            ? `${newRoutingKey.trim().slice(0, 6)}••••••${newRoutingKey
                .trim()
                .slice(-4)}`
            : 'pd_rk_live••••••91e0'
          : undefined,
      triggers:
        newPlatform === 'pagerduty'
          ? ['critical', 'forecast_breach']
          : ['warning', 'critical', 'forecast_breach'],
      cooldownMinutes: newCooldown,
      enabled: true,
      lastDeliveredAt: null,
    };

    setEndpoints((prev) => [created, ...prev]);
    setSelectedEndpointId(created.id);
    setNewName('');
    setNewUrl('');
    setNewChannelOrService('');
    setNewRoutingKey('');
    setShowAddForm(false);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Budget Alert Webhooks',
      action: `Added ${
        newPlatform === 'slack' ? 'Slack' : 'PagerDuty'
      } Budget Webhook`,
      resource: `${created.name} (${created.channelOrService})`,
      details: `Configured automated weekly spend breach notifications with ${created.cooldownMinutes}m cooldown.`,
    });

    showNotice(
      `Added ${
        newPlatform === 'slack' ? 'Slack' : 'PagerDuty'
      } integration "${created.name}".`
    );
  };

  const handleCopyPayload = async () => {
    try {
      await navigator.clipboard.writeText(generatedPayload);
      setCopiedPayload(true);
      window.setTimeout(() => setCopiedPayload(false), 1800);
    } catch {
      setCopiedPayload(false);
    }
  };

  const enabledCount = endpoints.filter((e) => e.enabled).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Automated Slack &amp; PagerDuty Spend Guardrails
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Budget Alert Webhooks &amp; Forecast Thresholds
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSimulateSurge((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
              simulateSurge
                ? 'border-amber-600 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
            {simulateSurge ? 'Surge Simulation: +28% Active' : 'Simulate Spend Surge (+28%)'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Webhook Target
          </button>

          <button
            type="button"
            onClick={handleEvaluateAndTriggerBreach}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Evaluate &amp; Dispatch Alerts
          </button>
        </div>
      </div>

      {bannerNotice && (
        <div className="flex items-center justify-between gap-4 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-900">
          <span>{bannerNotice}</span>
          <button
            type="button"
            onClick={() => setBannerNotice(null)}
            className="font-medium text-teal-800 underline hover:text-teal-950 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4-Column Live Forecast vs Budget KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Current 7-Day Run-Rate</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(weeklySnapshot.currentWeeklyUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {formatCompactNumber(weeklySnapshot.weeklyTokens)} tokens · Top: {weeklySnapshot.topFeatureName}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Forecasted Weekly Spend</p>
          <p
            className={`mt-2 font-mono text-2xl font-semibold tabular-nums ${
              breachState === 'Breach'
                ? 'text-red-700'
                : breachState === 'Warning'
                ? 'text-amber-700'
                : 'text-slate-900'
            }`}
          >
            {formatCurrency(forecastedWeeklyUsd)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {utilizationPct.toFixed(1)}% of {formatCurrency(weeklyBudgetUsd)} budget ceiling
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Forecast Breach Status</p>
          <p
            className={`mt-2 inline-flex items-center gap-1.5 text-2xl font-semibold ${
              breachState === 'Breach'
                ? 'text-red-700'
                : breachState === 'Warning'
                ? 'text-amber-700'
                : 'text-teal-700'
            }`}
          >
            {breachState === 'Nominal' ? (
              <CheckCircle2 className="h-5 w-5" />
            ) : (
              <AlertTriangle className="h-5 w-5" />
            )}
            {breachState}
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            Warn at {warningThresholdPct}% · Critical at {criticalThresholdPct}%
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Alert Channels</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {enabledCount} / {endpoints.length}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Slack Block Kit &amp; PagerDuty Events v2
          </p>
        </div>
      </div>

      {/* Weekly Budget & Forecast Policy Thresholds */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Weekly Token Spend Forecast Policy
            </h2>
            <p className="text-xs text-slate-500">
              Adjust weekly ceiling and breach thresholds to control when Slack and PagerDuty alerts fire
            </p>
          </div>
          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate('weeklysummary')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
            >
              Open Weekly Summary Report
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-4">
          <div>
            <label
              htmlFor="weekly-budget-input"
              className="block text-xs font-medium text-slate-700"
            >
              Weekly Budget Ceiling (USD)
            </label>
            <input
              id="weekly-budget-input"
              type="number"
              min={100}
              step={100}
              value={weeklyBudgetUsd}
              onChange={(e) =>
                setWeeklyBudgetUsd(Math.max(100, Number(e.target.value) || 100))
              }
              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label
                htmlFor="warn-threshold-range"
                className="font-medium text-slate-700"
              >
                Slack Warning Trigger
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {warningThresholdPct}%
              </span>
            </div>
            <input
              id="warn-threshold-range"
              type="range"
              min={50}
              max={95}
              step={5}
              value={warningThresholdPct}
              onChange={(e) => setWarningThresholdPct(Number(e.target.value))}
              className="mt-2.5 w-full accent-teal-700"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs">
              <label
                htmlFor="crit-threshold-range"
                className="font-medium text-slate-700"
              >
                PagerDuty Breach Trigger
              </label>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {criticalThresholdPct}%
              </span>
            </div>
            <input
              id="crit-threshold-range"
              type="range"
              min={90}
              max={130}
              step={5}
              value={criticalThresholdPct}
              onChange={(e) => setCriticalThresholdPct(Number(e.target.value))}
              className="mt-2.5 w-full accent-teal-700"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700">
              Forecast Engine
            </span>
            <div
              role="group"
              aria-label="Forecast engine"
              className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1"
            >
              <button
                type="button"
                onClick={() => setForecastMethod('rolling_7d')}
                className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  forecastMethod === 'rolling_7d'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                7d Velocity
              </button>
              <button
                type="button"
                onClick={() => setForecastMethod('linear_4wk')}
                className={`rounded-md px-2 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  forecastMethod === 'linear_4wk'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                4wk Trend
              </button>
            </div>
          </div>
        </div>

        {/* Budget Utilization Progress Bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
            <span>
              Forecasted 7-Day Utilization:{' '}
              <strong className="font-mono text-slate-900">
                {formatCurrency(forecastedWeeklyUsd)}
              </strong>{' '}
              / {formatCurrency(weeklyBudgetUsd)}
            </span>
            <span className="font-mono font-semibold text-slate-900">
              {utilizationPct.toFixed(1)}%
            </span>
          </div>
          <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
            <div
              className={`h-full transition-all duration-200 ${
                breachState === 'Breach'
                  ? 'bg-red-600'
                  : breachState === 'Warning'
                  ? 'bg-amber-500'
                  : 'bg-teal-600'
              }`}
              style={{ width: `${Math.min(100, utilizationPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Add Webhook Modal / Inline Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleCreateEndpoint}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Register New Slack or PagerDuty Alert Webhook
            </h2>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Platform
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setNewPlatform('slack')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    newPlatform === 'slack'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  Slack Webhook
                </button>
                <button
                  type="button"
                  onClick={() => setNewPlatform('pagerduty')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                    newPlatform === 'pagerduty'
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  PagerDuty v2
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="new-wh-name"
                className="block text-xs font-medium text-slate-700"
              >
                Integration Label
              </label>
              <input
                id="new-wh-name"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={
                  newPlatform === 'slack'
                    ? 'e.g., Core AI FinOps Channel'
                    : 'e.g., SRE FinOps Escalation Policy'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="new-wh-channel"
                className="block text-xs font-medium text-slate-700"
              >
                {newPlatform === 'slack'
                  ? 'Slack Channel'
                  : 'PagerDuty Service Name'}
              </label>
              <input
                id="new-wh-channel"
                type="text"
                required
                value={newChannelOrService}
                onChange={(e) => setNewChannelOrService(e.target.value)}
                placeholder={
                  newPlatform === 'slack'
                    ? '#ai-cost-alerts'
                    : 'AI Gateway Budget Service'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label
                htmlFor="new-wh-url"
                className="block text-xs font-medium text-slate-700"
              >
                {newPlatform === 'slack'
                  ? 'Slack Incoming Webhook URL'
                  : 'PagerDuty Events API v2 Endpoint'}
              </label>
              <input
                id="new-wh-url"
                type="url"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder={
                  newPlatform === 'slack'
                    ? 'https://hooks.slack.com/services/...'
                    : 'https://events.pagerduty.com/v2/enqueue'
                }
                className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </div>

            {newPlatform === 'pagerduty' ? (
              <div>
                <label
                  htmlFor="new-pd-key"
                  className="block text-xs font-medium text-slate-700"
                >
                  Integration Routing Key
                </label>
                <input
                  id="new-pd-key"
                  type="password"
                  value={newRoutingKey}
                  onChange={(e) => setNewRoutingKey(e.target.value)}
                  placeholder="32-char PagerDuty routing key"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="new-wh-cooldown"
                  className="block text-xs font-medium text-slate-700"
                >
                  Alert Cooldown (minutes)
                </label>
                <input
                  id="new-wh-cooldown"
                  type="number"
                  min={5}
                  max={1440}
                  value={newCooldown}
                  onChange={(e) =>
                    setNewCooldown(Math.max(5, Number(e.target.value) || 30))
                  }
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Save Webhook Integration
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Configured Slack & PagerDuty Endpoints + Live Payload Inspector */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-base font-semibold text-slate-900">
              Configured Slack &amp; PagerDuty Destinations
            </h2>
            <p className="text-xs text-slate-500">
              Click any destination to inspect its live JSON payload schema and trigger test dispatches
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {endpoints.map((ep) => {
              const isSelected = ep.id === selectedEndpoint?.id;
              return (
                <div
                  key={ep.id}
                  onClick={() => setSelectedEndpointId(ep.id)}
                  className={`cursor-pointer p-5 transition-colors space-y-3 ${
                    isSelected ? 'bg-teal-50/40' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                        <Webhook className="h-4 w-4 text-teal-700 shrink-0" />
                        <span className="truncate">{ep.name}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {ep.platform === 'slack'
                          ? 'Slack Incoming Webhook'
                          : 'PagerDuty Events API v2'}{' '}
                        <span aria-hidden="true">·</span>{' '}
                        <span className="font-mono text-slate-700">
                          {ep.channelOrService}
                        </span>
                        {ep.routingKeyMasked && (
                          <>
                            {' '}
                            <span aria-hidden="true">·</span>{' '}
                            <span className="font-mono text-slate-500">
                              Key: {ep.routingKeyMasked}
                            </span>
                          </>
                        )}
                      </p>
                      <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                        {ep.targetUrl}
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleEndpoint(ep.id)}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                          ep.enabled
                            ? 'border-teal-700 bg-teal-700 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {ep.enabled ? 'Enabled' : 'Paused'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTestSingleEndpoint(ep)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        <Bell className="h-3.5 w-3.5 text-teal-700" />
                        Test Alert
                      </button>

                      {endpoints.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Delete ${ep.name}`}
                          onClick={() => handleDeleteEndpoint(ep.id)}
                          className="rounded-md border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Trigger Severity Checkboxes */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        ['warning', 'critical', 'forecast_breach'] as TriggerSeverity[]
                      ).map((trig) => {
                        const active = ep.triggers.includes(trig);
                        return (
                          <button
                            key={trig}
                            type="button"
                            onClick={() => handleToggleTrigger(ep.id, trig)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {TRIGGER_LABELS[trig]}
                          </button>
                        );
                      })}
                    </div>

                    <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                      Cooldown: {ep.cooldownMinutes}m · Last:{' '}
                      {ep.lastDeliveredAt ?? 'Never'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Live Payload Schema Inspector */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-3 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Live Dispatch Payload Preview
              </h2>
              <p className="text-xs text-slate-500">
                {selectedEndpoint?.platform === 'slack'
                  ? 'Slack Block Kit JSON'
                  : 'PagerDuty Events API v2 JSON'}{' '}
                <span aria-hidden="true">·</span> {selectedEndpoint?.name}
              </p>
            </div>

            <button
              type="button"
              onClick={handleCopyPayload}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              {copiedPayload ? (
                <Check className="h-3.5 w-3.5 text-teal-700" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copiedPayload ? 'Copied' : 'Copy JSON'}
            </button>
          </div>

          <pre className="max-h-[420px] overflow-auto rounded-md border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
            {generatedPayload}
          </pre>
        </div>
      </div>

      {/* Webhook Delivery Audit History */}
      <div className="rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">
            Webhook Delivery History &amp; HTTP Receipts
          </h2>
          <p className="text-xs text-slate-500">
            Immutable delivery audit trail for Slack and PagerDuty budget breach notifications
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-5 py-2.5 font-medium">Delivery ID</th>
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-4 py-2.5 font-medium">Destination</th>
                <th className="px-4 py-2.5 font-medium">Trigger Event</th>
                <th className="px-4 py-2.5 text-right font-medium">HTTP</th>
                <th className="px-4 py-2.5 text-right font-medium">Latency</th>
                <th className="px-5 py-2.5 font-medium">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipts.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-mono font-semibold text-slate-900 tabular-nums">
                    {rec.id}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                    {rec.timestamp}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">
                      {rec.endpointName}
                    </div>
                    <div className="font-mono text-[11px] text-slate-500">
                      {rec.platform === 'slack' ? 'Slack' : 'PagerDuty'} ·{' '}
                      {rec.targetRef}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-700 whitespace-nowrap">
                    {rec.triggerType}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-teal-700 tabular-nums">
                    {rec.httpStatus} OK
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
                    {rec.latencyMs}ms
                  </td>
                  <td className="px-5 py-3 text-slate-600">{rec.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

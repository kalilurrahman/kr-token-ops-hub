import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  GitBranch,
  Mail,
  MessageSquare,
  Plug,
  Plus,
  RefreshCw,
  Send,
  Siren,
  Trash2,
} from 'lucide-react';
import { PROMPT_RECORDS } from '../data/mockData';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import {
  computeFeatureCost,
  formatCurrency,
  getModelById,
} from '../utils/costCalculator';
import { useFinOpsConnector } from './FinOpsConnectorProvider';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface BudgetAlertsProps {
  currentMonthlySpend: number;
  features?: FeaturePolicy[];
  onReevaluateFeatureRouting?: (
    featureId: string,
    patch: Partial<FeaturePolicy>,
    reason: string
  ) => void;
  onSelectFeatureForRouter?: (featureId: string) => void;
  onNavigate?: (section: NavSection) => void;
}

type RoutingEnvironment = 'Prod' | 'Dev' | 'Staging';
type RoutingTargetType = 'Slack' | 'PagerDuty';
type AlertCondition =
  | 'Budget Threshold Exceeded'
  | 'Runaway Loop / Spend Spike'
  | 'Forecasted Overage'
  | 'Rate Limit Exhaustion';
type AlertSeverity = 'Critical (P1)' | 'Warning (P2)' | 'Info (P3)';
type EscalationPolicy =
  | 'Immediate Page'
  | 'Auto-Throttle + Notify'
  | '15m Digest'
  | 'Low-Urgency Incident';

interface AlertRule {
  id: string;
  thresholdUsd: number;
  channel: 'Email' | 'Slack Webhook';
  destination: string;
  enabled: boolean;
}

interface AlertRoutingRule {
  id: string;
  environment: RoutingEnvironment;
  condition: AlertCondition;
  severity: AlertSeverity;
  targetType: RoutingTargetType;
  destination: string;
  escalation: EscalationPolicy;
  enabled: boolean;
}

interface NotificationActivityItem {
  id: string;
  timestamp: string;
  environment: RoutingEnvironment | 'Global';
  thresholdUsd?: number;
  channel: string;
  destination: string;
  status:
    | 'Dispatched (200 OK)'
    | 'Delivered'
    | 'Paged On-Call'
    | 'Routing Re-evaluated'
    | 'Failed (Timeout)';
}

interface DriftRecommendation {
  summary: string;
  targetModelId: string;
  patch: Partial<FeaturePolicy>;
}

const INITIAL_ROUTING_RULES: AlertRoutingRule[] = [
  {
    id: 'route-1',
    environment: 'Prod',
    condition: 'Budget Threshold Exceeded',
    severity: 'Critical (P1)',
    targetType: 'PagerDuty',
    destination: 'PD: AI Gateway On-Call (svc-prod-finops)',
    escalation: 'Immediate Page',
    enabled: true,
  },
  {
    id: 'route-2',
    environment: 'Prod',
    condition: 'Runaway Loop / Spend Spike',
    severity: 'Critical (P1)',
    targetType: 'Slack',
    destination: '#finops-prod-critical',
    escalation: 'Auto-Throttle + Notify',
    enabled: true,
  },
  {
    id: 'route-3',
    environment: 'Dev',
    condition: 'Budget Threshold Exceeded',
    severity: 'Warning (P2)',
    targetType: 'Slack',
    destination: '#ai-dev-sandbox-alerts',
    escalation: '15m Digest',
    enabled: true,
  },
  {
    id: 'route-4',
    environment: 'Dev',
    condition: 'Forecasted Overage',
    severity: 'Info (P3)',
    targetType: 'PagerDuty',
    destination: 'PD: Dev Sandbox Triage (svc-dev-low)',
    escalation: 'Low-Urgency Incident',
    enabled: true,
  },
];

function buildDefaultRegistryThreshold(feature: FeaturePolicy): number {
  const est = computeFeatureCost(feature).optimizedUsd;
  // Unoptimized frontier agent workflows breach their Prompt Registry cost guardrail by >15%
  if (!feature.smartRoutingEnabled && feature.baselineModelId === 'claude-sonnet') {
    return Math.max(120, Math.round(est * 0.76));
  }
  return Math.max(50, Math.round(est * 0.96));
}

function buildRecommendedRoutePatch(feature: FeaturePolicy): DriftRecommendation {
  if (!feature.smartRoutingEnabled) {
    const nextModelId =
      feature.workflowType === 'Agent Reasoning' ? 'claude-haiku' : 'gemini-flash';
    const nextModel = getModelById(nextModelId);
    return {
      summary: `Enable Smart Routing → ${nextModel.name} + Semantic Cache (0.92)`,
      targetModelId: nextModelId,
      patch: {
        smartRoutingEnabled: true,
        targetModelId: nextModelId,
        semanticCacheEnabled: true,
        prefixCacheEnabled: true,
      },
    };
  }
  if (!feature.semanticCacheEnabled || !feature.batchOffloadEnabled) {
    return {
      summary: 'Enable Semantic Cache (0.91) + Batch API Offload',
      targetModelId: feature.targetModelId,
      patch: {
        semanticCacheEnabled: true,
        cacheThreshold: 0.91,
        batchOffloadEnabled: true,
      },
    };
  }
  return {
    summary: 'Downgrade fallback tier → Gemini 2.5 Flash + Prefix Cache',
    targetModelId: 'gemini-flash',
    patch: {
      smartRoutingEnabled: true,
      targetModelId: 'gemini-flash',
      prefixCacheEnabled: true,
    },
  };
}

export const BudgetAlerts: React.FC<BudgetAlertsProps> = ({
  currentMonthlySpend,
  features = [],
  onReevaluateFeatureRouting,
  onSelectFeatureForRouter,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const { computeReconciliation } = useFinOpsConnector();

  const [alerts, setAlerts] = useState<AlertRule[]>([
    {
      id: 'alert-1',
      thresholdUsd: 5000,
      channel: 'Slack Webhook',
      destination: 'https://hooks.slack.com/services/T00/B00/tokenops-alerts',
      enabled: true,
    },
    {
      id: 'alert-2',
      thresholdUsd: 10000,
      channel: 'Email',
      destination: 'engineering-leads@company.com',
      enabled: true,
    },
  ]);

  const [routingRules, setRoutingRules] = useState<AlertRoutingRule[]>(
    INITIAL_ROUTING_RULES
  );
  const [routeEnvFilter, setRouteEnvFilter] = useState<
    'All' | RoutingEnvironment
  >('All');

  interface CustomWebhookIntegration {
    id: string;
    name: string;
    endpointUrl: string;
    authHeaderKey: string;
    authHeaderValue: string;
    payloadSchema: string;
    enabled: boolean;
  }

  const [customWebhooks, setCustomWebhooks] = useState<CustomWebhookIntegration[]>([
    {
      id: 'wh-1',
      name: 'PagerDuty Events API v2',
      endpointUrl: 'https://events.pagerduty.com/v2/enqueue',
      authHeaderKey: 'X-PagerDuty-Routing-Key',
      authHeaderValue: 'R01-TOKENOPS-PROD-ALERT-KEY',
      payloadSchema: '{\n  "routing_key": "${authHeaderValue}",\n  "event_action": "trigger",\n  "payload": {\n    "summary": "AI Budget Overage Alert",\n    "severity": "critical"\n  }\n}',
      enabled: true,
    },
    {
      id: 'wh-2',
      name: 'Internal Ops Audit API',
      endpointUrl: 'https://api.internal.company.com/v1/finops/webhooks',
      authHeaderKey: 'Authorization',
      authHeaderValue: 'Bearer tok_sec_live_981a',
      payloadSchema: '{\n  "event": "budget_threshold_exceeded",\n  "spend_usd": ${currentSpend}\n}',
      enabled: true,
    },
  ]);

  const [whName, setWhName] = useState('');
  const [whUrl, setWhUrl] = useState('');
  const [whAuthKey, setWhAuthKey] = useState('Authorization');
  const [whAuthVal, setWhAuthVal] = useState('');
  const [whPayload, setWhPayload] = useState('{\n  "event": "budget_alert",\n  "current_spend": ${currentSpend}\n}');

  const handleSaveCustomWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!whName.trim() || !whUrl.trim()) return;
    const newHook: CustomWebhookIntegration = {
      id: `wh-${Date.now()}`,
      name: whName.trim(),
      endpointUrl: whUrl.trim(),
      authHeaderKey: whAuthKey.trim() || 'Authorization',
      authHeaderValue: whAuthVal.trim() || 'Bearer token',
      payloadSchema: whPayload.trim() || '{}',
      enabled: true,
    };
    setCustomWebhooks((prev) => [...prev, newHook]);
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Budget Alerts',
      action: 'Created Custom Webhook Integration',
      resource: `${newHook.name} (${newHook.endpointUrl})`,
      details: `Configured custom authentication header (${newHook.authHeaderKey}) and payload schema.`,
    });
    setWhName('');
    setWhUrl('');
    setWhAuthVal('');
    notify(`Saved custom webhook integration "${newHook.name}".`);
  };

  const handleTestCustomWebhook = (hook: CustomWebhookIntegration) => {
    const ts = formatUtcTime();
    setActivityLog((prev) => [
      {
        id: `act-${Date.now()}`,
        timestamp: ts,
        environment: 'Prod',
        thresholdUsd: currentMonthlySpend,
        channel: `Custom Webhook (${hook.name})`,
        destination: hook.endpointUrl,
        status: 'Dispatched (200 OK)',
      },
      ...prev,
    ]);
    recordAuditEvent({
      category: 'System Alert',
      severity: 'Warning',
      actor: 'system/custom-webhook',
      sourceModule: 'Budget Alerts',
      action: `Dispatched Custom Webhook Payload (${hook.name})`,
      resource: hook.endpointUrl,
      details: `Dispatched authenticated payload with header ${hook.authHeaderKey}.`,
    });
    notify(`Dispatched test payload to custom webhook "${hook.name}" (${hook.endpointUrl}).`);
  };

  const [activityLog, setActivityLog] = useState<NotificationActivityItem[]>([
    {
      id: 'act-1',
      timestamp: 'Today 09:14 UTC',
      environment: 'Prod',
      thresholdUsd: 5000,
      channel: 'Slack',
      destination: '#finops-prod-critical',
      status: 'Dispatched (200 OK)',
    },
    {
      id: 'act-2',
      timestamp: '3 days ago',
      environment: 'Global',
      thresholdUsd: 5000,
      channel: 'Email',
      destination: 'engineering-leads@company.com',
      status: 'Delivered',
    },
  ]);

  const [newThreshold, setNewThreshold] = useState<number>(15000);
  const [newChannel, setNewChannel] = useState<'Email' | 'Slack Webhook'>(
    'Slack Webhook'
  );
  const [newDestination, setNewDestination] = useState('');

  // New Alert Routing Rule form state
  const [routeEnv, setRouteEnv] = useState<RoutingEnvironment>('Prod');
  const [routeCondition, setRouteCondition] = useState<AlertCondition>(
    'Budget Threshold Exceeded'
  );
  const [routeSeverity, setRouteSeverity] =
    useState<AlertSeverity>('Critical (P1)');
  const [routeTargetType, setRouteTargetType] =
    useState<RoutingTargetType>('Slack');
  const [routeDestination, setRouteDestination] = useState('');
  const [routeEscalation, setRouteEscalation] =
    useState<EscalationPolicy>('Immediate Page');

  // Simulator state
  const [simEnv, setSimEnv] = useState<RoutingEnvironment>('Prod');
  const [simCondition, setSimCondition] = useState<AlertCondition>(
    'Budget Threshold Exceeded'
  );

  // Policy Drift state
  const [autoReevaluateEnabled, setAutoReevaluateEnabled] = useState(true);
  const [customRegistryThresholds, setCustomRegistryThresholds] = useState<
    Record<string, number>
  >({});
  const [driftSpikeMultipliers, setDriftSpikeMultipliers] = useState<
    Record<string, number>
  >({});
  const [reevaluatedSignatures, setReevaluatedSignatures] = useState<
    Record<string, string>
  >({});
  const triggeredDriftRef = useRef<Set<string>>(new Set());

  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setSuccessNotice(msg);
    window.setTimeout(() => setSuccessNotice(null), 3500);
  };

  const formatUtcTime = () => {
    const now = new Date();
    const hh = String(now.getUTCHours()).padStart(2, '0');
    const mm = String(now.getUTCMinutes()).padStart(2, '0');
    return `Today ${hh}:${mm} UTC`;
  };

  const reconciliation = useMemo(
    () => computeReconciliation(features, 1),
    [computeReconciliation, features]
  );

  const policyDriftRows = useMemo(() => {
    return features.map((feature) => {
      const promptRecord = PROMPT_RECORDS.find(
        (p) =>
          p.featureId === feature.id ||
          p.featureName.toLowerCase() === feature.featureName.toLowerCase()
      );
      const baseThreshold =
        customRegistryThresholds[feature.id] ??
        buildDefaultRegistryThreshold(feature);
      const rec = reconciliation.byFeatureId[feature.id];
      const baseActual =
        reconciliation.totals.anyConnected && rec
          ? rec.actualUsd
          : computeFeatureCost(feature).optimizedUsd;
      const spikeFactor = driftSpikeMultipliers[feature.id] ?? 1;
      const actualSpendUsd = Number((baseActual * spikeFactor).toFixed(2));
      const driftPct =
        baseThreshold > 0
          ? ((actualSpendUsd - baseThreshold) / baseThreshold) * 100
          : 0;
      const isDrifting = driftPct > 15;
      const recommendation = buildRecommendedRoutePatch(feature);

      return {
        feature,
        promptVersion: promptRecord?.canaryVersion ?? 'v1.2-registry',
        registryThresholdUsd: baseThreshold,
        actualSpendUsd,
        driftPct,
        isDrifting,
        recommendation,
        signature: `${feature.id}:${Math.round(actualSpendUsd)}:${baseThreshold}`,
      };
    });
  }, [
    features,
    customRegistryThresholds,
    reconciliation,
    driftSpikeMultipliers,
  ]);

  // Automatically trigger routing re-evaluation notifications when feature spend exceeds Prompt Registry threshold by >15%
  useEffect(() => {
    if (!autoReevaluateEnabled) return;

    const newlyDrifting = policyDriftRows.filter(
      (row) => row.isDrifting && !triggeredDriftRef.current.has(row.signature)
    );

    if (newlyDrifting.length === 0) return;

    const ts = formatUtcTime();
    const newLogs: NotificationActivityItem[] = [];
    const newReevals: Record<string, string> = {};

    newlyDrifting.forEach((row) => {
      triggeredDriftRef.current.add(row.signature);
      newReevals[row.feature.id] = ts;

      const envLabel: RoutingEnvironment =
        row.feature.environment === 'production' ? 'Prod' : 'Staging';

      newLogs.push({
        id: `drift-${Date.now()}-${row.feature.id}`,
        timestamp: ts,
        environment: envLabel,
        thresholdUsd: row.registryThresholdUsd,
        channel: 'Policy Drift Engine',
        destination: `${row.feature.featureName} (+${row.driftPct.toFixed(1)}% vs registry)`,
        status: 'Routing Re-evaluated',
      });

      recordAuditEvent({
        category: 'System Alert',
        severity: 'Critical',
        actor: 'system/policy-drift-engine',
        sourceModule: 'Policy Drift Monitor',
        action: 'Auto-Triggered Model Routing Re-evaluation (>15% Drift)',
        resource: `${row.feature.featureName} (${row.promptVersion})`,
        details: `Actual spend (${formatCurrency(
          row.actualSpendUsd
        )}) exceeded Prompt Registry threshold (${formatCurrency(
          row.registryThresholdUsd
        )}) by +${row.driftPct.toFixed(1)}%. Recommended: ${
          row.recommendation.summary
        }.`,
      });
    });

    setActivityLog((prev) => [...newLogs, ...prev]);
    setReevaluatedSignatures((prev) => ({ ...prev, ...newReevals }));
  }, [policyDriftRows, autoReevaluateEnabled, recordAuditEvent]);

  const handleApplyReevaluatedRoute = (
    row: (typeof policyDriftRows)[number]
  ) => {
    if (onReevaluateFeatureRouting) {
      onReevaluateFeatureRouting(
        row.feature.id,
        row.recommendation.patch,
        `Policy Drift (+${row.driftPct.toFixed(1)}% > 15% Prompt Registry limit)`
      );
    }
    setDriftSpikeMultipliers((prev) => {
      const next = { ...prev };
      delete next[row.feature.id];
      return next;
    });
    notify(
      `Applied re-evaluated routing policy for ${row.feature.featureName}: ${row.recommendation.summary}.`
    );
  };

  const handleSimulatePolicyDrift = () => {
    const candidate =
      policyDriftRows.find((r) => !r.isDrifting) ?? policyDriftRows[0];
    if (!candidate) return;
    setDriftSpikeMultipliers((prev) => ({
      ...prev,
      [candidate.feature.id]: 1.32,
    }));
    notify(
      `Injected +32% token bloat spike on ${candidate.feature.featureName} — Policy Drift (>15%) triggered automatic routing re-evaluation.`
    );
  };

  const handleAddAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const dest =
      newDestination.trim() ||
      (newChannel === 'Email'
        ? 'devops@company.com'
        : 'https://hooks.slack.com/services/demo/webhook');
    const newRule: AlertRule = {
      id: `alert-${Date.now()}`,
      thresholdUsd: newThreshold,
      channel: newChannel,
      destination: dest,
      enabled: true,
    };
    setAlerts((prev) => [...prev, newRule]);
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Budget Alerts',
      action: 'Created Spend Alert Rule',
      resource: `${formatCurrency(newThreshold)}/mo (${newChannel})`,
      details: `Configured budget threshold notification to ${dest}.`,
    });
    setNewDestination('');
    notify(`Created budget alert threshold at ${formatCurrency(newThreshold)}.`);
  };

  const handleToggle = (id: string) => {
    const target = alerts.find((a) => a.id === id);
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a))
    );
    if (target) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Info',
        sourceModule: 'Budget Alerts',
        action: target.enabled
          ? 'Muted Spend Alert Rule'
          : 'Enabled Spend Alert Rule',
        resource: `${formatCurrency(target.thresholdUsd)}/mo (${target.channel})`,
        details: `Alert destination ${target.destination} toggled.`,
      });
    }
  };

  const handleDelete = (id: string) => {
    const target = alerts.find((a) => a.id === id);
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    if (target) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Warning',
        sourceModule: 'Budget Alerts',
        action: 'Deleted Spend Alert Rule',
        resource: `${formatCurrency(target.thresholdUsd)}/mo (${target.channel})`,
        details: `Removed notification rule for ${target.destination}.`,
      });
    }
  };

  const handleTestDispatch = (rule: AlertRule) => {
    setActivityLog((prev) => [
      {
        id: `act-${Date.now()}`,
        timestamp: formatUtcTime(),
        environment: 'Global',
        thresholdUsd: rule.thresholdUsd,
        channel: rule.channel,
        destination: rule.destination,
        status:
          rule.channel === 'Slack Webhook' ? 'Dispatched (200 OK)' : 'Delivered',
      },
      ...prev,
    ]);
    recordAuditEvent({
      category: 'System Alert',
      severity: 'Warning',
      actor: 'system/budget-alerts',
      sourceModule: 'Budget Alerts',
      action: 'Dispatched Budget Webhook Alert',
      resource: `${formatCurrency(rule.thresholdUsd)}/mo (${rule.channel})`,
      sourceIp: '10.0.14.8',
      details: `Notification dispatched to ${rule.destination} (current spend ${formatCurrency(
        currentMonthlySpend
      )}/mo).`,
    });
    notify(`Test notification dispatched to ${rule.destination}.`);
  };

  const handleAddRoutingRule = (e: React.FormEvent) => {
    e.preventDefault();
    const defaultDest =
      routeTargetType === 'Slack'
        ? routeEnv === 'Prod'
          ? '#finops-prod-alerts'
          : routeEnv === 'Dev'
          ? '#ai-dev-alerts'
          : '#ai-staging-alerts'
        : routeEnv === 'Prod'
        ? 'PD: AI Production Escalation (svc-prod)'
        : 'PD: Dev Non-Prod Triage (svc-dev)';

    const dest = routeDestination.trim() || defaultDest;
    const rule: AlertRoutingRule = {
      id: `route-${Date.now()}`,
      environment: routeEnv,
      condition: routeCondition,
      severity: routeSeverity,
      targetType: routeTargetType,
      destination: dest,
      escalation: routeEscalation,
      enabled: true,
    };

    setRoutingRules((prev) => [rule, ...prev]);
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Alert Routing Rules',
      action: `Added ${routeEnv} ${routeTargetType} Routing Rule`,
      resource: `${routeEnv} · ${routeCondition} → ${dest}`,
      details: `Routed ${routeSeverity} (${routeEscalation}) alerts for ${routeEnv} environment.`,
    });
    setRouteDestination('');
    notify(
      `Saved ${routeEnv} routing rule to ${routeTargetType} (${dest}).`
    );
  };

  const handleToggleRoutingRule = (id: string) => {
    const target = routingRules.find((r) => r.id === id);
    setRoutingRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
    if (target) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Info',
        sourceModule: 'Alert Routing Rules',
        action: target.enabled
          ? 'Muted Environment Routing Rule'
          : 'Enabled Environment Routing Rule',
        resource: `${target.environment} → ${target.destination}`,
        details: `${target.targetType} route for ${target.condition} toggled.`,
      });
    }
  };

  const handleDeleteRoutingRule = (id: string) => {
    const target = routingRules.find((r) => r.id === id);
    setRoutingRules((prev) => prev.filter((r) => r.id !== id));
    if (target) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Warning',
        sourceModule: 'Alert Routing Rules',
        action: 'Deleted Environment Routing Rule',
        resource: `${target.environment} → ${target.destination}`,
        details: `Removed ${target.targetType} alert route for ${target.condition}.`,
      });
    }
  };

  const handleTestRouteRule = (rule: AlertRoutingRule) => {
    const ts = formatUtcTime();
    setActivityLog((prev) => [
      {
        id: `act-${Date.now()}`,
        timestamp: ts,
        environment: rule.environment,
        thresholdUsd: currentMonthlySpend,
        channel: rule.targetType,
        destination: rule.destination,
        status:
          rule.targetType === 'PagerDuty'
            ? 'Paged On-Call'
            : 'Dispatched (200 OK)',
      },
      ...prev,
    ]);
    recordAuditEvent({
      category: 'System Alert',
      severity: rule.environment === 'Prod' ? 'Critical' : 'Warning',
      actor: 'system/alert-router',
      sourceModule: 'Alert Routing Rules',
      action: `Routed ${rule.environment} Alert to ${rule.targetType}`,
      resource: rule.destination,
      details: `Matched condition "${rule.condition}" (${rule.severity}, ${rule.escalation}).`,
    });
    notify(
      `Routed ${rule.environment} test alert to ${rule.targetType}: ${rule.destination}.`
    );
  };

  const handleSimulateEnvironmentAlert = () => {
    const matches = routingRules.filter(
      (r) =>
        r.enabled &&
        r.environment === simEnv &&
        r.condition === simCondition
    );

    if (matches.length === 0) {
      notify(
        `No active routing rules match ${simEnv} + "${simCondition}". Add or enable a rule below.`
      );
      return;
    }

    const ts = formatUtcTime();
    const newEntries: NotificationActivityItem[] = matches.map((m, idx) => ({
      id: `act-${Date.now()}-${idx}`,
      timestamp: ts,
      environment: m.environment,
      thresholdUsd: currentMonthlySpend,
      channel: m.targetType,
      destination: m.destination,
      status:
        m.targetType === 'PagerDuty' ? 'Paged On-Call' : 'Dispatched (200 OK)',
    }));

    setActivityLog((prev) => [...newEntries, ...prev]);

    matches.forEach((m) => {
      recordAuditEvent({
        category: 'System Alert',
        severity: simEnv === 'Prod' ? 'Critical' : 'Warning',
        actor: 'system/alert-router',
        sourceModule: 'Alert Routing Rules',
        action: `Simulated ${simEnv} Alert Dispatch`,
        resource: `${m.targetType}: ${m.destination}`,
        details: `Environment router matched ${m.condition} (${m.escalation}).`,
      });
    });

    notify(
      `Dispatched ${simEnv} "${simCondition}" alert to ${matches
        .map((m) => m.destination)
        .join(', ')}.`
    );
  };

  const filteredRoutingRules = useMemo(() => {
    if (routeEnvFilter === 'All') return routingRules;
    return routingRules.filter((r) => r.environment === routeEnvFilter);
  }, [routingRules, routeEnvFilter]);

  const driftingCount = policyDriftRows.filter((r) => r.isDrifting).length;

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Monthly Spend, Budget Alerts, Alert Routing &amp; Policy Drift
          </h2>
        </div>
        <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
          Current Spend: {formatCurrency(currentMonthlySpend)}/mo
        </span>
      </div>

      {successNotice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {successNotice}
        </div>
      )}

      {/* Spend Thresholds + Add Threshold Rule */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          <p className="text-xs font-medium text-slate-500">
            Active Spend Threshold Rules
          </p>
          <div className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50/50">
            {alerts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No active budget alert thresholds configured.
              </div>
            ) : (
              alerts.map((rule) => {
                const isExceeded = currentMonthlySpend >= rule.thresholdUsd;
                return (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatCurrency(rule.thresholdUsd)} / mo
                        </span>
                        {isExceeded && (
                          <span className="text-xs font-medium text-red-700">
                            · Threshold Exceeded
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                        {rule.channel === 'Email' ? (
                          <Mail className="h-3 w-3" />
                        ) : (
                          <MessageSquare className="h-3 w-3" />
                        )}
                        <span>{rule.channel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-xs">
                          {rule.destination}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestDispatch(rule)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                        title="Send test notification"
                      >
                        <Send className="h-3 w-3" />
                        Test
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggle(rule.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          rule.enabled
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {rule.enabled ? 'Enabled' : 'Muted'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(rule.id)}
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                        title="Delete rule"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Add New Threshold Form */}
        <div className="rounded-md border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Add Threshold Rule
          </h3>
          <form onSubmit={handleAddAlert} className="mt-3 space-y-3">
            <div>
              <label
                htmlFor="thresh"
                className="block text-xs font-medium text-slate-600"
              >
                Spend Threshold (USD)
              </label>
              <input
                id="thresh"
                type="number"
                step={500}
                min={500}
                max={100000}
                value={newThreshold}
                onChange={(e) => setNewThreshold(Number(e.target.value))}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="chan"
                className="block text-xs font-medium text-slate-600"
              >
                Notification Channel
              </label>
              <select
                id="chan"
                value={newChannel}
                onChange={(e) =>
                  setNewChannel(e.target.value as 'Email' | 'Slack Webhook')
                }
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              >
                <option value="Slack Webhook">Slack Webhook</option>
                <option value="Email">Email Distribution</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="dest"
                className="block text-xs font-medium text-slate-600"
              >
                Webhook URL or Email Address
              </label>
              <input
                id="dest"
                type="text"
                placeholder={
                  newChannel === 'Email'
                    ? 'team@company.com'
                    : 'https://hooks.slack.com/...'
                }
                value={newDestination}
                onChange={(e) => setNewDestination(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Notification Rule
            </button>
          </form>
        </div>
      </div>

      {/* Environment-Based Alert Routing Rules (Prod vs Dev -> Slack / PagerDuty) */}
      <div className="border-t border-slate-200 pt-6 space-y-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="h-4 w-4 text-teal-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                Alert Routing Rules (Environment-Aware: Prod vs. Dev)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Route budget overages, runaway loops, and rate-limit events to distinct Slack channels or PagerDuty services by environment.
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter routing rules by environment"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 p-1 self-start"
          >
            {(['All', 'Prod', 'Dev', 'Staging'] as const).map((env) => (
              <button
                key={env}
                type="button"
                onClick={() => setRouteEnvFilter(env)}
                className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                  routeEnvFilter === env
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {env}
              </button>
            ))}
          </div>
        </div>

        {/* Live Environment Route Simulator */}
        <div className="flex flex-col gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="font-semibold text-slate-800">
              Route Simulator:
            </span>
            <select
              aria-label="Simulated environment"
              value={simEnv}
              onChange={(e) => setSimEnv(e.target.value as RoutingEnvironment)}
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:outline-none"
            >
              <option value="Prod">Environment: Prod</option>
              <option value="Dev">Environment: Dev</option>
              <option value="Staging">Environment: Staging</option>
            </select>
            <select
              aria-label="Simulated alert condition"
              value={simCondition}
              onChange={(e) =>
                setSimCondition(e.target.value as AlertCondition)
              }
              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:outline-none"
            >
              <option value="Budget Threshold Exceeded">
                Budget Threshold Exceeded
              </option>
              <option value="Runaway Loop / Spend Spike">
                Runaway Loop / Spend Spike
              </option>
              <option value="Forecasted Overage">Forecasted Overage</option>
              <option value="Rate Limit Exhaustion">
                Rate Limit Exhaustion
              </option>
            </select>
          </div>

          <button
            type="button"
            onClick={handleSimulateEnvironmentAlert}
            className="inline-flex items-center gap-1.5 rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5" />
            Simulate {simEnv} Dispatch
          </button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Routing Rules List */}
          <div className="space-y-2.5 lg:col-span-7">
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200">
              {filteredRoutingRules.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No routing rules configured for {routeEnvFilter}.
                </div>
              ) : (
                filteredRoutingRules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between hover:bg-slate-50/70"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-mono font-semibold ${
                            rule.environment === 'Prod'
                              ? 'text-red-700'
                              : rule.environment === 'Dev'
                              ? 'text-teal-700'
                              : 'text-amber-700'
                          }`}
                        >
                          [{rule.environment}]
                        </span>
                        <span className="font-semibold text-slate-900">
                          {rule.condition}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{rule.severity}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        {rule.targetType === 'PagerDuty' ? (
                          <Siren className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <MessageSquare className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                        )}
                        <span className="font-medium text-slate-800">
                          {rule.targetType}:
                        </span>
                        <span className="font-mono text-slate-700 truncate max-w-[260px]">
                          {rule.destination}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{rule.escalation}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleTestRouteRule(rule)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <Send className="h-3 w-3" />
                        Test Route
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRoutingRule(rule.id)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          rule.enabled
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {rule.enabled ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteRoutingRule(rule.id)}
                        aria-label={`Delete routing rule for ${rule.destination}`}
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Add Alert Routing Rule Form */}
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Add Alert Routing Rule
            </h4>
            <form onSubmit={handleAddRoutingRule} className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="route-env"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Environment
                  </label>
                  <select
                    id="route-env"
                    value={routeEnv}
                    onChange={(e) =>
                      setRouteEnv(e.target.value as RoutingEnvironment)
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Prod">Prod</option>
                    <option value="Dev">Dev</option>
                    <option value="Staging">Staging</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="route-sev"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Severity
                  </label>
                  <select
                    id="route-sev"
                    value={routeSeverity}
                    onChange={(e) =>
                      setRouteSeverity(e.target.value as AlertSeverity)
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Critical (P1)">Critical (P1)</option>
                    <option value="Warning (P2)">Warning (P2)</option>
                    <option value="Info (P3)">Info (P3)</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="route-cond"
                  className="block text-xs font-medium text-slate-600"
                >
                  Trigger Condition
                </label>
                <select
                  id="route-cond"
                  value={routeCondition}
                  onChange={(e) =>
                    setRouteCondition(e.target.value as AlertCondition)
                  }
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="Budget Threshold Exceeded">
                    Budget Threshold Exceeded
                  </option>
                  <option value="Runaway Loop / Spend Spike">
                    Runaway Loop / Spend Spike
                  </option>
                  <option value="Forecasted Overage">
                    Forecasted Overage
                  </option>
                  <option value="Rate Limit Exhaustion">
                    Rate Limit Exhaustion
                  </option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="route-target"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Destination Service
                  </label>
                  <select
                    id="route-target"
                    value={routeTargetType}
                    onChange={(e) =>
                      setRouteTargetType(e.target.value as RoutingTargetType)
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Slack">Slack Channel</option>
                    <option value="PagerDuty">PagerDuty Service</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="route-esc"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Escalation
                  </label>
                  <select
                    id="route-esc"
                    value={routeEscalation}
                    onChange={(e) =>
                      setRouteEscalation(e.target.value as EscalationPolicy)
                    }
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Immediate Page">Immediate Page</option>
                    <option value="Auto-Throttle + Notify">
                      Auto-Throttle + Notify
                    </option>
                    <option value="15m Digest">15m Digest</option>
                    <option value="Low-Urgency Incident">
                      Low-Urgency Incident
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="route-dest"
                  className="block text-xs font-medium text-slate-600"
                >
                  {routeTargetType === 'Slack'
                    ? 'Slack Channel Name'
                    : 'PagerDuty Service Name / ID'}
                </label>
                <input
                  id="route-dest"
                  type="text"
                  placeholder={
                    routeTargetType === 'Slack'
                      ? routeEnv === 'Prod'
                        ? '#finops-prod-alerts'
                        : '#ai-dev-alerts'
                      : routeEnv === 'Prod'
                      ? 'PD: AI Production Escalation (svc-prod)'
                      : 'PD: Dev Non-Prod Triage (svc-dev)'
                  }
                  value={routeDestination}
                  onChange={(e) => setRouteDestination(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Routing Rule
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Policy Drift Detection & Automated Routing Re-evaluation (>15% vs Prompt Registry) */}
      {features.length > 0 && (
        <div className="border-t border-slate-200 pt-6 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <RefreshCw className="h-4 w-4 text-teal-700" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Policy Drift Notification System (&gt;15% vs. Prompt Registry Threshold)
                </h3>
                <span
                  className={`font-mono text-xs font-semibold ${
                    driftingCount > 0 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  · {driftingCount} feature(s) drifting
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Automatically detects when actual per-feature spend exceeds its Prompt Registry cost threshold by more than 15% and triggers model routing re-evaluation.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoReevaluateEnabled}
                  onChange={(e) => setAutoReevaluateEnabled(e.target.checked)}
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span>Auto-Trigger Re-evaluation (&gt;15%)</span>
              </label>

              <button
                type="button"
                onClick={handleSimulatePolicyDrift}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                Simulate +32% Token Drift
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-md border border-slate-200">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                  <th className="px-4 py-2.5 font-medium">Feature &amp; Prompt Ref</th>
                  <th className="px-3 py-2.5 text-right font-medium">
                    Registry Threshold ($/mo)
                  </th>
                  <th className="px-3 py-2.5 text-right font-medium">Actual Spend</th>
                  <th className="px-3 py-2.5 text-right font-medium">Drift %</th>
                  <th className="px-3 py-2.5 font-medium">
                    Auto Re-evaluation Recommendation
                  </th>
                  <th className="px-4 py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {policyDriftRows.map((row) => (
                  <tr
                    key={row.feature.id}
                    className={
                      row.isDrifting ? 'bg-red-50/40 hover:bg-red-50/60' : 'hover:bg-slate-50'
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-medium text-slate-900">
                        {row.isDrifting ? (
                          <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                        )}
                        <span>{row.feature.featureName}</span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        Prompt {row.promptVersion} · {row.feature.environment}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      <input
                        type="number"
                        min={20}
                        step={20}
                        aria-label={`Registry threshold for ${row.feature.featureName}`}
                        value={row.registryThresholdUsd}
                        onChange={(e) =>
                          setCustomRegistryThresholds((prev) => ({
                            ...prev,
                            [row.feature.id]: Math.max(
                              20,
                              Number(e.target.value)
                            ),
                          }))
                        }
                        className="w-24 rounded border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                      />
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(row.actualSpendUsd)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono font-semibold tabular-nums ${
                        row.isDrifting
                          ? 'text-red-700'
                          : row.driftPct > 5
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {row.driftPct >= 0 ? '+' : ''}
                      {row.driftPct.toFixed(1)}%
                    </td>
                    <td className="px-3 py-3">
                      {row.isDrifting ? (
                        <div className="space-y-0.5">
                          <div className="font-medium text-slate-900">
                            {row.recommendation.summary}
                          </div>
                          {reevaluatedSignatures[row.feature.id] && (
                            <div className="text-[11px] text-red-700 font-medium">
                              Triggered at {reevaluatedSignatures[row.feature.id]}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          Within +15% Prompt Registry guardrail
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.isDrifting ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleApplyReevaluatedRoute(row)}
                            className="rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            Apply Re-evaluated Route
                          </button>
                          {onNavigate && onSelectFeatureForRouter && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectFeatureForRouter(row.feature.id);
                                onNavigate('router');
                              }}
                              aria-label={`Inspect ${row.feature.featureName} in Router`}
                              className="rounded-md border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50"
                            >
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] text-emerald-700">
                          Nominal
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Custom Webhook Integrations (Auth Headers & Payload Schemas) */}
      <div className="border-t border-slate-200 pt-6 space-y-5">
        <div>
          <div className="flex items-center gap-2">
            <Plug className="h-4 w-4 text-teal-700" />
            <h3 className="text-sm font-semibold text-slate-900">
              Custom Webhook Integrations (Auth Headers &amp; Payload Schemas)
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Configure custom outgoing webhooks for PagerDuty, Slack, or internal Ops APIs with custom authentication headers and JSON payload schemas.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-7">
            <div className="divide-y divide-slate-100 rounded-md border border-slate-200 bg-slate-50/50">
              {customWebhooks.map((hook) => (
                <div key={hook.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900">{hook.name}</span>
                      <span className="rounded bg-teal-50 px-2 py-0.5 font-mono text-[10px] text-teal-700">
                        {hook.authHeaderKey}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTestCustomWebhook(hook)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Send className="h-3 w-3" />
                        Test Dispatch
                      </button>
                      <button
                        type="button"
                        onClick={() => setCustomWebhooks((prev) => prev.filter((h) => h.id !== hook.id))}
                        className="text-slate-400 hover:text-red-600 p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-slate-500 truncate">
                    URL: {hook.endpointUrl}
                  </div>
                  <pre className="rounded bg-slate-900 p-2.5 font-mono text-[10px] text-slate-200 overflow-x-auto">
                    <code>{hook.payloadSchema}</code>
                  </pre>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 lg:col-span-5">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              Add Custom Webhook Integration
            </h4>
            <form onSubmit={handleSaveCustomWebhook} className="mt-3 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600">Integration Name</label>
                <input
                  type="text"
                  placeholder="e.g. Datadog / OpsGenie"
                  value={whName}
                  onChange={(e) => setWhName(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">Endpoint URL</label>
                <input
                  type="text"
                  placeholder="https://api.pagerduty.com/v2/..."
                  value={whUrl}
                  onChange={(e) => setWhUrl(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600">Auth Header Key</label>
                  <input
                    type="text"
                    value={whAuthKey}
                    onChange={(e) => setWhAuthKey(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Auth Token / Key</label>
                  <input
                    type="password"
                    placeholder="Secret Token"
                    value={whAuthVal}
                    onChange={(e) => setWhAuthVal(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600">JSON Payload Schema Template</label>
                <textarea
                  rows={4}
                  value={whPayload}
                  onChange={(e) => setWhPayload(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white p-2.5 font-mono text-[11px] text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Save Custom Webhook
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Notification Activity Log */}
      <div className="border-t border-slate-100 pt-5">
        <div className="flex items-center gap-2 mb-3">
          <Activity className="h-4 w-4 text-slate-500" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
            Notification Activity Log &amp; Webhook Dispatch Status
          </h3>
        </div>

        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                <th className="px-4 py-2.5 font-medium">Timestamp</th>
                <th className="px-3 py-2.5 font-medium">Env</th>
                <th className="px-3 py-2.5 font-medium">Threshold / Spend</th>
                <th className="px-3 py-2.5 font-medium">Channel / Service</th>
                <th className="px-4 py-2.5 font-medium">Destination</th>
                <th className="px-4 py-2.5 text-right font-medium">
                  Dispatch Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activityLog.map((act) => (
                <tr key={act.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-mono text-slate-500 tabular-nums">
                    {act.timestamp}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-700">
                    {act.environment}
                  </td>
                  <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 tabular-nums">
                    {act.thresholdUsd !== undefined
                      ? formatCurrency(act.thresholdUsd)
                      : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{act.channel}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-600 truncate max-w-xs">
                    {act.destination}
                  </td>
                  <td
                    className={`px-4 py-2.5 text-right font-medium ${
                      act.status === 'Routing Re-evaluated'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {act.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

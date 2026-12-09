import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import {
  computeFeatureCost,
  formatCompactNumber,
  formatCurrency,
} from '../utils/costCalculator';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface CostAnomalyRuleEngineProps {
  companyName: string;
  features: FeaturePolicy[];
  onApplyFeaturePatch?: (id: string, patch: Partial<FeaturePolicy>) => void;
  onNavigate?: (section: NavSection) => void;
}

type RuleActionType =
  | 'flag_and_alert'
  | 'auto_route_economy'
  | 'enable_semantic_cache';

interface AnomalyThresholdRule {
  id: string;
  name: string;
  scopeWorkflow: 'all' | FeaturePolicy['workflowType'];
  spikeThresholdPct: number;
  windowLabel: '5-min rolling' | '15-min rolling' | '1-hr rolling';
  actionType: RuleActionType;
  enabled: boolean;
}

interface FlaggedSpikeIncident {
  id: string;
  featureId: string;
  featureName: string;
  workflowType: FeaturePolicy['workflowType'];
  baselineTokensPerMin: number;
  observedTokensPerMin: number;
  spikePct: number;
  projectedHourlyCostUsd: number;
  matchedRuleName: string;
  actionTaken: 'Flagged (Active)' | 'Mitigated & Throttled' | 'Dismissed';
  detectedAt: string;
}

const INITIAL_RULES: AnomalyThresholdRule[] = [
  {
    id: 'rule-300-global',
    name: 'Global 300% Token Surge Guard',
    scopeWorkflow: 'all',
    spikeThresholdPct: 300,
    windowLabel: '5-min rolling',
    actionType: 'flag_and_alert',
    enabled: true,
  },
  {
    id: 'rule-350-agent',
    name: 'Agent Reasoning Loop Protection',
    scopeWorkflow: 'Agent Reasoning',
    spikeThresholdPct: 300,
    windowLabel: '5-min rolling',
    actionType: 'auto_route_economy',
    enabled: true,
  },
  {
    id: 'rule-400-rag',
    name: 'RAG Context Expansion Spike',
    scopeWorkflow: 'RAG Support',
    spikeThresholdPct: 400,
    windowLabel: '15-min rolling',
    actionType: 'enable_semantic_cache',
    enabled: true,
  },
];

const ACTION_LABELS: Record<RuleActionType, string> = {
  flag_and_alert: 'Flag Ledger & Dispatch Webhook',
  auto_route_economy: 'Auto-Route to Economy Model',
  enable_semantic_cache: 'Force Semantic Cache Override',
};

export const CostAnomalyRuleEngine: React.FC<CostAnomalyRuleEngineProps> = ({
  companyName,
  features,
  onApplyFeaturePatch,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [rules, setRules] = useState<AnomalyThresholdRule[]>(INITIAL_RULES);
  const [multipliersByFeatureId, setMultipliersByFeatureId] = useState<
    Record<string, number>
  >(() => {
    const map: Record<string, number> = {};
    features.forEach((f, idx) => {
      // Seed realistic live spike on one feature exceeding 300% baseline so rule engine catches it immediately
      if (idx === 0) {
        map[f.id] = 3.45; // 345% of baseline
      } else if (idx === 2) {
        map[f.id] = 1.42; // 142% of baseline (nominal)
      } else {
        map[f.id] = 1.04 + (idx % 3) * 0.08;
      }
    });
    return map;
  });

  const [mitigatedIds, setMitigatedIds] = useState<Record<string, boolean>>({});
  const [dismissedIds, setDismissedIds] = useState<Record<string, boolean>>({});
  const [showAddRule, setShowAddRule] = useState(false);
  const [newRuleName, setNewRuleName] = useState('');
  const [newRuleWorkflow, setNewRuleWorkflow] = useState<
    'all' | FeaturePolicy['workflowType']
  >('all');
  const [newRuleThreshold, setNewRuleThreshold] = useState(300);
  const [newRuleAction, setNewRuleAction] =
    useState<RuleActionType>('flag_and_alert');
  const [engineNotice, setEngineNotice] = useState<string | null>(null);

  // Sync multipliers if scenario switches
  useEffect(() => {
    setMultipliersByFeatureId((prev) => {
      const next: Record<string, number> = {};
      features.forEach((f, idx) => {
        if (prev[f.id] !== undefined) {
          next[f.id] = prev[f.id];
        } else if (idx === 0) {
          next[f.id] = 3.45;
        } else {
          next[f.id] = 1.05 + (idx % 3) * 0.1;
        }
      });
      return next;
    });
  }, [features]);

  const evaluatedFeatures = useMemo(() => {
    return features.map((f) => {
      const monthlyTokens =
        f.monthlyCalls * (f.avgInputTokens + f.avgOutputTokens);
      const baselineTokensPerMin = Math.max(100, monthlyTokens / 43200);
      const factor = multipliersByFeatureId[f.id] ?? 1.0;
      const observedTokensPerMin = baselineTokensPerMin * factor;
      const spikePct = Math.round(factor * 100);
      const baseCostPerHour = computeFeatureCost(f, 1).optimizedUsd / 720;
      const projectedHourlyCostUsd = baseCostPerHour * factor;

      // Match highest-priority active rule whose threshold is breached
      const matchingRules = rules.filter(
        (r) =>
          r.enabled &&
          (r.scopeWorkflow === 'all' || r.scopeWorkflow === f.workflowType) &&
          spikePct >= r.spikeThresholdPct
      );
      const matchedRule =
        matchingRules.sort(
          (a, b) => a.spikeThresholdPct - b.spikeThresholdPct
        )[0] ?? null;

      const isBreached = matchedRule !== null;
      const isMitigated = Boolean(mitigatedIds[f.id]);
      const isDismissed = Boolean(dismissedIds[f.id]);

      return {
        feature: f,
        baselineTokensPerMin,
        observedTokensPerMin,
        spikePct,
        projectedHourlyCostUsd,
        matchedRule,
        isBreached,
        isMitigated,
        isDismissed,
      };
    });
  }, [features, multipliersByFeatureId, rules, mitigatedIds, dismissedIds]);

  const flaggedIncidents: FlaggedSpikeIncident[] = useMemo(() => {
    return evaluatedFeatures
      .filter((item) => item.isBreached && !item.isDismissed)
      .map((item) => ({
        id: `ANOM-${item.feature.id.slice(0, 4).toUpperCase()}`,
        featureId: item.feature.id,
        featureName: item.feature.featureName,
        workflowType: item.feature.workflowType,
        baselineTokensPerMin: item.baselineTokensPerMin,
        observedTokensPerMin: item.observedTokensPerMin,
        spikePct: item.spikePct,
        projectedHourlyCostUsd: item.projectedHourlyCostUsd,
        matchedRuleName: item.matchedRule?.name ?? 'Global 300% Surge Guard',
        actionTaken: item.isMitigated
          ? 'Mitigated & Throttled'
          : 'Flagged (Active)',
        detectedAt: 'Real-time stream',
      }));
  }, [evaluatedFeatures]);

  const activeBreachCount = flaggedIncidents.filter(
    (inc) => inc.actionTaken === 'Flagged (Active)'
  ).length;

  const handleSimulateSpike = (targetFeature?: FeaturePolicy) => {
    const candidate =
      targetFeature ??
      features.find((f) => (multipliersByFeatureId[f.id] ?? 1) < 3.0) ??
      features[0];
    if (!candidate) return;

    const spikeFactor = 3.85; // 385% of baseline (>300%)
    setMultipliersByFeatureId((prev) => ({
      ...prev,
      [candidate.id]: spikeFactor,
    }));
    setMitigatedIds((prev) => ({ ...prev, [candidate.id]: false }));
    setDismissedIds((prev) => ({ ...prev, [candidate.id]: false }));

    recordAuditEvent({
      category: 'System Alert',
      severity: 'Critical',
      sourceModule: 'Cost Anomaly Rule Engine',
      action: 'Flagged >300% Token Usage Spike',
      resource: candidate.featureName,
      details: `Observed throughput surged to ${Math.round(
        spikeFactor * 100
      )}% of baseline; rule engine auto-flagged anomaly on Margin Ledger.`,
    });

    setEngineNotice(
      `Anomaly Rule Engine flagged "${candidate.featureName}" at ${Math.round(
        spikeFactor * 100
      )}% of baseline (exceeds 300% threshold).`
    );
  };

  const handleMitigateSpike = (inc: FlaggedSpikeIncident) => {
    setMultipliersByFeatureId((prev) => ({
      ...prev,
      [inc.featureId]: 1.12,
    }));
    setMitigatedIds((prev) => ({ ...prev, [inc.featureId]: true }));

    if (onApplyFeaturePatch) {
      onApplyFeaturePatch(inc.featureId, {
        smartRoutingEnabled: true,
        semanticCacheEnabled: true,
      });
    }

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Warning',
      sourceModule: 'Cost Anomaly Rule Engine',
      action: 'Enforced Automated Spike Mitigation',
      resource: inc.featureName,
      details: `Contained ${inc.spikePct}% token surge via Smart Router + Semantic Cache guardrail; rate returned to 112% of baseline.`,
    });

    setEngineNotice(
      `Mitigated "${inc.featureName}": Smart Router & Semantic Cache guardrails engaged.`
    );
  };

  const handleDismissIncident = (featureId: string) => {
    setDismissedIds((prev) => ({ ...prev, [featureId]: true }));
  };

  const handleToggleRule = (id: string) => {
    setRules((prev) =>
      prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r))
    );
  };

  const handleUpdateRuleThreshold = (id: string, pct: number) => {
    setRules((prev) =>
      prev.map((r) =>
        r.id === id
          ? { ...r, spikeThresholdPct: Math.max(150, Math.min(1000, pct)) }
          : r
      )
    );
  };

  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newRuleName.trim();
    if (!cleaned) return;

    const created: AnomalyThresholdRule = {
      id: `rule-${Date.now()}`,
      name: cleaned,
      scopeWorkflow: newRuleWorkflow,
      spikeThresholdPct: newRuleThreshold,
      windowLabel: '5-min rolling',
      actionType: newRuleAction,
      enabled: true,
    };

    setRules((prev) => [created, ...prev]);
    setNewRuleName('');
    setNewRuleThreshold(300);
    setShowAddRule(false);

    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Cost Anomaly Rule Engine',
      action: 'Created Cost Anomaly Threshold Rule',
      resource: `${created.name} (>=${created.spikeThresholdPct}%)`,
      details: `Monitoring ${
        created.scopeWorkflow === 'all' ? 'all workflows' : created.scopeWorkflow
      } with action: ${ACTION_LABELS[created.actionType]}.`,
    });

    setEngineNotice(
      `Activated rule "${created.name}" at >=${created.spikeThresholdPct}% baseline threshold.`
    );
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-2.5">
          {activeBreachCount > 0 ? (
            <ShieldAlert className="mt-0.5 h-5 w-5 text-red-600 shrink-0" />
          ) : (
            <ShieldCheck className="mt-0.5 h-5 w-5 text-teal-700 shrink-0" />
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Real-Time Cost Anomaly Threshold Rule Engine
              </h2>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  activeBreachCount > 0 ? 'text-red-700' : 'text-teal-700'
                }`}
              >
                {activeBreachCount > 0
                  ? `${activeBreachCount} Active >300% Spike Flagged`
                  : 'All Streams Within Threshold'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Evaluates rolling 5-minute token velocity across {companyName} workloads and automatically flags spikes exceeding 300% of baseline
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleSimulateSpike()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Zap className="h-3.5 w-3.5 text-amber-600" />
            Simulate 385% Token Spike
          </button>

          <button
            type="button"
            onClick={() => setShowAddRule((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            New Threshold Rule
          </button>
        </div>
      </div>

      {engineNotice && (
        <div className="flex items-center justify-between gap-4 rounded-md border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-950">
          <span>{engineNotice}</span>
          <button
            type="button"
            onClick={() => setEngineNotice(null)}
            className="font-medium underline whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Optional Add Rule Form */}
      {showAddRule && (
        <form
          onSubmit={handleCreateRule}
          className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-12 items-end"
        >
          <div className="md:col-span-4">
            <label
              htmlFor="new-anomaly-rule-name"
              className="block text-xs font-medium text-slate-700"
            >
              Rule Name
            </label>
            <input
              id="new-anomaly-rule-name"
              type="text"
              required
              value={newRuleName}
              onChange={(e) => setNewRuleName(e.target.value)}
              placeholder="e.g., Extraction Retry Loop Guard"
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="new-anomaly-workflow"
              className="block text-xs font-medium text-slate-700"
            >
              Workflow Scope
            </label>
            <select
              id="new-anomaly-workflow"
              value={newRuleWorkflow}
              onChange={(e) =>
                setNewRuleWorkflow(
                  e.target.value as 'all' | FeaturePolicy['workflowType']
                )
              }
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="all">All Workflows</option>
              <option value="Classification">Classification</option>
              <option value="Extraction">Extraction</option>
              <option value="Summarization">Summarization</option>
              <option value="Agent Reasoning">Agent Reasoning</option>
              <option value="RAG Support">RAG Support</option>
            </select>
          </div>

          <div className="md:col-span-2">
            <label
              htmlFor="new-anomaly-pct"
              className="block text-xs font-medium text-slate-700"
            >
              Spike Threshold (%)
            </label>
            <input
              id="new-anomaly-pct"
              type="number"
              min={150}
              max={1000}
              step={25}
              value={newRuleThreshold}
              onChange={(e) =>
                setNewRuleThreshold(Math.max(150, Number(e.target.value) || 300))
              }
              className="mt-1 w-full rounded-md border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3 flex gap-2">
            <select
              aria-label="Automated mitigation action"
              value={newRuleAction}
              onChange={(e) => setNewRuleAction(e.target.value as RuleActionType)}
              className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
            >
              <option value="flag_and_alert">Flag &amp; Alert</option>
              <option value="auto_route_economy">Auto-Route Economy</option>
              <option value="enable_semantic_cache">Force Cache</option>
            </select>
            <button
              type="submit"
              className="rounded-md bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              Save
            </button>
          </div>
        </form>
      )}

      {/* Split View: Active Anomaly Flags vs Configured Threshold Rules */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Flagged Spikes Table */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Real-Time Token Velocity Flags
            </h3>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('budgetwebhooks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
              >
                Webhook Routing
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {flaggedIncidents.length === 0 ? (
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50/60 px-4 py-6 text-xs text-slate-600">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-700" />
                Zero workloads currently exceed configured baseline spike thresholds (300%+).
              </span>
              <button
                type="button"
                onClick={() => handleSimulateSpike()}
                className="font-medium text-teal-700 underline hover:text-teal-900 whitespace-nowrap shrink-0"
              >
                Trigger Test Spike
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {flaggedIncidents.map((inc) => (
                <div
                  key={inc.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <AlertTriangle className="h-3.5 w-3.5 text-red-600 shrink-0" />
                      <span className="font-semibold text-slate-900">
                        {inc.featureName}
                      </span>
                      <span className="font-mono font-semibold text-red-700 tabular-nums">
                        {inc.spikePct}% of baseline
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {inc.id}
                      </span>
                    </div>
                    <p className="font-mono text-[11px] text-slate-600 tabular-nums">
                      Observed: {formatCompactNumber(inc.observedTokensPerMin)} tok/min vs Baseline:{' '}
                      {formatCompactNumber(inc.baselineTokensPerMin)} tok/min · Burn:{' '}
                      {formatCurrency(inc.projectedHourlyCostUsd, 2)}/hr
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Rule: <strong className="text-slate-700">{inc.matchedRuleName}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMitigateSpike(inc)}
                      className="rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
                    >
                      Auto-Mitigate
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDismissIncident(inc.featureId)}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Acknowledge
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Threshold Rules List */}
        <div className="space-y-3 lg:col-span-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Configured Threshold Rules ({rules.filter((r) => r.enabled).length} Active)
          </h3>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {rules.map((rule) => (
              <div key={rule.id} className="p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">
                    {rule.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleRule(rule.id)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                      rule.enabled
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-500'
                    }`}
                  >
                    {rule.enabled ? 'Active' : 'Paused'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>
                    Scope:{' '}
                    <strong className="text-slate-700">
                      {rule.scopeWorkflow === 'all'
                        ? 'All Workloads'
                        : rule.scopeWorkflow}
                    </strong>{' '}
                    · {rule.windowLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span>Threshold:</span>
                    <input
                      aria-label={`Threshold percent for ${rule.name}`}
                      type="number"
                      min={150}
                      max={1000}
                      step={25}
                      value={rule.spikeThresholdPct}
                      onChange={(e) =>
                        handleUpdateRuleThreshold(
                          rule.id,
                          Number(e.target.value) || 300
                        )
                      }
                      className="w-16 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-right font-mono font-semibold text-slate-900 tabular-nums focus:border-teal-600 focus:outline-none"
                    />
                    <span className="font-mono">%</span>
                  </div>
                </div>

                <p className="text-[11px] text-teal-800">
                  Action: {ACTION_LABELS[rule.actionType]}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Archive,
  BarChart3,
  Bot,
  ClipboardList,
  Cpu,
  Database,
  Download,
  FileSearch,
  GitBranch,
  GitCompare,
  GitPullRequest,
  Globe,
  Key,
  Layers,
  Lock,
  Mail,
  Map,
  Menu,
  Plug,
  Radio,
  Scale,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Terminal,
  TrendingDown,
  TrendingUp,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import { AgentTrajectoryStudio } from './components/AgentTrajectoryStudio';
import { AiAnomalyDetectionService } from './components/AiAnomalyDetectionService';
import { AiPerformanceInsights } from './components/AiPerformanceInsights';
import { CommandPalette } from './components/CommandPalette';
import { CommercialRoadmapView } from './components/CommercialRoadmapView';
import { CommittedCapacityPlanner } from './components/CommittedCapacityPlanner';
import { ComplianceAuditView } from './components/ComplianceAuditView';
import { ComplianceGovernanceExport } from './components/ComplianceGovernanceExport';
import { EnterpriseSsoRbac } from './components/EnterpriseSsoRbac';
import { ExecutiveSummaryDashboard } from './components/ExecutiveSummaryDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FailoverResilienceStudio } from './components/FailoverResilienceStudio';
import { GlobalModelEcosystemBench } from './components/GlobalModelEcosystemBench';
import { GlobalPolicyGuardrailView } from './components/GlobalPolicyGuardrailView';
import { CloudProviderReconciliationView } from './components/CloudProviderReconciliationView';
import { RevenueAttributionView } from './components/RevenueAttributionView';
import { ComplianceSandboxView } from './components/ComplianceSandboxView';
import { IncidentResponseWorkflow } from './components/IncidentResponseWorkflow';
import { FinOpsChargebackApiView } from './components/FinOpsChargebackApiView';
import { FinOpsChargebackHub } from './components/FinOpsChargebackHub';
import { FinOpsConnectorProvider } from './components/FinOpsConnectorProvider';
import { FinOpsConnectorView } from './components/FinOpsConnectorView';
import { GatewayRouterLab } from './components/GatewayRouterLab';
import {
  GlobalAuditLogProvider,
  useGlobalAuditLog,
} from './components/GlobalAuditLogProvider';
import { GlobalAuditLogView } from './components/GlobalAuditLogView';
import { GlobalLatencyHeatmap } from './components/GlobalLatencyHeatmap';
import { GlobalPiiShieldDashboard } from './components/GlobalPiiShieldDashboard';
import { GlobalPiiShieldProvider } from './components/GlobalPiiShieldProvider';
import {
  GlobalTelemetryProvider,
  useGlobalTelemetry,
} from './components/GlobalTelemetryProvider';
import { LiveTelemetryStream } from './components/LiveTelemetryStream';
import { MarginGuardrails } from './components/MarginGuardrails';
import { ModelBenchmarkStudio } from './components/ModelBenchmarkStudio';
import { ModelDriftMonitor } from './components/ModelDriftMonitor';
import { ModelFineTuningPipeline } from './components/ModelFineTuningPipeline';
import { OverviewLedger } from './components/OverviewLedger';
import { PromptRegistryLab } from './components/PromptRegistryLab';
import { SecurityKeysView } from './components/SecurityKeysView';
import { ShadowBenchmarkModule } from './components/ShadowBenchmarkModule';
import { ShadowReplayLab } from './components/ShadowReplayLab';
import { TrustDeploymentHub } from './components/TrustDeploymentHub';
import { WasteAuditTool } from './components/WasteAuditTool';
import { GlobalDriftHeatmap } from './components/GlobalDriftHeatmap';
import { ProviderReliabilityDashboard } from './components/ProviderReliabilityDashboard';
import { WeeklyFinOpsSummaryGenerator } from './components/WeeklyFinOpsSummaryGenerator';
import { WhatIfCostSimulator } from './components/WhatIfCostSimulator';
import { BudgetWebhookConfigView } from './components/BudgetWebhookConfigView';
import { ROADMAP_MARKDOWN_SPEC, SCENARIO_PRESETS } from './data/mockData';
import {
  CustomerMarginRow,
  EcosystemPlaybook,
  EnvironmentFilter,
  FeaturePolicy,
  NavSection,
  TimeframeFilter,
} from './types/tokenops';

interface NavGroup {
  label: string;
  items: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'FinOps & Attribution',
    items: [
      { id: 'overview', label: 'Margin Ledger', icon: Activity },
      { id: 'whatifsimulator', label: 'What-If Cost Simulator', icon: GitBranch },
      { id: 'weeklysummary', label: 'Weekly FinOps Summary', icon: Mail },
      { id: 'budgetwebhooks', label: 'Budget Alert Webhooks', icon: Webhook },
      { id: 'executivesummary', label: 'Executive Summary', icon: BarChart3 },
      { id: 'audit', label: 'Token Waste Audit', icon: FileSearch },
      { id: 'capacity', label: 'PTU Capacity Planner', icon: Cpu },
      { id: 'chargeback', label: 'FinOps Chargeback', icon: Database },
      { id: 'chargebackapi', label: 'FinOps Chargeback API', icon: Key },
      { id: 'finopsconnector', label: 'FinOps Connector', icon: Plug },
      { id: 'providerreconciliation', label: 'Cloud Reconciliation', icon: FileSearch },
      { id: 'revenueattribution', label: 'Revenue Attribution', icon: TrendingUp },
      { id: 'margins', label: 'Customer Guardrails', icon: ShieldCheck },
    ],
  },
  {
    label: 'Routing & Resilience',
    items: [
      { id: 'router', label: 'Gateway & Router', icon: GitBranch },
      { id: 'agents', label: 'Agent & MCP Governance', icon: Bot },
      { id: 'failover', label: 'Failover & Chaos Lab', icon: Zap },
      { id: 'incidentresponse', label: 'Incident Playbooks', icon: ShieldAlert },
    ],
  },
  {
    label: 'Product Ops',
    items: [
      { id: 'benchmark', label: 'Model Benchmark Studio', icon: Scale },
      { id: 'shadowbenchmark', label: 'Shadow Benchmark', icon: GitCompare },
      { id: 'replay', label: 'Shadow Replay Lab', icon: Layers },
      { id: 'prompts', label: 'Prompt Registry', icon: GitPullRequest },
      { id: 'finetuning', label: 'Fine-tuning Pipeline', icon: Sliders },
    ],
  },
  {
    label: 'Observability & Security',
    items: [
      { id: 'livetracing', label: 'Live Tracing & APM', icon: Radio },
      { id: 'providerreliability', label: 'Provider Reliability', icon: Activity },
      { id: 'latency', label: 'Global Latency Heatmap', icon: Globe },
      { id: 'drift', label: 'Model Drift Monitor', icon: TrendingDown },
      { id: 'driftheatmap', label: 'Global Drift Heatmap', icon: Globe },
      { id: 'insights', label: 'AI Performance Insights', icon: BarChart3 },
      { id: 'piishield', label: 'Global PII/PHI Shield', icon: ShieldAlert },
      { id: 'policyguardrails', label: 'Global Guardrails', icon: Shield },
      { id: 'compliancesandbox', label: 'Compliance Sandbox', icon: Terminal },
      { id: 'compliance', label: 'Compliance Audit', icon: ShieldCheck },
      { id: 'securitykeys', label: 'Security Keys', icon: Key },
      { id: 'auditlog', label: 'Global Audit Log', icon: ClipboardList },
      { id: 'anomalydetection', label: 'AI Anomaly Detection', icon: Bot },
      { id: 'enterprisesso', label: 'Enterprise SSO & RBAC', icon: Shield },
      { id: 'ecosystembench', label: 'Ecosystem Bench', icon: Globe },
    ],
  },
  {
    label: 'Deployment & GTM',
    items: [
      { id: 'trust', label: 'Trust & Playbooks', icon: Lock },
      { id: 'complianceexport', label: 'Compliance & Governance Export', icon: Archive },
      { id: 'roadmap', label: 'Pricing & Roadmap', icon: Map },
    ],
  },
];

const SECTION_BREADCRUMBS: Record<NavSection, string> = {
  overview: 'FinOps / Margin Ledger',
  executivesummary: 'FinOps / Executive Summary & Leadership ROI',
  audit: 'Acquisition / 30-Day Waste Audit',
  capacity: 'FinOps / Committed Capacity & PTU Planner',
  router: 'Optimization / Gateway & Smart Router',
  agents: 'Agent Ops / Trajectory & MCP Governance',
  failover: 'Resilience / Multi-Provider Failover Studio',
  incidentresponse: 'Resilience / Automated Incident Response & Playbooks',
  benchmark: 'Product Ops / Model Benchmark Studio',
  shadowbenchmark: 'Product Ops / Shadow Benchmark vs Gold Standard',
  replay: 'Product Ops / Shadow Replay Lab',
  prompts: 'Product Ops / Prompt Registry & Canaries',
  finetuning: 'Product Ops / Model Fine-tuning Pipeline',
  margins: 'Governance / Customer Margins & Guardrails',
  chargeback: 'FinOps / Chargeback & ERP Connectors',
  chargebackapi: 'FinOps / Chargeback REST API & ERP Webhooks',
  finopsconnector: 'FinOps / Stripe & AWS Billing Connector',
  trust: 'Security & GTM / Trust Proxy & Playbooks',
  compliance: 'Security & GTM / Compliance Audit',
  piishield: 'Security / Global PII & PHI Shield',
  securitykeys: 'Security & GTM / Security Keys & Audit',
  auditlog: 'Security & Compliance / Global Audit Log (SOC2 & ISO)',
  anomalydetection: 'Observability / AI-Driven Anomaly Detection',
  livetracing: 'Observability / Live Tracing & APM',
  latency: 'Observability / Global Latency Heatmap',
  drift: 'Observability / Model Drift Monitor',
  insights: 'Observability / AI Performance Insights',
  enterprisesso: 'Security / Enterprise SSO & RBAC',
  ecosystembench: 'Observability / Global Model Ecosystem Bench',
  policyguardrails: 'Governance / Global Policy Guardrails & Overrides',
  providerreconciliation: 'FinOps / Cloud Provider Invoice Reconciliation',
  revenueattribution: 'FinOps / Revenue Attribution & Feature ROI',
  compliancesandbox: 'Security & GTM / Compliance Sandbox & Prototyping',
  complianceexport: 'Security & GTM / Compliance & Governance ZIP Export',
  providerreliability: 'Observability / Multi-Provider Reliability & SLA Timeline',
  whatifsimulator: 'FinOps / What-If Cost Simulator & Scenario Branches',
  weeklysummary: 'FinOps / Automated Weekly FinOps Summary Digest',
  budgetwebhooks: 'FinOps / Budget Alert Webhooks (Slack & PagerDuty)',
  driftheatmap: 'Observability / Global Regional & Cluster Drift Heatmap',
  roadmap: 'Commercial / Pricing & 24-Week Roadmap',
};

export type StudioRolePreset = 'all' | 'platform' | 'finops' | 'security';

const ROLE_PRESET_SECTIONS: Record<Exclude<StudioRolePreset, 'all'>, ReadonlySet<NavSection>> = {
  platform: new Set<NavSection>([
    'router',
    'agents',
    'failover',
    'incidentresponse',
    'benchmark',
    'shadowbenchmark',
    'replay',
    'prompts',
    'finetuning',
    'livetracing',
    'latency',
    'drift',
    'providerreliability',
  ]),
  finops: new Set<NavSection>([
    'overview',
    'audit',
    'whatifsimulator',
    'margins',
    'capacity',
    'chargeback',
    'revenueattribution',
    'providerreconciliation',
    'executivesummary',
    'weeklysummary',
    'budgetwebhooks',
  ]),
  security: new Set<NavSection>([
    'policyguardrails',
    'piishield',
    'compliance',
    'compliancesandbox',
    'complianceexport',
    'auditlog',
    'securitykeys',
    'enterprisesso',
    'anomalydetection',
    'trust',
  ]),
};

export interface TokenOpsStudioProps {
  initialSection?: NavSection;
  onSectionChange?: (section: NavSection) => void;
  embedded?: boolean;
  rolePreset?: StudioRolePreset;
}

function AppWorkspace({
  initialSection,
  onSectionChange,
  embedded = false,
  rolePreset = 'all',
}: TokenOpsStudioProps) {
  const { trackNavigation } = useGlobalTelemetry();
  const { recordAuditEvent } = useGlobalAuditLog();
  const [activeSection, setActiveSectionState] = useState<NavSection>(
    initialSection ?? 'overview'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const [scenarioId, setScenarioId] = useState(SCENARIO_PRESETS[0].id);

  useEffect(() => {
    if (initialSection && initialSection !== activeSection) {
      setActiveSectionState(initialSection);
    }
  }, [initialSection]);

  const setActiveSection = (nextSection: NavSection) => {
    const start = performance.now();
    setActiveSectionState(nextSection);
    onSectionChange?.(nextSection);
    requestAnimationFrame(() => {
      trackNavigation(nextSection, performance.now() - start);
    });
  };

  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      const wantsJump = embedded
        ? (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'k'
        : (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k';
      if (wantsJump) {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, [embedded]);

  const visibleNavGroups = useMemo(() => {
    if (rolePreset === 'all') return NAV_GROUPS;
    const allowed = ROLE_PRESET_SECTIONS[rolePreset];
    return NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => allowed.has(item.id)),
    })).filter((group) => group.items.length > 0);
  }, [rolePreset]);

  const flatNavItems = useMemo(
    () =>
      NAV_GROUPS.flatMap((g) =>
        g.items.map((i) => ({ id: i.id, label: i.label, groupLabel: g.label }))
      ),
    []
  );
  const [envFilter, setEnvFilter] = useState<EnvironmentFilter>('all');
  const [timeframe, setTimeframe] = useState<TimeframeFilter>('30d');

  // Interactive workspace state seeded from active preset
  const [featuresByScenario, setFeaturesByScenario] = useState<
    Record<string, FeaturePolicy[]>
  >(() =>
    Object.fromEntries(SCENARIO_PRESETS.map((s) => [s.id, s.features]))
  );
  const [customersByScenario, setCustomersByScenario] = useState<
    Record<string, CustomerMarginRow[]>
  >(() =>
    Object.fromEntries(SCENARIO_PRESETS.map((s) => [s.id, s.customers]))
  );
  const [extraBlockedUsd, setExtraBlockedUsd] = useState(0);
  const [selectedRouterFeatureId, setSelectedRouterFeatureId] = useState(
    SCENARIO_PRESETS[0].features[0].id
  );

  const activeScenario = useMemo(
    () => SCENARIO_PRESETS.find((s) => s.id === scenarioId) ?? SCENARIO_PRESETS[0],
    [scenarioId]
  );

  const activeFeatures = featuresByScenario[activeScenario.id] ?? activeScenario.features;
  const activeCustomers = customersByScenario[activeScenario.id] ?? activeScenario.customers;

  const blockedLoopTotalUsd = useMemo(
    () =>
      activeCustomers.reduce((sum, c) => sum + c.blockedLoopSpendUsd, 0) +
      extraBlockedUsd,
    [activeCustomers, extraBlockedUsd]
  );

  const handleUpdateFeature = (id: string, patch: Partial<FeaturePolicy>) => {
    const target = activeFeatures.find((f) => f.id === id);
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) =>
        f.id === id ? { ...f, ...patch } : f
      ),
    }));
    if (target) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: 'Info',
        sourceModule: 'Gateway & Router',
        action: 'Updated Feature Policy',
        resource: target.featureName,
        details: `Applied policy update (${Object.keys(patch).join(', ')}) in ${activeScenario.companyName}.`,
      });
    }
  };

  const handleApplyRecommendedPolicies = () => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) => {
        if (f.workflowType === 'Agent Reasoning') {
          return { ...f, prefixCacheEnabled: true, schemaGuardrail: true };
        }
        return {
          ...f,
          smartRoutingEnabled: true,
          semanticCacheEnabled: true,
          prefixCacheEnabled: true,
          targetModelId:
            f.workflowType === 'Classification' ? 'gemini-flash' : 'gpt-4o-mini',
        };
      }),
    }));
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Token Waste Audit',
      action: 'Applied Recommended Optimization Policies',
      resource: activeScenario.companyName,
      details: `Enabled smart routing, semantic cache, and prefix caching across eligible features.`,
    });
  };

  const handlePromoteModel = (
    featureId: string,
    modelId: string,
    qualityParityPct: number
  ) => {
    handleUpdateFeature(featureId, {
      targetModelId: modelId,
      smartRoutingEnabled: true,
      qualityParityPct,
    });
  };

  const handleApplyPromptSavings = (
    featureName: string,
    optimizedTokens: number
  ) => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) =>
        f.featureName.toLowerCase() === featureName.toLowerCase()
          ? {
              ...f,
              avgInputTokens: optimizedTokens,
              prefixCacheEnabled: true,
            }
          : f
      ),
    }));
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Prompt Registry',
      action: 'Applied Prefix-Optimized Prompt',
      resource: featureName,
      details: `Updated average input footprint to ${optimizedTokens} tokens with prefix caching enabled.`,
    });
  };

  const handleDeployPlaybook = (playbook: EcosystemPlaybook) => {
    setFeaturesByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((f) =>
        f.workflowType === playbook.targetWorkflow
          ? {
              ...f,
              smartRoutingEnabled: true,
              targetModelId: playbook.recommendedTargetModelId,
              semanticCacheEnabled: playbook.enableSemanticCache,
              prefixCacheEnabled: playbook.enablePrefixCache,
              batchOffloadEnabled: playbook.enableBatch,
            }
          : f
      ),
    }));
    recordAuditEvent({
      category: 'Configuration Change',
      severity: 'Info',
      sourceModule: 'Trust & Playbooks',
      action: 'Deployed Ecosystem Playbook',
      resource: playbook.title,
      details: `Applied ${playbook.sourceProduct} policy preset to ${playbook.targetWorkflow} workflows.`,
    });
  };

  const handleToggleThrottle = (customerId: string) => {
    const cust = activeCustomers.find((c) => c.id === customerId);
    setCustomersByScenario((prev) => ({
      ...prev,
      [activeScenario.id]: (prev[activeScenario.id] ?? []).map((c) =>
        c.id === customerId
          ? {
              ...c,
              throttled: !c.throttled,
              aiSpendUsd: !c.throttled
                ? Number((c.aiSpendUsd * 0.58).toFixed(2))
                : Number((c.aiSpendUsd / 0.58).toFixed(2)),
            }
          : c
      ),
    }));
    if (cust) {
      recordAuditEvent({
        category: 'Configuration Change',
        severity: cust.throttled ? 'Info' : 'Warning',
        sourceModule: 'Customer Guardrails',
        action: cust.throttled
          ? 'Removed Tenant Rate Throttle'
          : 'Enforced Tenant Rate Throttle',
        resource: `${cust.companyName} (${cust.planName})`,
        details: `Customer AI spend rate-limit policy toggled to protect SaaS gross margin.`,
      });
    }
  };

  const handleDownloadMarkdown = () => {
    const blob = new Blob([ROADMAP_MARKDOWN_SPEC], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'TOKENOPS_ATLAS_PRODUCT_ROADMAP.md';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSelectScenario = (newId: string) => {
    setScenarioId(newId);
    const preset = SCENARIO_PRESETS.find((s) => s.id === newId);
    if (preset && preset.features[0]) {
      setSelectedRouterFeatureId(preset.features[0].id);
    }
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="shrink-0 border-b border-slate-200 px-5 py-4 space-y-3">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
            setMobileMenuOpen(false);
          }}
          className="block text-base font-bold tracking-tight text-slate-900 whitespace-nowrap"
        >
          {embedded ? 'Ops Studio' : 'TokenOps Atlas'}
        </a>
        <button
          type="button"
          onClick={() => {
            setCommandOpen(true);
            setMobileMenuOpen(false);
          }}
          className="flex w-full items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 hover:border-slate-300 hover:bg-white hover:text-slate-800 transition-colors"
        >
          <span className="inline-flex items-center gap-2 whitespace-nowrap">
            <Search className="h-3.5 w-3.5" />
            Quick jump...
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {embedded ? '⇧⌘K' : '⌘K'}
          </span>
        </button>
      </div>

      <nav
        aria-label="Primary workspace navigation"
        className="flex-1 overflow-y-auto px-3 py-3 space-y-4"
      >
        {visibleNavGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Active SMB Profile Switcher */}
      <div className="shrink-0 border-t border-slate-200 bg-white p-4">
        <label
          htmlFor="scenario-preset"
          className="block text-xs font-medium text-slate-500"
        >
          Demo Company Workspace
        </label>
        <select
          id="scenario-preset"
          value={scenarioId}
          onChange={(e) => handleSelectScenario(e.target.value)}
          className="mt-1.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
        >
          {SCENARIO_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {preset.companyName}
            </option>
          ))}
        </select>
        <p className="mt-2 text-xs leading-relaxed text-slate-500 line-clamp-2">
          {activeScenario.description}
        </p>
      </div>
    </div>
  );

  return (
    <div
      className={`flex ${embedded ? 'min-h-[calc(100vh-4rem)]' : 'min-h-screen'} bg-slate-50 text-slate-900`}
    >
      {/* Desktop Sidebar (248px) */}
      <aside className="hidden w-[248px] shrink-0 border-r border-slate-200 bg-white lg:block">
        <div
          className={
            embedded ? 'sticky top-16 h-[calc(100vh-4rem)]' : 'sticky top-0 h-screen'
          }
        >
          {renderSidebarContent()}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-64 bg-white shadow-lg">
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setMobileMenuOpen(false)}
              className="absolute right-3 top-3 rounded-md p-1.5 text-slate-500 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header Contract: Breadcrumbs left, max 2 primary actions right */}
        <header
          className={`sticky ${embedded ? 'top-16' : 'top-0'} z-30 flex items-center justify-between gap-6 border-b border-slate-200 bg-white px-5 py-3 lg:px-8`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="truncate text-xs font-medium text-slate-500">
              <span className="text-slate-900">
                {embedded ? 'Ops Studio' : 'TokenOps Atlas'}
              </span>{' '}
              <span aria-hidden="true">/</span>{' '}
              <span>{SECTION_BREADCRUMBS[activeSection]}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Export Spec (.md)
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('audit')}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
            >
              Run Waste Audit
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] flex-1 p-5 lg:p-8">
          {activeSection === 'overview' && (
            <OverviewLedger
              companyName={activeScenario.companyName}
              segmentSummary={activeScenario.segment}
              features={activeFeatures}
              customers={activeCustomers}
              envFilter={envFilter}
              setEnvFilter={setEnvFilter}
              timeframe={timeframe}
              setTimeframe={setTimeframe}
              blockedLoopTotalUsd={blockedLoopTotalUsd}
              onNavigate={setActiveSection}
              onSelectFeatureForRouter={setSelectedRouterFeatureId}
              onUpdateFeature={handleUpdateFeature}
            />
          )}

          {activeSection === 'executivesummary' && (
            <ExecutiveSummaryDashboard
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'audit' && (
            <WasteAuditTool
              onApplyRecommendedPolicies={handleApplyRecommendedPolicies}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'capacity' && (
            <CommittedCapacityPlanner
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'router' && (
            <GatewayRouterLab
              features={activeFeatures}
              customers={activeCustomers}
              selectedFeatureId={selectedRouterFeatureId}
              onSelectFeature={setSelectedRouterFeatureId}
              onUpdateFeature={handleUpdateFeature}
            />
          )}

          {activeSection === 'agents' && (
            <AgentTrajectoryStudio
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'failover' && (
            <FailoverResilienceStudio
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'incidentresponse' && (
            <IncidentResponseWorkflow
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'benchmark' && (
            <ModelBenchmarkStudio
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'shadowbenchmark' && (
            <ShadowBenchmarkModule
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'replay' && (
            <ShadowReplayLab
              features={activeFeatures}
              onPromoteModel={handlePromoteModel}
            />
          )}

          {activeSection === 'prompts' && (
            <PromptRegistryLab
              features={activeFeatures}
              onApplyPromptSavings={handleApplyPromptSavings}
            />
          )}

          {activeSection === 'finetuning' && (
            <ModelFineTuningPipeline
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'margins' && (
            <MarginGuardrails
              customers={activeCustomers}
              onToggleThrottle={handleToggleThrottle}
              onSimulateLoopBlocked={(saved) =>
                setExtraBlockedUsd((prev) => prev + saved)
              }
            />
          )}

          {activeSection === 'chargeback' && (
            <FinOpsChargebackHub
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'chargebackapi' && (
            <FinOpsChargebackApiView
              companyName={activeScenario.companyName}
              customers={activeCustomers}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'finopsconnector' && (
            <FinOpsConnectorView
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'trust' && (
            <TrustDeploymentHub
              companyName={activeScenario.companyName}
              features={activeFeatures}
              blockedLoopTotalUsd={blockedLoopTotalUsd}
              onDeployPlaybook={handleDeployPlaybook}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'compliance' && (
            <ComplianceAuditView
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'piishield' && (
            <GlobalPiiShieldDashboard companyName={activeScenario.companyName} />
          )}

          {activeSection === 'securitykeys' && (
            <SecurityKeysView companyName={activeScenario.companyName} />
          )}

          {activeSection === 'auditlog' && (
            <GlobalAuditLogView companyName={activeScenario.companyName} />
          )}

          {activeSection === 'anomalydetection' && (
            <AiAnomalyDetectionService
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'complianceexport' && (
            <ComplianceGovernanceExport
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'livetracing' && (
            <LiveTelemetryStream companyName={activeScenario.companyName} />
          )}

          {activeSection === 'latency' && (
            <GlobalLatencyHeatmap
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'drift' && (
            <ModelDriftMonitor
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'insights' && (
            <AiPerformanceInsights
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onUpdateFeature={handleUpdateFeature}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'ecosystembench' && (
            <GlobalModelEcosystemBench
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'policyguardrails' && (
            <GlobalPolicyGuardrailView
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'providerreconciliation' && (
            <CloudProviderReconciliationView
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'revenueattribution' && (
            <RevenueAttributionView
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'compliancesandbox' && (
            <ComplianceSandboxView
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'enterprisesso' && (
            <EnterpriseSsoRbac companyName={activeScenario.companyName} />
          )}

          {activeSection === 'providerreliability' && (
            <ProviderReliabilityDashboard
              companyName={activeScenario.companyName}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'whatifsimulator' && (
            <WhatIfCostSimulator
              companyName={activeScenario.companyName}
              features={activeFeatures}
            />
          )}

          {activeSection === 'weeklysummary' && (
            <WeeklyFinOpsSummaryGenerator
              companyName={activeScenario.companyName}
              features={activeFeatures}
              customers={activeCustomers}
              blockedLoopTotalUsd={blockedLoopTotalUsd}
              onApplyFeaturePatch={handleUpdateFeature}
            />
          )}

          {activeSection === 'budgetwebhooks' && (
            <BudgetWebhookConfigView
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'driftheatmap' && (
            <GlobalDriftHeatmap
              companyName={activeScenario.companyName}
              features={activeFeatures}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'roadmap' && (
            <CommercialRoadmapView onDownloadMarkdown={handleDownloadMarkdown} />
          )}
        </main>
      </div>

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        navItems={flatNavItems}
        scenarios={SCENARIO_PRESETS}
        activeScenarioId={scenarioId}
        onNavigate={setActiveSection}
        onSelectScenario={handleSelectScenario}
        onDownloadMarkdown={handleDownloadMarkdown}
      />
    </div>
  );
}

export function App(props: TokenOpsStudioProps = {}) {
  return (
    <GlobalTelemetryProvider>
      <GlobalPiiShieldProvider>
        <GlobalAuditLogProvider>
          <FinOpsConnectorProvider>
            <ErrorBoundary>
              <AppWorkspace {...props} />
            </ErrorBoundary>
          </FinOpsConnectorProvider>
        </GlobalAuditLogProvider>
      </GlobalPiiShieldProvider>
    </GlobalTelemetryProvider>
  );
}

export default App;

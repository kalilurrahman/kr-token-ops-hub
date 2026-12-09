import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Play,
  RotateCcw,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { FeaturePolicy, NavSection } from '../types/tokenops';
import { useGlobalAuditLog } from './GlobalAuditLogProvider';

interface IncidentResponseWorkflowProps {
  companyName: string;
  features: FeaturePolicy[];
  onNavigate: (section: NavSection) => void;
}

type IncidentTrigger =
  | 'Model Drift Parity Breach'
  | 'API Gateway Latency Spike (>800ms)'
  | 'Primary Provider Outage'
  | 'Rate Limit Exhaustion / Surge';

interface PlaybookStep {
  id: string;
  stepNumber: number;
  title: string;
  commandSnippet: string;
  description: string;
  status: 'Pending' | 'Executing' | 'Completed';
}

const PLAYBOOK_LIBRARY: Record<IncidentTrigger, PlaybookStep[]> = {
  'Model Drift Parity Breach': [
    {
      id: 'step-1',
      stepNumber: 1,
      title: 'Isolate Drifting Prompt & Check Registry Baseline',
      commandSnippet: 'tokenops prompts diff --feature "Inbound Ticket Triage" --version v1.4',
      description: 'Fetch structural prompt diff and verify live quality score against golden prompt registry hash.',
      status: 'Completed',
    },
    {
      id: 'step-2',
      stepNumber: 2,
      title: 'Execute Automated Fallback to Secondary Endpoint',
      commandSnippet: 'tokenops router promote --feature "Inbound Ticket Triage" --target gemini-flash',
      description: 'Reroutes active production traffic onto verified low-latency secondary model endpoint.',
      status: 'Pending',
    },
    {
      id: 'step-3',
      stepNumber: 3,
      title: 'Dispatch PagerDuty Incident Resolution Notice',
      commandSnippet: 'curl -X POST https://events.pagerduty.com/v2/enqueue -d \'{"event_action":"resolve"}\'',
      description: 'Notifies on-call engineering lead and resolves active P1 alert in #ai-observability.',
      status: 'Pending',
    },
  ],
  'API Gateway Latency Spike (>800ms)': [
    {
      id: 'step-1',
      stepNumber: 1,
      title: 'Inspect Regional PoP Transit Bottlenecks',
      commandSnippet: 'tokenops latency matrix --percentile p95 --ceiling 500',
      description: 'Identifies sluggish cross-region edge corridors causing proxy queue delays.',
      status: 'Completed',
    },
    {
      id: 'step-2',
      stepNumber: 2,
      title: 'Activate Edge Caching & Proxy Compression',
      commandSnippet: 'tokenops gateway patch --semantic-cache true --ttl 3600',
      description: 'Enables semantic vector cache to serve repeat queries in <12ms without upstream calls.',
      status: 'Pending',
    },
    {
      id: 'step-3',
      stepNumber: 3,
      title: 'Drain Traffic from Degraded Upstream Region',
      commandSnippet: 'tokenops failover drain --region us-east-1 --reroute us-west-2',
      description: 'Gracefully drains connections away from impaired upstream provider cluster.',
      status: 'Pending',
    },
  ],
  'Primary Provider Outage': [
    {
      id: 'step-1',
      stepNumber: 1,
      title: 'Detect Provider Health Probe Failure (5xx / Timeout)',
      commandSnippet: 'tokenops health check --provider openai --probe sse-stream',
      description: 'Confirms upstream outage status and triggers circuit breaker trip.',
      status: 'Completed',
    },
    {
      id: 'step-2',
      stepNumber: 2,
      title: 'Trigger Zero-Downtime Multi-Provider Failover',
      commandSnippet: 'tokenops failover activate --primary anthropic --secondary groq-lpu',
      description: 'Instantaneously redirects all incoming requests to hot-standby LLM provider.',
      status: 'Pending',
    },
    {
      id: 'step-3',
      stepNumber: 3,
      title: 'Log Resilience Audit Event for SOC2 Compliance',
      commandSnippet: 'tokenops audit record --category "Resilience" --action "Provider Failover"',
      description: 'Appends cryptographically signed incident record into compliance audit vault.',
      status: 'Pending',
    },
  ],
  'Rate Limit Exhaustion / Surge': [
    {
      id: 'step-1',
      stepNumber: 1,
      title: 'Identify Throttled Tenant or Rate-Limit Key',
      commandSnippet: 'tokenops ratelimit inspect --window 60s --top-tenants 5',
      description: 'Isolates the tenant consuming burst token quota above tier allowance.',
      status: 'Completed',
    },
    {
      id: 'step-2',
      stepNumber: 2,
      title: 'Enforce Graceful Token Bucket Rate Throttle',
      commandSnippet: 'tokenops ratelimit throttle --tenant "Vanguard Logistics" --burst 150',
      description: 'Enforces temporary token bucket rate ceiling to protect SaaS gross margins.',
      status: 'Pending',
    },
    {
      id: 'step-3',
      stepNumber: 3,
      title: 'Dispatch Webhook Notification to Tenant Admin',
      commandSnippet: 'curl -X POST https://api.tokenops.kalilurrahman.com/v1/webhooks/tenant-throttle',
      description: 'Sends automated webhook alert explaining rate limit policy and upgrade options.',
      status: 'Pending',
    },
  ],
};

export const IncidentResponseWorkflow: React.FC<IncidentResponseWorkflowProps> = ({
  companyName,
  onNavigate,
}) => {
  const { recordAuditEvent } = useGlobalAuditLog();

  const [activeTrigger, setActiveTrigger] = useState<IncidentTrigger>(
    'Model Drift Parity Breach'
  );
  const [playbookSteps, setPlaybookSteps] = useState<PlaybookStep[]>(
    PLAYBOOK_LIBRARY['Model Drift Parity Breach']
  );
  const [executingStepId, setExecutingStepId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const notify = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(null), 3500);
  };

  const handleSelectTrigger = (trigger: IncidentTrigger) => {
    setActiveTrigger(trigger);
    setPlaybookSteps(PLAYBOOK_LIBRARY[trigger]);
  };

  const handleExecuteStep = (stepId: string) => {
    setExecutingStepId(stepId);
    window.setTimeout(() => {
      setPlaybookSteps((prev) =>
        prev.map((s) => (s.id === stepId ? { ...s, status: 'Completed' } : s))
      );
      setExecutingStepId(null);
      const targetStep = playbookSteps.find((s) => s.id === stepId);
      if (targetStep) {
        recordAuditEvent({
          category: 'Configuration Change',
          severity: 'Info',
          sourceModule: 'Incident Response Workflow',
          action: `Executed Playbook Step ${targetStep.stepNumber}`,
          resource: `${activeTrigger} · ${targetStep.title}`,
          details: `Successfully ran CLI remediation command: ${targetStep.commandSnippet}`,
        });
        notify(`Step ${targetStep.stepNumber} executed successfully.`);
      }
    }, 800);
  };

  const handleResetPlaybook = () => {
    setPlaybookSteps(
      PLAYBOOK_LIBRARY[activeTrigger].map((s, idx) => ({
        ...s,
        status: idx === 0 ? 'Completed' : 'Pending',
      }))
    );
    notify(`Reset incident playbook for "${activeTrigger}".`);
  };

  const completedCount = playbookSteps.filter((s) => s.status === 'Completed').length;
  const progressPct = Math.round((completedCount / playbookSteps.length) * 100);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {companyName} <span aria-hidden="true">·</span> Resilience &amp; Automated Incident Response
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
            Incident Response Workflow &amp; Playbooks
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Automated, step-by-step resolution playbooks triggered by high-severity infrastructure alerts (Model Drift, API Gateway Latency, Provider Outages, Rate Limits) with 1-click CLI execution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleResetPlaybook}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Playbook
          </button>
          <button
            type="button"
            onClick={() => onNavigate('failover')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            Failover &amp; Chaos Lab
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-md border border-teal-200 bg-teal-50 px-4 py-2.5 text-xs font-medium text-teal-900">
          {notice}
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Active Incident Trigger</p>
          <p className="mt-2 text-base font-semibold text-slate-900 truncate">
            {activeTrigger}
          </p>
          <p className="mt-1.5 text-xs text-red-700 font-medium">Severity P1 · Active</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Playbook Progress</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {progressPct}%
          </p>
          <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
            {completedCount} of {playbookSteps.length} steps completed
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Mean Time to Resolution (MTTR)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-700 tabular-nums">
            1.8 mins
          </p>
          <p className="mt-1.5 text-xs text-slate-500">Automated CLI playbooks</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Compliance Audit Status</p>
          <p className="mt-2 text-base font-semibold text-emerald-700">SOC2 / ISO Ready</p>
          <p className="mt-1.5 text-xs text-slate-500">Cryptographically signed logs</p>
        </div>
      </div>

      {/* Trigger Selector Tabs */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <span className="text-xs font-semibold text-slate-700 px-2">
          Select Incident Trigger:
        </span>
        {(
          [
            'Model Drift Parity Breach',
            'API Gateway Latency Spike (>800ms)',
            'Primary Provider Outage',
            'Rate Limit Exhaustion / Surge',
          ] as IncidentTrigger[]
        ).map((trigger) => (
          <button
            key={trigger}
            type="button"
            onClick={() => handleSelectTrigger(trigger)}
            className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTrigger === trigger
                ? 'bg-slate-900 text-white'
                : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {trigger}
          </button>
        ))}
      </div>

      {/* Step-by-Step Resolution Playbook Timeline */}
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-red-600" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Automated Remediation Playbook · {activeTrigger}
              </h2>
              <p className="text-xs text-slate-500">
                Execute sequential recovery actions with verified CLI command snippets
              </p>
            </div>
          </div>
          <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
            Step {completedCount} / {playbookSteps.length} Done
          </span>
        </div>

        <div className="space-y-4">
          {playbookSteps.map((step) => {
            const isCompleted = step.status === 'Completed';
            const isExecuting = executingStepId === step.id;

            return (
              <div
                key={step.id}
                className={`rounded-lg border p-4 transition-colors ${
                  isCompleted
                    ? 'border-emerald-200 bg-emerald-50/30'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                        isCompleted
                          ? 'bg-emerald-700 text-white'
                          : 'bg-slate-900 text-white'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 className="h-4 w-4" /> : step.stepNumber}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {step.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {step.description}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isCompleted || isExecuting}
                    onClick={() => handleExecuteStep(step.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 ${
                      isCompleted
                        ? 'border border-emerald-200 bg-emerald-100 text-emerald-800 cursor-default'
                        : 'bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-50'
                    }`}
                  >
                    <Play className={`h-3.5 w-3.5 ${isExecuting ? 'animate-spin' : ''}`} />
                    {isCompleted
                      ? 'Step Completed'
                      : isExecuting
                      ? 'Executing...'
                      : 'Execute Step'}
                  </button>
                </div>

                <div className="mt-3 rounded-md border border-slate-200 bg-slate-950 p-3 font-mono text-xs text-slate-100 flex items-center justify-between gap-2">
                  <span className="truncate flex items-center gap-2">
                    <Terminal className="h-3.5 w-3.5 text-teal-400 shrink-0" />
                    {step.commandSnippet}
                  </span>
                  <span className="text-[10px] text-slate-400 uppercase tracking-wider shrink-0">
                    CLI Action
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

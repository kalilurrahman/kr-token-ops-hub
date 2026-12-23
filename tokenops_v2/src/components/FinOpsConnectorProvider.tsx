import React, { createContext, useContext, useMemo, useState } from "react";
import { FeaturePolicy } from "../types/tokenops";
import { computeFeatureCost } from "../utils/costCalculator";
import { useGlobalAuditLog } from "./GlobalAuditLogProvider";

export type BillingSourceId = "stripe" | "aws";

export interface BillingConnectorConfig {
  id: BillingSourceId;
  providerName: string;
  integrationLabel: string;
  accountIdentifier: string;
  credentialRef: string;
  syncFrequency: "Every 15m" | "Hourly" | "Daily";
  connected: boolean;
  isSyncing: boolean;
  lastSyncAt: string;
  recordsSynced: number;
  includeCreditsAndDiscounts: boolean;
  varianceMultiplier: number; // deterministic provider billing offset factor
  notes: string;
}

export interface SyncedBillingRecord {
  id: string;
  source: BillingSourceId;
  sourceLabel: string;
  invoiceOrBatchId: string;
  featureId: string;
  featureName: string;
  environment: "production" | "staging";
  estimatedUsd: number;
  actualBilledUsd: number;
  varianceUsd: number;
  variancePct: number;
  status: "Reconciled" | "Minor Variance" | "Requires Review";
  syncedAt: string;
}

export interface BillingSyncHistoryItem {
  id: string;
  source: BillingSourceId;
  sourceLabel: string;
  timestamp: string;
  recordsProcessed: number;
  totalBilledUsd: number;
  status: "Succeeded" | "Partial";
  summary: string;
}

interface FinOpsConnectorContextValue {
  connectors: Record<BillingSourceId, BillingConnectorConfig>;
  syncHistory: BillingSyncHistoryItem[];
  syncNonce: number;
  toggleConnection: (id: BillingSourceId) => void;
  updateConnectorConfig: (id: BillingSourceId, patch: Partial<BillingConnectorConfig>) => void;
  triggerSync: (id: BillingSourceId | "all", features: FeaturePolicy[]) => void;
  computeReconciliation: (
    features: FeaturePolicy[],
    multiplier?: number,
  ) => {
    records: SyncedBillingRecord[];
    byFeatureId: Record<
      string,
      {
        actualUsd: number;
        stripeActualUsd: number;
        awsActualUsd: number;
        estimatedUsd: number;
        varianceUsd: number;
        variancePct: number;
        status: SyncedBillingRecord["status"];
      }
    >;
    totals: {
      estimatedUsd: number;
      actualUsd: number;
      stripeActualUsd: number;
      awsActualUsd: number;
      varianceUsd: number;
      variancePct: number;
      anyConnected: boolean;
    };
  };
}

const FinOpsConnectorContext = createContext<FinOpsConnectorContextValue | null>(null);

const INITIAL_CONNECTORS: Record<BillingSourceId, BillingConnectorConfig> = {
  stripe: {
    id: "stripe",
    providerName: "Stripe Billing",
    integrationLabel: "Metered AI Usage & Customer Invoices",
    accountIdentifier: "acct_1Q9xTokenOpsLive",
    credentialRef: "rk_live_••••••••••••89a2",
    syncFrequency: "Every 15m",
    connected: true,
    isSyncing: false,
    lastSyncAt: "2 mins ago",
    recordsSynced: 1428,
    includeCreditsAndDiscounts: true,
    varianceMultiplier: 1.018,
    notes: "Reconciles metered AI billing line items, overage fees, and invoice credits.",
  },
  aws: {
    id: "aws",
    providerName: "AWS Billing (CUR)",
    integrationLabel: "AWS Cost & Usage Report (Bedrock + AI Infra)",
    accountIdentifier: "4920-8814-3301 (us-east-1)",
    credentialRef: "arn:aws:iam::492088143301:role/TokenOpsCURReader",
    syncFrequency: "Hourly",
    connected: true,
    isSyncing: false,
    lastSyncAt: "9 mins ago",
    recordsSynced: 3890,
    includeCreditsAndDiscounts: true,
    varianceMultiplier: 0.964,
    notes: "Ingests hourly Parquet CUR exports with EDP volume discounts & data transfer fees.",
  },
};

const INITIAL_HISTORY: BillingSyncHistoryItem[] = [
  {
    id: "sync-101",
    source: "stripe",
    sourceLabel: "Stripe Billing",
    timestamp: "Today 02:07 UTC",
    recordsProcessed: 312,
    totalBilledUsd: 4280.45,
    status: "Succeeded",
    summary: "Pulled latest metered usage events and customer invoice settlements.",
  },
  {
    id: "sync-102",
    source: "aws",
    sourceLabel: "AWS Billing (CUR)",
    timestamp: "Today 02:00 UTC",
    recordsProcessed: 845,
    totalBilledUsd: 5912.18,
    status: "Succeeded",
    summary: "Ingested s3://finops-cur-us-east-1/hourly Parquet partition with EDP credits.",
  },
];

// Deterministic per-feature billing variance signature so numbers look realistic and shift subtly on sync
function getFeatureBillingSplit(
  feature: FeaturePolicy,
  syncNonce: number,
  includeCredits: boolean,
): {
  stripeShare: number;
  awsShare: number;
  stripeOffsetFactor: number;
  awsOffsetFactor: number;
} {
  const hash = feature.id.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const jitter = ((hash + syncNonce * 7) % 11) - 5; // -5..+5

  // Workflows heavy on Amazon/Anthropic or RAG use more AWS Billing; customer-facing metered SaaS uses Stripe
  const isAwsHeavy =
    feature.targetModelId.includes("claude") ||
    feature.baselineModelId.includes("claude") ||
    feature.workflowType === "RAG Support";

  const stripeShare = isAwsHeavy ? 0.38 : 0.62;
  const awsShare = 1 - stripeShare;

  const creditDiscount = includeCredits ? -0.032 : 0.015;
  const stripeOffsetFactor = 1.018 + jitter * 0.004;
  const awsOffsetFactor = 1.0 + creditDiscount + jitter * 0.005;

  return { stripeShare, awsShare, stripeOffsetFactor, awsOffsetFactor };
}

export const FinOpsConnectorProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { recordAuditEvent } = useGlobalAuditLog();
  const [connectors, setConnectors] =
    useState<Record<BillingSourceId, BillingConnectorConfig>>(INITIAL_CONNECTORS);
  const [syncHistory, setSyncHistory] = useState<BillingSyncHistoryItem[]>(INITIAL_HISTORY);
  const [syncNonce, setSyncNonce] = useState(0);

  const toggleConnection = (id: BillingSourceId) => {
    const current = connectors[id];
    const nextConnected = !current.connected;
    setConnectors((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        connected: nextConnected,
        lastSyncAt: nextConnected ? "Just connected" : "Paused",
      },
    }));

    recordAuditEvent({
      category: "Configuration Change",
      severity: nextConnected ? "Info" : "Warning",
      sourceModule: "FinOps Connector",
      action: nextConnected
        ? `Connected ${current.providerName}`
        : `Disconnected ${current.providerName}`,
      resource: current.accountIdentifier,
      details: nextConnected
        ? `Enabled billing ledger reconciliation from ${current.providerName}.`
        : `Paused automated billing sync for ${current.providerName}.`,
    });
  };

  const updateConnectorConfig = (id: BillingSourceId, patch: Partial<BillingConnectorConfig>) => {
    setConnectors((prev) => ({
      ...prev,
      [id]: { ...prev[id], ...patch },
    }));
  };

  const triggerSync = (target: BillingSourceId | "all", features: FeaturePolicy[]) => {
    const targets: BillingSourceId[] =
      target === "all"
        ? (["stripe", "aws"] as BillingSourceId[]).filter((id) => connectors[id].connected)
        : [target];

    if (targets.length === 0) return;

    setConnectors((prev) => {
      const next = { ...prev };
      targets.forEach((id) => {
        next[id] = { ...next[id], isSyncing: true };
      });
      return next;
    });

    const nextNonce = syncNonce + 1;

    window.setTimeout(() => {
      setSyncNonce(nextNonce);
      const now = new Date();
      const hh = String(now.getUTCHours()).padStart(2, "0");
      const mm = String(now.getUTCMinutes()).padStart(2, "0");
      const timeLabel = `Today ${hh}:${mm} UTC`;

      const estimatedSum = features.reduce((sum, f) => sum + computeFeatureCost(f).optimizedUsd, 0);

      setConnectors((prev) => {
        const next = { ...prev };
        targets.forEach((id) => {
          const addedRecords = id === "stripe" ? 248 : 614;
          next[id] = {
            ...next[id],
            connected: true,
            isSyncing: false,
            lastSyncAt: "Just now",
            recordsSynced: prev[id].recordsSynced + addedRecords,
          };
        });
        return next;
      });

      const newHistoryEntries: BillingSyncHistoryItem[] = targets.map((id) => {
        const cfg = connectors[id];
        const splitRatio = id === "stripe" ? 0.52 : 0.48;
        const factor = id === "stripe" ? 1.018 : cfg.includeCreditsAndDiscounts ? 0.964 : 1.012;
        const billed = Number((estimatedSum * splitRatio * factor).toFixed(2));
        return {
          id: `sync-${Date.now()}-${id}`,
          source: id,
          sourceLabel: cfg.providerName,
          timestamp: timeLabel,
          recordsProcessed: id === "stripe" ? 248 : 614,
          totalBilledUsd: billed,
          status: "Succeeded",
          summary:
            id === "stripe"
              ? `Synced metered usage & Stripe invoices for ${features.length} features.`
              : `Ingested AWS CUR partition (${cfg.includeCreditsAndDiscounts ? "with EDP discounts" : "list pricing"}).`,
        };
      });

      setSyncHistory((prev) => [...newHistoryEntries, ...prev].slice(0, 14));

      targets.forEach((id) => {
        const cfg = connectors[id];
        recordAuditEvent({
          category: "Configuration Change",
          severity: "Info",
          sourceModule: "FinOps Connector",
          action: `Synced ${cfg.providerName} Ledger`,
          resource: cfg.accountIdentifier,
          details: `Reconciled actual billed spend across ${features.length} AI features for Margin Ledger comparison.`,
        });
      });
    }, 320);
  };

  const computeReconciliation = useMemo(
    () =>
      (features: FeaturePolicy[], multiplier = 1) => {
        const stripeConnected = connectors.stripe.connected;
        const awsConnected = connectors.aws.connected;
        const anyConnected = stripeConnected || awsConnected;

        const records: SyncedBillingRecord[] = [];
        const byFeatureId: Record<
          string,
          {
            actualUsd: number;
            stripeActualUsd: number;
            awsActualUsd: number;
            estimatedUsd: number;
            varianceUsd: number;
            variancePct: number;
            status: SyncedBillingRecord["status"];
          }
        > = {};

        let totalEstimated = 0;
        let totalActual = 0;
        let totalStripe = 0;
        let totalAws = 0;

        features.forEach((feature, idx) => {
          const cost = computeFeatureCost(feature, multiplier);
          const est = cost.optimizedUsd;
          const { stripeShare, awsShare, stripeOffsetFactor, awsOffsetFactor } =
            getFeatureBillingSplit(feature, syncNonce, connectors.aws.includeCreditsAndDiscounts);

          const estStripePortion = est * stripeShare;
          const estAwsPortion = est * awsShare;

          const stripeActual = stripeConnected
            ? estStripePortion * stripeOffsetFactor
            : estStripePortion;
          const awsActual = awsConnected ? estAwsPortion * awsOffsetFactor : estAwsPortion;

          const actualTotal = stripeActual + awsActual;
          const varianceUsd = actualTotal - est;
          const variancePct = est > 0 ? (varianceUsd / est) * 100 : 0;

          const absPct = Math.abs(variancePct);
          const status: SyncedBillingRecord["status"] =
            absPct > 4.5 ? "Requires Review" : absPct > 1.8 ? "Minor Variance" : "Reconciled";

          byFeatureId[feature.id] = {
            actualUsd: actualTotal,
            stripeActualUsd: stripeActual,
            awsActualUsd: awsActual,
            estimatedUsd: est,
            varianceUsd,
            variancePct,
            status,
          };

          totalEstimated += est;
          totalActual += actualTotal;
          totalStripe += stripeConnected ? stripeActual : 0;
          totalAws += awsConnected ? awsActual : 0;

          if (stripeConnected) {
            const sVar = stripeActual - estStripePortion;
            const sPct = estStripePortion > 0 ? (sVar / estStripePortion) * 100 : 0;
            records.push({
              id: `rec-stripe-${feature.id}`,
              source: "stripe",
              sourceLabel: "Stripe Billing",
              invoiceOrBatchId: `in_1Q9x${104 + idx}A`,
              featureId: feature.id,
              featureName: feature.featureName,
              environment: feature.environment,
              estimatedUsd: estStripePortion,
              actualBilledUsd: stripeActual,
              varianceUsd: sVar,
              variancePct: sPct,
              status:
                Math.abs(sPct) > 4.5
                  ? "Requires Review"
                  : Math.abs(sPct) > 1.8
                    ? "Minor Variance"
                    : "Reconciled",
              syncedAt: connectors.stripe.lastSyncAt,
            });
          }

          if (awsConnected) {
            const aVar = awsActual - estAwsPortion;
            const aPct = estAwsPortion > 0 ? (aVar / estAwsPortion) * 100 : 0;
            records.push({
              id: `rec-aws-${feature.id}`,
              source: "aws",
              sourceLabel: "AWS Billing (CUR)",
              invoiceOrBatchId: `cur-202612-${String(210 + idx)}`,
              featureId: feature.id,
              featureName: feature.featureName,
              environment: feature.environment,
              estimatedUsd: estAwsPortion,
              actualBilledUsd: awsActual,
              varianceUsd: aVar,
              variancePct: aPct,
              status:
                Math.abs(aPct) > 4.5
                  ? "Requires Review"
                  : Math.abs(aPct) > 1.8
                    ? "Minor Variance"
                    : "Reconciled",
              syncedAt: connectors.aws.lastSyncAt,
            });
          }
        });

        const totalVarianceUsd = totalActual - totalEstimated;
        const totalVariancePct = totalEstimated > 0 ? (totalVarianceUsd / totalEstimated) * 100 : 0;

        return {
          records,
          byFeatureId,
          totals: {
            estimatedUsd: totalEstimated,
            actualUsd: totalActual,
            stripeActualUsd: totalStripe,
            awsActualUsd: totalAws,
            varianceUsd: totalVarianceUsd,
            variancePct: totalVariancePct,
            anyConnected,
          },
        };
      },
    [connectors, syncNonce],
  );

  return (
    <FinOpsConnectorContext.Provider
      value={{
        connectors,
        syncHistory,
        syncNonce,
        toggleConnection,
        updateConnectorConfig,
        triggerSync,
        computeReconciliation,
      }}
    >
      {children}
    </FinOpsConnectorContext.Provider>
  );
};

export function useFinOpsConnector(): FinOpsConnectorContextValue {
  const ctx = useContext(FinOpsConnectorContext);
  if (!ctx) {
    throw new Error("useFinOpsConnector must be used within a FinOpsConnectorProvider");
  }
  return ctx;
}

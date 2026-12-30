import { GatewayProvider, GatewayStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getProviderAdapter } from "@/lib/providers/registry";
import {
  expireStalePayments,
  ingestAndReconcileMutation,
} from "@/lib/reconciler";
import { dispatchDueWebhooks } from "@/lib/webhook";

export interface PollCycleSummary {
  expiredPayments: number;
  gatewaysPolled: number;
  mutationsFetched: number;
  paymentsMatched: number;
  webhooksRetried: number;
  errors: Array<{ gatewayId: string; message: string }>;
}

const globalPoller = globalThis as unknown as {
  qrisgatePollerTimer?: ReturnType<typeof setInterval>;
  qrisgatePollInFlight?: boolean;
};

/**
 * Runs one smart reconciliation cycle:
 * - Expires stale PENDING payments
 * - Polls ONLY portal gateways that currently have active PENDING payments
 *   (or a specific gatewayId when triggered manually)
 * - Reconciles fetched mutations through the 3-layer DB engine
 * - Retries any due HMAC webhooks
 */
export async function runPollCycle(options?: {
  gatewayId?: string;
  userId?: string;
  forcePollEvenWithoutPending?: boolean;
}): Promise<PollCycleSummary> {
  const summary: PollCycleSummary = {
    expiredPayments: 0,
    gatewaysPolled: 0,
    mutationsFetched: 0,
    paymentsMatched: 0,
    webhooksRetried: 0,
    errors: [],
  };

  summary.expiredPayments = await expireStalePayments(options?.gatewayId);

  const pollProviders: GatewayProvider[] = [
    GatewayProvider.GOPAY_PORTAL,
    GatewayProvider.SHOPEEPAY_PORTAL,
  ];

  const gateways = await prisma.gateway.findMany({
    where: {
      provider: { in: pollProviders },
      status: { not: GatewayStatus.SESSION_EXPIRED },
      ...(options?.gatewayId ? { id: options.gatewayId } : {}),
      ...(options?.userId ? { userId: options.userId } : {}),
      ...(!options?.forcePollEvenWithoutPending
        ? {
            payments: {
              some: {
                status: PaymentStatus.PENDING,
              },
            },
          }
        : {}),
    },
  });

  for (const gw of gateways) {
    const adapter = getProviderAdapter(gw.provider);
    summary.gatewaysPolled += 1;

    try {
      const mutations = await adapter.fetchRecentMutations(gw);
      summary.mutationsFetched += mutations.length;

      for (const mut of mutations) {
        const res = await ingestAndReconcileMutation({
          userId: gw.userId,
          gatewayId: gw.id,
          provider: gw.subProvider,
          providerTxId: mut.providerTxId,
          amount: mut.amount,
          rawTitle: adapter.displayName,
          rawBody: mut.rawBody ?? null,
          payerName: mut.payerName ?? null,
          sourceApp: mut.sourceApp ?? null,
          receivedAt: mut.receivedAt,
        });

        if (res.matched) {
          summary.paymentsMatched += 1;
        }
      }
    } catch (err) {
      summary.errors.push({
        gatewayId: gw.id,
        message: err instanceof Error ? err.message : "Polling error",
      });
    }
  }

  summary.webhooksRetried = await dispatchDueWebhooks(20);
  return summary;
}

/**
 * Starts the in-process background poller (safe singleton across HMR).
 * Only hits external merchant APIs when at least one PENDING order exists.
 */
export function startBackgroundPoller(intervalMs = 8000): void {
  if (globalPoller.qrisgatePollerTimer) {
    return;
  }

  const clampedMs = Math.max(5000, intervalMs);
  globalPoller.qrisgatePollerTimer = setInterval(async () => {
    if (globalPoller.qrisgatePollInFlight) return;
    globalPoller.qrisgatePollInFlight = true;
    try {
      await runPollCycle();
    } catch (err) {
      console.error("[QrisGate Poller] Cycle error:", err);
    } finally {
      globalPoller.qrisgatePollInFlight = false;
    }
  }, clampedMs);

  // Do not prevent Node process from exiting cleanly
  globalPoller.qrisgatePollerTimer.unref?.();
}

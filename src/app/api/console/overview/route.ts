import { NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { expireStalePayments } from "@/lib/reconciler";
import { getProviderAdapter } from "@/lib/providers/registry";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await expireStalePayments();

  const [payments, gateways, recentDeliveries] = await Promise.all([
    prisma.payment.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        gateway: { select: { id: true, name: true, subProvider: true, provider: true } },
      },
    }),
    prisma.gateway.findMany({
      where: { userId: user.id },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    }),
    prisma.webhookDelivery.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
  ]);

  let totalRevenue = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let expiredCount = 0;
  let cancelledCount = 0;

  for (const p of payments) {
    if (p.status === PaymentStatus.PAID) {
      totalRevenue += p.payAmount;
      paidCount++;
    } else if (p.status === PaymentStatus.PENDING) {
      pendingCount++;
    } else if (p.status === PaymentStatus.EXPIRED) {
      expiredCount++;
    } else if (p.status === PaymentStatus.CANCELLED) {
      cancelledCount++;
    }
  }

  const finishedCount = paidCount + expiredCount + cancelledCount;
  const successRate =
    finishedCount > 0 ? Math.round((paidCount / finishedCount) * 100) : null;

  // Build 7-day WIB revenue chart
  const dayBuckets: { dateKey: string; label: string; revenue: number; count: number }[] = [];
  const wibFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const labelFormatter = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
  });

  const bucketMap = new Map<string, { dateKey: string; label: string; revenue: number; count: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = wibFormatter.format(d);
    const bucket = { dateKey: key, label: labelFormatter.format(d), revenue: 0, count: 0 };
    dayBuckets.push(bucket);
    bucketMap.set(key, bucket);
  }

  for (const p of payments) {
    if (p.status === PaymentStatus.PAID && p.paidAt) {
      const key = wibFormatter.format(p.paidAt);
      const bucket = bucketMap.get(key);
      if (bucket) {
        bucket.revenue += p.payAmount;
        bucket.count += 1;
      }
    }
  }

  const gatewayHealth = await Promise.all(
    gateways.map(async (gw) => {
      const adapter = getProviderAdapter(gw.provider);
      const health = await adapter.checkHealth(gw);
      return {
        id: gw.id,
        name: gw.name,
        provider: gw.provider,
        subProvider: gw.subProvider,
        merchantName: gw.merchantName,
        isActive: gw.isActive,
        status: gw.status,
        lastHeartbeatAt: gw.lastHeartbeatAt,
        health,
      };
    })
  );

  return NextResponse.json({
    kpis: {
      totalRevenue,
      paidCount,
      pendingCount,
      expiredCount,
      cancelledCount,
      successRate,
    },
    chart: dayBuckets,
    gateways: gatewayHealth,
    recentPayments: payments.slice(0, 8),
    recentDeliveries,
  });
}

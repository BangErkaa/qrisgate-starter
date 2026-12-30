import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseMerchantNotification } from "@/lib/notifications/parsers";
import { ingestAndReconcileMutation } from "@/lib/reconciler";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const mutations = await prisma.incomingMutation.findMany({
    where: { userId: user.id },
    include: {
      gateway: { select: { id: true, name: true, subProvider: true } },
      matchedPayment: { select: { id: true, reference: true, status: true } },
    },
    orderBy: { receivedAt: "desc" },
    take: 60,
  });

  return NextResponse.json({ mutations });
}

const testIngestSchema = z.object({
  gatewayId: z.string().min(1),
  packageName: z.string().optional(),
  title: z.string().optional(),
  text: z.string().min(1),
  dryRun: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsedBody = testIngestSchema.safeParse(body);
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: parsedBody.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const gateway = await prisma.gateway.findFirst({
    where: { id: parsedBody.data.gatewayId, userId: user.id },
  });
  if (!gateway) {
    return NextResponse.json({ error: "Gateway tidak ditemukan." }, { status: 404 });
  }

  const parsedNotif = parseMerchantNotification({
    packageName: parsedBody.data.packageName,
    title: parsedBody.data.title,
    text: parsedBody.data.text,
  });

  if (parsedBody.data.dryRun || !parsedNotif.matched || !parsedNotif.amount) {
    return NextResponse.json({
      dryRun: Boolean(parsedBody.data.dryRun),
      parsed: parsedNotif,
      reconciliation: null,
    });
  }

  const reconciliation = await ingestAndReconcileMutation({
    userId: user.id,
    gatewayId: gateway.id,
    provider: parsedNotif.provider,
    providerTxId: parsedNotif.providerTxId,
    amount: parsedNotif.amount,
    rawTitle: parsedBody.data.title ?? null,
    rawBody: parsedBody.data.text,
    payerName: parsedNotif.payerName,
    sourceApp: parsedNotif.sourceApp,
  });

  return NextResponse.json({
    dryRun: false,
    parsed: parsedNotif,
    reconciliation,
  });
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GatewayStatus } from "@prisma/client";
import { authenticateDeviceKey } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseMerchantNotification } from "@/lib/notifications/parsers";
import { ingestAndReconcileMutation } from "@/lib/reconciler";

const ingestSchema = z.object({
  package_name: z.string().max(120).optional(),
  title: z.string().max(200).optional(),
  text: z.string().min(1).max(2000),
  posted_at: z.union([z.string(), z.number()]).optional(),
  tx_id: z.string().max(120).optional(),
});

export async function POST(request: NextRequest) {
  const gateway = await authenticateDeviceKey(request);
  if (!gateway) {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_DEVICE_KEY",
        error: "Header X-Device-Key tidak valid.",
      },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, code: "INVALID_JSON", error: "Body JSON tidak valid." },
      { status: 400 }
    );
  }

  const parsedInput = ingestSchema.safeParse(body);
  if (!parsedInput.success) {
    return NextResponse.json(
      {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsedInput.error.issues[0]?.message ?? "Payload tidak valid.",
      },
      { status: 400 }
    );
  }

  // Record fresh heartbeat from device
  await prisma.gateway.update({
    where: { id: gateway.id },
    data: {
      lastHeartbeatAt: new Date(),
      status: gateway.staticQris ? GatewayStatus.READY : GatewayStatus.NEEDS_QRIS,
    },
  });

  const notification = parseMerchantNotification({
    packageName: parsedInput.data.package_name,
    title: parsedInput.data.title,
    text: parsedInput.data.text,
    postedAt: parsedInput.data.posted_at,
    txId: parsedInput.data.tx_id,
  });

  if (!notification.matched || !notification.amount) {
    return NextResponse.json({
      success: true,
      ignored: true,
      reason: notification.reason ?? "Bukan notifikasi pembayaran masuk.",
    });
  }

  const receivedAt = parsedInput.data.posted_at
    ? new Date(parsedInput.data.posted_at)
    : new Date();
  const safeReceivedAt = Number.isNaN(receivedAt.getTime())
    ? new Date()
    : receivedAt;

  const result = await ingestAndReconcileMutation({
    userId: gateway.userId,
    gatewayId: gateway.id,
    provider: notification.provider,
    providerTxId: notification.providerTxId,
    amount: notification.amount,
    rawTitle: parsedInput.data.title ?? null,
    rawBody: parsedInput.data.text,
    payerName: notification.payerName,
    sourceApp: notification.sourceApp,
    receivedAt: safeReceivedAt,
  });

  return NextResponse.json({
    success: true,
    ignored: false,
    parsed: {
      provider: notification.provider,
      amount: notification.amount,
      payer_name: notification.payerName,
      source_app: notification.sourceApp,
      provider_tx_id: notification.providerTxId,
    },
    reconciliation: result,
  });
}

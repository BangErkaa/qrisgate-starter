import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { PaymentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { parseMerchantNotification } from "@/lib/notifications/parsers";
import { ingestAndReconcileMutation } from "@/lib/reconciler";

/**
 * Simulates an incoming payment (direct or via realistic Android notification text)
 * so developers can verify the full parse -> 3-layer reconcile -> HMAC webhook flow.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const payment = await prisma.payment.findFirst({
    where: { id, userId: user.id },
    include: { gateway: true },
  });

  if (!payment) {
    return NextResponse.json({ error: "Pembayaran tidak ditemukan." }, { status: 404 });
  }

  if (payment.status !== PaymentStatus.PENDING) {
    return NextResponse.json(
      { error: `Pembayaran sudah berstatus ${payment.status}.` },
      { status: 409 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const packageName =
    typeof body.packageName === "string" ? body.packageName : "com.bca.merchant";
  const title = typeof body.title === "string" ? body.title : "Merchant BCA";
  const text =
    typeof body.text === "string" && body.text.trim()
      ? body.text.trim()
      : `Anda telah menerima pembayaran QRIS sebesar Rp ${payment.payAmount.toLocaleString("id-ID")} dari GOPAY.`;

  const parsed = parseMerchantNotification({
    packageName,
    title,
    text,
    txId: `sim_${crypto.randomBytes(6).toString("hex")}`,
  });

  if (!parsed.matched || !parsed.amount) {
    return NextResponse.json(
      {
        error: parsed.reason ?? "Teks notifikasi gagal diparsing sebagai pembayaran masuk.",
      },
      { status: 422 }
    );
  }

  const result = await ingestAndReconcileMutation({
    userId: user.id,
    gatewayId: payment.gatewayId,
    provider: parsed.provider,
    providerTxId: parsed.providerTxId,
    amount: parsed.amount,
    rawTitle: title,
    rawBody: text,
    payerName: parsed.payerName ?? "SIMULASI PEMBELI",
    sourceApp: parsed.sourceApp ?? "GOPAY",
  });

  return NextResponse.json({
    success: true,
    parsed,
    reconciliation: result,
  });
}

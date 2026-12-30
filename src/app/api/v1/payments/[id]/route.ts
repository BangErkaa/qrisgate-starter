import { NextRequest, NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { authenticateApiKey } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", error: "API key tidak valid." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  let payment = await prisma.payment.findFirst({
    where: {
      userId: auth.user.id,
      OR: [{ id }, { reference: id }],
    },
  });

  if (!payment) {
    return NextResponse.json(
      { success: false, code: "NOT_FOUND", error: "Pembayaran tidak ditemukan." },
      { status: 404 }
    );
  }

  if (
    payment.status === PaymentStatus.PENDING &&
    payment.expiresAt < new Date()
  ) {
    payment = await prisma.payment.update({
      where: { id: payment.id },
      data: { status: PaymentStatus.EXPIRED },
    });
  }

  return NextResponse.json({
    success: true,
    data: {
      id: payment.id,
      reference: payment.reference,
      amount: payment.baseAmount,
      unique_code: payment.uniqueCode,
      pay_amount: payment.payAmount,
      status: payment.status.toLowerCase(),
      qris: payment.status === PaymentStatus.PENDING ? payment.qrisString : null,
      gateway_id: payment.gatewayId,
      expires_at: payment.expiresAt.toISOString(),
      paid_at: payment.paidAt?.toISOString() ?? null,
      payer_name: payment.payerName,
      payment_source: payment.paymentSource,
      transaction_id: payment.matchedMutationId,
      created_at: payment.createdAt.toISOString(),
    },
  });
}

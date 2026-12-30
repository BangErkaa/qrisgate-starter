import { NextRequest, NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { authenticateApiKey } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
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
  const payment = await prisma.payment.findFirst({
    where: { userId: auth.user.id, OR: [{ id }, { reference: id }] },
  });

  if (!payment) {
    return NextResponse.json(
      { success: false, code: "NOT_FOUND", error: "Pembayaran tidak ditemukan." },
      { status: 404 }
    );
  }

  if (payment.status !== PaymentStatus.PENDING) {
    return NextResponse.json(
      {
        success: false,
        code: "INVALID_STATE",
        error: `Pembayaran berstatus ${payment.status} tidak dapat dibatalkan.`,
      },
      { status: 409 }
    );
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: { status: PaymentStatus.CANCELLED },
  });

  return NextResponse.json({
    success: true,
    data: {
      id: updated.id,
      reference: updated.reference,
      status: updated.status.toLowerCase(),
    },
  });
}

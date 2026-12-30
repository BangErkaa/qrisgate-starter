import { NextRequest, NextResponse } from "next/server";
import { PaymentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const payment = await prisma.payment.findFirst({
    where: { id, userId: user.id },
  });

  if (!payment) {
    return NextResponse.json({ error: "Pembayaran tidak ditemukan." }, { status: 404 });
  }

  if (payment.status !== PaymentStatus.PENDING) {
    return NextResponse.json(
      { error: `Pembayaran berstatus ${payment.status} tidak bisa dibatalkan.` },
      { status: 409 }
    );
  }

  const updated = await prisma.payment.update({
    where: { id: payment.id },
    data: { status: PaymentStatus.CANCELLED },
  });

  return NextResponse.json({ payment: updated });
}

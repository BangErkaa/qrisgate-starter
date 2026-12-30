import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { PaymentStatus } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  createDynamicPayment,
  expireStalePayments,
  PaymentError,
} from "@/lib/reconciler";

const createSchema = z.object({
  reference: z.string().min(1).max(80),
  amount: z.number().int().min(100).max(10_000_000),
  gatewayId: z.string().optional(),
  expiresInMinutes: z.number().int().min(2).max(60).optional(),
});

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await expireStalePayments();

  const statusParam = request.nextUrl.searchParams.get("status")?.toUpperCase();
  const query = request.nextUrl.searchParams.get("q")?.trim();

  const validStatuses = new Set<string>(Object.values(PaymentStatus));
  const statusFilter =
    statusParam && validStatuses.has(statusParam)
      ? (statusParam as PaymentStatus)
      : undefined;

  const payments = await prisma.payment.findMany({
    where: {
      userId: user.id,
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(query
        ? {
            OR: [
              { reference: { contains: query, mode: "insensitive" } },
              { id: { contains: query, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      gateway: {
        select: { id: true, name: true, provider: true, subProvider: true, merchantName: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ payments });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
        { status: 400 }
      );
    }

    const { payment, created } = await createDynamicPayment({
      userId: user.id,
      reference: parsed.data.reference,
      amount: parsed.data.amount,
      gatewayId: parsed.data.gatewayId,
      expiresInMinutes: parsed.data.expiresInMinutes,
    });

    const full = await prisma.payment.findUnique({
      where: { id: payment.id },
      include: {
        gateway: {
          select: { id: true, name: true, provider: true, subProvider: true, merchantName: true },
        },
      },
    });

    return NextResponse.json(
      { payment: full, created },
      { status: created ? 201 : 200 }
    );
  } catch (err) {
    if (err instanceof PaymentError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.statusCode });
    }
    console.error("POST /api/console/payments error:", err);
    return NextResponse.json(
      { error: "Gagal membuat pembayaran QRIS." },
      { status: 500 }
    );
  }
}

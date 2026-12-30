import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { authenticateApiKey } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createDynamicPayment, PaymentError } from "@/lib/reconciler";

const createPaymentSchema = z.object({
  reference: z.string().min(1).max(80).optional(),
  ref_id: z.string().min(1).max(80).optional(),
  amount: z.number().int().min(100).max(10_000_000),
  gateway_id: z.string().optional(),
  expires_in_minutes: z.number().int().min(2).max(60).optional(),
});

export async function POST(request: NextRequest) {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return NextResponse.json(
      {
        success: false,
        code: "UNAUTHORIZED",
        error: "API key tidak valid atau tidak disertakan. Gunakan header Authorization: Bearer <API_KEY> atau X-API-Key.",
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

  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        code: "VALIDATION_ERROR",
        error: parsed.error.issues[0]?.message ?? "Parameter request tidak valid.",
      },
      { status: 400 }
    );
  }

  const reference = parsed.data.reference ?? parsed.data.ref_id;
  if (!reference) {
    return NextResponse.json(
      {
        success: false,
        code: "MISSING_REFERENCE",
        error: "Field reference (atau ref_id) wajib diisi.",
      },
      { status: 400 }
    );
  }

  try {
    const { payment, created } = await createDynamicPayment({
      userId: auth.user.id,
      reference,
      amount: parsed.data.amount,
      gatewayId: parsed.data.gateway_id,
      expiresInMinutes: parsed.data.expires_in_minutes,
    });

    const qrDataUrl = await QRCode.toDataURL(payment.qrisString, {
      margin: 2,
      width: 360,
      errorCorrectionLevel: "M",
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: payment.id,
          reference: payment.reference,
          amount: payment.baseAmount,
          unique_code: payment.uniqueCode,
          pay_amount: payment.payAmount,
          status: payment.status.toLowerCase(),
          qris: payment.qrisString,
          qr_image_data_url: qrDataUrl,
          gateway_id: payment.gatewayId,
          expires_at: payment.expiresAt.toISOString(),
          paid_at: payment.paidAt?.toISOString() ?? null,
          created_at: payment.createdAt.toISOString(),
        },
      },
      { status: created ? 201 : 200 }
    );
  } catch (err) {
    if (err instanceof PaymentError) {
      return NextResponse.json(
        { success: false, code: err.code, error: err.message },
        { status: err.statusCode }
      );
    }
    console.error("POST /api/v1/payments error:", err);
    return NextResponse.json(
      {
        success: false,
        code: "INTERNAL_ERROR",
        error: "Gagal membuat pembayaran QRIS.",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const auth = await authenticateApiKey(request);
  if (!auth) {
    return NextResponse.json(
      { success: false, code: "UNAUTHORIZED", error: "API key tidak valid." },
      { status: 401 }
    );
  }

  const limitParam = Number(request.nextUrl.searchParams.get("limit") ?? 25);
  const limit = Math.max(1, Math.min(100, Number.isNaN(limitParam) ? 25 : limitParam));

  const payments = await prisma.payment.findMany({
    where: { userId: auth.user.id },
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  return NextResponse.json({
    success: true,
    data: payments.map((p) => ({
      id: p.id,
      reference: p.reference,
      amount: p.baseAmount,
      unique_code: p.uniqueCode,
      pay_amount: p.payAmount,
      status: p.status.toLowerCase(),
      expires_at: p.expiresAt.toISOString(),
      paid_at: p.paidAt?.toISOString() ?? null,
      created_at: p.createdAt.toISOString(),
    })),
  });
}

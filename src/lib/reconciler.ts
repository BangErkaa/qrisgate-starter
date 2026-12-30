import {
  LogLevel,
  MutationStatus,
  Payment,
  PaymentStatus,
  Prisma,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { convertStaticToDynamicQris } from "@/lib/qris";
import {
  attemptWebhookDelivery,
  enqueuePaymentPaidWebhook,
} from "@/lib/webhook";

export class PaymentError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "PaymentError";
  }
}

export interface CreatePaymentInput {
  userId: string;
  reference: string;
  amount: number;
  gatewayId?: string;
  expiresInMinutes?: number;
}

export interface CreatePaymentResult {
  payment: Payment;
  created: boolean;
}

export async function expireStalePayments(gatewayId?: string): Promise<number> {
  const result = await prisma.payment.updateMany({
    where: {
      status: PaymentStatus.PENDING,
      expiresAt: { lt: new Date() },
      ...(gatewayId ? { gatewayId } : {}),
    },
    data: {
      status: PaymentStatus.EXPIRED,
    },
  });
  return result.count;
}

export async function createDynamicPayment(
  input: CreatePaymentInput
): Promise<CreatePaymentResult> {
  const reference = input.reference.trim();
  const baseAmount = Math.trunc(input.amount);

  if (!/^[A-Za-z0-9._:-]{1,80}$/.test(reference)) {
    throw new PaymentError(
      400,
      "INVALID_REFERENCE",
      "Referensi harus 1-80 karakter (huruf, angka, titik, garis bawah, tanda hubung, titik dua)."
    );
  }

  if (!Number.isInteger(baseAmount) || baseAmount < 100 || baseAmount > 10_000_000) {
    throw new PaymentError(
      400,
      "INVALID_AMOUNT",
      "Nominal harus berupa bilangan bulat antara Rp100 hingga Rp10.000.000."
    );
  }

  // Check idempotency first before acquiring lock
  const existing = await prisma.payment.findUnique({
    where: {
      userId_reference: {
        userId: input.userId,
        reference,
      },
    },
  });

  if (existing) {
    if (existing.baseAmount !== baseAmount) {
      throw new PaymentError(
        409,
        "REFERENCE_CONFLICT",
        `Referensi "${reference}" sudah digunakan untuk nominal Rp${existing.baseAmount.toLocaleString("id-ID")}.`
      );
    }
    return { payment: existing, created: false };
  }

  // Resolve target gateway
  const gateway = input.gatewayId
    ? await prisma.gateway.findFirst({
        where: { id: input.gatewayId, userId: input.userId },
      })
    : await prisma.gateway.findFirst({
        where: { userId: input.userId, isActive: true },
        orderBy: { updatedAt: "desc" },
      });

  if (!gateway) {
    throw new PaymentError(
      409,
      "GATEWAY_NOT_READY",
      "Belum ada gateway aktif. Hubungkan dan aktifkan gateway di Dashboard terlebih dahulu."
    );
  }

  if (!gateway.staticQris) {
    throw new PaymentError(
      409,
      "QRIS_NOT_CONFIGURED",
      `Gateway "${gateway.name}" belum memiliki QRIS statis. Unggah atau tempel QRIS di halaman Gateway.`
    );
  }

  const expiryMinutes =
    input.expiresInMinutes ??
    Number(process.env.PAYMENT_EXPIRY_MINUTES ?? 15);
  const clampedExpiry = Math.max(2, Math.min(60, expiryMinutes));

  const createdPayment = await prisma.$transaction(async (tx) => {
    // Serialize unique code allocation per gateway to guarantee zero collisions
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${gateway.id}))`;

    // Double-check idempotency inside transaction
    const existingInside = await tx.payment.findUnique({
      where: {
        userId_reference: { userId: input.userId, reference },
      },
    });
    if (existingInside) {
      if (existingInside.baseAmount !== baseAmount) {
        throw new PaymentError(
          409,
          "REFERENCE_CONFLICT",
          `Referensi "${reference}" sudah digunakan untuk nominal lain.`
        );
      }
      return { payment: existingInside, created: false };
    }

    // Free expired unique codes immediately
    const now = new Date();
    await tx.payment.updateMany({
      where: {
        gatewayId: gateway.id,
        status: PaymentStatus.PENDING,
        expiresAt: { lt: now },
      },
      data: { status: PaymentStatus.EXPIRED },
    });

    // Collect all currently active payAmounts on this gateway
    const activePending = await tx.payment.findMany({
      where: {
        gatewayId: gateway.id,
        status: PaymentStatus.PENDING,
      },
      select: { payAmount: true },
    });

    const usedPayAmounts = new Set(activePending.map((p) => p.payAmount));
    const candidateCodes: number[] = [];
    for (let code = 1; code <= 99; code++) {
      if (!usedPayAmounts.has(baseAmount + code)) {
        candidateCodes.push(code);
      }
    }

    if (candidateCodes.length === 0) {
      throw new PaymentError(
        409,
        "UNIQUE_CODE_EXHAUSTED",
        "Semua 99 slot kode unik untuk nominal ini sedang terpakai. Tunggu beberapa menit hingga pesanan lama selesai atau kedaluwarsa."
      );
    }

    // Pick a random available code for unpredictability
    const uniqueCode =
      candidateCodes[Math.floor(Math.random() * candidateCodes.length)];
    const payAmount = baseAmount + uniqueCode;
    const qrisString = convertStaticToDynamicQris(gateway.staticQris!, payAmount);
    const expiresAt = new Date(now.getTime() + clampedExpiry * 60 * 1000);

    const payment = await tx.payment.create({
      data: {
        userId: input.userId,
        gatewayId: gateway.id,
        reference,
        baseAmount,
        uniqueCode,
        payAmount,
        qrisString,
        status: PaymentStatus.PENDING,
        expiresAt,
      },
    });

    await tx.gatewayLog.create({
      data: {
        userId: input.userId,
        gatewayId: gateway.id,
        level: LogLevel.INFO,
        event: "payment.created",
        message: `QRIS dibuat untuk ${reference} (Rp${payAmount.toLocaleString("id-ID")}, kode +${uniqueCode}).`,
      },
    });

    return { payment, created: true };
  });

  return createdPayment;
}

export interface IngestMutationInput {
  userId: string;
  gatewayId: string;
  provider: string;
  providerTxId: string;
  amount: number;
  rawTitle?: string | null;
  rawBody?: string | null;
  payerName?: string | null;
  sourceApp?: string | null;
  receivedAt?: Date;
}

export interface IngestMutationResult {
  deduplicated: boolean;
  matched: boolean;
  mutationId: string | null;
  paymentId: string | null;
  paymentReference: string | null;
  webhookDeliveryId: string | null;
}

/**
 * 3-Layer Database-Enforced Reconciliation Engine:
 * 1. Exact amount match (payAmount === incoming amount)
 * 2. Active QR time window (createdAt - 10s <= receivedAt <= expiresAt)
 * 3. DB-enforced single-claim (UNIQUE(gatewayId, providerTxId) + UNIQUE(matchedMutationId))
 */
export async function ingestAndReconcileMutation(
  input: IngestMutationInput
): Promise<IngestMutationResult> {
  const receivedAt = input.receivedAt ?? new Date();
  let matchedPaymentId: string | null = null;
  let matchedReference: string | null = null;
  let mutationId: string | null = null;

  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${input.gatewayId}))`;

      // Expire stale payments before matching
      await tx.payment.updateMany({
        where: {
          gatewayId: input.gatewayId,
          status: PaymentStatus.PENDING,
          expiresAt: { lt: receivedAt },
        },
        data: { status: PaymentStatus.EXPIRED },
      });

      // Layer 3a: Record mutation with DB unique constraint on (gatewayId, providerTxId)
      const mutation = await tx.incomingMutation.create({
        data: {
          userId: input.userId,
          gatewayId: input.gatewayId,
          provider: input.provider,
          providerTxId: input.providerTxId,
          amount: input.amount,
          rawTitle: input.rawTitle ?? null,
          rawBody: input.rawBody ?? null,
          payerName: input.payerName ?? null,
          sourceApp: input.sourceApp ?? null,
          receivedAt,
          status: MutationStatus.UNMATCHED,
        },
      });
      mutationId = mutation.id;

      // Layer 1 & 2: Exact nominal & active QR window (allow 10s clock skew)
      const clockSkewAllowance = new Date(receivedAt.getTime() + 10_000);
      const candidate = await tx.payment.findFirst({
        where: {
          gatewayId: input.gatewayId,
          status: PaymentStatus.PENDING,
          payAmount: input.amount,
          matchedMutationId: null,
          createdAt: { lte: clockSkewAllowance },
          expiresAt: { gte: receivedAt },
        },
        orderBy: { createdAt: "asc" },
      });

      if (!candidate) {
        await tx.gatewayLog.create({
          data: {
            userId: input.userId,
            gatewayId: input.gatewayId,
            level: LogLevel.WARN,
            event: "mutation.unmatched",
            message: `Mutasi masuk Rp${input.amount.toLocaleString("id-ID")} (${input.provider}) tidak cocok dengan pesanan PENDING aktif.`,
          },
        });
        return;
      }

      // Layer 3b: Atomic claim linking matchedMutationId (unique FK)
      await tx.payment.update({
        where: { id: candidate.id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: receivedAt,
          payerName: input.payerName ?? null,
          paymentSource: input.sourceApp ?? input.provider,
          matchedMutationId: mutation.id,
        },
      });

      await tx.incomingMutation.update({
        where: { id: mutation.id },
        data: { status: MutationStatus.MATCHED },
      });

      await tx.gatewayLog.create({
        data: {
          userId: input.userId,
          gatewayId: input.gatewayId,
          level: LogLevel.INFO,
          event: "payment.paid",
          message: `Pesanan ${candidate.reference} lunas Rp${input.amount.toLocaleString("id-ID")} via ${input.sourceApp ?? input.provider}.`,
        },
      });

      matchedPaymentId = candidate.id;
      matchedReference = candidate.reference;
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return {
        deduplicated: true,
        matched: false,
        mutationId: null,
        paymentId: null,
        paymentReference: null,
        webhookDeliveryId: null,
      };
    }
    throw err;
  }

  let webhookDeliveryId: string | null = null;
  if (matchedPaymentId) {
    webhookDeliveryId = await enqueuePaymentPaidWebhook(matchedPaymentId);
    if (webhookDeliveryId) {
      // Attempt immediate dispatch (errors are captured and scheduled for retry)
      await attemptWebhookDelivery(webhookDeliveryId);
    }
  }

  return {
    deduplicated: false,
    matched: Boolean(matchedPaymentId),
    mutationId,
    paymentId: matchedPaymentId,
    paymentReference: matchedReference,
    webhookDeliveryId,
  };
}

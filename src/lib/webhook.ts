import crypto from "crypto";
import { WebhookDeliveryStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { decryptSecret, signWebhookPayload } from "@/lib/crypto";
import { validateWebhookUrl } from "@/lib/ssrf";

// Exponential retry delays in seconds for attempts 1..5 (6 total tries)
const RETRY_DELAYS_SEC = [10, 30, 120, 600, 1800, 3600];

export interface PaymentPaidWebhookPayload {
  event_id: string;
  event: "payment.paid";
  created_at: string;
  data: {
    id: string;
    reference: string;
    amount: number;
    unique_code: number;
    pay_amount: number;
    status: "PAID";
    paid_at: string;
    payer_name: string | null;
    payment_source: string | null;
    gateway_id: string;
  };
}

export async function enqueuePaymentPaidWebhook(paymentId: string): Promise<string | null> {
  const payment = await prisma.payment.findUnique({
    where: { id: paymentId },
    include: {
      user: {
        include: { webhookConfig: true },
      },
    },
  });

  if (!payment || !payment.user.webhookConfig || !payment.user.webhookConfig.isActive) {
    return null;
  }

  const config = payment.user.webhookConfig;
  const eventId = `evt_${crypto.randomBytes(12).toString("hex")}`;

  const payload: PaymentPaidWebhookPayload = {
    event_id: eventId,
    event: "payment.paid",
    created_at: new Date().toISOString(),
    data: {
      id: payment.id,
      reference: payment.reference,
      amount: payment.baseAmount,
      unique_code: payment.uniqueCode,
      pay_amount: payment.payAmount,
      status: "PAID",
      paid_at: (payment.paidAt ?? new Date()).toISOString(),
      payer_name: payment.payerName,
      payment_source: payment.paymentSource,
      gateway_id: payment.gatewayId,
    },
  };

  const delivery = await prisma.webhookDelivery.create({
    data: {
      userId: payment.userId,
      paymentId: payment.id,
      eventId,
      eventType: "payment.paid",
      targetUrl: config.url,
      payloadJson: JSON.stringify(payload),
      status: WebhookDeliveryStatus.PENDING,
      attempts: 0,
      maxAttempts: 6,
      nextRetryAt: new Date(),
    },
  });

  return delivery.id;
}

export async function attemptWebhookDelivery(deliveryId: string): Promise<{
  delivered: boolean;
  httpStatus: number | null;
  error: string | null;
}> {
  const delivery = await prisma.webhookDelivery.findUnique({
    where: { id: deliveryId },
    include: {
      user: { include: { webhookConfig: true } },
    },
  });

  if (!delivery || !delivery.user.webhookConfig) {
    return { delivered: false, httpStatus: null, error: "Webhook config not found." };
  }

  const ssrf = await validateWebhookUrl(delivery.targetUrl);
  if (!ssrf.allowed) {
    await prisma.webhookDelivery.update({
      where: { id: delivery.id },
      data: {
        status: WebhookDeliveryStatus.FAILED,
        attempts: delivery.attempts + 1,
        lastError: ssrf.reason ?? "Blocked by SSRF Guard",
        nextRetryAt: null,
      },
    });
    return { delivered: false, httpStatus: null, error: ssrf.reason ?? "Blocked by SSRF Guard" };
  }

  const secret = decryptSecret(delivery.user.webhookConfig.encryptedSecret);
  const timestampSec = Math.floor(Date.now() / 1000);
  const rawBody = delivery.payloadJson;
  const signature = signWebhookPayload(secret, timestampSec, rawBody);

  const nextAttempt = delivery.attempts + 1;
  let httpStatus: number | null = null;
  let responseSnippet: string | null = null;
  let errorMsg: string | null = null;

  try {
    const response = await fetch(delivery.targetUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "QrisGate-Webhook/1.0",
        "X-QrisGate-Event": delivery.eventType,
        "X-QrisGate-Event-Id": delivery.eventId,
        "X-QrisGate-Timestamp": String(timestampSec),
        "X-QrisGate-Signature": signature,
      },
      body: rawBody,
      redirect: "manual", // SSRF protection: never follow redirects
      signal: AbortSignal.timeout(10_000),
    });

    httpStatus = response.status;
    const text = await response.text().catch(() => "");
    responseSnippet = text.slice(0, 500);

    if (response.status >= 200 && response.status < 300) {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: WebhookDeliveryStatus.DELIVERED,
          attempts: nextAttempt,
          lastHttpStatus: httpStatus,
          lastResponse: responseSnippet,
          lastError: null,
          nextRetryAt: null,
          deliveredAt: new Date(),
        },
      });
      return { delivered: true, httpStatus, error: null };
    }

    errorMsg =
      response.status >= 300 && response.status < 400
        ? `Redirect HTTP ${response.status} ditolak demi keamanan SSRF.`
        : `Endpoint membalas HTTP ${response.status}`;
  } catch (err) {
    errorMsg = err instanceof Error ? err.message : "Network error saat mengirim webhook.";
  }

  const exhausted = nextAttempt >= delivery.maxAttempts;
  const delaySec = RETRY_DELAYS_SEC[Math.min(nextAttempt - 1, RETRY_DELAYS_SEC.length - 1)];

  await prisma.webhookDelivery.update({
    where: { id: delivery.id },
    data: {
      status: exhausted ? WebhookDeliveryStatus.FAILED : WebhookDeliveryStatus.PENDING,
      attempts: nextAttempt,
      lastHttpStatus: httpStatus,
      lastResponse: responseSnippet,
      lastError: errorMsg,
      nextRetryAt: exhausted ? null : new Date(Date.now() + delaySec * 1000),
    },
  });

  return { delivered: false, httpStatus, error: errorMsg };
}

export async function dispatchDueWebhooks(limit = 20): Promise<number> {
  const due = await prisma.webhookDelivery.findMany({
    where: {
      status: WebhookDeliveryStatus.PENDING,
      nextRetryAt: { lte: new Date() },
    },
    orderBy: { nextRetryAt: "asc" },
    take: limit,
    select: { id: true },
  });

  for (const item of due) {
    await attemptWebhookDelivery(item.id);
  }
  return due.length;
}

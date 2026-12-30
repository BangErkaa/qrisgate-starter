import crypto from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decryptSecret, signWebhookPayload } from "@/lib/crypto";
import { validateWebhookUrl } from "@/lib/ssrf";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = await prisma.webhookConfig.findUnique({
    where: { userId: user.id },
  });
  if (!config) {
    return NextResponse.json(
      { error: "Simpan URL webhook terlebih dahulu sebelum mengirim uji coba." },
      { status: 400 }
    );
  }

  const ssrf = await validateWebhookUrl(config.url);
  if (!ssrf.allowed) {
    return NextResponse.json(
      { error: ssrf.reason ?? "URL ditolak oleh SSRF Guard." },
      { status: 400 }
    );
  }

  const secret = decryptSecret(config.encryptedSecret);
  const timestamp = Math.floor(Date.now() / 1000);
  const eventId = `evt_test_${crypto.randomBytes(8).toString("hex")}`;
  const payload = JSON.stringify({
    event_id: eventId,
    event: "payment.test",
    created_at: new Date().toISOString(),
    data: {
      id: "pay_test_example",
      reference: "TEST-PING-001",
      amount: 10000,
      unique_code: 81,
      pay_amount: 10081,
      status: "PAID",
    },
  });
  const signature = signWebhookPayload(secret, timestamp, payload);

  try {
    const res = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": "QrisGate-Webhook/1.0",
        "X-QrisGate-Event": "payment.test",
        "X-QrisGate-Event-Id": eventId,
        "X-QrisGate-Timestamp": String(timestamp),
        "X-QrisGate-Signature": signature,
      },
      body: payload,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });

    const text = await res.text().catch(() => "");
    return NextResponse.json({
      success: res.status >= 200 && res.status < 300,
      httpStatus: res.status,
      responseSnippet: text.slice(0, 300),
      eventId,
      signature,
    });
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "Gagal menghubungi URL webhook.",
      },
      { status: 502 }
    );
  }
}

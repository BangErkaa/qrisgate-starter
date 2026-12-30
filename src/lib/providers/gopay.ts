import crypto from "crypto";
import { GopayProvider, type SessionState, type StoredMerchant } from "merchantid";
import { Gateway, GatewayStatus, LogLevel } from "@prisma/client";
import { decryptSecret, encryptSecret } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import type { PolledMutation } from "@/lib/providers/registry";

export interface EncryptedGopayCredentials {
  version: 1;
  merchantId: string;
  merchantName: string;
  outletName?: string;
  phoneMasked?: string;
  session: SessionState;
}

interface PendingOtpChallenge {
  id: string;
  userId: string;
  phoneLocal: string;
  phoneMasked: string;
  countryCode: string;
  otpToken: string;
  deviceId: string;
  createdAt: number;
}

interface PendingMerchantSelection {
  id: string;
  userId: string;
  phoneMasked: string;
  session: SessionState;
  merchants: Array<{
    id: string;
    merchantName: string;
    outletName: string;
    qrString?: string;
  }>;
  createdAt: number;
}

const CHALLENGE_TTL_MS = 10 * 60 * 1000;

const globalGopayFlow = globalThis as unknown as {
  qrisgateGopayOtpChallenges?: Map<string, PendingOtpChallenge>;
  qrisgateGopaySelections?: Map<string, PendingMerchantSelection>;
};

function getOtpStore(): Map<string, PendingOtpChallenge> {
  if (!globalGopayFlow.qrisgateGopayOtpChallenges) {
    globalGopayFlow.qrisgateGopayOtpChallenges = new Map();
  }
  const now = Date.now();
  for (const [key, val] of globalGopayFlow.qrisgateGopayOtpChallenges) {
    if (now - val.createdAt > CHALLENGE_TTL_MS) {
      globalGopayFlow.qrisgateGopayOtpChallenges.delete(key);
    }
  }
  return globalGopayFlow.qrisgateGopayOtpChallenges;
}

function getSelectionStore(): Map<string, PendingMerchantSelection> {
  if (!globalGopayFlow.qrisgateGopaySelections) {
    globalGopayFlow.qrisgateGopaySelections = new Map();
  }
  const now = Date.now();
  for (const [key, val] of globalGopayFlow.qrisgateGopaySelections) {
    if (now - val.createdAt > CHALLENGE_TTL_MS) {
      globalGopayFlow.qrisgateGopaySelections.delete(key);
    }
  }
  return globalGopayFlow.qrisgateGopaySelections;
}

/**
 * Normalizes Indonesian phone input (0812..., +62812..., 62812..., 812...)
 * into { countryCode: "62", local: "812...", masked: "+62 812••••••89" }.
 */
export function normalizeIndonesianPhone(raw: string): {
  countryCode: string;
  local: string;
  masked: string;
} {
  const digits = raw.replace(/\D/g, "");
  let local = digits;
  if (local.startsWith("62")) {
    local = local.slice(2);
  } else if (local.startsWith("0")) {
    local = local.slice(1);
  }

  if (!/^8\d{7,12}$/.test(local)) {
    throw new Error(
      "Nomor HP tidak valid. Gunakan nomor Indonesia seperti 08123456789 atau +628123456789."
    );
  }

  const masked = `+62 ${local.slice(0, 3)}••••${local.slice(-2)}`;
  return { countryCode: "62", local, masked };
}

export async function startGopayOtpLogin(
  userId: string,
  rawPhone: string
): Promise<{ challengeId: string; phoneMasked: string }> {
  const { countryCode, local, masked } = normalizeIndonesianPhone(rawPhone);
  const deviceId = crypto.randomUUID();
  const gopay = new GopayProvider({ deviceId, requestTimeoutMs: 20_000 });

  const otpRes = await gopay.requestOtp(local, countryCode);
  const otpToken = otpRes.otpToken ?? "";
  if (!otpToken) {
    throw new Error(
      "GoPay Merchant tidak mengembalikan token OTP. Periksa nomor HP akun kasir dan coba lagi."
    );
  }

  const challengeId = `gpotp_${crypto.randomBytes(12).toString("hex")}`;
  getOtpStore().set(challengeId, {
    id: challengeId,
    userId,
    phoneLocal: local,
    phoneMasked: masked,
    countryCode,
    otpToken,
    deviceId,
    createdAt: Date.now(),
  });

  return { challengeId, phoneMasked: masked };
}

export async function verifyGopayOtpLogin(params: {
  userId: string;
  challengeId: string;
  otp: string;
}): Promise<{
  setupId: string;
  phoneMasked: string;
  merchants: Array<{
    id: string;
    merchantName: string;
    outletName: string;
    hasQris: boolean;
  }>;
}> {
  const challenge = getOtpStore().get(params.challengeId);
  if (!challenge || challenge.userId !== params.userId) {
    throw new Error(
      "Sesi OTP sudah kedaluwarsa atau tidak ditemukan. Silakan minta kode OTP ulang."
    );
  }

  const cleanOtp = params.otp.replace(/\D/g, "");
  if (cleanOtp.length < 4 || cleanOtp.length > 8) {
    throw new Error("Kode OTP harus berupa 4–8 digit angka.");
  }

  const gopay = new GopayProvider({
    deviceId: challenge.deviceId,
    requestTimeoutMs: 20_000,
  });

  await gopay.verifyOtp({
    otp: cleanOtp,
    otpToken: challenge.otpToken,
    phoneNumber: challenge.phoneLocal,
    countryCode: challenge.countryCode,
  });

  const session = gopay.exportSession();
  getOtpStore().delete(params.challengeId);

  let listed: StoredMerchant[] = [];
  try {
    listed = await gopay.listMerchants(20);
  } catch {
    // Fallback to resolveMerchantId if listMerchants fails on restricted cashier role
    const fallbackId = await gopay.resolveMerchantId();
    if (fallbackId) {
      const qris = await gopay.resolveStaticQris().catch(() => undefined);
      listed = [
        {
          id: fallbackId,
          merchantName: `GoPay Merchant ${fallbackId}`,
          outletName: "Outlet Utama",
          outlets: [],
          qrString: qris,
          raw: {},
        },
      ];
    }
  }

  const normalizedMerchants = listed.map((m) => ({
    id: m.id,
    merchantName: m.merchantName || `Merchant ${m.id}`,
    outletName: m.outletName || m.outlets[0]?.name || "Outlet Utama",
    qrString: m.qrString || m.outlets.find((o) => o.qrString)?.qrString,
  }));

  if (normalizedMerchants.length === 0) {
    throw new Error(
      "Login berhasil, tetapi tidak ada merchant/outlet yang terhubung dengan akun kasir ini."
    );
  }

  const setupId = `gpset_${crypto.randomBytes(12).toString("hex")}`;
  getSelectionStore().set(setupId, {
    id: setupId,
    userId: params.userId,
    phoneMasked: challenge.phoneMasked,
    session,
    merchants: normalizedMerchants,
    createdAt: Date.now(),
  });

  return {
    setupId,
    phoneMasked: challenge.phoneMasked,
    merchants: normalizedMerchants.map((m) => ({
      id: m.id,
      merchantName: m.merchantName,
      outletName: m.outletName,
      hasQris: Boolean(m.qrString),
    })),
  };
}

export function consumeGopaySelection(
  userId: string,
  setupId: string,
  merchantId: string
): {
  merchant: {
    id: string;
    merchantName: string;
    outletName: string;
    qrString?: string;
  };
  credentials: EncryptedGopayCredentials;
} {
  const selection = getSelectionStore().get(setupId);
  if (!selection || selection.userId !== userId) {
    throw new Error(
      "Sesi pemilihan outlet sudah kedaluwarsa. Silakan ulangi login OTP."
    );
  }

  const merchant = selection.merchants.find((m) => m.id === merchantId);
  if (!merchant) {
    throw new Error("Outlet merchant tidak ditemukan dalam daftar akun ini.");
  }

  getSelectionStore().delete(setupId);

  return {
    merchant,
    credentials: {
      version: 1,
      merchantId: merchant.id,
      merchantName: merchant.merchantName,
      outletName: merchant.outletName,
      phoneMasked: selection.phoneMasked,
      session: selection.session,
    },
  };
}

export function parseEncryptedGopayCredentials(
  encrypted: string | null
): EncryptedGopayCredentials | null {
  if (!encrypted) return null;
  try {
    const parsed = JSON.parse(decryptSecret(encrypted)) as Partial<EncryptedGopayCredentials>;
    if (
      parsed.merchantId &&
      parsed.session &&
      parsed.session.tokens?.accessToken &&
      parsed.session.tokens?.refreshToken
    ) {
      return {
        version: 1,
        merchantId: parsed.merchantId,
        merchantName: parsed.merchantName ?? parsed.merchantId,
        outletName: parsed.outletName,
        phoneMasked: parsed.phoneMasked,
        session: parsed.session,
      };
    }
    return null;
  } catch {
    return null;
  }
}

const FAILED_TX_STATUSES = new Set([
  "failed",
  "deny",
  "denied",
  "cancel",
  "cancelled",
  "canceled",
  "expire",
  "expired",
  "refund",
  "refunded",
  "void",
]);

/**
 * Polls recent settled/incoming QRIS transactions from GoPay Merchant (GoBiz)
 * using the gateway's encrypted cashier session, automatically persisting any
 * refreshed OAuth tokens back to PostgreSQL.
 */
export async function fetchGopayGatewayMutations(
  gateway: Gateway,
  lookbackMinutes = 90
): Promise<PolledMutation[]> {
  const creds = parseEncryptedGopayCredentials(gateway.encryptedCredentials);
  if (!creds) {
    return [];
  }

  const gopay = new GopayProvider({
    merchantId: creds.merchantId,
    session: creds.session,
    staticQris: gateway.staticQris ?? undefined,
    requestTimeoutMs: 15_000,
    onTokenRefreshed: async (newSession: SessionState) => {
      const updatedCreds: EncryptedGopayCredentials = {
        ...creds,
        session: newSession,
      };
      await prisma.gateway.update({
        where: { id: gateway.id },
        data: {
          encryptedCredentials: encryptSecret(JSON.stringify(updatedCreds)),
          lastHeartbeatAt: new Date(),
          status: gateway.staticQris ? GatewayStatus.READY : GatewayStatus.NEEDS_QRIS,
        },
      });
    },
  });

  const endTime = new Date();
  const startTime = new Date(endTime.getTime() - lookbackMinutes * 60 * 1000);

  try {
    const txs = await gopay.transactions.list(creds.merchantId, {
      startTime,
      endTime,
      size: 50,
    });

    await prisma.gateway.update({
      where: { id: gateway.id },
      data: {
        lastHeartbeatAt: new Date(),
        status: gateway.staticQris ? GatewayStatus.READY : GatewayStatus.NEEDS_QRIS,
      },
    });

    const mutations: PolledMutation[] = [];
    for (const tx of txs) {
      const statusLower = (tx.status ?? "").toLowerCase();
      if (FAILED_TX_STATUSES.has(statusLower)) {
        continue;
      }

      // merchantid TransactionClient already converts GoBiz minor units (sen) to exact Rupiah
      const amount = tx.grossAmount;
      if (!Number.isInteger(amount) || amount <= 0) {
        continue;
      }

      const parsedTime = tx.transactionTime ? new Date(tx.transactionTime) : new Date();
      const receivedAt = Number.isNaN(parsedTime.getTime()) ? new Date() : parsedTime;

      mutations.push({
        providerTxId: `gobiz_${tx.id || tx.orderId}`,
        amount,
        receivedAt,
        payerName: null,
        sourceApp: tx.transactionSource || tx.paymentType || "GOPAY_QRIS",
        rawBody: `GoPay Merchant (${creds.merchantId}) · ${tx.paymentType || "QRIS"} · Rp ${amount.toLocaleString("id-ID")} · status=${tx.status}`,
      });
    }

    return mutations;
  } catch (err) {
    const errCode = (err as { code?: string })?.code;
    const errMsg = err instanceof Error ? err.message : "Gagal membaca mutasi GoPay Merchant.";

    if (errCode === "AUTH_FAILED" || errCode === "AUTH_REQUIRED") {
      await prisma.gateway.update({
        where: { id: gateway.id },
        data: { status: GatewayStatus.SESSION_EXPIRED },
      });
      await prisma.gatewayLog.create({
        data: {
          userId: gateway.userId,
          gatewayId: gateway.id,
          level: LogLevel.ERROR,
          event: "gopay.session_expired",
          message: `Sesi akun kasir GoPay Merchant kedaluwarsa (${errMsg}). Silakan login OTP ulang di menu Gateway.`,
        },
      });
    } else {
      await prisma.gatewayLog.create({
        data: {
          userId: gateway.userId,
          gatewayId: gateway.id,
          level: LogLevel.WARN,
          event: "gopay.poll_error",
          message: `Gagal menarik mutasi GoPay Merchant: ${errMsg}`,
        },
      });
    }
    throw err;
  }
}

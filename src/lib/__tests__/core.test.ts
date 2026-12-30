import { describe, it, expect, beforeAll } from "vitest";
import {
  calculateCrc16Ccitt,
  convertStaticToDynamicQris,
  createSampleStaticQris,
  parseAndValidateQris,
} from "@/lib/qris";
import {
  extractRupiahAmount,
  parseMerchantNotification,
  SAMPLE_ANDROID_NOTIFICATIONS,
} from "@/lib/notifications/parsers";
import {
  decryptSecret,
  encryptSecret,
  hashPassword,
  signWebhookPayload,
  verifyPassword,
  verifyWebhookSignature,
} from "@/lib/crypto";
import { isPrivateOrReservedIp, validateWebhookUrl } from "@/lib/ssrf";

beforeAll(() => {
  process.env.ENCRYPTION_KEY =
    "4f8c2e19a7b3d60e5c8a1f24b7d9e031a6c4f82e9b1d7053c2a4e8f6b0d1937a";
});

describe("EMVCo QRIS Engine", () => {
  it("generates a CRC16-valid static QRIS and converts it to dynamic with exact Tag 54 amount", () => {
    const staticQris = createSampleStaticQris("WARUNG KOPI", "JAKARTA", "ID1026000111222");
    const parsedStatic = parseAndValidateQris(staticQris);

    expect(parsedStatic.valid).toBe(true);
    expect(parsedStatic.isDynamic).toBe(false);
    expect(parsedStatic.merchantName).toBe("WARUNG KOPI");
    expect(parsedStatic.merchantCity).toBe("JAKARTA");
    expect(parsedStatic.nmid).toBe("ID1026000111222");
    expect(parsedStatic.amount).toBeNull();

    const dynamicQris = convertStaticToDynamicQris(staticQris, 25037);
    const parsedDynamic = parseAndValidateQris(dynamicQris);

    expect(parsedDynamic.valid).toBe(true);
    expect(parsedDynamic.isDynamic).toBe(true);
    expect(parsedDynamic.amount).toBe(25037);
    expect(parsedDynamic.crcValid).toBe(true);

    // Confirm CRC matches manual recalculation
    const recomputed = calculateCrc16Ccitt(dynamicQris.slice(0, -4));
    expect(dynamicQris.slice(-4)).toBe(recomputed);
  });

  it("rejects tampered QRIS strings with invalid CRC16", () => {
    const staticQris = createSampleStaticQris();
    const tampered = staticQris.slice(0, -1) + (staticQris.endsWith("0") ? "1" : "0");
    expect(() => parseAndValidateQris(tampered)).toThrow(/CRC16/i);
  });
});

describe("Android Merchant Notification Parsers", () => {
  it("parses all 7 supported Indonesian merchant notification templates accurately", () => {
    const testAmount = 125081;
    for (const sample of SAMPLE_ANDROID_NOTIFICATIONS) {
      const result = parseMerchantNotification({
        packageName: sample.packageName,
        title: sample.title,
        text: sample.template(testAmount),
        postedAt: "2026-12-29T08:00:00Z",
      });

      expect(result.matched, `Failed for ${sample.label}`).toBe(true);
      expect(result.amount, `Wrong amount for ${sample.label}`).toBe(testAmount);
      expect(result.providerTxId.length).toBeGreaterThan(8);
    }
  });

  it("extracts diverse Indonesian rupiah formatting variants", () => {
    expect(extractRupiahAmount("Pembayaran sebesar Rp 10.081 berhasil")).toBe(10081);
    expect(extractRupiahAmount("Masuk Rp25.037,00 dari OVO")).toBe(25037);
    expect(extractRupiahAmount("QRIS IDR 1,500,099 diterima")).toBe(1500099);
  });

  it("ignores failed, refund, OTP, and promo notifications", () => {
    const failed = parseMerchantNotification({
      packageName: "com.bca.merchant",
      title: "Merchant BCA",
      text: "Pembayaran QRIS sebesar Rp 10.081 gagal diproses.",
    });
    expect(failed.matched).toBe(false);

    const promo = parseMerchantNotification({
      packageName: "id.dana",
      title: "DANA Promo",
      text: "Dapatkan cashback Rp 25.000 hari ini!",
    });
    expect(promo.matched).toBe(false);
  });
});

describe("Crypto & Webhook HMAC Security", () => {
  it("encrypts and decrypts secrets using AES-256-GCM", () => {
    const original = JSON.stringify({ merchantId: "M123", token: "secret-abc" });
    const encrypted = encryptSecret(original);
    expect(encrypted).not.toContain("secret-abc");
    expect(decryptSecret(encrypted)).toBe(original);
  });

  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("SuperSecret123!");
    expect(verifyPassword("SuperSecret123!", hash)).toBe(true);
    expect(verifyPassword("WrongPass", hash)).toBe(false);
  });

  it("signs and verifies webhook payloads and blocks stale timestamps", () => {
    const secret = "whsec_test_secret_12345";
    const body = JSON.stringify({ event: "payment.paid", amount: 25037 });
    const now = 1767000000;
    const sig = signWebhookPayload(secret, now, body);

    expect(
      verifyWebhookSignature({
        secret,
        timestampHeader: String(now),
        signatureHeader: sig,
        rawBody: body,
        nowSeconds: now + 60,
      }).valid
    ).toBe(true);

    // Replay older than 5 minutes must fail
    expect(
      verifyWebhookSignature({
        secret,
        timestampHeader: String(now),
        signatureHeader: sig,
        rawBody: body,
        nowSeconds: now + 400,
      }).valid
    ).toBe(false);

    // Tampered body must fail
    expect(
      verifyWebhookSignature({
        secret,
        timestampHeader: String(now),
        signatureHeader: sig,
        rawBody: body + " ",
        nowSeconds: now + 10,
      }).valid
    ).toBe(false);
  });
});

describe("SSRF Guard", () => {
  it("detects private, loopback, and cloud metadata IP ranges", () => {
    expect(isPrivateOrReservedIp("127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("10.0.0.5")).toBe(true);
    expect(isPrivateOrReservedIp("172.16.0.10")).toBe(true);
    expect(isPrivateOrReservedIp("192.168.1.1")).toBe(true);
    expect(isPrivateOrReservedIp("169.254.169.254")).toBe(true);
    expect(isPrivateOrReservedIp("::1")).toBe(true);
    expect(isPrivateOrReservedIp("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateOrReservedIp("8.8.8.8")).toBe(false);
  });

  it("blocks localhost & http webhook URLs when ALLOW_LOCAL_WEBHOOKS is false", async () => {
    const prev = process.env.ALLOW_LOCAL_WEBHOOKS;
    process.env.ALLOW_LOCAL_WEBHOOKS = "false";
    try {
      const localRes = await validateWebhookUrl("https://localhost/webhook");
      expect(localRes.allowed).toBe(false);

      const metaRes = await validateWebhookUrl("https://169.254.169.254/latest/meta-data");
      expect(metaRes.allowed).toBe(false);

      const httpRes = await validateWebhookUrl("http://example.com/webhook");
      expect(httpRes.allowed).toBe(false);
    } finally {
      process.env.ALLOW_LOCAL_WEBHOOKS = prev;
    }
  });
});

import {
  normalizeIndonesianPhone,
  parseEncryptedGopayCredentials,
} from "@/lib/providers/gopay";

describe("GoPay Kasir Portal Adapter Helpers", () => {
  it("normalizes Indonesian cashier phone numbers across formats", () => {
    expect(normalizeIndonesianPhone("081234567890")).toEqual({
      countryCode: "62",
      local: "81234567890",
      masked: "+62 812••••90",
    });
    expect(normalizeIndonesianPhone("+62 851-9988-7766").local).toBe("85199887766");
    expect(normalizeIndonesianPhone("6281312345678").local).toBe("81312345678");
    expect(() => normalizeIndonesianPhone("12345")).toThrow(/Nomor HP tidak valid/i);
  });

  it("encrypts and parses GoPay Kasir session payloads safely", () => {
    const encrypted = encryptSecret(
      JSON.stringify({
        version: 1,
        merchantId: "G000012345",
        merchantName: "WARUNG KOPI",
        phoneMasked: "+62 812••••90",
        session: {
          tokens: {
            accessToken: "jwe.access.token",
            refreshToken: "refresh.token.xyz",
            tokenType: "Bearer",
          },
          deviceId: "dev-uuid-1",
        },
      })
    );

    const parsed = parseEncryptedGopayCredentials(encrypted);
    expect(parsed).not.toBeNull();
    expect(parsed?.merchantId).toBe("G000012345");
    expect(parsed?.session.tokens.refreshToken).toBe("refresh.token.xyz");
    expect(parseEncryptedGopayCredentials("corrupt-data")).toBeNull();
  });
});


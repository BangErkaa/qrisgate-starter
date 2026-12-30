import crypto from "crypto";

export interface RawNotificationPayload {
  packageName?: string;
  title?: string;
  text: string;
  postedAt?: string | number | Date;
  txId?: string;
}

export interface ParsedPaymentNotification {
  matched: boolean;
  provider: string;
  amount: number | null;
  payerName: string | null;
  sourceApp: string | null;
  providerTxId: string;
  reason?: string;
}

const REJECT_KEYWORDS = [
  "gagal",
  "failed",
  "dibatalkan",
  "cancelled",
  "refund",
  "pengembalian",
  "transfer keluar",
  "penarikan",
  "tarik saldo",
  "settlement",
  "pencairan",
  "promo",
  "cashback",
  "voucher",
  "otp",
  "kode verifikasi",
];

const CREDIT_KEYWORDS = [
  "pembayaran",
  "qris",
  "masuk",
  "diterima",
  "menerima",
  "berhasil",
  "sukses",
  "purchase",
  "transaksi sebesar",
  "payment",
  "received",
];

const PACKAGE_PROVIDER_MAP: Record<string, string> = {
  "com.bca.merchant": "BCA_MERCHANT",
  "id.co.bca.merchant": "BCA_MERCHANT",
  "id.dana": "DANA_BISNIS",
  "id.bmri.livinmerchant": "LIVIN_MERCHANT",
  "id.co.bni.merchant": "BNI_MERCHANT",
  "src.com.bni.merchant": "BNI_MERCHANT",
  "id.co.bri.merchant": "BRI_MERCHANT",
  "id.co.bri.brimo.merchant": "BRI_MERCHANT",
  "com.gojek.gobiz": "GOPAY_MERCHANT",
  "com.gojek.resto": "GOPAY_MERCHANT",
  "com.gojek.gopaymerchant": "GOPAY_MERCHANT",
  "com.shopee.partner.id": "SHOPEEPAY_PARTNER",
  "com.shopee.merchant": "SHOPEEPAY_PARTNER",
};

/**
 * Extracts Indonesian Rupiah integer amount from merchant notification text.
 * Handles formats like:
 * - "Rp 10.081"
 * - "Rp10.081,00"
 * - "Rp 1.250.099.00"
 * - "IDR 25,037"
 * - "sebesar 10.081"
 */
export function extractRupiahAmount(text: string): number | null {
  const currencyRegex =
    /(?:Rp\.?|IDR)\s*([0-9]{1,3}(?:[.,][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{2}))?(?![0-9])/i;
  const match = text.match(currencyRegex);
  if (!match) {
    return null;
  }

  const rawInteger = match[1];
  const digitsOnly = rawInteger.replace(/[.,]/g, "");
  const amount = Number.parseInt(digitsOnly, 10);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }
  return amount;
}

function extractPayerOrSource(text: string): {
  payerName: string | null;
  sourceApp: string | null;
} {
  // e.g. "... dari GOPAY" or "... dari A*** S***" or "... oleh BUDI SANTOSO"
  const fromMatch = text.match(
    /(?:dari|oleh|from)\s+([A-Za-z0-9*._'\- ]{2,40}?)(?:\s*(?:\.|,|pada|melalui|via|di|dengan|sebesar|\(|$))/i
  );
  const extracted = fromMatch?.[1]?.trim() ?? null;

  const knownApps = [
    "GOPAY",
    "OVO",
    "DANA",
    "SHOPEEPAY",
    "LINKAJA",
    "BCA",
    "MANDIRI",
    "BRI",
    "BNI",
    "SEABANK",
    "JAGO",
    "LIVIN",
    "BRIMO",
  ];

  if (extracted) {
    const upper = extracted.toUpperCase();
    const matchedApp = knownApps.find((app) => upper.includes(app));
    if (matchedApp && upper.length <= 16) {
      return { payerName: null, sourceApp: extracted };
    }
    return { payerName: extracted, sourceApp: matchedApp ?? null };
  }

  return { payerName: null, sourceApp: null };
}

function detectProvider(packageName?: string, combinedText?: string): string {
  if (packageName) {
    const normalizedPkg = packageName.trim().toLowerCase();
    if (PACKAGE_PROVIDER_MAP[normalizedPkg]) {
      return PACKAGE_PROVIDER_MAP[normalizedPkg];
    }
  }

  const lower = (combinedText ?? "").toLowerCase();
  if (lower.includes("merchant bca") || lower.includes("bca")) return "BCA_MERCHANT";
  if (lower.includes("dana")) return "DANA_BISNIS";
  if (lower.includes("livin") || lower.includes("mandiri")) return "LIVIN_MERCHANT";
  if (lower.includes("bni")) return "BNI_MERCHANT";
  if (lower.includes("bri") || lower.includes("purchase")) return "BRI_MERCHANT";
  if (lower.includes("gopay") || lower.includes("gobiz")) return "GOPAY_MERCHANT";
  if (lower.includes("shopee")) return "SHOPEEPAY_PARTNER";
  return "ANDROID_GENERIC";
}

function buildDeterministicTxId(
  provider: string,
  amount: number,
  combined: string,
  postedAt?: string | number | Date
): string {
  const tsBucket = postedAt
    ? Math.floor(new Date(postedAt).getTime() / 1000)
    : Math.floor(Date.now() / 1000);
  const digest = crypto
    .createHash("sha256")
    .update(`${provider}|${amount}|${combined.trim()}|${tsBucket}`)
    .digest("hex")
    .slice(0, 20);
  return `notif_${provider.toLowerCase()}_${digest}`;
}

export function parseMerchantNotification(
  payload: RawNotificationPayload
): ParsedPaymentNotification {
  const title = (payload.title ?? "").trim();
  const text = (payload.text ?? "").trim();
  const combined = `${title} ${text}`.trim();
  const lower = combined.toLowerCase();

  const provider = detectProvider(payload.packageName, combined);

  if (!combined) {
    return {
      matched: false,
      provider,
      amount: null,
      payerName: null,
      sourceApp: null,
      providerTxId: payload.txId ?? "",
      reason: "Isi notifikasi kosong.",
    };
  }

  for (const rejectWord of REJECT_KEYWORDS) {
    if (lower.includes(rejectWord)) {
      return {
        matched: false,
        provider,
        amount: null,
        payerName: null,
        sourceApp: null,
        providerTxId: payload.txId ?? "",
        reason: `Notifikasi diabaikan karena mengandung kata kunci non-pembayaran (${rejectWord}).`,
      };
    }
  }

  const hasCreditKeyword = CREDIT_KEYWORDS.some((kw) => lower.includes(kw));
  if (!hasCreditKeyword) {
    return {
      matched: false,
      provider,
      amount: null,
      payerName: null,
      sourceApp: null,
      providerTxId: payload.txId ?? "",
      reason: "Notifikasi tidak mengandung pola pembayaran masuk.",
    };
  }

  const amount = extractRupiahAmount(combined);
  if (!amount) {
    return {
      matched: false,
      provider,
      amount: null,
      payerName: null,
      sourceApp: null,
      providerTxId: payload.txId ?? "",
      reason: "Nominal Rupiah tidak ditemukan dalam notifikasi.",
    };
  }

  const { payerName, sourceApp } = extractPayerOrSource(combined);

  // Extract explicit reference/RRN if present in notification
  const rrnMatch = combined.match(/(?:RRN|REF|ID|TRX)[:#\s]*([A-Za-z0-9\-]{6,32})/i);
  const providerTxId =
    payload.txId?.trim() ||
    (rrnMatch ? `${provider.toLowerCase()}_${rrnMatch[1]}` : null) ||
    buildDeterministicTxId(provider, amount, combined, payload.postedAt);

  return {
    matched: true,
    provider,
    amount,
    payerName,
    sourceApp,
    providerTxId,
  };
}

export const SAMPLE_ANDROID_NOTIFICATIONS = [
  {
    label: "BCA Merchant",
    packageName: "com.bca.merchant",
    title: "Merchant BCA",
    template: (amount: number) =>
      `Anda telah menerima pembayaran QRIS sebesar Rp ${amount.toLocaleString("id-ID")} dari GOPAY.`,
  },
  {
    label: "DANA Bisnis",
    packageName: "id.dana",
    title: "Pembayaran Masuk",
    template: (amount: number) =>
      `Pembayaran Masuk Rp${amount.toLocaleString("id-ID")} via QRIS dari BUDI SANTOSO`,
  },
  {
    label: "Livin' Merchant (Mandiri)",
    packageName: "id.bmri.livinmerchant",
    title: "Livin' Merchant",
    template: (amount: number) =>
      `Pembayaran QRIS sebesar Rp ${amount.toLocaleString("id-ID")} berhasil diterima dari A*** S***`,
  },
  {
    label: "BNI Merchant",
    packageName: "id.co.bni.merchant",
    title: "BNI Merchant",
    template: (amount: number) =>
      `Transaksi Sebesar Rp ${amount.toLocaleString("id-ID")} telah berhasil diterima via QRIS.`,
  },
  {
    label: "BRI Merchant",
    packageName: "id.co.bri.merchant",
    title: "BRI Merchant",
    template: (amount: number) =>
      `Jenis Transaksi PURCHASE Rp ${amount.toLocaleString("id-ID")} SUKSES.`,
  },
  {
    label: "GoPay Merchant (GoBiz)",
    packageName: "com.gojek.gobiz",
    title: "GoPay Merchant",
    template: (amount: number) =>
      `Pembayaran QRIS sebesar Rp${amount.toLocaleString("id-ID")} berhasil diterima dari OVO.`,
  },
  {
    label: "ShopeePay Partner",
    packageName: "com.shopee.partner.id",
    title: "Shopee Partner",
    template: (amount: number) =>
      `Kamu menerima pembayaran QRIS sebesar Rp ${amount.toLocaleString("id-ID")} dari DANA.`,
  },
] as const;

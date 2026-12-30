import { Gateway, GatewayProvider } from "@prisma/client";
import { decryptSecret } from "@/lib/crypto";
import {
  fetchGopayGatewayMutations,
  parseEncryptedGopayCredentials,
} from "@/lib/providers/gopay";

export interface PolledMutation {
  providerTxId: string;
  amount: number;
  receivedAt: Date;
  payerName?: string | null;
  sourceApp?: string | null;
  rawBody?: string;
}

export interface ProviderHealthResult {
  healthy: boolean;
  mode: "push" | "poll" | "simulator";
  message: string;
  lastHeartbeatAt?: Date | null;
}

export interface PaymentProviderAdapter {
  readonly provider: GatewayProvider;
  readonly displayName: string;
  readonly detectionMode: "push" | "poll" | "simulator";
  checkHealth(gateway: Gateway): Promise<ProviderHealthResult>;
  fetchRecentMutations(gateway: Gateway): Promise<PolledMutation[]>;
}

class AndroidNotifyAdapter implements PaymentProviderAdapter {
  readonly provider = GatewayProvider.ANDROID_NOTIFY;
  readonly displayName = "Notifikasi HP Android";
  readonly detectionMode = "push" as const;

  async checkHealth(gateway: Gateway): Promise<ProviderHealthResult> {
    if (!gateway.staticQris) {
      return {
        healthy: false,
        mode: "push",
        message: "QRIS statis belum dikonfigurasi.",
      };
    }
    if (!gateway.deviceKeyHash) {
      return {
        healthy: false,
        mode: "push",
        message: "Device Key Android belum dibuat.",
      };
    }
    if (!gateway.lastHeartbeatAt) {
      return {
        healthy: true,
        mode: "push",
        message: "Siap menerima notifikasi (menunggu heartbeat pertama dari HP).",
        lastHeartbeatAt: null,
      };
    }
    const ageMs = Date.now() - gateway.lastHeartbeatAt.getTime();
    const isOnline = ageMs < 5 * 60 * 1000;
    return {
      healthy: isOnline,
      mode: "push",
      message: isOnline
        ? "HP kasir terhubung dan online."
        : "Heartbeat HP terakhir lebih dari 5 menit lalu. Periksa koneksi & penghemat baterai.",
      lastHeartbeatAt: gateway.lastHeartbeatAt,
    };
  }

  async fetchRecentMutations(): Promise<PolledMutation[]> {
    // Push-based: mutations arrive directly at POST /api/v1/ingest/notification
    return [];
  }
}

class SimulatorAdapter implements PaymentProviderAdapter {
  readonly provider = GatewayProvider.SIMULATOR;
  readonly displayName = "Simulator Lokal (Testing)";
  readonly detectionMode = "simulator" as const;

  async checkHealth(gateway: Gateway): Promise<ProviderHealthResult> {
    return {
      healthy: Boolean(gateway.staticQris),
      mode: "simulator",
      message: gateway.staticQris
        ? "Mode simulator aktif. Gunakan tombol simulasi pembayaran di dashboard atau API."
        : "Simpan QRIS statis contoh untuk mulai simulasi.",
    };
  }

  async fetchRecentMutations(): Promise<PolledMutation[]> {
    return [];
  }
}

/**
 * GoPay Merchant (GoBiz) Portal Adapter — supports cashier OTP login,
 * AES-256-GCM encrypted session storage, automatic token refresh, and live polling.
 */
class GoPayPortalAdapter implements PaymentProviderAdapter {
  readonly provider = GatewayProvider.GOPAY_PORTAL;
  readonly displayName = "GoPay Merchant (Akun Kasir · Tanpa HP)";
  readonly detectionMode = "poll" as const;

  async checkHealth(gateway: Gateway): Promise<ProviderHealthResult> {
    if (!gateway.staticQris) {
      return { healthy: false, mode: "poll", message: "QRIS statis belum diatur." };
    }
    if (gateway.status === "SESSION_EXPIRED") {
      return {
        healthy: false,
        mode: "poll",
        message: "Sesi akun kasir GoPay kedaluwarsa. Login OTP ulang di menu Gateway.",
        lastHeartbeatAt: gateway.lastHeartbeatAt,
      };
    }
    const creds = parseEncryptedGopayCredentials(gateway.encryptedCredentials);
    if (!creds) {
      return {
        healthy: false,
        mode: "poll",
        message: "Belum login akun kasir GoPay Merchant. Gunakan wizard OTP di sebelah kanan.",
      };
    }
    return {
      healthy: true,
      mode: "poll",
      message: `Terhubung tanpa HP ke outlet ${creds.merchantName} (${creds.merchantId})${
        creds.phoneMasked ? ` · Kasir ${creds.phoneMasked}` : ""
      }.`,
      lastHeartbeatAt: gateway.lastHeartbeatAt,
    };
  }

  async fetchRecentMutations(gateway: Gateway): Promise<PolledMutation[]> {
    return fetchGopayGatewayMutations(gateway);
  }
}

/**
 * Modular portal adapter scaffold for ShopeePay Partner.
 */
class ShopeePayPortalAdapter implements PaymentProviderAdapter {
  readonly provider = GatewayProvider.SHOPEEPAY_PORTAL;
  readonly displayName = "ShopeePay Partner Portal (Modular Adapter)";
  readonly detectionMode = "poll" as const;

  async checkHealth(gateway: Gateway): Promise<ProviderHealthResult> {
    if (!gateway.staticQris) {
      return { healthy: false, mode: "poll", message: "QRIS statis belum diatur." };
    }
    if (!gateway.encryptedCredentials) {
      return {
        healthy: false,
        mode: "poll",
        message: "Sesi ShopeePay Partner belum disimpan (atau pakai jalur Notifikasi HP Android).",
      };
    }
    try {
      const creds = JSON.parse(decryptSecret(gateway.encryptedCredentials)) as {
        merchantId?: string;
        sessionCookie?: string;
      };
      return {
        healthy: Boolean(creds.merchantId && creds.sessionCookie),
        mode: "poll",
        message:
          creds.merchantId && creds.sessionCookie
            ? `Sesi terenkripsi tersimpan untuk Toko ${creds.merchantId}.`
            : "Data sesi belum lengkap (butuh merchantId & sessionCookie).",
      };
    } catch {
      return {
        healthy: false,
        mode: "poll",
        message: "Gagal mendekripsi kredensial tersimpan.",
      };
    }
  }

  async fetchRecentMutations(gateway: Gateway): Promise<PolledMutation[]> {
    if (!gateway.encryptedCredentials) return [];
    // Extension hook: implement authenticated polling against Shopee Partner endpoint if desired.
    return [];
  }
}

const ADAPTERS: Record<GatewayProvider, PaymentProviderAdapter> = {
  [GatewayProvider.ANDROID_NOTIFY]: new AndroidNotifyAdapter(),
  [GatewayProvider.SIMULATOR]: new SimulatorAdapter(),
  [GatewayProvider.GOPAY_PORTAL]: new GoPayPortalAdapter(),
  [GatewayProvider.SHOPEEPAY_PORTAL]: new ShopeePayPortalAdapter(),
};

export function getProviderAdapter(
  provider: GatewayProvider
): PaymentProviderAdapter {
  return ADAPTERS[provider];
}

export function listProviderAdapters(): PaymentProviderAdapter[] {
  return Object.values(ADAPTERS);
}

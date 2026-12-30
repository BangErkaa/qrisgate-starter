export function formatIdr(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

export function formatWibDateTime(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date) + " WIB";
}

export function formatRelativeTime(input: string | Date | null | undefined): string {
  if (!input) return "Belum pernah";
  const date = typeof input === "string" ? new Date(input) : input;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 10) return "Baru saja";
  if (diffSec < 60) return `${diffSec} dtk lalu`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} jam lalu`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay} hari lalu`;
}

export const SUB_PROVIDER_LABELS: Record<string, string> = {
  BCA_MERCHANT: "BCA Merchant",
  DANA_BISNIS: "DANA Bisnis",
  LIVIN_MERCHANT: "Livin' Merchant (Mandiri)",
  BNI_MERCHANT: "BNI Merchant",
  BRI_MERCHANT: "BRI Merchant",
  GOPAY_MERCHANT: "GoPay Merchant (GoBiz)",
  SHOPEEPAY_PARTNER: "ShopeePay Partner",
  GENERIC_QRIS: "QRIS Umum / Simulator",
};

export const PROVIDER_LABELS: Record<string, string> = {
  ANDROID_NOTIFY: "Notifikasi HP Android",
  SHOPEEPAY_PORTAL: "ShopeePay Portal (Adapter)",
  GOPAY_PORTAL: "GoPay Portal (Adapter)",
  SIMULATOR: "Simulator Lokal",
};

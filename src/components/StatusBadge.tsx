const STATUS_STYLES: Record<
  string,
  { bg: string; text: string; dot: string; label: string }
> = {
  PAID: {
    bg: "bg-[#E7F4EF] border-[#C6E5DA]",
    text: "text-[#0B5A43]",
    dot: "bg-[#0D6E52]",
    label: "Lunas",
  },
  DELIVERED: {
    bg: "bg-[#E7F4EF] border-[#C6E5DA]",
    text: "text-[#0B5A43]",
    dot: "bg-[#0D6E52]",
    label: "Terkirim",
  },
  MATCHED: {
    bg: "bg-[#E7F4EF] border-[#C6E5DA]",
    text: "text-[#0B5A43]",
    dot: "bg-[#0D6E52]",
    label: "Cocok",
  },
  READY: {
    bg: "bg-[#E7F4EF] border-[#C6E5DA]",
    text: "text-[#0B5A43]",
    dot: "bg-[#0D6E52]",
    label: "Aktif",
  },
  PENDING: {
    bg: "bg-[#FEF6E7] border-[#F4DFB4]",
    text: "text-[#8F530A]",
    dot: "bg-[#C77710]",
    label: "Menunggu",
  },
  NEEDS_QRIS: {
    bg: "bg-[#FEF6E7] border-[#F4DFB4]",
    text: "text-[#8F530A]",
    dot: "bg-[#C77710]",
    label: "Perlu QRIS",
  },
  SESSION_EXPIRED: {
    bg: "bg-[#FCEEEE] border-[#F5CDCD]",
    text: "text-[#9E2424]",
    dot: "bg-[#C53030]",
    label: "Sesi Habis",
  },
  UNMATCHED: {
    bg: "bg-[#F0EEE8] border-[#DFDCD2]",
    text: "text-[#525C57]",
    dot: "bg-[#8A928D]",
    label: "Belum Cocok",
  },
  EXPIRED: {
    bg: "bg-[#F0EEE8] border-[#DFDCD2]",
    text: "text-[#5F6863]",
    dot: "bg-[#8A928D]",
    label: "Kedaluwarsa",
  },
  CANCELLED: {
    bg: "bg-[#FCEEEE] border-[#F5CDCD]",
    text: "text-[#9E2424]",
    dot: "bg-[#C53030]",
    label: "Dibatalkan",
  },
  FAILED: {
    bg: "bg-[#FCEEEE] border-[#F5CDCD]",
    text: "text-[#9E2424]",
    dot: "bg-[#C53030]",
    label: "Gagal",
  },
  OFFLINE: {
    bg: "bg-[#FCEEEE] border-[#F5CDCD]",
    text: "text-[#9E2424]",
    dot: "bg-[#C53030]",
    label: "Offline",
  },
};

export function StatusBadge({
  status,
  customLabel,
}: {
  status: string;
  customLabel?: string;
}) {
  const key = status.toUpperCase();
  const style = STATUS_STYLES[key] ?? {
    bg: "bg-[#F0EEE8] border-[#DFDCD2]",
    text: "text-[#525C57]",
    dot: "bg-[#8A928D]",
    label: status,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${style.bg} ${style.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {customLabel ?? style.label}
    </span>
  );
}

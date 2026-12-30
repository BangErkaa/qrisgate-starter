"use client";

import Link from "next/link";
import { useEffect, useState, useCallback } from "react";
import {
  ArrowUpRight,
  RefreshCw,
  Radio,
  QrCode,
  Webhook,
} from "lucide-react";
import {
  formatIdr,
  formatRelativeTime,
  formatWibDateTime,
  SUB_PROVIDER_LABELS,
} from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";

interface OverviewData {
  kpis: {
    totalRevenue: number;
    paidCount: number;
    pendingCount: number;
    expiredCount: number;
    cancelledCount: number;
    successRate: number | null;
  };
  chart: { dateKey: string; label: string; revenue: number; count: number }[];
  gateways: {
    id: string;
    name: string;
    provider: string;
    subProvider: string;
    merchantName: string | null;
    isActive: boolean;
    status: string;
    lastHeartbeatAt: string | null;
    health: { healthy: boolean; message: string };
  }[];
  recentPayments: {
    id: string;
    reference: string;
    baseAmount: number;
    uniqueCode: number;
    payAmount: number;
    status: string;
    createdAt: string;
    paidAt: string | null;
    paymentSource: string | null;
    gateway: { name: string; subProvider: string };
  }[];
  recentDeliveries: {
    id: string;
    eventType: string;
    status: string;
    attempts: number;
    lastHttpStatus: number | null;
    createdAt: string;
  }[];
}

export default function DashboardOverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/console/overview", { cache: "no-store" });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const maxRev = Math.max(...(data?.chart.map((c) => c.revenue) ?? [1]), 1);

  return (
    <div className="space-y-7">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E2D9] pb-6">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D6E52]">
            Ringkasan Kas &amp; Rekonsiliasi
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.025em] text-[#121C18]">
            Ikhtisar Operasional
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-2 text-xs font-medium text-[#2A342F] transition hover:bg-[#FAF9F6] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
          <Link
            href="/dashboard/payments"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#121C18] px-4 py-2 text-xs font-semibold text-[#F6F5F1] transition hover:bg-[#1E2E27]"
          >
            <QrCode className="h-3.5 w-3.5" />
            Terbitkan QRIS
          </Link>
        </div>
      </div>

      {/* Treasury KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#121C18] bg-[#121C18] p-5 text-[#F6F5F1]">
          <p className="text-xs font-medium text-[#9EB0A8]">Akumulasi Omzet</p>
          <p className="mt-2.5 font-mono text-2xl font-bold tracking-tight tabular-nums">
            {data ? formatIdr(data.kpis.totalRevenue) : "—"}
          </p>
          <p className="mt-2 text-[11px] text-[#6EE7B7]">
            Langsung ke rekening merchant
          </p>
        </div>

        <div className="card-treasury-flat rounded-2xl p-5">
          <p className="text-xs font-medium text-[#525C57]">Pembayaran Lunas</p>
          <p className="mt-2.5 font-mono text-2xl font-bold text-[#121C18] tabular-nums">
            {data ? data.kpis.paidCount : "—"}
          </p>
          <p className="mt-2 text-[11px] text-[#7C8580]">
            Rasio sukses:{" "}
            <span className="font-semibold text-[#0D6E52]">
              {data?.kpis.successRate !== null &&
              data?.kpis.successRate !== undefined
                ? `${data.kpis.successRate}%`
                : "—"}
            </span>
          </p>
        </div>

        <div className="card-treasury-flat rounded-2xl p-5">
          <p className="text-xs font-medium text-[#525C57]">Menunggu Bayar</p>
          <p className="mt-2.5 font-mono text-2xl font-bold text-[#121C18] tabular-nums">
            {data ? data.kpis.pendingCount : "—"}
          </p>
          <p className="mt-2 text-[11px] text-[#8F530A]">
            Dipantau aktif oleh poller
          </p>
        </div>

        <div className="card-treasury-flat rounded-2xl p-5">
          <p className="text-xs font-medium text-[#525C57]">
            Kedaluwarsa / Batal
          </p>
          <p className="mt-2.5 font-mono text-2xl font-bold text-[#121C18] tabular-nums">
            {data ? data.kpis.expiredCount + data.kpis.cancelledCount : "—"}
          </p>
          <p className="mt-2 text-[11px] text-[#7C8580]">
            {data
              ? `${data.kpis.expiredCount} kedaluwarsa · ${data.kpis.cancelledCount} batal`
              : "—"}
          </p>
        </div>
      </div>

      {/* Chart + Gateways */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div className="card-treasury-flat flex flex-col justify-between rounded-2xl p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-[#121C18]">
                Arus Omzet 7 Hari Terakhir (WIB)
              </h2>
              <p className="mt-0.5 text-xs text-[#7C8580]">
                Total nominal transaksi berstatus lunas per hari.
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#7C8580]">
              Puncak: {formatIdr(maxRev)}
            </span>
          </div>

          <div className="mt-7 flex h-56 items-end gap-3 border-b border-[#EFECE4] pb-3">
            {(data?.chart ?? []).map((bar) => {
              const heightPct =
                bar.revenue > 0
                  ? Math.max(12, Math.round((bar.revenue / maxRev) * 100))
                  : 4;
              return (
                <div
                  key={bar.dateKey}
                  className="group flex flex-1 flex-col items-center gap-2"
                >
                  <div className="relative flex h-44 w-full items-end justify-center">
                    <div
                      title={`${bar.label}: ${formatIdr(bar.revenue)} (${bar.count} trx)`}
                      style={{ height: `${heightPct}%` }}
                      className={`w-full max-w-[42px] rounded-t-md transition-all ${
                        bar.revenue > 0
                          ? "bg-[#121C18] group-hover:bg-[#0D6E52]"
                          : "bg-[#EFECE4]"
                      }`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] font-medium text-[#525C57]">
                      {bar.label}
                    </p>
                    <p className="font-mono text-[10px] text-[#7C8580] tabular-nums">
                      {bar.count} trx
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#525C57]">
            <span>
              Total 7 hari:{" "}
              <strong className="font-mono text-[#121C18]">
                {formatIdr(
                  (data?.chart ?? []).reduce((sum, item) => sum + item.revenue, 0)
                )}
              </strong>
            </span>
            <span>
              Rata-rata harian:{" "}
              <strong className="font-mono text-[#0D6E52]">
                {formatIdr(
                  Math.round(
                    (data?.chart ?? []).reduce((sum, item) => sum + item.revenue, 0) / 7
                  )
                )}
              </strong>
            </span>
          </div>
        </div>

        <div className="card-treasury-flat rounded-2xl p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#121C18]">
              Status Gateway
            </h2>
            <Link
              href="/dashboard/gateways"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D6E52] hover:underline"
            >
              Kelola
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-4 space-y-3">
            {data?.gateways.length === 0 && (
              <p className="rounded-xl border border-dashed border-[#D5D0C4] p-4 text-center text-xs text-[#7C8580]">
                Belum ada gateway. Hubungkan akun Kasir GoPay di menu Gateway.
              </p>
            )}
            {data?.gateways.map((gw) => (
              <div
                key={gw.id}
                className={`rounded-xl border p-3.5 ${
                  gw.isActive
                    ? "border-[#C6E5DA] bg-[#E7F4EF]/50"
                    : "border-[#E5E2D9] bg-[#FAF9F6]"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Radio
                        className={`h-3.5 w-3.5 shrink-0 ${
                          gw.isActive ? "text-[#0D6E52]" : "text-[#8A928D]"
                        }`}
                      />
                      <p className="truncate text-sm font-semibold text-[#121C18]">
                        {gw.name}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#525C57]">
                      {SUB_PROVIDER_LABELS[gw.subProvider] ?? gw.subProvider}
                      {gw.merchantName ? ` · ${gw.merchantName}` : ""}
                    </p>
                  </div>
                  <StatusBadge
                    status={gw.health.healthy ? "READY" : gw.status}
                    customLabel={gw.isActive ? "Utama" : "Cadangan"}
                  />
                </div>
                <p className="mt-2 text-[11px] text-[#525C57]">
                  {gw.health.message}
                  {gw.lastHeartbeatAt
                    ? ` (${formatRelativeTime(gw.lastHeartbeatAt)})`
                    : ""}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-[#EFECE4] pt-4">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#2A342F]">
                <Webhook className="h-3.5 w-3.5 text-[#7C8580]" />
                Webhook Terbaru
              </span>
              <Link
                href="/dashboard/developers"
                className="text-xs font-medium text-[#525C57] hover:text-[#121C18]"
              >
                Lihat riwayat
              </Link>
            </div>
            <div className="mt-2.5 space-y-1.5">
              {data?.recentDeliveries.slice(0, 3).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-lg bg-[#FAF9F6] px-3 py-2 text-xs"
                >
                  <span className="font-mono text-[11px] text-[#2A342F]">
                    {d.eventType}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] text-[#7C8580]">
                      {d.lastHttpStatus ? `HTTP ${d.lastHttpStatus}` : "—"}
                    </span>
                    <StatusBadge status={d.status} />
                  </div>
                </div>
              ))}
              {data && data.recentDeliveries.length === 0 && (
                <p className="text-xs text-[#7C8580]">
                  Belum ada pengiriman webhook.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Payments Ledger */}
      <div className="card-treasury-flat overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#EFECE4] px-6 py-4">
          <h2 className="text-sm font-bold text-[#121C18]">
            Buku Besar Transaksi Terbaru
          </h2>
          <Link
            href="/dashboard/payments"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D6E52] hover:underline"
          >
            Semua pembayaran
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF9F6] text-[#7C8580]">
              <tr>
                <th className="px-6 py-3 font-semibold">Referensi</th>
                <th className="px-6 py-3 font-semibold">Gateway</th>
                <th className="px-6 py-3 font-semibold">Nominal Bayar</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Waktu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE4]">
              {(data?.recentPayments ?? []).map((p) => (
                <tr key={p.id} className="transition hover:bg-[#FAF9F6]">
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#121C18]">
                    {p.reference}
                  </td>
                  <td className="px-6 py-3.5 text-[#525C57]">
                    {p.gateway.name}
                  </td>
                  <td className="px-6 py-3.5 font-mono font-semibold text-[#121C18] tabular-nums">
                    {formatIdr(p.payAmount)}
                    <span className="ml-1.5 text-[11px] font-medium text-[#0D6E52]">
                      (+{p.uniqueCode})
                    </span>
                  </td>
                  <td className="px-6 py-3.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-6 py-3.5 text-[#7C8580]">
                    {formatWibDateTime(p.paidAt ?? p.createdAt)}
                  </td>
                </tr>
              ))}
              {data && data.recentPayments.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-6 py-8 text-center text-[#7C8580]"
                  >
                    Belum ada transaksi. Buat pembayaran pertama di menu Pembayaran.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

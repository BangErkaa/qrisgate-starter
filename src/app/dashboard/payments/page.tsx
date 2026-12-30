"use client";

import { useEffect, useState, useCallback } from "react";
import {
  QrCode,
  Play,
  XCircle,
  Search,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { formatIdr, formatWibDateTime } from "@/lib/format";
import { SAMPLE_ANDROID_NOTIFICATIONS } from "@/lib/notifications/parsers";
import { StatusBadge } from "@/components/StatusBadge";
import { QrCodeView } from "@/components/QrCodeView";
import { CopyButton } from "@/components/CopyButton";

interface PaymentItem {
  id: string;
  reference: string;
  baseAmount: number;
  uniqueCode: number;
  payAmount: number;
  qrisString: string;
  status: string;
  expiresAt: string;
  paidAt: string | null;
  payerName: string | null;
  paymentSource: string | null;
  createdAt: string;
  gateway: {
    id: string;
    name: string;
    provider: string;
    subProvider: string;
    merchantName: string | null;
  };
}

export default function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [selected, setSelected] = useState<PaymentItem | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // Create form
  const [reference, setReference] = useState(() => `INV-${Date.now().toString().slice(-6)}`);
  const [amount, setAmount] = useState("25000");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Simulator controls
  const [simProviderIdx, setSimProviderIdx] = useState(0);
  const [simRunning, setSimRunning] = useState(false);
  const [simFeedback, setSimFeedback] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/console/payments?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        const list: PaymentItem[] = json.payments ?? [];
        setPayments(list);
        setSelected((prev) => {
          if (!prev) return list[0] ?? null;
          return list.find((item) => item.id === prev.id) ?? list[0] ?? null;
        });
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  async function handleCreatePayment(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    setSimFeedback(null);
    const numAmount = Number.parseInt(amount.replace(/\D/g, ""), 10);
    if (!numAmount || numAmount < 100) {
      setFormError("Nominal minimal Rp 100.");
      return;
    }

    setCreating(true);
    try {
      const res = await fetch("/api/console/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference: reference.trim(), amount: numAmount }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error ?? "Gagal membuat pembayaran.");
        return;
      }

      setReference(`INV-${Math.floor(100000 + Math.random() * 900000)}`);
      await loadPayments();
      if (json.payment) {
        setSelected(json.payment);
      }
    } finally {
      setCreating(false);
    }
  }

  async function handleSimulatePayment(payment: PaymentItem) {
    setSimRunning(true);
    setSimFeedback(null);
    const template = SAMPLE_ANDROID_NOTIFICATIONS[simProviderIdx];
    const notifText = template.template(payment.payAmount);

    try {
      const res = await fetch(`/api/console/payments/${payment.id}/simulate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageName: template.packageName,
          title: template.title,
          text: notifText,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSimFeedback(`Gagal: ${json.error ?? "Simulasi gagal."}`);
        return;
      }

      setSimFeedback(
        json.reconciliation?.matched
          ? `Lunas! Notifikasi ${template.label} cocok dengan ${payment.reference}. ${
              json.reconciliation.webhookDeliveryId
                ? "Webhook payment.paid telah dikirim."
                : "Webhook belum dikonfigurasi."
            }`
          : "Mutasi diterima tetapi tidak cocok."
      );
      await loadPayments();
    } finally {
      setSimRunning(false);
    }
  }

  async function handleCancelPayment(payment: PaymentItem) {
    await fetch(`/api/console/payments/${payment.id}/cancel`, {
      method: "POST",
    });
    await loadPayments();
  }

  const [syncingGopay, setSyncingGopay] = useState(false);

  async function handleSyncGopay() {
    setSyncingGopay(true);
    setSimFeedback(null);
    try {
      const res = await fetch("/api/console/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        const json = await res.json();
        const s = json.summary;
        setSimFeedback(
          s.gatewaysPolled === 0
            ? "Belum ada gateway GoPay Kasir yang terhubung."
            : `Sinkronisasi GoPay selesai: ${s.mutationsFetched} mutasi dicek, ${s.paymentsMatched} pesanan dilunasi.`
        );
      }
      await loadPayments();
    } finally {
      setSyncingGopay(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5E2D9] pb-6 md:flex-row md:items-end">
        <div className="min-w-0">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0D6E52]">
            Transaksi &amp; Sandbox
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.025em] text-[#121C18]">
            Pembayaran QRIS &amp; Simulator
          </h1>
          <p className="mt-1 text-sm text-[#525C57]">
            Terbitkan QRIS dinamis, sinkronkan mutasi GoPay Kasir, atau uji simulasi langsung.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleSyncGopay}
            disabled={syncingGopay}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#C6E5DA] bg-[#E7F4EF] px-3.5 py-2 text-xs font-semibold text-[#0B5A43] hover:bg-[#D5ECE4] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingGopay ? "animate-spin" : ""}`} />
            {syncingGopay ? "Menarik Mutasi..." : "Tarik Mutasi GoPay"}
          </button>
          <button
            type="button"
            onClick={loadPayments}
            disabled={loading}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5E2D9] bg-white px-3.5 py-2 text-xs font-medium text-[#2A342F] hover:bg-[#FAF9F6]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Segarkan
          </button>
        </div>
      </div>

      {/* Create Form + Selected QRIS Inspector */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-[#E5E2D9] bg-white p-6 lg:col-span-5">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-4 w-4" />
            Buat QRIS Pembayaran Baru
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Menggunakan gateway utama yang sedang aktif di Console.
          </p>

          <form onSubmit={handleCreatePayment} className="mt-5 space-y-4">
            {formError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {formError}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Referensi Pesanan
              </label>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="INV-2026-1042"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-slate-900"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nominal Dasar (Rp)
              </label>
              <input
                type="number"
                required
                min={100}
                max={10000000}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-slate-900"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[10000, 25000, 50000, 100000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(String(preset))}
                    className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-200"
                  >
                    Rp {(preset / 1000).toLocaleString("id-ID")}rb
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              className="w-full rounded-lg bg-[#121C18] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {creating ? "Membuat QRIS..." : "Generate QRIS Dinamis"}
            </button>
          </form>
        </div>

        {/* Live Payment Inspector */}
        <div className="rounded-xl border border-[#E5E2D9] bg-white p-6 lg:col-span-7">
          {!selected ? (
            <div className="flex h-full min-h-[260px] items-center justify-center text-xs text-slate-400">
              Pilih transaksi di tabel atau buat QRIS baru untuk melihat detail.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="font-mono text-xs text-slate-400">{selected.id}</p>
                  <h2 className="mt-0.5 font-mono text-lg font-bold text-slate-900">
                    {selected.reference}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selected.gateway.name}
                    {selected.gateway.merchantName
                      ? ` · ${selected.gateway.merchantName}`
                      : ""}
                  </p>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              <div className="grid gap-6 sm:grid-cols-12 sm:items-center">
                <div className="flex justify-center sm:col-span-5">
                  <QrCodeView
                    value={selected.qrisString}
                    size={190}
                    downloadName={`${selected.reference}-qris.png`}
                  />
                </div>

                <div className="space-y-3 sm:col-span-7">
                  <div className="rounded-xl bg-slate-50 p-4">
                    <div className="flex items-baseline justify-between text-xs text-slate-500">
                      <span>Nominal Dasar</span>
                      <span className="font-mono font-medium text-slate-800 tabular-nums">
                        {formatIdr(selected.baseAmount)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline justify-between text-xs text-slate-500">
                      <span>Kode Unik</span>
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        +{selected.uniqueCode}
                      </span>
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between border-t border-[#E5E2D9] pt-2.5">
                      <span className="text-xs font-semibold text-slate-700">
                        Total Bayar QRIS
                      </span>
                      <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {formatIdr(selected.payAmount)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs text-slate-600">
                    <p>
                      <span className="text-slate-400">Kedaluwarsa:</span>{" "}
                      {formatWibDateTime(selected.expiresAt)}
                    </p>
                    {selected.paidAt && (
                      <p className="font-medium text-emerald-700">
                        Lunas pada {formatWibDateTime(selected.paidAt)}
                        {selected.paymentSource ? ` via ${selected.paymentSource}` : ""}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <CopyButton text={selected.qrisString} label="Salin String QRIS" />
                    {selected.status === "PENDING" && (
                      <button
                        type="button"
                        onClick={() => handleCancelPayment(selected)}
                        className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Interactive Android Notification Simulator for PENDING orders */}
              {selected.status === "PENDING" && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                  <p className="text-xs font-bold text-emerald-950">
                    Simulasi Pembayaran Masuk (End-to-End Test)
                  </p>
                  <p className="mt-0.5 text-xs text-emerald-900/80">
                    Kirim notifikasi Android tiruan sebesar{" "}
                    <strong className="font-mono">
                      {formatIdr(selected.payAmount)}
                    </strong>{" "}
                    untuk menguji parser, rekonsiliasi 3 lapis, dan pengiriman webhook HMAC.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      value={simProviderIdx}
                      onChange={(e) => setSimProviderIdx(Number(e.target.value))}
                      className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 outline-none"
                    >
                      {SAMPLE_ANDROID_NOTIFICATIONS.map((item, idx) => (
                        <option key={item.label} value={idx}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={simRunning}
                      onClick={() => handleSimulatePayment(selected)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5" />
                      {simRunning ? "Memproses..." : "Simulasikan Lunas Sekarang"}
                    </button>
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-emerald-900/80">
                    Preview: &ldquo;
                    {SAMPLE_ANDROID_NOTIFICATIONS[simProviderIdx].template(
                      selected.payAmount
                    )}
                    &rdquo;
                  </p>
                </div>
              )}

              {simFeedback && (
                <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  {simFeedback}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Filter & Payment Table */}
      <div className="overflow-hidden rounded-xl border border-[#E5E2D9] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ["ALL", "Semua"],
              ["PENDING", "Menunggu"],
              ["PAID", "Lunas"],
              ["EXPIRED", "Kedaluwarsa"],
              ["CANCELLED", "Dibatalkan"],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setStatusFilter(val)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  statusFilter === val
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari referensi atau ID..."
              className="w-full rounded-lg border border-[#E5E2D9] py-1.5 pl-8 pr-3 text-xs outline-none focus:border-slate-900"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-6 py-3 font-semibold">Referensi</th>
                <th className="px-6 py-3 font-semibold">Nominal Bayar</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Sumber / Pembayar</th>
                <th className="px-6 py-3 font-semibold">Dibuat</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => {
                const isSelected = selected?.id === p.id;
                return (
                  <tr
                    key={p.id}
                    onClick={() => {
                      setSelected(p);
                      setSimFeedback(null);
                    }}
                    className={`cursor-pointer transition ${
                      isSelected ? "bg-emerald-50/50" : "hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-6 py-3.5">
                      <p className="font-mono font-semibold text-slate-900">
                        {p.reference}
                      </p>
                      <p className="text-[11px] text-slate-400">{p.gateway.name}</p>
                    </td>
                    <td className="px-6 py-3.5 font-mono font-semibold text-slate-900 tabular-nums">
                      {formatIdr(p.payAmount)}
                      <span className="ml-1.5 text-[11px] font-normal text-emerald-700">
                        (+{p.uniqueCode})
                      </span>
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">
                      {p.paymentSource || p.payerName
                        ? `${p.paymentSource ?? ""}${
                            p.payerName ? ` · ${p.payerName}` : ""
                          }`
                        : "—"}
                    </td>
                    <td className="px-6 py-3.5 text-slate-500">
                      {formatWibDateTime(p.createdAt)}
                    </td>
                  </tr>
                );
              })}
              {payments.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                    Tidak ada transaksi yang cocok dengan filter.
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

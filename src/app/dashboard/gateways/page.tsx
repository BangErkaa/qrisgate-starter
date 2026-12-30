"use client";

import { useEffect, useState, useCallback } from "react";
import jsQR from "jsqr";
import {
  Plus,
  Upload,
  CheckCircle2,
  KeyRound,
  Trash2,
  Radio,
  Sparkles,
  AlertTriangle,
  RefreshCw,
  LogIn,
} from "lucide-react";
import {
  formatRelativeTime,
  formatWibDateTime,
  PROVIDER_LABELS,
  SUB_PROVIDER_LABELS,
} from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { CopyButton } from "@/components/CopyButton";
import { GopayKasirWizard } from "@/components/GopayKasirWizard";

interface GatewayItem {
  id: string;
  name: string;
  provider: string;
  subProvider: string;
  hasStaticQris: boolean;
  staticQrisPreview: string | null;
  merchantName: string | null;
  merchantCity: string | null;
  nmid: string | null;
  hasCredentials: boolean;
  deviceKeyPrefix: string | null;
  isActive: boolean;
  status: string;
  lastHeartbeatAt: string | null;
  health: { healthy: boolean; mode: string; message: string };
}

interface LogItem {
  id: string;
  level: string;
  event: string;
  message: string;
  createdAt: string;
}

export default function GatewaysPage() {
  const [gateways, setGateways] = useState<GatewayItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Right-panel tab: gopay kasir (no phone) vs manual/android/simulator
  const [connectTab, setConnectTab] = useState<"gopay" | "other">("gopay");
  const [renewGatewayId, setRenewGatewayId] = useState<string | null>(null);
  const [pollingId, setPollingId] = useState<string | null>(null);
  const [pollFeedback, setPollFeedback] = useState<Record<string, string>>({});

  // Other gateway form state
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("ANDROID_NOTIFY");
  const [subProvider, setSubProvider] = useState("BCA_MERCHANT");
  const [staticQris, setStaticQris] = useState("");
  const [useSampleQris, setUseSampleQris] = useState(false);
  const [decodeStatus, setDecodeStatus] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedDeviceKey, setRevealedDeviceKey] = useState<{
    gatewayName: string;
    key: string;
  } | null>(null);

  const loadGateways = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/console/gateways", { cache: "no-store" });
      if (res.ok) {
        const json = await res.json();
        setGateways(json.gateways ?? []);
        setLogs(json.logs ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGateways();
  }, [loadGateways]);

  async function handleQrisImageUpload(file: File) {
    setDecodeStatus("Membaca QR dari gambar...");
    setError(null);
    try {
      const imgUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          setDecodeStatus(null);
          setError("Browser gagal membaca kanvas gambar.");
          URL.revokeObjectURL(imgUrl);
          return;
        }
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        URL.revokeObjectURL(imgUrl);

        if (decoded?.data) {
          setStaticQris(decoded.data);
          setUseSampleQris(false);
          setDecodeStatus("Berhasil membaca string QRIS dari foto!");
        } else {
          setDecodeStatus(null);
          setError(
            "Kode QR tidak terdeteksi di gambar. Pastikan foto QRIS jelas atau tempel string QRIS secara manual."
          );
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(imgUrl);
        setDecodeStatus(null);
        setError("Gagal memuat file gambar.");
      };
      img.src = imgUrl;
    } catch {
      setDecodeStatus(null);
      setError("Terjadi kesalahan saat membaca foto QRIS.");
    }
  }

  async function handleCreateGateway(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/console/gateways", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          provider,
          subProvider,
          staticQris: staticQris.trim() || undefined,
          useSampleQris: !staticQris.trim() ? useSampleQris : false,
          setActive: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Gagal menambah gateway.");
        return;
      }

      if (json.deviceKeyPlaintext) {
        setRevealedDeviceKey({
          gatewayName: json.gateway.name,
          key: json.deviceKeyPlaintext,
        });
      }

      setName("");
      setStaticQris("");
      setDecodeStatus(null);
      await loadGateways();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivate(id: string) {
    await fetch(`/api/console/gateways/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ activate: true }),
    });
    await loadGateways();
  }

  async function handlePollGateway(gw: GatewayItem) {
    setPollingId(gw.id);
    try {
      const res = await fetch("/api/console/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gatewayId: gw.id }),
      });
      const json = await res.json();
      if (res.ok && json.summary) {
        const s = json.summary;
        const msg =
          s.errors?.length > 0
            ? `Gagal tarik mutasi: ${s.errors[0].message}`
            : `${s.mutationsFetched} mutasi dicek · ${s.paymentsMatched} pesanan dilunasi.`;
        setPollFeedback((prev) => ({ ...prev, [gw.id]: msg }));
      }
      await loadGateways();
    } finally {
      setPollingId(null);
    }
  }

  async function handleRotateDeviceKey(gw: GatewayItem) {
    const res = await fetch(`/api/console/gateways/${gw.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rotateDeviceKey: true }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.deviceKeyPlaintext) {
        setRevealedDeviceKey({
          gatewayName: gw.name,
          key: json.deviceKeyPlaintext,
        });
      }
      await loadGateways();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Hapus gateway ini? Riwayat pembayaran terkait juga akan dihapus.")) {
      return;
    }
    await fetch(`/api/console/gateways/${id}`, { method: "DELETE" });
    await loadGateways();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Gateway &amp; QRIS Merchant
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Hubungkan akun <strong>Kasir GoPay Merchant</strong> (tanpa HP standby)
          atau jalur notifikasi HP Android untuk BCA, DANA, Livin&apos;, BNI, dan BRI.
        </p>
      </div>

      {revealedDeviceKey && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                Salin Device Key Sekarang — Hanya Ditampilkan Sekali
              </p>
              <p className="mt-1 text-xs text-amber-900">
                Pasang kunci ini di header{" "}
                <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">
                  X-Device-Key
                </code>{" "}
                pada MacroDroid / aplikasi Android untuk gateway{" "}
                <strong>{revealedDeviceKey.gatewayName}</strong>.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900">
                  {revealedDeviceKey.key}
                </code>
                <CopyButton text={revealedDeviceKey.key} label="Salin Key" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRevealedDeviceKey(null)}
              className="text-xs font-medium text-amber-800 hover:underline"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Saved Gateways */}
        <div className="space-y-4 lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">
            Gateway Tersimpan ({gateways.length})
          </h2>

          {loading && gateways.length === 0 && (
            <div className="rounded-xl border border-[#E5E2D9] bg-white p-8 text-center text-xs text-slate-400">
              Memuat daftar gateway...
            </div>
          )}

          {gateways.map((gw) => (
            <div
              key={gw.id}
              className={`rounded-xl border bg-white p-5 ${
                gw.isActive ? "border-emerald-300" : "border-[#E5E2D9]"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Radio
                      className={`h-4 w-4 ${
                        gw.isActive ? "text-emerald-600" : "text-slate-400"
                      }`}
                    />
                    <h3 className="text-base font-bold text-slate-900">
                      {gw.name}
                    </h3>
                    {gw.isActive && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Gateway Utama
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {SUB_PROVIDER_LABELS[gw.subProvider] ?? gw.subProvider} ·{" "}
                    {PROVIDER_LABELS[gw.provider] ?? gw.provider}
                  </p>
                </div>
                <StatusBadge status={gw.health.healthy ? "READY" : gw.status} />
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-3.5 text-xs">
                <div>
                  <dt className="text-slate-400">Merchant QRIS (Tag 59)</dt>
                  <dd className="mt-0.5 font-semibold text-slate-800">
                    {gw.merchantName ?? "Belum diatur"}
                    {gw.merchantCity ? ` (${gw.merchantCity})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">
                    {gw.provider === "GOPAY_PORTAL"
                      ? "Mode Deteksi"
                      : "NMID / Device Key"}
                  </dt>
                  <dd className="mt-0.5 font-mono text-[11px] text-slate-700">
                    {gw.provider === "GOPAY_PORTAL"
                      ? "Server Polling (Tanpa HP)"
                      : gw.deviceKeyPrefix
                      ? `${gw.deviceKeyPrefix}••••`
                      : gw.nmid ?? "—"}
                  </dd>
                </div>
              </dl>

              <p className="mt-3 text-xs text-slate-600">
                {gw.health.message}
                {gw.lastHeartbeatAt && (
                  <span className="text-slate-400">
                    {" "}
                    · Sinkronisasi terakhir: {formatRelativeTime(gw.lastHeartbeatAt)}
                  </span>
                )}
              </p>

              {pollFeedback[gw.id] && (
                <p className="mt-2 rounded-md bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700">
                  {pollFeedback[gw.id]}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3.5">
                {!gw.isActive && (
                  <button
                    type="button"
                    onClick={() => handleActivate(gw.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#121C18] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Jadikan Gateway Utama
                  </button>
                )}
                {gw.provider === "GOPAY_PORTAL" && (
                  <>
                    <button
                      type="button"
                      disabled={pollingId === gw.id}
                      onClick={() => handlePollGateway(gw)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${
                          pollingId === gw.id ? "animate-spin" : ""
                        }`}
                      />
                      {pollingId === gw.id ? "Menarik..." : "Tarik Mutasi Sekarang"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRenewGatewayId(gw.id);
                        setConnectTab("gopay");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      Login OTP Ulang
                    </button>
                  </>
                )}
                {gw.provider === "ANDROID_NOTIFY" && (
                  <button
                    type="button"
                    onClick={() => handleRotateDeviceKey(gw)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Putar Device Key
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(gw.id)}
                  className="ml-auto inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>
          ))}

          {/* Activity Logs */}
          <div className="rounded-xl border border-[#E5E2D9] bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">Log Aktivitas Gateway</h3>
            <div className="mt-3 max-h-64 divide-y divide-slate-100 overflow-y-auto text-xs">
              {logs.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div>
                    <span className="font-mono text-[11px] font-semibold text-slate-800">
                      {log.event}
                    </span>
                    <p className="mt-0.5 text-slate-600">{log.message}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-400">
                    {formatWibDateTime(log.createdAt)}
                  </span>
                </div>
              ))}
              {logs.length === 0 && (
                <p className="py-4 text-center text-slate-400">Belum ada log aktivitas.</p>
              )}
            </div>
          </div>
        </div>

        {/* Connect Gateway Panel */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border border-[#E5E2D9] bg-white p-6">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Plus className="h-4 w-4" />
              Hubungkan Gateway Merchant
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-lg bg-[#EFECE4] p-1">
              <button
                type="button"
                onClick={() => setConnectTab("gopay")}
                className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition ${
                  connectTab === "gopay"
                    ? "bg-white text-[#121C18] shadow-xs"
                    : "text-[#525C57] hover:text-[#121C18]"
                }`}
              >
                GoPay Kasir
              </button>
              <button
                type="button"
                onClick={() => setConnectTab("other")}
                className={`whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold transition ${
                  connectTab === "other"
                    ? "bg-white text-[#121C18] shadow-xs"
                    : "text-[#525C57] hover:text-[#121C18]"
                }`}
              >
                Notifikasi HP
              </button>
            </div>

            <div className="mt-5">
              {connectTab === "gopay" ? (
                <GopayKasirWizard
                  existingGatewayId={renewGatewayId}
                  onCancelRenew={() => setRenewGatewayId(null)}
                  onConnected={async () => {
                    setRenewGatewayId(null);
                    await loadGateways();
                  }}
                />
              ) : (
                <form onSubmit={handleCreateGateway} className="space-y-4">
                  {error && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                      {error}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Nama Gateway / Toko
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="cth. Kasir Cabang 2 · BCA Merchant"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-slate-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Jalur Deteksi
                      </label>
                      <select
                        value={provider}
                        onChange={(e) => setProvider(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-900"
                      >
                        <option value="ANDROID_NOTIFY">Notifikasi HP Android</option>
                        <option value="SIMULATOR">Simulator Lokal</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700">
                        Penyedia QRIS
                      </label>
                      <select
                        value={subProvider}
                        onChange={(e) => setSubProvider(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-slate-900"
                      >
                        <option value="BCA_MERCHANT">BCA Merchant</option>
                        <option value="DANA_BISNIS">DANA Bisnis</option>
                        <option value="LIVIN_MERCHANT">Livin&apos; Merchant</option>
                        <option value="BNI_MERCHANT">BNI Merchant</option>
                        <option value="BRI_MERCHANT">BRI Merchant</option>
                        <option value="GOPAY_MERCHANT">GoPay Merchant</option>
                        <option value="SHOPEEPAY_PARTNER">ShopeePay Partner</option>
                        <option value="GENERIC_QRIS">QRIS Umum</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Foto QRIS Statis (Opsional — Dekode Otomatis)
                    </label>
                    <label className="mt-1 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-center transition hover:border-slate-400 hover:bg-slate-100/70">
                      <Upload className="h-4 w-4 text-slate-500" />
                      <span className="mt-1.5 text-xs font-medium text-slate-700">
                        Pilih file PNG/JPG QRIS toko
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Diproses lokal di browser via jsQR
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleQrisImageUpload(file);
                        }}
                      />
                    </label>
                    {decodeStatus && (
                      <p className="mt-1.5 text-xs font-medium text-emerald-700">
                        {decodeStatus}
                      </p>
                    )}
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-semibold text-slate-700">
                        String QRIS Statis (EMVCo)
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setStaticQris("");
                          setUseSampleQris(true);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                      >
                        <Sparkles className="h-3 w-3" />
                        Pakai QRIS Contoh Valid
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={staticQris}
                      onChange={(e) => {
                        setStaticQris(e.target.value);
                        setUseSampleQris(false);
                      }}
                      placeholder={
                        useSampleQris
                          ? "QRIS statis contoh valid (dengan CRC16) akan digenerate otomatis saat disimpan."
                          : "00020101021126..."
                      }
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-slate-900"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                  >
                    {submitting ? "Menyimpan..." : "Simpan & Aktifkan Gateway"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

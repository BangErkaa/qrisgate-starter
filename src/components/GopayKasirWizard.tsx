"use client";

import { useState } from "react";
import jsQR from "jsqr";
import {
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  Upload,
  RotateCcw,
} from "lucide-react";

interface DiscoveredMerchant {
  id: string;
  merchantName: string;
  outletName: string;
  hasQris: boolean;
}

interface GopayKasirWizardProps {
  existingGatewayId?: string | null;
  onConnected: () => Promise<void> | void;
  onCancelRenew?: () => void;
}

export function GopayKasirWizard({
  existingGatewayId,
  onConnected,
  onCancelRenew,
}: GopayKasirWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [challengeId, setChallengeId] = useState("");
  const [phoneMasked, setPhoneMasked] = useState("");
  const [otp, setOtp] = useState("");

  const [setupId, setSetupId] = useState("");
  const [merchants, setMerchants] = useState<DiscoveredMerchant[]>([]);
  const [selectedMerchantId, setSelectedMerchantId] = useState("");
  const [gatewayName, setGatewayName] = useState("");
  const [manualQris, setManualQris] = useState("");
  const [decodeMsg, setDecodeMsg] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedMerchant = merchants.find((m) => m.id === selectedMerchantId);

  function resetFlow() {
    setStep(1);
    setChallengeId("");
    setOtp("");
    setSetupId("");
    setMerchants([]);
    setSelectedMerchantId("");
    setManualQris("");
    setDecodeMsg(null);
    setError(null);
    onCancelRenew?.();
  }

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setLoading(true);
    try {
      const res = await fetch("/api/console/gateways/gopay/request-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phoneNumber }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Gagal meminta kode OTP.");
        return;
      }
      setChallengeId(json.challengeId);
      setPhoneMasked(json.phoneMasked);
      setStep(2);
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/console/gateways/gopay/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, otp }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Verifikasi OTP gagal.");
        return;
      }
      setSetupId(json.setupId);
      const list: DiscoveredMerchant[] = json.merchants ?? [];
      setMerchants(list);
      if (list.length > 0) {
        setSelectedMerchantId(list[0].id);
        setGatewayName(`GoPay Merchant · ${list[0].outletName || list[0].merchantName}`);
      }
      setStep(3);
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleDecodeQrisPhoto(file: File) {
    setError(null);
    setDecodeMsg("Membaca QR dari gambar...");
    const imgUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(imgUrl);
        setDecodeMsg(null);
        setError("Gagal membaca gambar di browser.");
        return;
      }
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(data.data, data.width, data.height);
      URL.revokeObjectURL(imgUrl);
      if (decoded?.data) {
        setManualQris(decoded.data);
        setDecodeMsg("QRIS statis berhasil dibaca dari foto!");
      } else {
        setDecodeMsg(null);
        setError("Kode QR tidak terdeteksi. Coba foto yang lebih jelas atau tempel string manual.");
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(imgUrl);
      setDecodeMsg(null);
      setError("Gagal memuat file gambar.");
    };
    img.src = imgUrl;
  }

  async function handleComplete(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/console/gateways/gopay/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupId,
          merchantId: selectedMerchantId,
          gatewayName: gatewayName.trim() || undefined,
          staticQris: manualQris.trim() || undefined,
          existingGatewayId: existingGatewayId || undefined,
          setActive: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error ?? "Gagal menyelesaikan koneksi GoPay Merchant.");
        return;
      }

      setSuccessMsg(
        `Berhasil terhubung ke "${json.gateway.name}"! Background poller otomatis aktif setiap 8 detik saat ada transaksi PENDING.`
      );
      setPhoneNumber("");
      resetFlow();
      await onConnected();
    } catch {
      setError("Gagal menghubungi server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#C6E5DA] bg-[#E7F4EF]/75 p-3.5 text-xs text-[#0B4A37]">
        <p className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck className="h-4 w-4 text-[#0D6E52]" />
          Tanpa HP Tumbal · Pakai Akun Kasir GoPay Merchant
        </p>
        <p className="mt-1 leading-relaxed text-[#0B5A43]">
          Login dengan nomor HP <strong>role Kasir</strong> dari aplikasi GoPay
          Merchant / GoBiz (hanya baca transaksi masuk, tidak bisa cairkan dana).
          Token sesi disimpan terenkripsi <strong>AES-256-GCM</strong> &amp;
          diperpanjang otomatis oleh server.
        </p>
      </div>

      {existingGatewayId && (
        <div className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <span>Memperbarui sesi OTP untuk gateway tersimpan.</span>
          <button
            type="button"
            onClick={resetFlow}
            className="font-semibold underline"
          >
            Batal
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </div>
      )}

      {/* Stepper indicator */}
      <div className="flex items-center gap-2 text-[11px] font-semibold">
        {[
          [1, "1. Nomor Kasir"],
          [2, "2. Verifikasi OTP"],
          [3, "3. Pilih Outlet"],
        ].map(([num, label]) => (
          <span
            key={String(num)}
            className={`rounded-md px-2 py-1 ${
              step === num
                ? "bg-slate-900 text-white"
                : step > Number(num)
                ? "bg-emerald-100 text-emerald-800"
                : "bg-slate-100 text-slate-400"
            }`}
          >
            {label}
          </span>
        ))}
      </div>

      {step === 1 && (
        <form onSubmit={handleRequestOtp} className="space-y-3.5">
          <div>
            <label
              htmlFor="gopay-kasir-phone"
              className="block text-xs font-semibold text-slate-700"
            >
              Nomor HP Akun Kasir GoPay Merchant
            </label>
            <input
              id="gopay-kasir-phone"
              type="tel"
              required
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="081234567890 atau +6281234567890"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm outline-none focus:border-slate-900"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Kode OTP SMS akan dikirim langsung oleh GoBiz/GoID ke nomor kasir ini.
            </p>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {loading ? "Mengirim OTP..." : "Minta Kode OTP"}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={handleVerifyOtp} className="space-y-3.5">
          <p className="text-xs text-slate-600">
            Masukkan kode OTP yang dikirim ke{" "}
            <strong className="font-mono text-slate-900">{phoneMasked}</strong>.
          </p>
          <div>
            <label
              htmlFor="gopay-kasir-otp"
              className="block text-xs font-semibold text-slate-700"
            >
              Kode OTP SMS
            </label>
            <input
              id="gopay-kasir-otp"
              type="text"
              inputMode="numeric"
              required
              maxLength={8}
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="1234"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base tracking-widest outline-none focus:border-slate-900"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError(null);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ulangi
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {loading ? "Memverifikasi..." : "Verifikasi OTP"}
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={handleComplete} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Pilih Outlet Toko ({merchants.length} ditemukan)
            </label>
            <div className="mt-1.5 space-y-2">
              {merchants.map((m) => (
                <label
                  key={m.id}
                  className={`flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 text-xs transition ${
                    selectedMerchantId === m.id
                      ? "border-slate-900 bg-slate-50"
                      : "border-slate-200 hover:bg-slate-50/70"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <input
                      type="radio"
                      name="gopay-merchant"
                      checked={selectedMerchantId === m.id}
                      onChange={() => {
                        setSelectedMerchantId(m.id);
                        setGatewayName(`GoPay Merchant · ${m.outletName || m.merchantName}`);
                      }}
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-semibold text-slate-900">
                        {m.merchantName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {m.outletName} · <span className="font-mono">{m.id}</span>
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold ${
                      m.hasQris
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {m.hasQris ? "QRIS Otomatis" : "Perlu QRIS Statis"}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Nama Gateway di Console
            </label>
            <input
              type="text"
              value={gatewayName}
              onChange={(e) => setGatewayName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-slate-900"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              QRIS Statis Toko{" "}
              {selectedMerchant?.hasQris
                ? "(Opsional — sudah terambil otomatis dari GoPay)"
                : "(Wajib unggah/tempel agar bisa buat QR dinamis)"}
            </label>
            <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100">
              <Upload className="h-3.5 w-3.5 text-slate-500" />
              Unggah Foto QRIS PNG/JPG
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleDecodeQrisPhoto(f);
                }}
              />
            </label>
            {decodeMsg && (
              <p className="mt-1 text-[11px] font-medium text-emerald-700">
                {decodeMsg}
              </p>
            )}
            <textarea
              rows={2}
              value={manualQris}
              onChange={(e) => setManualQris(e.target.value)}
              placeholder={
                selectedMerchant?.hasQris
                  ? "Kosongkan untuk pakai QRIS otomatis dari outlet GoPay"
                  : "Tempel string QRIS 000201010211..."
              }
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-[11px] outline-none focus:border-slate-900"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !selectedMerchantId}
            className="w-full rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
          >
            {loading ? "Menyimpan..." : "Simpan & Aktifkan Gateway GoPay"}
          </button>
        </form>
      )}
    </div>
  );
}

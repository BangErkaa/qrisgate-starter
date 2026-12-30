"use client";

import { useEffect, useState, useCallback } from "react";
import {
  KeyRound,
  Webhook,
  Plus,
  Trash2,
  RefreshCw,
  Send,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { formatRelativeTime, formatWibDateTime } from "@/lib/format";
import { StatusBadge } from "@/components/StatusBadge";
import { CopyButton } from "@/components/CopyButton";

interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

interface WebhookConfigItem {
  id: string;
  url: string;
  secretPrefix: string;
  isActive: boolean;
  updatedAt: string;
}

interface WebhookDeliveryItem {
  id: string;
  eventId: string;
  eventType: string;
  targetUrl: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastHttpStatus: number | null;
  lastError: string | null;
  deliveredAt: string | null;
  createdAt: string;
  payment: { reference: string; payAmount: number };
}

interface SinkEvent {
  receivedAt: string;
  event: string | null;
  eventId: string | null;
  timestamp: string | null;
  signature: string | null;
  body: unknown;
}

export default function DevelopersPage() {
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>([]);
  const [newKeyName, setNewKeyName] = useState("");
  const [revealedApiKey, setRevealedApiKey] = useState<string | null>(null);

  const [webhookConfig, setWebhookConfig] = useState<WebhookConfigItem | null>(null);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryItem[]>([]);
  const [sinkEvents, setSinkEvents] = useState<SinkEvent[]>([]);

  const [webhookMsg, setWebhookMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [testingPing, setTestingPing] = useState(false);

  const loadAll = useCallback(async () => {
    const [keysRes, whRes, sinkRes] = await Promise.all([
      fetch("/api/console/api-keys", { cache: "no-store" }),
      fetch("/api/console/webhooks", { cache: "no-store" }),
      fetch("/api/webhook-sink", { cache: "no-store" }),
    ]);

    if (keysRes.ok) {
      const json = await keysRes.json();
      setApiKeys(json.apiKeys ?? []);
    }
    if (whRes.ok) {
      const json = await whRes.json();
      setWebhookConfig(json.config ?? null);
      if (json.config?.url) {
        setWebhookUrl((prev) => prev || json.config.url);
      }
      setDeliveries(json.deliveries ?? []);
    }
    if (sinkRes.ok) {
      const json = await sinkRes.json();
      setSinkEvents(json.events ?? []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateApiKey(e: React.FormEvent) {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    const res = await fetch("/api/console/api-keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newKeyName.trim() }),
    });
    if (res.ok) {
      const json = await res.json();
      setRevealedApiKey(json.plaintextKey);
      setNewKeyName("");
      await loadAll();
    }
  }

  async function handleDeleteKey(id: string) {
    await fetch(`/api/console/api-keys/${id}`, { method: "DELETE" });
    await loadAll();
  }

  async function handleSaveWebhook(e: React.FormEvent, rotateSecret = false) {
    e.preventDefault();
    setWebhookMsg(null);
    setSavingWebhook(true);
    try {
      const res = await fetch("/api/console/webhooks", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: webhookUrl.trim(), rotateSecret }),
      });
      const json = await res.json();
      if (!res.ok) {
        setWebhookMsg({ type: "err", text: json.error ?? "Gagal menyimpan URL." });
        return;
      }
      if (json.plaintextSecret) {
        setRevealedSecret(json.plaintextSecret);
      }
      setWebhookMsg({
        type: "ok",
        text: rotateSecret
          ? "Secret webhook berhasil diputar. Segera perbarui di backend tokomu."
          : "Konfigurasi webhook tersimpan.",
      });
      await loadAll();
    } finally {
      setSavingWebhook(false);
    }
  }

  async function handleTestPing() {
    setWebhookMsg(null);
    setTestingPing(true);
    try {
      const res = await fetch("/api/console/webhooks/test", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setWebhookMsg({
          type: "err",
          text: json.error ?? `Endpoint membalas HTTP ${json.httpStatus ?? "error"}.`,
        });
      } else {
        setWebhookMsg({
          type: "ok",
          text: `Ping bertanda tangan berhasil! Endpoint membalas HTTP ${json.httpStatus}.`,
        });
      }
      await loadAll();
    } finally {
      setTestingPing(false);
    }
  }

  async function handleRetryDelivery(deliveryId?: string) {
    await fetch("/api/console/webhooks/retry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(deliveryId ? { deliveryId } : {}),
    });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            API Key &amp; Webhook
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Kelola kredensial REST API, URL webhook HMAC-SHA256, dan pantau log pengiriman otomatis.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAll}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Segarkan
        </button>
      </div>

      {/* Revealed secrets banners */}
      {revealedApiKey && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                Salin API Key Baru Sekarang (Hanya Ditampilkan Sekali)
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <code className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900">
                  {revealedApiKey}
                </code>
                <CopyButton text={revealedApiKey} label="Salin API Key" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRevealedApiKey(null)}
              className="text-xs font-medium text-amber-800 hover:underline"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      {revealedSecret && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <AlertTriangle className="h-4 w-4 text-amber-700" />
                Salin Webhook HMAC Secret (Hanya Ditampilkan Sekali)
              </p>
              <p className="mt-1 text-xs text-amber-900">
                Simpan sebagai <code className="font-mono">QRISGATE_WEBHOOK_SECRET</code> di backend toko untuk memverifikasi header{" "}
                <code className="font-mono">X-QrisGate-Signature</code>.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <code className="rounded-lg border border-amber-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-900">
                  {revealedSecret}
                </code>
                <CopyButton text={revealedSecret} label="Salin Secret" />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRevealedSecret(null)}
              className="text-xs font-medium text-amber-800 hover:underline"
            >
              Tutup
            </button>
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* API Keys */}
        <div className="rounded-xl border border-[#E5E2D9] bg-white p-6 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <KeyRound className="h-4 w-4" />
            API Keys
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Kunci hanya disimpan dalam bentuk hash SHA-256 di database.
          </p>

          <form onSubmit={handleCreateApiKey} className="mt-4 flex gap-2">
            <input
              type="text"
              required
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
              placeholder="Nama kunci, cth. Bot Telegram Produksi"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-slate-900"
            />
            <button
              type="submit"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#121C18] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Buat Key
            </button>
          </form>

          <div className="mt-4 divide-y divide-slate-100">
            {apiKeys.map((k) => (
              <div
                key={k.id}
                className="flex items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">{k.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    {k.keyPrefix}•••••••• · Dipakai: {formatRelativeTime(k.lastUsedAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteKey(k.id)}
                  className="rounded-md p-1.5 text-rose-600 hover:bg-rose-50"
                  title="Cabut API Key"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
            {apiKeys.length === 0 && (
              <p className="py-6 text-center text-xs text-slate-400">
                Belum ada API key.
              </p>
            )}
          </div>
        </div>

        {/* Webhook Config */}
        <div className="rounded-xl border border-[#E5E2D9] bg-white p-6 lg:col-span-6">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Webhook className="h-4 w-4" />
            Konfigurasi Webhook
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Dilindungi SSRF Guard &amp; penandatanganan HMAC-SHA256 (retry hingga 6x).
          </p>

          <form
            onSubmit={(e) => handleSaveWebhook(e, false)}
            className="mt-4 space-y-3"
          >
            <div>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Endpoint URL Webhook
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setWebhookUrl(`${window.location.origin}/api/webhook-sink`)
                  }
                  className="text-[11px] font-semibold text-emerald-700 hover:underline"
                >
                  Pakai Local Sink Bawaan
                </button>
              </div>
              <input
                type="url"
                required
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://tokomu.id/api/webhook/qrisgate"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-slate-900"
              />
            </div>

            {webhookConfig && (
              <p className="text-[11px] text-slate-500">
                Secret aktif:{" "}
                <code className="font-mono text-slate-800">
                  {webhookConfig.secretPrefix}••••
                </code>{" "}
                (terenkripsi AES-256-GCM)
              </p>
            )}

            {webhookMsg && (
              <div
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                  webhookMsg.type === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                {webhookMsg.type === "ok" && (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                )}
                {webhookMsg.text}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingWebhook}
                className="rounded-lg bg-[#121C18] px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                {savingWebhook ? "Menyimpan..." : "Simpan URL"}
              </button>
              {webhookConfig && (
                <>
                  <button
                    type="button"
                    disabled={testingPing}
                    onClick={handleTestPing}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {testingPing ? "Mengirim..." : "Kirim Ping Uji Coba"}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleSaveWebhook(e, true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Putar Secret
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      </div>

      {/* Webhook Delivery History */}
      <div className="overflow-hidden rounded-xl border border-[#E5E2D9] bg-white">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Pengiriman Webhook ({deliveries.length})
          </h2>
          <button
            type="button"
            onClick={() => handleRetryDelivery()}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Proses Antrean Retry
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-6 py-3 font-semibold">Event &amp; Referensi</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">HTTP / Percobaan</th>
                <th className="px-6 py-3 font-semibold">Waktu</th>
                <th className="px-6 py-3 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deliveries.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5">
                    <p className="font-mono font-semibold text-slate-900">
                      {d.eventType} · {d.payment.reference}
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                      {d.eventId}
                    </p>
                  </td>
                  <td className="px-6 py-3.5">
                    <StatusBadge status={d.status} />
                    {d.lastError && (
                      <p className="mt-1 max-w-xs truncate text-[11px] text-rose-600">
                        {d.lastError}
                      </p>
                    )}
                  </td>
                  <td className="px-6 py-3.5 font-mono text-slate-700">
                    {d.lastHttpStatus ? `HTTP ${d.lastHttpStatus}` : "—"} ·{" "}
                    {d.attempts}/{d.maxAttempts}
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">
                    {formatWibDateTime(d.deliveredAt ?? d.createdAt)}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => handleRetryDelivery(d.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E5E2D9] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Kirim Ulang
                    </button>
                  </td>
                </tr>
              ))}
              {deliveries.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                    Belum ada pengiriman webhook. Simulasikan pembayaran lunas di halaman Pembayaran.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Built-in Local Webhook Sink Inspector */}
      <div className="rounded-xl border border-[#E5E2D9] bg-white p-6">
        <h2 className="text-sm font-bold text-slate-900">
          Inspektor Local Webhook Sink (<code className="font-mono text-xs">/api/webhook-sink</code>)
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Menampilkan event webhook terbaru yang diterima oleh endpoint pengujian lokal beserta tanda tangan HMAC-nya.
        </p>
        <div className="mt-4 space-y-3">
          {sinkEvents.slice(0, 5).map((ev, idx) => (
            <div
              key={`${ev.eventId ?? idx}-${ev.receivedAt}`}
              className="rounded-lg border border-[#E5E2D9] bg-slate-950 p-4 text-slate-200"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-emerald-400">
                <span>
                  {ev.event ?? "event"} · {ev.eventId ?? "—"}
                </span>
                <span className="text-slate-400">{formatWibDateTime(ev.receivedAt)}</span>
              </div>
              <p className="mt-1 truncate font-mono text-[11px] text-slate-400">
                X-QrisGate-Signature: {ev.signature ?? "—"}
              </p>
              <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-slate-300">
                <code>{JSON.stringify(ev.body, null, 2)}</code>
              </pre>
            </div>
          ))}
          {sinkEvents.length === 0 && (
            <p className="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400">
              Belum ada webhook masuk ke local sink. Klik &ldquo;Kirim Ping Uji Coba&rdquo; atau simulasikan pembayaran lunas!
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState, useCallback } from "react";
import { RefreshCw, Smartphone, FlaskConical } from "lucide-react";
import { formatIdr, formatWibDateTime } from "@/lib/format";
import { SAMPLE_ANDROID_NOTIFICATIONS } from "@/lib/notifications/parsers";
import { StatusBadge } from "@/components/StatusBadge";

interface MutationItem {
  id: string;
  provider: string;
  providerTxId: string;
  amount: number;
  rawTitle: string | null;
  rawBody: string | null;
  payerName: string | null;
  sourceApp: string | null;
  receivedAt: string;
  status: string;
  gateway: { id: string; name: string };
  matchedPayment: { id: string; reference: string; status: string } | null;
}

interface GatewayOption {
  id: string;
  name: string;
  isActive: boolean;
}

export default function MutationsPage() {
  const [mutations, setMutations] = useState<MutationItem[]>([]);
  const [gateways, setGateways] = useState<GatewayOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Live parser tester
  const [gatewayId, setGatewayId] = useState("");
  const [packageName, setPackageName] = useState("com.bca.merchant");
  const [title, setTitle] = useState("Merchant BCA");
  const [text, setText] = useState(
    "Anda telah menerima pembayaran QRIS sebesar Rp 30.042 dari GOPAY."
  );
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mutRes, gwRes] = await Promise.all([
        fetch("/api/console/mutations", { cache: "no-store" }),
        fetch("/api/console/gateways", { cache: "no-store" }),
      ]);
      if (mutRes.ok) {
        const json = await mutRes.json();
        setMutations(json.mutations ?? []);
      }
      if (gwRes.ok) {
        const json = await gwRes.json();
        const list: GatewayOption[] = json.gateways ?? [];
        setGateways(list);
        if (!gatewayId && list.length > 0) {
          const active = list.find((g) => g.isActive) ?? list[0];
          setGatewayId(active.id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [gatewayId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runNotificationTest(dryRun: boolean) {
    if (!gatewayId) return;
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/console/mutations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ gatewayId, packageName, title, text, dryRun }),
      });
      const json = await res.json();
      setTestResult(JSON.stringify(json, null, 2));
      if (!dryRun) {
        await loadData();
      }
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Mutasi Masuk &amp; Uji Parser Android
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Audit seluruh notifikasi pembayaran yang masuk dari HP kasir dan uji format notifikasi bank/e-wallet baru.
          </p>
        </div>
        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Segarkan
        </button>
      </div>

      {/* Interactive Parser & Ingest Tester */}
      <div className="rounded-xl border border-[#E5E2D9] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <FlaskConical className="h-4 w-4 text-emerald-700" />
              Uji Parser Notifikasi Android (BCA, DANA, Livin&apos;, BNI, BRI, GoPay, ShopeePay)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Tempel teks notifikasi asli dari HP merchant untuk menguji ekstraksi nominal atau langsung jalankan rekonsiliasi.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_ANDROID_NOTIFICATIONS.slice(0, 5).map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setPackageName(sample.packageName);
                  setTitle(sample.title);
                  setText(sample.template(30042));
                }}
                className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-200"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Gateway Target
            </label>
            <select
              value={gatewayId}
              onChange={(e) => setGatewayId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-slate-900"
            >
              {gateways.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} {g.isActive ? "(Aktif)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Package Name Android
            </label>
            <input
              type="text"
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Judul Notifikasi
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs outline-none focus:border-slate-900"
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="block text-xs font-semibold text-slate-700">
            Isi Teks Notifikasi
          </label>
          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs outline-none focus:border-slate-900"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={testing || !gatewayId}
            onClick={() => runNotificationTest(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            Uji Parse Saja (Dry Run)
          </button>
          <button
            type="button"
            disabled={testing || !gatewayId}
            onClick={() => runNotificationTest(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#121C18] px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
          >
            <Smartphone className="h-3.5 w-3.5" />
            Ingest &amp; Rekonsiliasi ke DB
          </button>
        </div>

        {testResult && (
          <pre className="mt-4 max-h-56 overflow-auto rounded-lg bg-slate-950 p-4 font-mono text-[11px] text-emerald-300">
            <code>{testResult}</code>
          </pre>
        )}
      </div>

      {/* Incoming Mutations Table */}
      <div className="overflow-hidden rounded-xl border border-[#E5E2D9] bg-white">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Mutasi Masuk ({mutations.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className="px-6 py-3 font-semibold">Nominal</th>
                <th className="px-6 py-3 font-semibold">Provider &amp; Teks Asli</th>
                <th className="px-6 py-3 font-semibold">Status</th>
                <th className="px-6 py-3 font-semibold">Pesanan Cocok</th>
                <th className="px-6 py-3 font-semibold">Diterima</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mutations.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3.5 font-mono font-bold text-slate-900 tabular-nums">
                    {formatIdr(m.amount)}
                  </td>
                  <td className="max-w-md px-6 py-3.5">
                    <p className="font-semibold text-slate-800">
                      {m.provider}
                      {m.sourceApp ? ` · ${m.sourceApp}` : ""}
                      {m.payerName ? ` (${m.payerName})` : ""}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                      {m.rawBody ?? m.providerTxId}
                    </p>
                  </td>
                  <td className="px-6 py-3.5">
                    <StatusBadge status={m.status} />
                  </td>
                  <td className="px-6 py-3.5 font-mono text-slate-700">
                    {m.matchedPayment ? m.matchedPayment.reference : "—"}
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">
                    {formatWibDateTime(m.receivedAt)}
                  </td>
                </tr>
              ))}
              {mutations.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                    Belum ada mutasi masuk.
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

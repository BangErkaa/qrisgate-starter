"use client";

import { useState } from "react";
import { Check, ArrowRight } from "lucide-react";
import { CopyButton } from "@/components/CopyButton";

const PRESETS = [
  { base: 15000, code: 42 },
  { base: 45000, code: 19 },
  { base: 120000, code: 63 },
  { base: 350000, code: 87 },
];

const CODE_SNIPPETS: Record<string, { label: string; code: string }> = {
  curl: {
    label: "cURL",
    code: `curl -X POST 'https://gateway.tokomu.id/api/v1/payments' \\
  -H 'Authorization: Bearer qg_live_xxxxxxxxxxxx' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "reference": "INV-2026-0842",
    "amount": 45000
  }'`,
  },
  node: {
    label: "Node.js",
    code: `const res = await fetch(\`\${process.env.QRISGATE_URL}/api/v1/payments\`, {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.QRISGATE_API_KEY}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    reference: "INV-2026-0842",
    amount: 45000,
  }),
});

const { data } = await res.json();
// data.pay_amount => 45019, data.qris => string QRIS dinamis siap render`,
  },
  php: {
    label: "PHP",
    code: `$ch = curl_init(getenv('QRISGATE_URL') . '/api/v1/payments');
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    'Authorization: Bearer ' . getenv('QRISGATE_API_KEY'),
    'Content-Type: application/json',
  ],
  CURLOPT_POSTFIELDS => json_encode([
    'reference' => 'INV-2026-0842',
    'amount' => 45000,
  ]),
]);
$payment = json_decode(curl_exec($ch), true)['data'];`,
  },
  python: {
    label: "Python",
    code: `import os, requests

res = requests.post(
    f"{os.environ['QRISGATE_URL']}/api/v1/payments",
    headers={"Authorization": f"Bearer {os.environ['QRISGATE_API_KEY']}"},
    json={"reference": "INV-2026-0842", "amount": 45000},
    timeout=15,
)
payment = res.json()["data"]
print(payment["pay_amount"], payment["status"])`,
  },
};

export function TreasuryFlowPreview() {
  const [mode, setMode] = useState<"gopay" | "android">("gopay");
  const [presetIdx, setPresetIdx] = useState(1);

  const selected = PRESETS[presetIdx];
  const total = selected.base + selected.code;

  return (
    <div className="card-treasury overflow-hidden rounded-2xl">
      {/* Top Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E2D9] bg-[#FAF9F6] px-6 py-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#7C8580]">
            Buku Besar Rekonsiliasi
          </p>
          <p className="mt-0.5 font-mono text-sm font-semibold text-[#121C18]">
            INV-2026-0842
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-[#E5E2D9] bg-white p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setMode("gopay")}
            className={`rounded-md px-2.5 py-1 transition ${
              mode === "gopay"
                ? "bg-[#121C18] text-white"
                : "text-[#525C57] hover:text-[#121C18]"
            }`}
          >
            Kasir GoPay (Tanpa HP)
          </button>
          <button
            type="button"
            onClick={() => setMode("android")}
            className={`rounded-md px-2.5 py-1 transition ${
              mode === "android"
                ? "bg-[#121C18] text-white"
                : "text-[#525C57] hover:text-[#121C18]"
            }`}
          >
            Notifikasi HP
          </button>
        </div>
      </div>

      <div className="p-6">
        {/* Preset Selector */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#525C57]">
            Nominal pesanan
          </span>
          <div className="flex gap-1.5">
            {PRESETS.map((p, idx) => (
              <button
                key={p.base}
                type="button"
                onClick={() => setPresetIdx(idx)}
                className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition ${
                  presetIdx === idx
                    ? "bg-[#121C18] text-white"
                    : "bg-[#F0EEE8] text-[#525C57] hover:bg-[#E5E2D9]"
                }`}
              >
                {p.base / 1000}rb
              </button>
            ))}
          </div>
        </div>

        {/* Accounting Ledger Summary */}
        <div className="mt-5 rounded-xl border border-[#E5E2D9] bg-[#FAF9F6] p-4">
          <div className="flex items-center justify-between text-xs text-[#525C57]">
            <span>Harga dasar</span>
            <span className="font-mono font-medium text-[#121C18] tabular-nums">
              Rp {selected.base.toLocaleString("id-ID")}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-xs text-[#525C57]">
            <span>Kode pembeda unik (anti-bentrok)</span>
            <span className="font-mono font-semibold text-[#0D6E52] tabular-nums">
              + Rp {selected.code}
            </span>
          </div>
          <div className="mt-3 flex items-baseline justify-between border-t border-[#E5E2D9] pt-3">
            <span className="text-xs font-semibold text-[#121C18]">
              Total ditanam di QRIS (Tag 54)
            </span>
            <span className="font-mono text-xl font-bold tracking-tight text-[#121C18] tabular-nums">
              Rp {total.toLocaleString("id-ID")}
            </span>
          </div>
        </div>

        {/* Settlement Timeline */}
        <div className="mt-5 divide-y divide-[#EFECE4]">
          <div className="flex items-start justify-between gap-4 py-3">
            <div>
              <p className="text-xs font-semibold text-[#121C18]">
                1. QRIS Dinamis Diterbitkan
              </p>
              <p className="mt-0.5 text-[11px] text-[#525C57]">
                Tag 01 → <code className="font-mono">12</code> · Tag 54 →{" "}
                <code className="font-mono">{total}</code> · CRC16 tervalidasi lokal
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[#7C8580]">
              24 ms
            </span>
          </div>

          <div className="flex items-start justify-between gap-4 py-3">
            <div>
              <p className="text-xs font-semibold text-[#121C18]">
                2.{" "}
                {mode === "gopay"
                  ? "Terbaca dari Sesi Kasir GoPay Merchant"
                  : "Notifikasi HP Merchant BCA / DANA Masuk"}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-[#525C57]">
                {mode === "gopay"
                  ? `GoBiz Feed · grossAmount=Rp ${total.toLocaleString("id-ID")} · status=settlement`
                  : `POST /api/v1/ingest/notification · Rp ${total.toLocaleString("id-ID")}`}
              </p>
            </div>
            <span className="shrink-0 font-mono text-[11px] text-[#7C8580]">
              {mode === "gopay" ? "~8 dtk" : "~3 dtk"}
            </span>
          </div>

          <div className="flex items-start justify-between gap-4 pt-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold text-[#0B5A43]">
                <Check className="h-3.5 w-3.5 text-[#0D6E52]" />
                3. Terverifikasi 3 Lapis &amp; Webhook Terkirim
              </p>
              <p className="mt-0.5 text-[11px] text-[#525C57]">
                Klaim unik DB terkunci <ArrowRight className="inline h-3 w-3" />{" "}
                <code className="font-mono text-[#0D6E52]">payment.paid</code>{" "}
                (HMAC-SHA256)
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-[#E7F4EF] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#0B5A43]">
              200 OK
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DeveloperCodeBand() {
  const [lang, setLang] = useState<string>("curl");
  const current = CODE_SNIPPETS[lang];

  return (
    <div className="overflow-hidden rounded-2xl border border-[#24342D] bg-[#0D1512]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E2C26] px-4 py-3">
        <div className="flex items-center gap-1">
          {Object.entries(CODE_SNIPPETS).map(([key, item]) => (
            <button
              key={key}
              type="button"
              onClick={() => setLang(key)}
              className={`rounded-md px-3 py-1 text-xs font-medium transition ${
                lang === key
                  ? "bg-[#1D2D26] text-[#F6F5F1]"
                  : "text-[#8FA098] hover:text-[#D9E2DE]"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <CopyButton text={current.code} variant="dark" />
      </div>

      <pre className="overflow-x-auto p-5 font-mono text-xs leading-relaxed text-[#E2EAE6]">
        <code>{current.code}</code>
      </pre>

      <div className="border-t border-[#1E2C26] bg-[#121C18] px-5 py-4">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[11px] font-semibold text-[#34D399]">
            201 Created · application/json
          </span>
          <span className="font-mono text-[11px] text-[#7D8F87]">
            idempotent on reference
          </span>
        </div>
        <pre className="mt-2 overflow-x-auto font-mono text-[11px] leading-relaxed text-[#B6C4BD]">
          <code>{`{
  "success": true,
  "data": {
    "id": "pay_cm98f2a...",
    "reference": "INV-2026-0842",
    "amount": 45000,
    "unique_code": 19,
    "pay_amount": 45019,
    "status": "pending",
    "qris": "00020101021226...540545019...6304E7B1",
    "expires_at": "2026-12-29T09:15:00.000Z"
  }
}`}</code>
        </pre>
      </div>
    </div>
  );
}

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { CopyButton } from "@/components/CopyButton";

const CREATE_CURL = `curl -X POST 'http://localhost:3000/api/v1/payments' \\
  -H 'Authorization: Bearer qg_live_demo_api_key_for_local_testing_001' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "reference": "ORDER-2026-001",
    "amount": 25000
  }'`;

const CHECK_CURL = `curl 'http://localhost:3000/api/v1/payments/ORDER-2026-001' \\
  -H 'Authorization: Bearer qg_live_demo_api_key_for_local_testing_001'`;

const VERIFY_WEBHOOK_NODE = `import crypto from "crypto";

export function verifyQrisGateWebhook(req, rawBody, webhookSecret) {
  const ts = req.headers["x-qrisgate-timestamp"];
  const sig = req.headers["x-qrisgate-signature"];

  if (!ts || !sig || !/^\\d+$/.test(ts)) return false;

  // Tolak replay attack (> 5 menit)
  const now = Math.floor(Date.now() / 1000);
  if (Math.abs(now - Number(ts)) > 300) return false;

  const expected =
    "sha256=" +
    crypto
      .createHmac("sha256", webhookSecret)
      .update(\`\${ts}.\${rawBody}\`, "utf8")
      .digest("hex");

  return crypto.timingSafeEqual(
    Buffer.from(expected, "utf8"),
    Buffer.from(sig, "utf8")
  );
}`;

const INGEST_ANDROID_CURL = `curl -X POST 'http://localhost:3000/api/v1/ingest/notification' \\
  -H 'X-Device-Key: qg_dev_demo_android_listener_key_2026' \\
  -H 'Content-Type: application/json' \\
  -d '{
    "package_name": "com.bca.merchant",
    "title": "Merchant BCA",
    "text": "Anda telah menerima pembayaran QRIS sebesar Rp 30.042 dari GOPAY."
  }'`;

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#121C18]">
      <header className="sticky top-0 z-20 border-b border-[#E5E2D9] bg-[#F6F5F1]/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5">
              <BrandMark variant="dark" size="sm" />
              <span className="text-sm font-bold tracking-tight text-[#121C18]">
                QrisGate
              </span>
            </Link>
            <span className="text-[#C7C2B6]">/</span>
            <span className="text-xs font-medium text-[#525C57]">
              Dokumentasi Integrasi
            </span>
          </div>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#121C18] hover:bg-[#FAF9F6]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Ke Console
          </Link>
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12">
        <aside className="hidden lg:col-span-3 lg:block">
          <nav className="sticky top-24 space-y-1 text-[13px]">
            <p className="mb-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7C8580]">
              Daftar Isi
            </p>
            {[
              { href: "#gopay-kasir", label: "Mode Kasir GoPay (Tanpa HP)" },
              { href: "#auth", label: "Autentikasi REST API" },
              { href: "#create", label: "Buat Pembayaran QRIS" },
              { href: "#status", label: "Cek Status & Batal" },
              { href: "#webhook", label: "Verifikasi Webhook HMAC" },
              { href: "#android", label: "Mode Notifikasi Android" },
              { href: "#errors", label: "Kode Status HTTP" },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="block rounded-lg px-3 py-1.5 text-[#525C57] transition hover:bg-[#EAE7DF] hover:text-[#121C18]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>

        <article className="space-y-8 lg:col-span-9">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0D6E52]">
              Developer Reference
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-[#121C18]">
              Dokumentasi Integrasi QrisGate
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-[#525C57]">
              Hubungkan checkout toko online, bot Telegram, atau bot WhatsApp ke
              REST API QrisGate. Simpan API key dan secret webhook hanya di sisi
              backend.
            </p>
          </div>

          <section id="gopay-kasir" className="card-treasury-flat rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#121C18]">
              1. Koneksi Akun Kasir GoPay Merchant (Tanpa HP Standby)
            </h2>
            <ol className="mt-3 list-decimal space-y-1.5 pl-4 text-sm text-[#525C57]">
              <li>
                Di aplikasi <strong>GoPay Merchant (GoBiz)</strong>, tambahkan
                staf baru dengan role <strong>Kasir</strong> memakai nomor HP
                terpisah agar akses terbatas hanya baca transaksi.
              </li>
              <li>
                Buka menu <strong>Gateway &amp; QRIS</strong> di QrisGate Console
                → pilih tab <strong>GoPay Kasir (Tanpa HP)</strong> → masukkan
                nomor HP Kasir dan verifikasi OTP SMS.
              </li>
              <li>
                Pilih outlet toko yang muncul (QRIS statis otomatis terbaca jika
                tersedia). Background poller server otomatis memeriksa mutasi
                tiap 8 detik hanya ketika ada pesanan <code className="font-mono text-xs">PENDING</code>.
              </li>
            </ol>
          </section>

          <section id="auth" className="card-treasury-flat rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#121C18]">
              2. Autentikasi REST API
            </h2>
            <p className="mt-2 text-sm text-[#525C57]">
              Buat API key dari menu <strong>API &amp; Webhook</strong> lalu
              sertakan pada salah satu header berikut:
            </p>
            <div className="mt-4 rounded-xl bg-[#121C18] p-4 font-mono text-xs text-[#E2EAE6]">
              Authorization: Bearer &lt;QRISGATE_API_KEY&gt;
              <br />
              <span className="text-[#6B7E75]"># atau</span>
              <br />
              X-API-Key: &lt;QRISGATE_API_KEY&gt;
            </div>
          </section>

          <section id="create" className="card-treasury-flat rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#121C18]">
                3. Buat Pembayaran QRIS Dinamis
              </h2>
              <span className="rounded-md bg-[#E7F4EF] px-2.5 py-1 font-mono text-xs font-semibold text-[#0B5A43]">
                POST /api/v1/payments
              </span>
            </div>
            <p className="mt-2 text-sm text-[#525C57]">
              Idempoten terhadap <code className="rounded bg-[#F0EEE8] px-1.5 py-0.5 font-mono text-xs">reference</code>.
              Mengembalikan HTTP <code className="font-mono text-xs">201</code>{" "}
              untuk tagihan baru atau <code className="font-mono text-xs">200</code>{" "}
              bila diulang dengan nominal sama.
            </p>

            <div className="mt-4 overflow-hidden rounded-xl bg-[#121C18]">
              <div className="flex items-center justify-between border-b border-[#22342C] px-4 py-2.5">
                <span className="font-mono text-[11px] text-[#8FA098]">cURL</span>
                <CopyButton
                  text={CREATE_CURL}
                  variant="dark"
                />
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs text-[#E2EAE6]">
                <code>{CREATE_CURL}</code>
              </pre>
            </div>
          </section>

          <section id="status" className="card-treasury-flat rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#121C18]">
                4. Cek Status &amp; Batalkan Pembayaran
              </h2>
              <span className="rounded-md bg-[#F0EEE8] px-2.5 py-1 font-mono text-xs font-semibold text-[#2A342F]">
                GET /api/v1/payments/{"{id|reference}"}
              </span>
            </div>
            <p className="mt-2 text-sm text-[#525C57]">
              Jika bot tidak memakai webhook, cek status setiap 8–15 detik saat{" "}
              <code className="font-mono text-xs">pending</code>. Untuk
              membatalkan tagihan aktif, kirim{" "}
              <code className="font-mono text-xs">POST /api/v1/payments/{"{id}"}/cancel</code>.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl bg-[#121C18]">
              <div className="flex items-center justify-between border-b border-[#22342C] px-4 py-2.5">
                <span className="font-mono text-[11px] text-[#8FA098]">cURL</span>
                <CopyButton
                  text={CHECK_CURL}
                  variant="dark"
                />
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs text-[#E2EAE6]">
                <code>{CHECK_CURL}</code>
              </pre>
            </div>
          </section>

          <section id="webhook" className="card-treasury-flat rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#121C18]">
              5. Verifikasi Webhook HMAC-SHA256
            </h2>
            <p className="mt-2 text-sm text-[#525C57]">
              Verifikasi header <code className="font-mono text-xs">X-QrisGate-Signature</code>{" "}
              atas <code className="font-mono text-xs">timestamp + &quot;.&quot; + rawBody</code>{" "}
              sebelum memproses pesanan, dan balas HTTP 2xx.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl bg-[#121C18]">
              <div className="flex items-center justify-between border-b border-[#22342C] px-4 py-2.5">
                <span className="font-mono text-[11px] text-[#8FA098]">Node.js</span>
                <CopyButton
                  text={VERIFY_WEBHOOK_NODE}
                  variant="dark"
                />
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs text-[#E2EAE6]">
                <code>{VERIFY_WEBHOOK_NODE}</code>
              </pre>
            </div>
          </section>

          <section id="android" className="card-treasury-flat rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#121C18]">
                6. Mode Alternatif: Notifikasi HP Android (Multi-Bank)
              </h2>
              <span className="rounded-md bg-[#F0EEE8] px-2.5 py-1 font-mono text-xs font-semibold text-[#2A342F]">
                POST /api/v1/ingest/notification
              </span>
            </div>
            <p className="mt-2 text-sm text-[#525C57]">
              Untuk BCA Merchant, DANA Bisnis, Livin&apos;, BNI, dan BRI, teruskan
              notifikasi HP kasir (via MacroDroid atau APK Android) dengan header{" "}
              <code className="font-mono text-xs">X-Device-Key</code>.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl bg-[#121C18]">
              <div className="flex items-center justify-between border-b border-[#22342C] px-4 py-2.5">
                <span className="font-mono text-[11px] text-[#8FA098]">cURL</span>
                <CopyButton
                  text={INGEST_ANDROID_CURL}
                  variant="dark"
                />
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs text-[#E2EAE6]">
                <code>{INGEST_ANDROID_CURL}</code>
              </pre>
            </div>
          </section>

          <section id="errors" className="card-treasury-flat rounded-2xl p-6">
            <h2 className="text-base font-bold text-[#121C18]">
              7. Kode Status HTTP
            </h2>
            <div className="mt-3 divide-y divide-[#EFECE4] text-xs">
              {[
                ["200", "Status ditemukan atau request pembuatan diulang (idempoten)."],
                ["201", "Pembayaran QRIS dinamis baru berhasil dibuat."],
                ["400", "Format JSON, referensi, atau nominal tidak valid."],
                ["401", "API Key atau Device Key tidak valid."],
                ["404", "Pembayaran tidak ditemukan pada akun ini."],
                ["409", "Konflik referensi, gateway belum siap, atau 99 slot kode unik penuh."],
                ["500", "Kesalahan internal server."],
              ].map(([code, desc]) => (
                <div key={code} className="flex items-baseline gap-4 py-2.5">
                  <span className="w-12 shrink-0 font-mono font-bold text-[#121C18]">
                    {code}
                  </span>
                  <span className="text-[#525C57]">{desc}</span>
                </div>
              ))}
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}

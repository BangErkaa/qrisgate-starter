import Link from "next/link";
import { ArrowUpRight, Check } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import {
  DeveloperCodeBand,
  TreasuryFlowPreview,
} from "@/components/LandingInteractive";

const PILLARS = [
  {
    num: "01",
    title: "Login Akun Kasir, Tanpa HP Standby",
    body: "Hubungkan nomor HP akun Kasir GoPay Merchant (role baca saja) langsung lewat OTP SMS di Console. Server menarik mutasi secara otomatis setiap 8 detik khusus saat ada transaksi aktif.",
  },
  {
    num: "02",
    title: "QRIS Dinamis Presisi EMVCo",
    body: "Unggah foto QRIS toko atau tempel string statis. Setiap pesanan memperoleh kode pembeda unik bebas bentrok, nominal ditanam ke Tag 54, dan checksum CRC16-CCITT dihitung lokal.",
  },
  {
    num: "03",
    title: "Klaim Unik Ditegakkan Database",
    body: "Advisory lock PostgreSQL dan constraint UNIQUE pada ID mutasi memastikan satu transfer masuk tidak pernah bisa melunasi dua pesanan, sekalipun terjadi lonjakan transaksi bersamaan.",
  },
];

const SECURITY_LEDGER = [
  {
    label: "Arsitektur Non-Custodial",
    spec: "Rp 0 dana dititipkan — pembayaran pembeli masuk langsung ke rekening merchant milikmu.",
  },
  {
    label: "Enkripsi Kredensial Sesi",
    spec: "Token GoPay Kasir & secret webhook dienkripsi AES-256-GCM dengan master key di luar database.",
  },
  {
    label: "Penandatanganan Webhook",
    spec: "HMAC-SHA256 atas timestamp + raw body, proteksi replay attack 5 menit, dan retry hingga 6 kali.",
  },
  {
    label: "SSRF Guard & Anti-Redirect",
    spec: "Validasi DNS endpoint webhook memblokir IP privat/loopback/metadata serta menolak redirect HTTP.",
  },
  {
    label: "API & Device Key Ter-hash",
    spec: "Database hanya menyimpan prefiks dan hash SHA-256; kunci utuh hanya tampil sekali saat diterbitkan.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#121C18]">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5E2D9]/90 bg-[#F6F5F1]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark variant="dark" size="md" />
            <span className="text-[15px] font-bold tracking-tight text-[#121C18]">
              QrisGate
            </span>
          </Link>

          <nav className="hidden items-center gap-8 text-[13px] font-medium text-[#525C57] md:flex">
            <a href="#arsitektur" className="transition hover:text-[#121C18]">
              Arsitektur
            </a>
            <a href="#mode-deteksi" className="transition hover:text-[#121C18]">
              Mode Deteksi
            </a>
            <a href="#api" className="transition hover:text-[#121C18]">
              REST API
            </a>
            <a href="#keamanan" className="transition hover:text-[#121C18]">
              Keamanan
            </a>
            <Link href="/docs" className="transition hover:text-[#121C18]">
              Dokumentasi
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-[13px] font-medium text-[#525C57] transition hover:bg-[#EAE7DF] hover:text-[#121C18]"
            >
              Masuk
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#121C18] px-4 py-2 text-[13px] font-semibold text-[#F6F5F1] transition hover:bg-[#1E2E27]"
            >
              Console
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Editorial Hero */}
      <section className="border-b border-[#E5E2D9]">
        <div className="mx-auto grid max-w-6xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0D6E52]">
              Self-Hosted QRIS Treasury &amp; Reconciliation
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-[-0.03em] text-[#121C18] sm:text-[52px] sm:leading-[1.08]">
              Pembayaran QRIS otomatis,{" "}
              <span className="font-serif font-normal italic text-[#0D6E52]">
                langsung
              </span>{" "}
              ke rekeningmu.
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-[#525C57] sm:text-base">
              Infrastruktur payment gateway mandiri yang menghubungkan akun
              Kasir GoPay Merchant tanpa HP standby maupun notifikasi multi-bank
              Android—dengan REST API idempoten, buku besar PostgreSQL, dan
              webhook bertanda tangan HMAC-SHA256.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-lg bg-[#121C18] px-5 py-3 text-sm font-semibold text-[#F6F5F1] transition hover:bg-[#1E2E27]"
              >
                Buka Console Merchant
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 rounded-lg border border-[#D5D0C4] bg-white px-5 py-3 text-sm font-semibold text-[#121C18] transition hover:bg-[#FAF9F6]"
              >
                Dokumentasi API
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-[#E5E2D9] pt-6">
              <div>
                <p className="font-mono text-lg font-bold text-[#121C18] tabular-nums">
                  Rp 0
                </p>
                <p className="mt-0.5 text-xs text-[#7C8580]">
                  Potongan gateway
                </p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-[#121C18]">
                  Tanpa HP
                </p>
                <p className="mt-0.5 text-xs text-[#7C8580]">
                  Mode Kasir GoPay
                </p>
              </div>
              <div>
                <p className="font-mono text-lg font-bold text-[#121C18]">
                  AES-256
                </p>
                <p className="mt-0.5 text-xs text-[#7C8580]">
                  Sesi terenkripsi
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <TreasuryFlowPreview />
          </div>
        </div>
      </section>

      {/* Architectural 3-Column Pillars */}
      <section
        id="arsitektur"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
      >
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0D6E52]">
            Dirancang Untuk Keandalan
          </p>
          <h2 className="mt-2.5 text-3xl font-semibold tracking-[-0.025em] text-[#121C18] sm:text-4xl">
            Bukan sekadar skrip cek mutasi—{" "}
            <span className="font-serif font-normal italic">
              infrastruktur rekonsiliasi penuh.
            </span>
          </h2>
        </div>

        <div className="mt-12 grid divide-y divide-[#E5E2D9] border-y border-[#E5E2D9] md:grid-cols-3 md:divide-x md:divide-y-0">
          {PILLARS.map((item) => (
            <div key={item.num} className="py-8 md:px-8 md:first:pl-0 md:last:pr-0">
              <span className="font-mono text-xs font-semibold text-[#0D6E52]">
                {item.num}
              </span>
              <h3 className="mt-3 text-base font-semibold text-[#121C18]">
                {item.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[#525C57]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Dual-Mode Detection Comparison */}
      <section
        id="mode-deteksi"
        className="border-y border-[#E5E2D9] bg-white py-16 lg:py-24"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0D6E52]">
                Dua Jalur Deteksi
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-[#121C18]">
                Pilih jalur yang paling cocok untuk operasional tokomu.
              </h2>
            </div>
            <p className="max-w-sm text-sm text-[#525C57]">
              Integrasi API di sisi bot atau toko tetap sama persis—ganti
              gateway aktif kapan saja dari Console.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {/* Mode 1: GoPay Kasir */}
            <div className="rounded-2xl border border-[#121C18] bg-[#121C18] p-8 text-[#F6F5F1]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6EE7B7]">
                  Direkomendasikan · Tanpa HP
                </span>
                <span className="rounded-full border border-[#2A3F36] bg-[#1A2B24] px-2.5 py-0.5 text-[11px] font-medium text-[#CBE7DC]">
                  Server Polling
                </span>
              </div>
              <h3 className="mt-4 text-2xl font-semibold tracking-tight">
                Akun Kasir GoPay Merchant
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#A8B7B0]">
                Tambahkan sub-akun Kasir di aplikasi GoPay Merchant (GoBiz),
                lalu login sekali via OTP SMS di QrisGate Console.
              </p>

              <ul className="mt-6 space-y-2.5 border-t border-[#22342C] pt-6 text-sm text-[#D7E2DD]">
                {[
                  "Tidak butuh HP Android standby 24 jam",
                  "Role Kasir hanya bisa membaca transaksi (aman, tidak bisa tarik dana)",
                  "QRIS statis outlet terdeteksi otomatis saat login",
                  "Auto-refresh token sesi & smart polling hanya saat ada order PENDING",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Mode 2: Android Notification */}
            <div className="rounded-2xl border border-[#E5E2D9] bg-[#FAF9F6] p-8">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#525C57]">
                  Multi-Bank &amp; E-Wallet
                </span>
                <span className="rounded-full border border-[#DFDCD2] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#525C57]">
                  Push Notification
                </span>
              </div>
              <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#121C18]">
                Notifikasi HP Kasir Android
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#525C57]">
                Untuk merchant bank yang belum memiliki portal sesi—teruskan
                notifikasi HP secara instan memakai MacroDroid atau APK listener.
              </p>

              <ul className="mt-6 space-y-2.5 border-t border-[#E5E2D9] pt-6 text-sm text-[#35403B]">
                {[
                  "Parser bawaan: BCA Merchant, DANA Bisnis, Livin' Mandiri, BNI, BRI, GoBiz, Shopee",
                  "Filter cerdas menolak notifikasi gagal, promo, refund, dan OTP",
                  "Autentikasi per-perangkat dengan X-Device-Key ter-hash",
                  "Pemantauan heartbeat online/offline HP kasir di Console",
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0D6E52]" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Deep-Pine Developer Section */}
      <section id="api" className="bg-[#121C18] py-16 text-[#F6F5F1] lg:py-24">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8">
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6EE7B7]">
              Developer-First REST API
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.025em] sm:text-4xl">
              Satu integrasi untuk web, bot Telegram, maupun WhatsApp.
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-[#A8B7B0]">
              Cukup kirim <code className="rounded bg-[#1E2E27] px-1.5 py-0.5 font-mono text-xs text-[#D7E2DD]">reference</code>{" "}
              dan nominal Rupiah. Endpoint bersifat idempoten penuh dan
              mengirimkan event <code className="rounded bg-[#1E2E27] px-1.5 py-0.5 font-mono text-xs text-[#6EE7B7]">payment.paid</code>{" "}
              bertanda tangan HMAC-SHA256 ke backend tokomu.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/docs"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F6F5F1] px-4 py-2.5 text-sm font-semibold text-[#121C18] transition hover:bg-white"
              >
                Referensi API Lengkap
                <ArrowUpRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard/payments"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A3F36] px-4 py-2.5 text-sm font-medium text-[#D7E2DD] transition hover:bg-[#1A2B24]"
              >
                Coba Simulator
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7">
            <DeveloperCodeBand />
          </div>
        </div>
      </section>

      {/* Institutional Security Ledger */}
      <section
        id="keamanan"
        className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24"
      >
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#0D6E52]">
              Jaminan Keamanan
            </p>
            <h2 className="mt-2.5 text-3xl font-semibold tracking-[-0.025em] text-[#121C18]">
              Ditegakkan oleh kriptografi dan database.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#525C57]">
              Seluruh batas keamanan berjalan langsung di level kode dan schema
              PostgreSQL—siap kamu audit kapan saja karena seluruh source code
              berjalan di server milikmu sendiri.
            </p>
          </div>

          <div className="divide-y divide-[#E5E2D9] border-y border-[#E5E2D9] lg:col-span-8">
            {SECURITY_LEDGER.map((row) => (
              <div
                key={row.label}
                className="grid gap-2 py-5 sm:grid-cols-12 sm:items-baseline"
              >
                <p className="text-sm font-semibold text-[#121C18] sm:col-span-4">
                  {row.label}
                </p>
                <p className="text-sm leading-relaxed text-[#525C57] sm:col-span-8">
                  {row.spec}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5E2D9] bg-[#EFECE4]/50 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark variant="dark" size="sm" />
            <span className="text-sm font-bold text-[#121C18]">QrisGate</span>
            <span className="text-xs text-[#7C8580]">
              · Infrastruktur rekonsiliasi QRIS mandiri (non-custodial).
            </span>
          </div>
          <div className="flex items-center gap-6 text-xs font-medium text-[#525C57]">
            <Link href="/docs" className="hover:text-[#121C18]">
              Dokumentasi
            </Link>
            <Link href="/login" className="hover:text-[#121C18]">
              Masuk
            </Link>
            <Link href="/register" className="hover:text-[#121C18]">
              Daftar
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

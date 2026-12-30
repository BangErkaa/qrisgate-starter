"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export default function RegisterPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal mendaftar.");
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#F6F5F1] lg:grid-cols-12">
      {/* Left Architectural Brand Column */}
      <div className="hidden flex-col justify-between bg-[#121C18] p-12 text-[#F6F5F1] lg:col-span-5 lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark variant="light" size="md" />
          <span className="text-[15px] font-bold tracking-tight">QrisGate</span>
        </Link>

        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#6EE7B7]">
            Mulai Dalam Hitungan Menit
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.02em]">
            Satu akun untuk{" "}
            <span className="font-serif font-normal italic text-[#6EE7B7]">
              seluruh kanal pembayaran
            </span>{" "}
            QRIS tokomu.
          </h2>
          <ul className="mt-8 space-y-3 border-t border-[#22342C] pt-6 text-sm text-[#B6C4BD]">
            {[
              "Otomatis dilengkapi gateway Simulator untuk uji coba aman",
              "Siap dihubungkan dengan akun Kasir GoPay Merchant via OTP",
              "Dana pembayaran langsung masuk ke rekening merchant milikmu",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#34D399]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="font-mono text-[11px] text-[#6B7E75]">
          Self-Hosted · Non-Custodial · AES-256-GCM
        </p>
      </div>

      {/* Right Form Column */}
      <div className="flex flex-col items-center justify-center px-6 py-12 lg:col-span-7">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 inline-flex items-center gap-2.5 lg:hidden">
            <BrandMark variant="dark" size="md" />
            <span className="text-base font-bold tracking-tight text-[#121C18]">
              QrisGate
            </span>
          </Link>

          <div className="card-treasury rounded-2xl p-8">
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-[#121C18]">
              Buat Akun Merchant
            </h1>
            <p className="mt-1.5 text-sm text-[#525C57]">
              Akun baru otomatis dilengkapi sandbox simulator siap pakai.
            </p>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-[#F5CDCD] bg-[#FCEEEE] px-3.5 py-2.5 text-xs font-medium text-[#9E2424]">
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-[#2A342F]"
                >
                  Email
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@tokomu.id"
                  className="mt-1.5 w-full rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-2.5 text-sm text-[#121C18] outline-none transition focus:border-[#121C18] focus:ring-2 focus:ring-[#121C18]/10"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-username"
                  className="block text-xs font-semibold text-[#2A342F]"
                >
                  Username Toko
                </label>
                <input
                  id="reg-username"
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="warungkopi"
                  className="mt-1.5 w-full rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-2.5 text-sm text-[#121C18] outline-none transition focus:border-[#121C18] focus:ring-2 focus:ring-[#121C18]/10"
                />
              </div>

              <div>
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold text-[#2A342F]"
                >
                  Kata Sandi (min. 8 karakter)
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="mt-1.5 w-full rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-2.5 text-sm text-[#121C18] outline-none transition focus:border-[#121C18] focus:ring-2 focus:ring-[#121C18]/10"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#121C18] px-4 py-2.5 text-sm font-semibold text-[#F6F5F1] transition hover:bg-[#1E2E27] disabled:opacity-60"
              >
                {loading ? "Membuat akun..." : "Daftar & Masuk Console"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[#525C57]">
              Sudah punya akun?{" "}
              <Link
                href="/login"
                className="font-semibold text-[#0D6E52] hover:underline"
              >
                Masuk di sini
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

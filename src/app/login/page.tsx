"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Sparkles, Check } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

export default function LoginPage() {
  const router = useRouter();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Gagal masuk.");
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

  function fillDemo() {
    setIdentifier("demo@qrisgate.local");
    setPassword("Demo1234!");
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
            Merchant Treasury Console
          </p>
          <h2 className="mt-3 text-3xl font-semibold leading-tight tracking-[-0.02em]">
            Kendali penuh atas{" "}
            <span className="font-serif font-normal italic text-[#6EE7B7]">
              rekonsiliasi QRIS
            </span>{" "}
            tokomu.
          </h2>
          <ul className="mt-8 space-y-3 border-t border-[#22342C] pt-6 text-sm text-[#B6C4BD]">
            {[
              "Login akun Kasir GoPay Merchant tanpa HP standby 24 jam",
              "Alokasi kode unik anti-bentrok ditegakkan PostgreSQL",
              "Webhook HMAC-SHA256 otomatis dengan retry 6 percobaan",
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
              Masuk ke Console
            </h1>
            <p className="mt-1.5 text-sm text-[#525C57]">
              Akses dashboard gateway, mutasi masuk, dan kredensial API.
            </p>

            <div className="mt-5 rounded-xl border border-[#C6E5DA] bg-[#E7F4EF]/75 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-[#0B4A37]">
                  <p className="font-semibold">Akun Demo Lokal</p>
                  <p className="mt-0.5 font-mono text-[11px] text-[#0D6E52]">
                    demo@qrisgate.local · Demo1234!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={fillDemo}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#0D6E52] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0A5942]"
                >
                  <Sparkles className="h-3 w-3" />
                  Isi Demo
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && (
                <div className="rounded-lg border border-[#F5CDCD] bg-[#FCEEEE] px-3.5 py-2.5 text-xs font-medium text-[#9E2424]">
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-[#2A342F]"
                >
                  Email atau Username
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="demo@qrisgate.local"
                  className="mt-1.5 w-full rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-2.5 text-sm text-[#121C18] outline-none transition focus:border-[#121C18] focus:ring-2 focus:ring-[#121C18]/10"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-[#2A342F]"
                >
                  Kata Sandi
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 w-full rounded-lg border border-[#D5D0C4] bg-white px-3.5 py-2.5 text-sm text-[#121C18] outline-none transition focus:border-[#121C18] focus:ring-2 focus:ring-[#121C18]/10"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#121C18] px-4 py-2.5 text-sm font-semibold text-[#F6F5F1] transition hover:bg-[#1E2E27] disabled:opacity-60"
              >
                {loading ? "Memverifikasi..." : "Masuk ke Console"}
                {!loading && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>

            <p className="mt-6 text-center text-xs text-[#525C57]">
              Belum punya akun?{" "}
              <Link
                href="/register"
                className="font-semibold text-[#0D6E52] hover:underline"
              >
                Buat akun merchant baru
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  LayoutDashboard,
  QrCode,
  Radio,
  ReceiptText,
  Webhook,
  BookOpen,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
} from "lucide-react";
import { BrandMark } from "@/components/BrandMark";

interface ConsoleShellProps {
  user: {
    email: string;
    username: string;
  };
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Ringkasan", icon: LayoutDashboard },
  { href: "/dashboard/gateways", label: "Gateway & QRIS", icon: Radio },
  { href: "/dashboard/payments", label: "Pembayaran", icon: QrCode },
  { href: "/dashboard/mutations", label: "Mutasi Masuk", icon: ReceiptText },
  { href: "/dashboard/developers", label: "API & Webhook", icon: Webhook },
];

export function ConsoleShell({ user, children }: ConsoleShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#F6F5F1] text-[#121C18]">
      {/* Deep Pine Obsidian Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-[#1F2E27] bg-[#121C18] text-[#E6ECE9] lg:flex">
        <div className="flex h-16 items-center justify-between border-b border-[#1E2C26] px-5">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark variant="light" size="sm" />
            <div className="flex items-baseline gap-2">
              <span className="text-[15px] font-bold tracking-tight text-[#F6F5F1]">
                QrisGate
              </span>
              <span className="font-mono text-[10px] font-medium uppercase tracking-widest text-[#6EE7B7]">
                Treasury
              </span>
            </div>
          </Link>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-5">
          <p className="px-3 pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7E75]">
            Operasional
          </p>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/dashboard"
                ? pathname === "/dashboard"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition ${
                  active
                    ? "bg-[#1F3129] text-[#FFFFFF] shadow-xs"
                    : "text-[#9EB0A8] hover:bg-[#192621] hover:text-[#F6F5F1]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    active ? "text-[#6EE7B7]" : "text-[#6F8279]"
                  }`}
                />
                {item.label}
              </Link>
            );
          })}

          <div className="pt-5">
            <p className="px-3 pb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#6B7E75]">
              Referensi
            </p>
            <Link
              href="/docs"
              className="flex items-center justify-between rounded-lg px-3 py-2.5 text-[13px] font-medium text-[#9EB0A8] transition hover:bg-[#192621] hover:text-[#F6F5F1]"
            >
              <span className="flex items-center gap-3">
                <BookOpen className="h-4 w-4 shrink-0 text-[#6F8279]" />
                Dokumentasi API
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[#6F8279]" />
            </Link>
          </div>
        </nav>

        <div className="border-t border-[#1E2C26] p-4">
          <div className="mb-3 rounded-xl border border-[#22342C] bg-[#182520] px-3.5 py-2.5">
            <p className="truncate text-xs font-semibold text-[#F6F5F1]">
              @{user.username}
            </p>
            <p className="truncate text-[11px] text-[#8FA098]">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#263830] bg-transparent px-3 py-2 text-xs font-medium text-[#C5D2CC] transition hover:bg-[#1D2D26] hover:text-white disabled:opacity-60"
          >
            <LogOut className="h-3.5 w-3.5" />
            {loggingOut ? "Keluar..." : "Keluar"}
          </button>
        </div>
      </aside>

      {/* Main Alabaster Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Header */}
        <header className="flex h-14 items-center justify-between border-b border-[#E5E2D9] bg-[#121C18] px-4 text-white lg:hidden">
          <Link href="/dashboard" className="flex items-center gap-2">
            <BrandMark variant="light" size="sm" />
            <span className="text-sm font-bold text-[#F6F5F1]">QrisGate</span>
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            className="rounded-lg p-2 text-[#C5D2CC] hover:bg-[#1E2E27]"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {mobileOpen && (
          <div className="border-b border-[#22342C] bg-[#121C18] px-4 py-3 text-white lg:hidden">
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/dashboard"
                    ? pathname === "/dashboard"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium ${
                      active
                        ? "bg-[#1F3129] text-white"
                        : "text-[#A8B7B0] hover:bg-[#192621]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
              <Link
                href="/docs"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-[#A8B7B0] hover:bg-[#192621]"
              >
                <BookOpen className="h-4 w-4" />
                Dokumentasi API
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="mt-2 flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-300 hover:bg-[#192621]"
              >
                <LogOut className="h-4 w-4" />
                Keluar ({user.username})
              </button>
            </nav>
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:px-10 lg:py-9">
          {children}
        </main>
      </div>
    </div>
  );
}

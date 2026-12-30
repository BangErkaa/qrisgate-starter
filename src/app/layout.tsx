import type { Metadata } from "next";
import {
  Plus_Jakarta_Sans,
  Instrument_Serif,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-serif",
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

export const metadata: Metadata = {
  title: "QrisGate · Infrastruktur Pembayaran & Rekonsiliasi QRIS Mandiri",
  description:
    "Platform rekonsiliasi QRIS self-hosted untuk akun Kasir GoPay Merchant tanpa HP standby dan multi-bank Android, dilengkapi REST API idempoten dan webhook HMAC-SHA256.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      className={`${plusJakarta.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F6F5F1] text-[#121C18] font-sans selection:bg-[#D5ECE4] selection:text-[#0B4A37]">
        {children}
      </body>
    </html>
  );
}

"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyButtonProps {
  text: string;
  label?: string;
  variant?: "light" | "dark";
  className?: string;
}

export function CopyButton({
  text,
  label = "Salin",
  variant = "light",
  className = "",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  }

  const baseStyles =
    variant === "dark"
      ? "border-[#2A3F36] bg-[#16231D] text-[#D7E2DD] hover:border-[#3A5448] hover:bg-[#1E2E27]"
      : "border-[#E5E2D9] bg-white text-[#2A342F] hover:border-[#D5D0C4] hover:bg-[#FAF9F6]";

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition active:scale-[0.98] ${baseStyles} ${className}`}
    >
      {copied ? (
        <>
          <Check
            className={`h-3.5 w-3.5 ${
              variant === "dark" ? "text-[#34D399]" : "text-[#0D6E52]"
            }`}
          />
          <span
            className={variant === "dark" ? "text-[#6EE7B7]" : "text-[#0D6E52]"}
          >
            Tersalin
          </span>
        </>
      ) : (
        <>
          <Copy
            className={`h-3.5 w-3.5 ${
              variant === "dark" ? "text-[#8FA098]" : "text-[#7C8580]"
            }`}
          />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}

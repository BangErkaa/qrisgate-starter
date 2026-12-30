"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download } from "lucide-react";

interface QrCodeViewProps {
  value: string;
  size?: number;
  downloadName?: string;
  showDownload?: boolean;
}

export function QrCodeView({
  value,
  size = 220,
  downloadName = "qris-payment.png",
  showDownload = true,
}: QrCodeViewProps) {
  const [dataUrl, setDataUrl] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: "#121C18",
        light: "#FFFFFF",
      },
      errorCorrectionLevel: "M",
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [value, size]);

  return (
    <div className="inline-flex flex-col items-center gap-3">
      <div className="rounded-2xl border border-[#E5E2D9] bg-white p-3.5 shadow-xs">
        {dataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={dataUrl}
            alt="Kode QRIS Dinamis"
            width={size}
            height={size}
            className="block rounded-lg"
          />
        ) : (
          <div
            style={{ width: size, height: size }}
            className="flex items-center justify-center rounded-lg bg-[#FAF9F6] text-xs text-[#7C8580]"
          >
            Membuat QR...
          </div>
        )}
      </div>
      {showDownload && dataUrl && (
        <a
          href={dataUrl}
          download={downloadName}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2D9] bg-white px-3 py-1.5 text-xs font-medium text-[#2A342F] transition hover:bg-[#FAF9F6]"
        >
          <Download className="h-3.5 w-3.5" />
          Unduh PNG
        </a>
      )}
    </div>
  );
}

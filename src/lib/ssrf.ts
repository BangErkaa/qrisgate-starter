import dns from "dns/promises";
import net from "net";

function ipv4ToInt(ip: string): number {
  const parts = ip.split(".").map(Number);
  return (
    ((parts[0] << 24) >>> 0) +
    ((parts[1] << 16) >>> 0) +
    ((parts[2] << 8) >>> 0) +
    (parts[3] >>> 0)
  );
}

function isInCidr4(ip: string, base: string, prefixLen: number): boolean {
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase();

  // Handle IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1)
  if (normalized.startsWith("::ffff:")) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) {
      return isPrivateOrReservedIp(mapped);
    }
  }

  if (net.isIPv4(normalized)) {
    return (
      isInCidr4(normalized, "0.0.0.0", 8) || // Current network
      isInCidr4(normalized, "10.0.0.0", 8) || // RFC1918
      isInCidr4(normalized, "100.64.0.0", 10) || // CGNAT
      isInCidr4(normalized, "127.0.0.0", 8) || // Loopback
      isInCidr4(normalized, "169.254.0.0", 16) || // Link-local / Cloud metadata
      isInCidr4(normalized, "172.16.0.0", 12) || // RFC1918
      isInCidr4(normalized, "192.0.0.0", 24) || // IETF protocol
      isInCidr4(normalized, "192.168.0.0", 16) || // RFC1918
      isInCidr4(normalized, "198.18.0.0", 15) || // Benchmarking
      isInCidr4(normalized, "224.0.0.0", 4) || // Multicast
      isInCidr4(normalized, "240.0.0.0", 4) // Reserved
    );
  }

  if (net.isIPv6(normalized)) {
    return (
      normalized === "::" ||
      normalized === "::1" ||
      normalized.startsWith("fc") ||
      normalized.startsWith("fd") ||
      normalized.startsWith("fe8") ||
      normalized.startsWith("fe9") ||
      normalized.startsWith("fea") ||
      normalized.startsWith("feb") ||
      normalized.startsWith("ff")
    );
  }

  return true;
}

export interface SsrfValidationResult {
  allowed: boolean;
  reason?: string;
  normalizedUrl?: string;
}

export async function validateWebhookUrl(
  rawUrl: string
): Promise<SsrfValidationResult> {
  const allowLocal = process.env.ALLOW_LOCAL_WEBHOOKS === "true";

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { allowed: false, reason: "URL webhook tidak valid." };
  }

  if (parsed.username || parsed.password) {
    return {
      allowed: false,
      reason: "URL webhook tidak boleh mengandung kredensial user:pass.",
    };
  }

  if (parsed.protocol !== "https:") {
    if (!(allowLocal && parsed.protocol === "http:")) {
      return {
        allowed: false,
        reason: "URL webhook wajib menggunakan HTTPS di produksi.",
      };
    }
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!allowLocal) {
    if (
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal")
    ) {
      return {
        allowed: false,
        reason: "Alamat localhost atau internal ditolak oleh SSRF Guard.",
      };
    }

    if (net.isIP(hostname)) {
      if (isPrivateOrReservedIp(hostname)) {
        return {
          allowed: false,
          reason: "Alamat IP privat atau reserved ditolak oleh SSRF Guard.",
        };
      }
    } else {
      try {
        const records = await dns.lookup(hostname, { all: true });
        if (records.length === 0) {
          return { allowed: false, reason: "Hostname webhook tidak dapat di-resolve." };
        }
        for (const record of records) {
          if (isPrivateOrReservedIp(record.address)) {
            return {
              allowed: false,
              reason: `Hostname mengarah ke IP internal (${record.address}) dan ditolak SSRF Guard.`,
            };
          }
        }
      } catch {
        return {
          allowed: false,
          reason: "Gagal memeriksa DNS untuk hostname webhook.",
        };
      }
    }
  }

  return { allowed: true, normalizedUrl: parsed.toString() };
}

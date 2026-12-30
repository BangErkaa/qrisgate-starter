export interface EmvTlvField {
  tag: string;
  value: string;
}

export interface ParsedQrisInfo {
  valid: boolean;
  isDynamic: boolean;
  merchantName: string;
  merchantCity: string;
  countryCode: string;
  currencyCode: string;
  nmid: string | null;
  amount: number | null;
  crcValid: boolean;
  raw: string;
}

/**
 * Computes EMVCo QRIS CRC-16/CCITT-FALSE (poly 0x1021, init 0xFFFF).
 */
export function calculateCrc16Ccitt(input: string): string {
  let crc = 0xffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function formatEmvTlv(tag: string, value: string): string {
  const len = String(value.length).padStart(2, "0");
  return `${tag}${len}${value}`;
}

export function parseEmvTlv(payload: string): EmvTlvField[] {
  const fields: EmvTlvField[] = [];
  let cursor = 0;

  while (cursor < payload.length) {
    if (cursor + 4 > payload.length) {
      throw new Error(`Malformed EMV TLV header at offset ${cursor}`);
    }
    const tag = payload.slice(cursor, cursor + 2);
    const lenStr = payload.slice(cursor + 2, cursor + 4);
    if (!/^\d{2}$/.test(lenStr)) {
      throw new Error(`Invalid EMV TLV length "${lenStr}" for tag ${tag}`);
    }
    const len = Number(lenStr);
    const valueStart = cursor + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > payload.length) {
      throw new Error(`EMV TLV value truncated for tag ${tag}`);
    }
    fields.push({ tag, value: payload.slice(valueStart, valueEnd) });
    cursor = valueEnd;
  }

  return fields;
}

function extractNmid(fields: EmvTlvField[]): string | null {
  for (const field of fields) {
    const tagNum = Number(field.tag);
    if ((tagNum >= 26 && tagNum <= 45) || tagNum === 51) {
      try {
        const subFields = parseEmvTlv(field.value);
        const nmidField = subFields.find(
          (sf) => sf.tag === "02" && sf.value.toUpperCase().startsWith("ID")
        );
        if (nmidField) return nmidField.value;
      } catch {
        // Ignore non-TLV merchant account info tags
      }
    }
  }
  return null;
}

export function parseAndValidateQris(rawInput: string): ParsedQrisInfo {
  const raw = rawInput.trim();
  if (raw.length < 32) {
    throw new Error("String QRIS terlalu pendek atau tidak valid.");
  }

  const fields = parseEmvTlv(raw);
  const formatIndicator = fields.find((f) => f.tag === "00");
  if (!formatIndicator || formatIndicator.value !== "01") {
    throw new Error("Format QRIS tidak valid (Tag 00 harus bernilai 01).");
  }

  const crcField = fields[fields.length - 1];
  if (!crcField || crcField.tag !== "63" || crcField.value.length !== 4) {
    throw new Error("Checksum CRC16 (Tag 63) tidak ditemukan di akhir QRIS.");
  }

  const payloadWithoutCrcValue = raw.slice(0, raw.length - 4);
  const computedCrc = calculateCrc16Ccitt(payloadWithoutCrcValue);
  const crcValid = computedCrc === crcField.value.toUpperCase();

  if (!crcValid) {
    throw new Error(
      `Checksum CRC16 QRIS tidak cocok (terbaca ${crcField.value}, seharusnya ${computedCrc}).`
    );
  }

  const poi = fields.find((f) => f.tag === "01")?.value ?? "11";
  const merchantName = fields.find((f) => f.tag === "59")?.value ?? "UNKNOWN MERCHANT";
  const merchantCity = fields.find((f) => f.tag === "60")?.value ?? "INDONESIA";
  const countryCode = fields.find((f) => f.tag === "58")?.value ?? "ID";
  const currencyCode = fields.find((f) => f.tag === "53")?.value ?? "360";
  const amountStr = fields.find((f) => f.tag === "54")?.value;
  const amount = amountStr ? Number(amountStr) : null;

  return {
    valid: true,
    isDynamic: poi === "12",
    merchantName,
    merchantCity,
    countryCode,
    currencyCode,
    nmid: extractNmid(fields),
    amount: amount !== null && !Number.isNaN(amount) ? amount : null,
    crcValid,
    raw,
  };
}

/**
 * Converts a valid static (or dynamic) QRIS string into a dynamic QRIS
 * embedding the exact IDR amount in Tag 54 and recalculating Tag 63 CRC16.
 */
export function convertStaticToDynamicQris(
  staticQris: string,
  amountIdr: number
): string {
  if (!Number.isInteger(amountIdr) || amountIdr < 1 || amountIdr > 100_000_000) {
    throw new Error("Nominal QRIS harus berupa bilangan bulat antara Rp1 hingga Rp100.000.000.");
  }

  parseAndValidateQris(staticQris);
  const fields = parseEmvTlv(staticQris.trim());

  const rebuilt: EmvTlvField[] = [];
  let hasPoi = false;
  let insertedAmount = false;

  for (const field of fields) {
    if (field.tag === "63" || field.tag === "54") {
      continue;
    }
    if (field.tag === "01") {
      rebuilt.push({ tag: "01", value: "12" });
      hasPoi = true;
      continue;
    }
    // Insert Tag 54 immediately before Tag 58 (Country Code) if not already placed
    if (!insertedAmount && Number(field.tag) >= 58) {
      rebuilt.push({ tag: "54", value: String(amountIdr) });
      insertedAmount = true;
    }
    rebuilt.push(field);
  }

  if (!hasPoi) {
    rebuilt.splice(1, 0, { tag: "01", value: "12" });
  }
  if (!insertedAmount) {
    rebuilt.push({ tag: "54", value: String(amountIdr) });
  }

  const body =
    rebuilt.map((f) => formatEmvTlv(f.tag, f.value)).join("") + "6304";
  const crc = calculateCrc16Ccitt(body);
  const dynamicQris = `${body}${crc}`;

  // Final integrity assertion
  parseAndValidateQris(dynamicQris);
  return dynamicQris;
}

/**
 * Generates a syntactically & CRC16-valid EMVCo Static QRIS string for local testing.
 */
export function createSampleStaticQris(
  merchantName = "TOKO DEMO QRISGATE",
  merchantCity = "JAKARTA SELATAN",
  nmid = "ID1026000123456"
): string {
  const cleanName = merchantName.toUpperCase().slice(0, 25);
  const cleanCity = merchantCity.toUpperCase().slice(0, 15);

  const tag26Value = [
    formatEmvTlv("00", "ID.CO.QRIS.WWW"),
    formatEmvTlv("01", "936009143000123456"),
    formatEmvTlv("02", nmid),
    formatEmvTlv("03", "UMI"),
  ].join("");

  const tag51Value = [
    formatEmvTlv("00", "ID.CO.QRIS.WWW"),
    formatEmvTlv("02", nmid),
    formatEmvTlv("03", "UMI"),
  ].join("");

  const body =
    [
      formatEmvTlv("00", "01"),
      formatEmvTlv("01", "11"),
      formatEmvTlv("26", tag26Value),
      formatEmvTlv("51", tag51Value),
      formatEmvTlv("52", "5411"),
      formatEmvTlv("53", "360"),
      formatEmvTlv("58", "ID"),
      formatEmvTlv("59", cleanName),
      formatEmvTlv("60", cleanCity),
      formatEmvTlv("61", "12190"),
    ].join("") + "6304";

  return `${body}${calculateCrc16Ccitt(body)}`;
}

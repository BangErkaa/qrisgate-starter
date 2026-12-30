import crypto from "crypto";

const AES_ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getEncryptionKey(): Buffer {
  const hex = process.env.ENCRYPTION_KEY;
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "ENCRYPTION_KEY must be set to a 64-character hex string (32 bytes)."
    );
  }
  return Buffer.from(hex, "hex");
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(AES_ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptSecret(payload: string): string {
  const key = getEncryptionKey();
  const parts = payload.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payload format.");
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    AES_ALGORITHM,
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, "hex");
  if (derived.length !== original.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, original);
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

export function generatePrefixedKey(prefix: string): {
  plaintext: string;
  keyPrefix: string;
  keyHash: string;
} {
  const randomPart = crypto.randomBytes(24).toString("hex");
  const plaintext = `${prefix}_${randomPart}`;
  const keyPrefix = `${prefix}_${randomPart.slice(0, 8)}`;
  const keyHash = sha256Hex(plaintext);
  return { plaintext, keyPrefix, keyHash };
}

export function generateSessionToken(): {
  token: string;
  tokenHash: string;
} {
  const token = crypto.randomBytes(32).toString("hex");
  return { token, tokenHash: sha256Hex(token) };
}

export function signWebhookPayload(
  secret: string,
  timestampSec: number,
  rawBody: string
): string {
  const hmac = crypto
    .createHmac("sha256", secret)
    .update(`${timestampSec}.${rawBody}`, "utf8")
    .digest("hex");
  return `sha256=${hmac}`;
}

export function verifyWebhookSignature(params: {
  secret: string;
  timestampHeader: string;
  signatureHeader: string;
  rawBody: string;
  maxAgeSeconds?: number;
  nowSeconds?: number;
}): { valid: boolean; reason?: string } {
  const {
    secret,
    timestampHeader,
    signatureHeader,
    rawBody,
    maxAgeSeconds = 300,
    nowSeconds = Math.floor(Date.now() / 1000),
  } = params;

  if (!/^\d+$/.test(timestampHeader)) {
    return { valid: false, reason: "Invalid timestamp format" };
  }
  const ts = Number(timestampHeader);
  if (Math.abs(nowSeconds - ts) > maxAgeSeconds) {
    return { valid: false, reason: "Timestamp outside tolerance window" };
  }

  const expected = signWebhookPayload(secret, ts, rawBody);
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(signatureHeader, "utf8");

  if (expectedBuf.length !== receivedBuf.length) {
    return { valid: false, reason: "Signature mismatch" };
  }

  const match = crypto.timingSafeEqual(expectedBuf, receivedBuf);
  return match ? { valid: true } : { valid: false, reason: "Signature mismatch" };
}

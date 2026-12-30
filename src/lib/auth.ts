import { cookies } from "next/headers";
import { NextRequest } from "next/server";
import { Gateway, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { generateSessionToken, sha256Hex } from "@/lib/crypto";

export const SESSION_COOKIE_NAME = "qg_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createUserSession(userId: string): Promise<void> {
  const { token, tokenHash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  const isHttps =
    process.env.COOKIE_SECURE === "true" ||
    (process.env.APP_BASE_URL ?? "").trim().toLowerCase().startsWith("https://");

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
    expires: expiresAt,
  });
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await prisma.session.deleteMany({
      where: { tokenHash: sha256Hex(token) },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: sha256Hex(token) },
    include: { user: true },
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    }
    return null;
  }

  return session.user;
}

/**
 * Authenticates REST API callers via:
 *   Authorization: Bearer <API_KEY>
 *   OR X-API-Key: <API_KEY>
 */
export async function authenticateApiKey(
  request: NextRequest
): Promise<{ user: User; apiKeyId: string } | null> {
  const authHeader = request.headers.get("authorization");
  let rawKey: string | null = null;

  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    rawKey = authHeader.slice(7).trim();
  } else {
    rawKey = request.headers.get("x-api-key")?.trim() ?? null;
  }

  if (!rawKey || rawKey.length < 16) {
    return null;
  }

  const keyHash = sha256Hex(rawKey);
  const record = await prisma.apiKey.findFirst({
    where: { keyHash, isActive: true },
    include: { user: true },
  });

  if (!record) return null;

  // Update lastUsedAt asynchronously without blocking request latency
  prisma.apiKey
    .update({
      where: { id: record.id },
      data: { lastUsedAt: new Date() },
    })
    .catch(() => {});

  return { user: record.user, apiKeyId: record.id };
}

/**
 * Authenticates Android Notification Forwarder via X-Device-Key header.
 */
export async function authenticateDeviceKey(
  request: NextRequest
): Promise<Gateway | null> {
  const rawKey =
    request.headers.get("x-device-key")?.trim() ??
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ??
    null;

  if (!rawKey || rawKey.length < 16) {
    return null;
  }

  const deviceKeyHash = sha256Hex(rawKey);
  return prisma.gateway.findUnique({
    where: { deviceKeyHash },
  });
}

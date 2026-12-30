import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  GatewayProvider,
  GatewayStatus,
  GatewaySubProvider,
  LogLevel,
} from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { encryptSecret, generatePrefixedKey } from "@/lib/crypto";
import {
  createSampleStaticQris,
  parseAndValidateQris,
} from "@/lib/qris";
import { getProviderAdapter } from "@/lib/providers/registry";

const createGatewaySchema = z.object({
  name: z.string().min(2, "Nama gateway minimal 2 karakter.").max(64),
  provider: z.nativeEnum(GatewayProvider),
  subProvider: z.nativeEnum(GatewaySubProvider),
  staticQris: z.string().optional(),
  useSampleQris: z.boolean().optional(),
  sampleMerchantName: z.string().max(25).optional(),
  credentials: z.record(z.string(), z.string()).optional(),
  setActive: z.boolean().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [gateways, logs] = await Promise.all([
    prisma.gateway.findMany({
      where: { userId: user.id },
      orderBy: [{ isActive: "desc" }, { createdAt: "desc" }],
    }),
    prisma.gatewayLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const enriched = await Promise.all(
    gateways.map(async (gw) => {
      const adapter = getProviderAdapter(gw.provider);
      const health = await adapter.checkHealth(gw);
      return {
        id: gw.id,
        name: gw.name,
        provider: gw.provider,
        subProvider: gw.subProvider,
        hasStaticQris: Boolean(gw.staticQris),
        staticQrisPreview: gw.staticQris
          ? `${gw.staticQris.slice(0, 24)}…${gw.staticQris.slice(-8)}`
          : null,
        merchantName: gw.merchantName,
        merchantCity: gw.merchantCity,
        nmid: gw.nmid,
        hasCredentials: Boolean(gw.encryptedCredentials),
        deviceKeyPrefix: gw.deviceKeyPrefix,
        isActive: gw.isActive,
        status: gw.status,
        lastHeartbeatAt: gw.lastHeartbeatAt,
        createdAt: gw.createdAt,
        health,
      };
    })
  );

  return NextResponse.json({ gateways: enriched, logs });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createGatewaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    let qrisString = data.staticQris?.trim() || "";
    if (!qrisString && data.useSampleQris) {
      qrisString = createSampleStaticQris(
        data.sampleMerchantName?.trim() || data.name.toUpperCase()
      );
    }

    let merchantName: string | null = null;
    let merchantCity: string | null = null;
    let nmid: string | null = null;

    if (qrisString) {
      try {
        const info = parseAndValidateQris(qrisString);
        merchantName = info.merchantName;
        merchantCity = info.merchantCity;
        nmid = info.nmid;
      } catch (err) {
        return NextResponse.json(
          {
            error:
              err instanceof Error
                ? err.message
                : "Format string QRIS tidak valid.",
          },
          { status: 400 }
        );
      }
    }

    let deviceKeyPlaintext: string | null = null;
    let deviceKeyPrefix: string | null = null;
    let deviceKeyHash: string | null = null;

    if (data.provider === GatewayProvider.ANDROID_NOTIFY) {
      const generated = generatePrefixedKey("qg_dev");
      deviceKeyPlaintext = generated.plaintext;
      deviceKeyPrefix = generated.keyPrefix;
      deviceKeyHash = generated.keyHash;
    }

    let encryptedCredentials: string | null = null;
    if (data.credentials && Object.keys(data.credentials).length > 0) {
      encryptedCredentials = encryptSecret(JSON.stringify(data.credentials));
    }

    const existingCount = await prisma.gateway.count({
      where: { userId: user.id },
    });
    const shouldActivate = data.setActive ?? existingCount === 0;

    const gateway = await prisma.$transaction(async (tx) => {
      if (shouldActivate) {
        await tx.gateway.updateMany({
          where: { userId: user.id, isActive: true },
          data: { isActive: false },
        });
      }

      const created = await tx.gateway.create({
        data: {
          userId: user.id,
          name: data.name.trim(),
          provider: data.provider,
          subProvider: data.subProvider,
          staticQris: qrisString || null,
          merchantName,
          merchantCity,
          nmid,
          encryptedCredentials,
          deviceKeyPrefix,
          deviceKeyHash,
          isActive: shouldActivate,
          status: qrisString ? GatewayStatus.READY : GatewayStatus.NEEDS_QRIS,
        },
      });

      await tx.gatewayLog.create({
        data: {
          userId: user.id,
          gatewayId: created.id,
          level: LogLevel.INFO,
          event: "gateway.created",
          message: `Gateway "${created.name}" (${created.subProvider}) berhasil ditambahkan.`,
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        gateway: {
          id: gateway.id,
          name: gateway.name,
          provider: gateway.provider,
          subProvider: gateway.subProvider,
          merchantName: gateway.merchantName,
          merchantCity: gateway.merchantCity,
          nmid: gateway.nmid,
          isActive: gateway.isActive,
          status: gateway.status,
          deviceKeyPrefix: gateway.deviceKeyPrefix,
        },
        deviceKeyPlaintext, // Shown once!
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/console/gateways error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan gateway." },
      { status: 500 }
    );
  }
}

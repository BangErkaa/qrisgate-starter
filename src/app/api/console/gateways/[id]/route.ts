import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GatewayStatus, LogLevel } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { encryptSecret, generatePrefixedKey } from "@/lib/crypto";
import { parseAndValidateQris } from "@/lib/qris";

const patchGatewaySchema = z.object({
  name: z.string().min(2).max(64).optional(),
  staticQris: z.string().optional(),
  activate: z.boolean().optional(),
  rotateDeviceKey: z.boolean().optional(),
  credentials: z.record(z.string(), z.string()).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const gateway = await prisma.gateway.findFirst({
    where: { id, userId: user.id },
  });
  if (!gateway) {
    return NextResponse.json({ error: "Gateway tidak ditemukan." }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchGatewaySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const updateData: Record<string, unknown> = {};
  let newDeviceKeyPlaintext: string | null = null;

  if (data.name) {
    updateData.name = data.name.trim();
  }

  if (data.staticQris !== undefined) {
    try {
      const info = parseAndValidateQris(data.staticQris);
      updateData.staticQris = info.raw;
      updateData.merchantName = info.merchantName;
      updateData.merchantCity = info.merchantCity;
      updateData.nmid = info.nmid;
      updateData.status = GatewayStatus.READY;
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Format string QRIS tidak valid.",
        },
        { status: 400 }
      );
    }
  }

  if (data.rotateDeviceKey) {
    const generated = generatePrefixedKey("qg_dev");
    newDeviceKeyPlaintext = generated.plaintext;
    updateData.deviceKeyPrefix = generated.keyPrefix;
    updateData.deviceKeyHash = generated.keyHash;
  }

  if (data.credentials && Object.keys(data.credentials).length > 0) {
    updateData.encryptedCredentials = encryptSecret(
      JSON.stringify(data.credentials)
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (data.activate) {
      await tx.gateway.updateMany({
        where: { userId: user.id, isActive: true },
        data: { isActive: false },
      });
      updateData.isActive = true;
    }

    const res = await tx.gateway.update({
      where: { id: gateway.id },
      data: updateData,
    });

    await tx.gatewayLog.create({
      data: {
        userId: user.id,
        gatewayId: gateway.id,
        level: LogLevel.INFO,
        event: data.activate
          ? "gateway.activated"
          : data.rotateDeviceKey
          ? "gateway.device_key_rotated"
          : "gateway.updated",
        message: data.activate
          ? `Gateway "${res.name}" diaktifkan sebagai gateway utama.`
          : data.rotateDeviceKey
          ? `Device Key untuk "${res.name}" diperbarui.`
          : `Konfigurasi gateway "${res.name}" diperbarui.`,
      },
    });

    return res;
  });

  return NextResponse.json({
    gateway: {
      id: updated.id,
      name: updated.name,
      isActive: updated.isActive,
      status: updated.status,
      merchantName: updated.merchantName,
      merchantCity: updated.merchantCity,
      deviceKeyPrefix: updated.deviceKeyPrefix,
    },
    deviceKeyPlaintext: newDeviceKeyPlaintext,
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const gateway = await prisma.gateway.findFirst({
    where: { id, userId: user.id },
  });
  if (!gateway) {
    return NextResponse.json({ error: "Gateway tidak ditemukan." }, { status: 404 });
  }

  await prisma.gateway.delete({ where: { id: gateway.id } });
  return NextResponse.json({ success: true });
}

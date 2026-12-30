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
import { encryptSecret } from "@/lib/crypto";
import { parseAndValidateQris } from "@/lib/qris";
import { consumeGopaySelection } from "@/lib/providers/gopay";

const schema = z.object({
  setupId: z.string().min(5),
  merchantId: z.string().min(1),
  gatewayName: z.string().min(2).max(64).optional(),
  staticQris: z.string().optional(),
  existingGatewayId: z.string().optional(),
  setActive: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
        { status: 400 }
      );
    }

    const { merchant, credentials } = consumeGopaySelection(
      user.id,
      parsed.data.setupId,
      parsed.data.merchantId
    );

    const chosenQris =
      parsed.data.staticQris?.trim() || merchant.qrString?.trim() || "";

    let merchantName = merchant.merchantName;
    let merchantCity: string | null = null;
    let nmid: string | null = null;

    if (chosenQris) {
      const qrisInfo = parseAndValidateQris(chosenQris);
      merchantName = qrisInfo.merchantName;
      merchantCity = qrisInfo.merchantCity;
      nmid = qrisInfo.nmid;
    }

    const encryptedCredentials = encryptSecret(JSON.stringify(credentials));
    const displayName =
      parsed.data.gatewayName?.trim() ||
      `GoPay Merchant · ${merchant.outletName || merchant.merchantName}`.slice(0, 64);

    const shouldActivate = parsed.data.setActive ?? true;

    const gateway = await prisma.$transaction(async (tx) => {
      if (shouldActivate) {
        await tx.gateway.updateMany({
          where: { userId: user.id, isActive: true },
          data: { isActive: false },
        });
      }

      if (parsed.data.existingGatewayId) {
        const existing = await tx.gateway.findFirst({
          where: { id: parsed.data.existingGatewayId, userId: user.id },
        });
        if (existing) {
          const updated = await tx.gateway.update({
            where: { id: existing.id },
            data: {
              encryptedCredentials,
              ...(chosenQris
                ? {
                    staticQris: chosenQris,
                    merchantName,
                    merchantCity,
                    nmid,
                  }
                : {}),
              status:
                chosenQris || existing.staticQris
                  ? GatewayStatus.READY
                  : GatewayStatus.NEEDS_QRIS,
              lastHeartbeatAt: new Date(),
              ...(shouldActivate ? { isActive: true } : {}),
            },
          });

          await tx.gatewayLog.create({
            data: {
              userId: user.id,
              gatewayId: updated.id,
              level: LogLevel.INFO,
              event: "gopay.session_renewed",
              message: `Sesi akun kasir GoPay (${credentials.phoneMasked ?? merchant.id}) berhasil diperbarui.`,
            },
          });
          return updated;
        }
      }

      const created = await tx.gateway.create({
        data: {
          userId: user.id,
          name: displayName,
          provider: GatewayProvider.GOPAY_PORTAL,
          subProvider: GatewaySubProvider.GOPAY_MERCHANT,
          staticQris: chosenQris || null,
          merchantName,
          merchantCity,
          nmid,
          encryptedCredentials,
          isActive: shouldActivate,
          status: chosenQris ? GatewayStatus.READY : GatewayStatus.NEEDS_QRIS,
          lastHeartbeatAt: new Date(),
        },
      });

      await tx.gatewayLog.create({
        data: {
          userId: user.id,
          gatewayId: created.id,
          level: LogLevel.INFO,
          event: "gopay.connected",
          message: `Akun kasir GoPay Merchant (${credentials.phoneMasked ?? merchant.id}) terhubung ke outlet ${merchant.merchantName}.`,
        },
      });

      return created;
    });

    return NextResponse.json(
      {
        success: true,
        gateway: {
          id: gateway.id,
          name: gateway.name,
          provider: gateway.provider,
          merchantName: gateway.merchantName,
          hasStaticQris: Boolean(gateway.staticQris),
          isActive: gateway.isActive,
          status: gateway.status,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menyimpan sesi GoPay Merchant.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

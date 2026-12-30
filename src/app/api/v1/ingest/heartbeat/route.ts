import { NextRequest, NextResponse } from "next/server";
import { GatewayStatus } from "@prisma/client";
import { authenticateDeviceKey } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  const gateway = await authenticateDeviceKey(request);
  if (!gateway) {
    return NextResponse.json(
      { success: false, code: "INVALID_DEVICE_KEY", error: "X-Device-Key tidak valid." },
      { status: 401 }
    );
  }

  const now = new Date();
  await prisma.gateway.update({
    where: { id: gateway.id },
    data: {
      lastHeartbeatAt: now,
      status: gateway.staticQris ? GatewayStatus.READY : GatewayStatus.NEEDS_QRIS,
    },
  });

  return NextResponse.json({
    success: true,
    gateway_id: gateway.id,
    server_time: now.toISOString(),
  });
}

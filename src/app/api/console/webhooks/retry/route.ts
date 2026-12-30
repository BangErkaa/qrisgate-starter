import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { attemptWebhookDelivery, dispatchDueWebhooks } from "@/lib/webhook";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const deliveryId = typeof body.deliveryId === "string" ? body.deliveryId : null;

  if (deliveryId) {
    const delivery = await prisma.webhookDelivery.findFirst({
      where: { id: deliveryId, userId: user.id },
    });
    if (!delivery) {
      return NextResponse.json(
        { error: "Riwayat webhook tidak ditemukan." },
        { status: 404 }
      );
    }

    const result = await attemptWebhookDelivery(delivery.id);
    return NextResponse.json({ success: true, result });
  }

  const processed = await dispatchDueWebhooks(20);
  return NextResponse.json({ success: true, processed });
}

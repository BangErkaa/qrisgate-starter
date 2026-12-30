import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { runPollCycle } from "@/lib/poller";

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const gatewayId = typeof body.gatewayId === "string" ? body.gatewayId : undefined;

  const summary = await runPollCycle({
    userId: user.id,
    gatewayId,
    forcePollEvenWithoutPending: true,
  });

  return NextResponse.json({
    success: true,
    summary,
  });
}

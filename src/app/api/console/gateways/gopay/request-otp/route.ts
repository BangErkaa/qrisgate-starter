import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { startGopayOtpLogin } from "@/lib/providers/gopay";

const schema = z.object({
  phoneNumber: z.string().min(8, "Nomor HP kasir tidak valid.").max(24),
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
        { error: parsed.error.issues[0]?.message ?? "Nomor HP tidak valid." },
        { status: 400 }
      );
    }

    const result = await startGopayOtpLogin(user.id, parsed.data.phoneNumber);
    return NextResponse.json({
      success: true,
      challengeId: result.challengeId,
      phoneMasked: result.phoneMasked,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal mengirim kode OTP ke GoPay Merchant.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

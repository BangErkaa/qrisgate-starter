import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { verifyGopayOtpLogin } from "@/lib/providers/gopay";

const schema = z.object({
  challengeId: z.string().min(5),
  otp: z.string().min(4, "Kode OTP minimal 4 digit.").max(8),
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
        { error: parsed.error.issues[0]?.message ?? "Kode OTP tidak valid." },
        { status: 400 }
      );
    }

    const result = await verifyGopayOtpLogin({
      userId: user.id,
      challengeId: parsed.data.challengeId,
      otp: parsed.data.otp,
    });

    return NextResponse.json({
      success: true,
      setupId: result.setupId,
      phoneMasked: result.phoneMasked,
      merchants: result.merchants,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Verifikasi OTP gagal. Pastikan kode OTP benar dan belum kedaluwarsa.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

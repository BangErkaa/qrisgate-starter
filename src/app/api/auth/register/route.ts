import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { GatewayProvider, GatewayStatus, GatewaySubProvider } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/crypto";
import { createUserSession } from "@/lib/auth";
import { createSampleStaticQris, parseAndValidateQris } from "@/lib/qris";

const registerSchema = z.object({
  email: z.string().email("Format email tidak valid."),
  username: z
    .string()
    .min(3, "Username minimal 3 karakter.")
    .max(32, "Username maksimal 32 karakter.")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username hanya boleh huruf, angka, titik, garis bawah, atau tanda hubung."),
  password: z
    .string()
    .min(8, "Kata sandi minimal 8 karakter.")
    .max(128, "Kata sandi maksimal 128 karakter."),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const username = parsed.data.username.trim().toLowerCase();

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { username }] },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Email atau username sudah terdaftar." },
        { status: 409 }
      );
    }

    const sampleQris = createSampleStaticQris(
      username.toUpperCase(),
      "INDONESIA"
    );
    const qrisInfo = parseAndValidateQris(sampleQris);

    const user = await prisma.user.create({
      data: {
        email,
        username,
        passwordHash: hashPassword(parsed.data.password),
        gateways: {
          create: {
            name: "Sandbox · Simulator Awal",
            provider: GatewayProvider.SIMULATOR,
            subProvider: GatewaySubProvider.GENERIC_QRIS,
            staticQris: sampleQris,
            merchantName: qrisInfo.merchantName,
            merchantCity: qrisInfo.merchantCity,
            nmid: qrisInfo.nmid,
            isActive: true,
            status: GatewayStatus.READY,
          },
        },
      },
    });

    await createUserSession(user.id);

    return NextResponse.json(
      {
        user: {
          id: user.id,
          email: user.email,
          username: user.username,
          role: user.role,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat mendaftarkan akun." },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generatePrefixedKey } from "@/lib/crypto";

const createKeySchema = z.object({
  name: z.string().min(2, "Nama API key minimal 2 karakter.").max(64),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKeys = await prisma.apiKey.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      isActive: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ apiKeys });
}

export async function POST(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = createKeySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const generated = generatePrefixedKey("qg_live");
  const created = await prisma.apiKey.create({
    data: {
      userId: user.id,
      name: parsed.data.name.trim(),
      keyPrefix: generated.keyPrefix,
      keyHash: generated.keyHash,
      isActive: true,
    },
    select: {
      id: true,
      name: true,
      keyPrefix: true,
      isActive: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      apiKey: created,
      plaintextKey: generated.plaintext, // Shown once!
    },
    { status: 201 }
  );
}

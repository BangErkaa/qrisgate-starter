import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { encryptSecret, generatePrefixedKey } from "@/lib/crypto";
import { validateWebhookUrl } from "@/lib/ssrf";

const saveWebhookSchema = z.object({
  url: z.string().url("Format URL webhook tidak valid."),
  isActive: z.boolean().optional(),
  rotateSecret: z.boolean().optional(),
});

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [config, deliveries] = await Promise.all([
    prisma.webhookConfig.findUnique({
      where: { userId: user.id },
      select: {
        id: true,
        url: true,
        secretPrefix: true,
        isActive: true,
        updatedAt: true,
      },
    }),
    prisma.webhookDelivery.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: {
        payment: { select: { id: true, reference: true, payAmount: true } },
      },
    }),
  ]);

  return NextResponse.json({ config, deliveries });
}

export async function PUT(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = saveWebhookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 }
    );
  }

  const ssrf = await validateWebhookUrl(parsed.data.url);
  if (!ssrf.allowed || !ssrf.normalizedUrl) {
    return NextResponse.json(
      { error: ssrf.reason ?? "URL webhook ditolak oleh SSRF Guard." },
      { status: 400 }
    );
  }

  const existing = await prisma.webhookConfig.findUnique({
    where: { userId: user.id },
  });

  const urlChanged = !existing || existing.url !== ssrf.normalizedUrl;
  const shouldGenerateSecret =
    !existing || urlChanged || Boolean(parsed.data.rotateSecret);

  let plaintextSecret: string | null = null;
  let encryptedSecret = existing?.encryptedSecret ?? "";
  let secretPrefix = existing?.secretPrefix ?? "";

  if (shouldGenerateSecret) {
    const generated = generatePrefixedKey("whsec");
    plaintextSecret = generated.plaintext;
    encryptedSecret = encryptSecret(generated.plaintext);
    secretPrefix = generated.keyPrefix;
  }

  const saved = await prisma.webhookConfig.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      url: ssrf.normalizedUrl,
      encryptedSecret,
      secretPrefix,
      isActive: parsed.data.isActive ?? true,
    },
    update: {
      url: ssrf.normalizedUrl,
      encryptedSecret,
      secretPrefix,
      isActive: parsed.data.isActive ?? existing?.isActive ?? true,
    },
    select: {
      id: true,
      url: true,
      secretPrefix: true,
      isActive: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({
    config: saved,
    plaintextSecret, // Shown once when URL changes or secret rotates
  });
}

import {
  GatewayProvider,
  GatewayStatus,
  GatewaySubProvider,
  LogLevel,
  MutationStatus,
  PaymentStatus,
  PrismaClient,
  WebhookDeliveryStatus,
} from "@prisma/client";
import {
  encryptSecret,
  generatePrefixedKey,
  hashPassword,
  sha256Hex,
} from "../src/lib/crypto";
import {
  convertStaticToDynamicQris,
  createSampleStaticQris,
  parseAndValidateQris,
} from "../src/lib/qris";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding QrisGate database...");

  // Ensure DB-level partial unique index for active PENDING payAmount per gateway
  await prisma.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS payment_pending_gateway_amount_uniq
    ON "Payment" ("gatewayId", "payAmount")
    WHERE status = 'PENDING';
  `);

  const demoEmail = "demo@qrisgate.local";
  let user = await prisma.user.findUnique({ where: { email: demoEmail } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email: demoEmail,
        username: "tokodemo",
        passwordHash: hashPassword("Demo1234!"),
        role: "MERCHANT",
      },
    });
  }

  const existingGateways = await prisma.gateway.count({
    where: { userId: user.id },
  });

  if (existingGateways === 0) {
    const sampleStatic = createSampleStaticQris(
      "WARUNG KOPI NUSANTARA",
      "JAKARTA SELATAN",
      "ID1026000889911"
    );
    const parsed = parseAndValidateQris(sampleStatic);

    // Deterministic demo device key so user can test Android ingest immediately
    const demoDeviceKey = "qg_dev_demo_android_listener_key_2026";
    const bcaGateway = await prisma.gateway.create({
      data: {
        userId: user.id,
        name: "Kasir Utama · BCA Merchant",
        provider: GatewayProvider.ANDROID_NOTIFY,
        subProvider: GatewaySubProvider.BCA_MERCHANT,
        staticQris: sampleStatic,
        merchantName: parsed.merchantName,
        merchantCity: parsed.merchantCity,
        nmid: parsed.nmid,
        deviceKeyPrefix: demoDeviceKey.slice(0, 15),
        deviceKeyHash: sha256Hex(demoDeviceKey),
        isActive: true,
        status: GatewayStatus.READY,
        lastHeartbeatAt: new Date(),
      },
    });

    await prisma.gateway.create({
      data: {
        userId: user.id,
        name: "Sandbox · Simulator Lokal",
        provider: GatewayProvider.SIMULATOR,
        subProvider: GatewaySubProvider.GENERIC_QRIS,
        staticQris: createSampleStaticQris(
          "SANDBOX QRISGATE",
          "BANDUNG",
          "ID1026000990022"
        ),
        merchantName: "SANDBOX QRISGATE",
        merchantCity: "BANDUNG",
        nmid: "ID1026000990022",
        isActive: false,
        status: GatewayStatus.READY,
      },
    });

    // Deterministic demo API key for local testing
    const demoApiKey = "qg_live_demo_api_key_for_local_testing_001";
    await prisma.apiKey.create({
      data: {
        userId: user.id,
        name: "Default Store Backend Key",
        keyPrefix: demoApiKey.slice(0, 16),
        keyHash: sha256Hex(demoApiKey),
        isActive: true,
      },
    });

    // Webhook pointing to built-in local webhook inspector sink
    const whSecret = generatePrefixedKey("whsec").plaintext;
    await prisma.webhookConfig.create({
      data: {
        userId: user.id,
        url: `${process.env.APP_BASE_URL ?? "http://localhost:3000"}/api/webhook-sink`,
        encryptedSecret: encryptSecret(whSecret),
        secretPrefix: whSecret.slice(0, 14),
        isActive: true,
      },
    });

    // Seed 7 days of realistic Indonesian transactions
    const now = Date.now();
    const hourMs = 3600 * 1000;
    const samplePaidOrders = [
      { ref: "INV-2026-1001", base: 25000, code: 37, hoursAgo: 132, payer: "ANDI PRATAMA", src: "GOPAY" },
      { ref: "INV-2026-1002", base: 50000, code: 14, hoursAgo: 110, payer: "SITI RAHMA", src: "DANA" },
      { ref: "INV-2026-1003", base: 15000, code: 82, hoursAgo: 88, payer: "BUDI SANTOSO", src: "BCA" },
      { ref: "INV-2026-1004", base: 75000, code: 29, hoursAgo: 64, payer: "DEWI LESTARI", src: "SHOPEEPAY" },
      { ref: "INV-2026-1005", base: 35000, code: 61, hoursAgo: 42, payer: "RIZKY FAUZI", src: "OVO" },
      { ref: "INV-2026-1006", base: 120000, code: 19, hoursAgo: 26, payer: "NADIA PUTRI", src: "MANDIRI" },
      { ref: "INV-2026-1007", base: 45000, code: 53, hoursAgo: 6, payer: "DIMAS SAPUTRA", src: "GOPAY" },
      { ref: "INV-2026-1008", base: 20000, code: 81, hoursAgo: 2, payer: "A*** S***", src: "DANA" },
    ];

    for (const item of samplePaidOrders) {
      const createdAt = new Date(now - item.hoursAgo * hourMs);
      const paidAt = new Date(createdAt.getTime() + 45_000);
      const payAmount = item.base + item.code;

      const mutation = await prisma.incomingMutation.create({
        data: {
          userId: user.id,
          gatewayId: bcaGateway.id,
          provider: "BCA_MERCHANT",
          providerTxId: `seed_${item.ref}`,
          amount: payAmount,
          rawTitle: "Merchant BCA",
          rawBody: `Anda telah menerima pembayaran QRIS sebesar Rp ${payAmount.toLocaleString("id-ID")} dari ${item.src}.`,
          payerName: item.payer,
          sourceApp: item.src,
          receivedAt: paidAt,
          status: MutationStatus.MATCHED,
          createdAt: paidAt,
        },
      });

      const payment = await prisma.payment.create({
        data: {
          userId: user.id,
          gatewayId: bcaGateway.id,
          reference: item.ref,
          baseAmount: item.base,
          uniqueCode: item.code,
          payAmount,
          qrisString: convertStaticToDynamicQris(sampleStatic, payAmount),
          status: PaymentStatus.PAID,
          expiresAt: new Date(createdAt.getTime() + 15 * 60_000),
          paidAt,
          payerName: item.payer,
          paymentSource: item.src,
          matchedMutationId: mutation.id,
          createdAt,
        },
      });

      await prisma.webhookDelivery.create({
        data: {
          userId: user.id,
          paymentId: payment.id,
          eventId: `evt_seed_${item.ref.toLowerCase()}`,
          eventType: "payment.paid",
          targetUrl: `${process.env.APP_BASE_URL ?? "http://localhost:3000"}/api/webhook-sink`,
          payloadJson: JSON.stringify({
            event_id: `evt_seed_${item.ref.toLowerCase()}`,
            event: "payment.paid",
            data: {
              id: payment.id,
              reference: item.ref,
              amount: item.base,
              unique_code: item.code,
              pay_amount: payAmount,
              status: "PAID",
            },
          }),
          status: WebhookDeliveryStatus.DELIVERED,
          attempts: 1,
          maxAttempts: 6,
          lastHttpStatus: 200,
          lastResponse: '{"received":true}',
          deliveredAt: new Date(paidAt.getTime() + 500),
          createdAt: paidAt,
        },
      });
    }

    // Add 1 active PENDING payment and 1 EXPIRED payment
    const pendingPayAmount = 30042;
    await prisma.payment.create({
      data: {
        userId: user.id,
        gatewayId: bcaGateway.id,
        reference: "INV-2026-1009",
        baseAmount: 30000,
        uniqueCode: 42,
        payAmount: pendingPayAmount,
        qrisString: convertStaticToDynamicQris(sampleStatic, pendingPayAmount),
        status: PaymentStatus.PENDING,
        expiresAt: new Date(now + 15 * 60_000),
      },
    });

    await prisma.payment.create({
      data: {
        userId: user.id,
        gatewayId: bcaGateway.id,
        reference: "INV-2026-1000",
        baseAmount: 18000,
        uniqueCode: 11,
        payAmount: 18011,
        qrisString: convertStaticToDynamicQris(sampleStatic, 18011),
        status: PaymentStatus.EXPIRED,
        expiresAt: new Date(now - 5 * hourMs),
        createdAt: new Date(now - 5.25 * hourMs),
      },
    });

    await prisma.gatewayLog.createMany({
      data: [
        {
          userId: user.id,
          gatewayId: bcaGateway.id,
          level: LogLevel.INFO,
          event: "gateway.ready",
          message: `Gateway "${bcaGateway.name}" aktif dengan QRIS ${parsed.merchantName}.`,
        },
        {
          userId: user.id,
          gatewayId: bcaGateway.id,
          level: LogLevel.INFO,
          event: "payment.paid",
          message: "Pesanan INV-2026-1008 lunas Rp20.081 via DANA.",
        },
      ],
    });

    console.log("Demo account seeded:");
    console.log("  Email      :", demoEmail);
    console.log("  Password   : Demo1234!");
    console.log("  API Key    :", demoApiKey);
    console.log("  Device Key :", demoDeviceKey);
  } else {
    console.log("Demo user already seeded, skipping sample records.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

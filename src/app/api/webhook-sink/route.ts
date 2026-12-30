import { NextRequest, NextResponse } from "next/server";

interface ReceivedWebhookEvent {
  receivedAt: string;
  event: string | null;
  eventId: string | null;
  timestamp: string | null;
  signature: string | null;
  body: unknown;
}

const globalSink = globalThis as unknown as {
  qrisgateWebhookSink?: ReceivedWebhookEvent[];
};

function getSinkStore(): ReceivedWebhookEvent[] {
  if (!globalSink.qrisgateWebhookSink) {
    globalSink.qrisgateWebhookSink = [];
  }
  return globalSink.qrisgateWebhookSink;
}

/**
 * Built-in local webhook receiver endpoint for quick end-to-end testing.
 */
export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  let parsedBody: unknown = rawBody;
  try {
    parsedBody = JSON.parse(rawBody);
  } catch {
    // Keep raw text
  }

  const store = getSinkStore();
  store.unshift({
    receivedAt: new Date().toISOString(),
    event: request.headers.get("x-qrisgate-event"),
    eventId: request.headers.get("x-qrisgate-event-id"),
    timestamp: request.headers.get("x-qrisgate-timestamp"),
    signature: request.headers.get("x-qrisgate-signature"),
    body: parsedBody,
  });
  if (store.length > 25) {
    store.length = 25;
  }

  return NextResponse.json({
    received: true,
    event_id: request.headers.get("x-qrisgate-event-id"),
  });
}

export async function GET() {
  return NextResponse.json({
    events: getSinkStore(),
  });
}

import { runPollCycle } from "../src/lib/poller";

const intervalMs = Math.max(
  5000,
  Number(process.env.POLL_INTERVAL_MS ?? 8000) || 8000
);

console.log(`[QrisGate Worker] Started standalone poller (interval=${intervalMs}ms)`);

let running = false;

async function tick() {
  if (running) return;
  running = true;
  try {
    const res = await runPollCycle();
    if (
      res.gatewaysPolled > 0 ||
      res.paymentsMatched > 0 ||
      res.webhooksRetried > 0 ||
      res.errors.length > 0
    ) {
      console.log("[QrisGate Worker]", JSON.stringify(res));
    }
  } catch (err) {
    console.error("[QrisGate Worker] Error:", err);
  } finally {
    running = false;
  }
}

void tick();
setInterval(() => void tick(), intervalMs);

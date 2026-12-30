export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const enabled = process.env.DISABLE_BUILTIN_POLLER !== "true";
    if (enabled) {
      const { startBackgroundPoller } = await import("@/lib/poller");
      const intervalMs = Number(process.env.POLL_INTERVAL_MS ?? 8000);
      startBackgroundPoller(Number.isNaN(intervalMs) ? 8000 : intervalMs);
    }
  }
}

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.INPROCESS_WORKER !== "false" && !process.env.REDIS_URL) {
    const { startScheduler } = await import("./lib/worker/scheduler");
    startScheduler();
  }
}

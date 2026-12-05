/**
 * Standalone 15-minute worker for production: `npm run worker`.
 * Requires REDIS_URL so the web processes receive the updates.
 */
import { startScheduler } from "../src/lib/worker/scheduler";
import { runCycle } from "../src/lib/worker/cycle";

const atIdx = process.argv.indexOf("--at");
const at = atIdx > 0 ? new Date(process.argv[atIdx + 1] ?? "") : new Date();
if (Number.isNaN(at.getTime())) throw new Error("--at expects an ISO timestamp");

if (process.argv.includes("--once")) {
  // `--once [--force] [--at 2026-12-03T11:00:00Z]` runs a single cycle (useful for backfills and checks).
  runCycle(at, { force: process.argv.includes("--force") }).then((r) => {
    console.log(r);
    process.exit(0);
  });
} else {
  if (!process.env.REDIS_URL) console.warn("[worker] REDIS_URL not set: events stay inside this process.");
  startScheduler();
}

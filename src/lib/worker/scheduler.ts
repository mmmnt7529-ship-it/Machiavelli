import { nextRun } from "../live/schedule";
import { runCycle } from "./cycle";

const g = globalThis as unknown as { __mbSched?: boolean; __mbLogoDay?: string };

/**
 * Once a day, ask the web app to run its daily jobs (it owns the database and
 * files): subscription expiry reminders, closing stale payment requests,
 * looking up missing or month-old company logos, and the newsletter draft.
 */
async function dailyJobs(log: (m: string) => void) {
  const day = new Date().toISOString().slice(0, 10);
  if (g.__mbLogoDay === day) return;
  g.__mbLogoDay = day;
  const base = process.env.APP_URL ?? `http://127.0.0.1:${process.env.PORT ?? 3000}`;
  const call = async (path: string, action: string) => {
    try {
      const res = await fetch(`${base}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-admin-token": process.env.ADMIN_TOKEN ?? "" },
        body: JSON.stringify({ action }),
        signal: AbortSignal.timeout(5 * 60_000),
      });
      log(`[worker] ${action} ${res.status} ${res.ok ? JSON.stringify(await res.json()) : ""}`);
    } catch (e) {
      console.warn(`[worker] ${action} failed`, (e as Error).message);
    }
  };
  await call("/api/admin/payments", "daily");
  await call("/api/admin/logos", "refresh_stale");
  // Drafts the newsletter when NEWSLETTER_AUTO is set (weekly on Friday, or daily).
  await call("/api/admin/newsletter", "auto");
}

/** Self-scheduling loop aligned to :00/:15/:30/:45 + 60 s (no drift). */
export function startScheduler(log = console.log) {
  if (g.__mbSched) return;
  g.__mbSched = true;
  const loop = () => {
    const at = nextRun();
    setTimeout(async () => {
      try {
        const r = await runCycle(new Date());
        const pulled = r.filter((x) => x.decision !== "skip");
        log(`[worker] cycle ${new Date().toISOString()} pulled=${pulled.map((x) => `${x.market}${x.ok ? "" : "!"}`).join(",") || "none"}`);
        void dailyJobs(log);
      } catch (e) {
        console.error("[worker] cycle crashed", e);
      }
      loop();
    }, at - Date.now());
  };
  loop();
  log(`[worker] scheduler started, next run ${new Date(nextRun()).toISOString()}`);
}

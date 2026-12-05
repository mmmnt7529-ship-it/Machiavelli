import { nextRun } from "../live/schedule";
import { runCycle } from "./cycle";

const g = globalThis as unknown as { __mbSched?: boolean };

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
      } catch (e) {
        console.error("[worker] cycle crashed", e);
      }
      loop();
    }, at - Date.now());
  };
  loop();
  log(`[worker] scheduler started, next run ${new Date(nextRun()).toISOString()}`);
}

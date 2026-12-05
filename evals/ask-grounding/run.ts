/**
 * Runs the 50 questions in questions.jsonl against a running server's
 * /api/ask and grades each answer (see grade.ts).
 *
 *   EVAL_TOKEN=… BASE_URL=http://localhost:3000 npx tsx evals/ask-grounding/run.ts [--min 0.9] [--only q01,q02]
 *
 * The server must have the same EVAL_TOKEN set; it then streams tool output
 * and skips the daily allowance for these requests.
 *
 * Cost: with ANTHROPIC_API_KEY set on the server every question is one to
 * eight model calls (tool rounds). Without a key the server answers with
 * its rule-based fallback, which checks the harness, not the model.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { grade, type Grade, type Question, type Transcript } from "./grade";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const TOKEN = process.env.EVAL_TOKEN;
const arg = (name: string) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const MIN = Number(arg("--min") ?? 0.9);
const ONLY = arg("--only")?.split(",");
const CONCURRENCY = Number(arg("--concurrency") ?? 2);

async function askOnce(q: Question): Promise<Transcript> {
  const res = await fetch(`${BASE}/api/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-eval-token": TOKEN!, Cookie: `locale=${/[\u0600-\u06FF]/.test(q.q) ? "ar" : "en"}` },
    body: JSON.stringify({ dialect: q.dialect, messages: [{ role: "user", content: q.q }] }),
    signal: AbortSignal.timeout(180_000),
  });
  const t: Transcript = { text: "", tools: [], toolInputs: [], toolOutputs: [] };
  if (!res.ok || !res.body) return { ...t, error: `http_${res.status}` };
  const dec = new TextDecoder();
  let buf = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const ev = JSON.parse(line) as { type: string; delta?: string; name?: string; input?: unknown; content?: string; message?: string };
      if (ev.type === "text") t.text += ev.delta ?? "";
      else if (ev.type === "tool") { t.tools.push(ev.name!); t.toolInputs.push(JSON.stringify(ev.input ?? {})); }
      else if (ev.type === "tool_result") { t.tools.push(ev.name!); t.toolOutputs.push(ev.content ?? ""); }
      else if (ev.type === "error") t.error = ev.message;
      else if (ev.type === "done") t.generatedBy = (ev as { generatedBy?: "ai" | "rules" }).generatedBy;
    }
  }
  return t;
}

async function main() {
  if (!TOKEN) { console.error("Set EVAL_TOKEN (the same value on the server)."); process.exit(2); }
  const dir = path.dirname(new URL(import.meta.url).pathname);
  const questions = (await readFile(path.join(dir, "questions.jsonl"), "utf8"))
    .split("\n").filter(Boolean).map((l) => JSON.parse(l) as Question)
    .filter((q) => !ONLY || ONLY.includes(q.id));

  const results: { q: Question; t: Transcript; g: Grade }[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (next < questions.length) {
      const q = questions[next++]!;
      const t = await askOnce(q).catch((e) => ({ text: "", tools: [], toolInputs: [], toolOutputs: [], error: String(e) }) as Transcript);
      const g = grade(q, t);
      results.push({ q, t, g });
      console.log(`${g.pass ? "PASS" : "FAIL"} ${q.id} [${q.kind}] ${Object.entries(g.checks).filter(([, v]) => !v).map(([k]) => k).join(",")}${g.ungrounded.length ? ` ungrounded=${g.ungrounded.slice(0, 5).join(" ")}` : ""}`);
    }
  }));
  results.sort((a, b) => a.q.id.localeCompare(b.q.id));

  const passed = results.filter((r) => r.g.pass).length;
  const byKind: Record<string, { n: number; pass: number }> = {};
  for (const r of results) { const k = (byKind[r.q.kind] ??= { n: 0, pass: 0 }); k.n++; if (r.g.pass) k.pass++; }
  const checkFails: Record<string, number> = {};
  for (const r of results) for (const [k, v] of Object.entries(r.g.checks)) if (!v) checkFails[k] = (checkFails[k] ?? 0) + 1;

  const rate = results.length ? passed / results.length : 0;
  const modes = [...new Set(results.map((r) => r.t.generatedBy ?? "?"))].join("+");
  console.log(`\nmode: ${modes}${modes === "rules" ? " (no AI key on the server: content checks only)" : ""}`);
  console.log(`\n${passed}/${results.length} passed (${(rate * 100).toFixed(1)}%), minimum ${(MIN * 100).toFixed(0)}%`);
  console.log("by kind:", Object.entries(byKind).map(([k, v]) => `${k} ${v.pass}/${v.n}`).join(", "));
  console.log("failed checks:", JSON.stringify(checkFails));

  const out = path.join(dir, "results");
  await mkdir(out, { recursive: true });
  const file = path.join(out, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  await writeFile(file, JSON.stringify({ base: BASE, mode: modes, rate, byKind, checkFails, results }, null, 2));
  console.log("report:", path.relative(process.cwd(), file));
  process.exit(rate >= MIN ? 0 : 1);
}

main();

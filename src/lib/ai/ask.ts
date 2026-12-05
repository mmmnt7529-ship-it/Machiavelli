/**
 * "اسأل ميكافيلي": streaming tool-use loop on the Messages API.
 * The model reads platform data only through TOOLS; text deltas are streamed
 * to the browser as newline-delimited JSON events.
 */
import Anthropic from "@anthropic-ai/sdk";
import { getPulse } from "./pulse";
import { getReading } from "./reading";
import { FALLBACK_BETA, getClient, MODEL } from "./client";
import { DIALECT_NOTE, SYSTEM_PROMPT } from "./prompts";
import { executeTool, toolDefinitions } from "./tools";
import { search } from "../search";
import { parseScreenerText, runScreen } from "../screener";
import { formatNumber, formatPct } from "../format";
import { getMarket } from "../markets/calendar";
import { formatTime } from "../markets/time";
import { getQuote } from "../data/repo";
import type { MarketCode } from "../markets/types";
import type { Locale } from "../i18n";

export type AskEvent =
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; input?: unknown }
  | { type: "done"; generatedBy: "ai" | "rules" }
  | { type: "error"; message: string };

export interface ChatTurn { role: "user" | "assistant"; content: string }

const MAX_TOOL_ROUNDS = 8;

export async function* ask(history: ChatTurn[], dialect: "fusha" | "egyptian", locale: Locale): AsyncGenerator<AskEvent> {
  const client = getClient();
  if (!client) {
    yield* askRules(history[history.length - 1]?.content ?? "", locale);
    return;
  }
  const messages: Anthropic.Beta.BetaMessageParam[] = history.slice(-12).map((t, i, arr) => ({
    role: t.role,
    content: i === arr.length - 1 && t.role === "user" ? `${DIALECT_NOTE[dialect]}\n\n${t.content}` : t.content,
  }));
  const tools = toolDefinitions();
  let jsonRetries = 0;
  for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 64000,
      betas: [FALLBACK_BETA],
      fallbacks: "default",
      output_config: { effort: "medium" },
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      tools,
      messages,
    });
    const queue: string[] = [];
    stream.on("text", (d) => queue.push(d));
    let message: Anthropic.Beta.BetaMessage;
    try {
      // Drain text deltas while the request runs.
      const done = stream.finalMessage();
      let finished = false;
      done.then(() => (finished = true), () => (finished = true));
      while (!finished) {
        await new Promise((r) => setTimeout(r, 40));
        while (queue.length) yield { type: "text", delta: queue.shift()! };
      }
      message = await done;
      while (queue.length) yield { type: "text", delta: queue.shift()! };
      jsonRetries = 0;
    } catch (err) {
      if (err instanceof Anthropic.APIError || jsonRetries++ >= 2) {
        yield { type: "error", message: err instanceof Anthropic.RateLimitError ? "rate_limited" : "ai_unavailable" };
        return;
      }
      continue; // unparseable tool input or dropped connection: re-issue the turn
    }
    if (message.stop_reason === "refusal") {
      yield { type: "error", message: "refused" };
      return;
    }
    if (message.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: message.content });
      continue;
    }
    const toolUses = message.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (!toolUses.length || message.stop_reason === "end_turn") break;
    if (message.stop_reason === "max_tokens") {
      yield { type: "error", message: "truncated" };
      return;
    }
    messages.push({ role: "assistant", content: message.content });
    for (const tu of toolUses) yield { type: "tool", name: tu.name, input: tu.input };
    const results = await Promise.all(toolUses.map(async (tu) => {
      const r = await executeTool(tu.name, tu.input);
      return { type: "tool_result" as const, tool_use_id: tu.id, content: r.content, is_error: !r.ok };
    }));
    // All tool results in one user message.
    messages.push({ role: "user", content: results });
  }
  yield { type: "done", generatedBy: "ai" };
}

/** Limited answers without an API key: symbol reading, market pulse, or screener. */
async function* askRules(q: string, locale: Locale): AsyncGenerator<AskEvent> {
  const out: string[] = [];
  const hit = search(q.replace(/(سهم|السهم|ده|دي|نازل|طالع|ليه|ايه|إيه|اقرا|اقرأ|لي|قارن|ب)\s/g, " "), 1)[0];
  const screen = /مكرر|عائد|أحسن|احسن|افضل|أفضل|p\/?e|yield|best/i.test(q);
  if (screen) {
    const filters = parseScreenerText(q);
    const rows = (await runScreen(filters)).slice(0, 8);
    out.push(locale === "ar" ? "نتائج الفلتر حسب ما فهمته من سؤالك:" : "Screener results for your question:", "");
    out.push(locale === "ar" ? "| السهم | السوق | السعر | مكرر الربحية | العائد |" : "| Stock | Market | Price | P/E | Yield |", "|---|---|---|---|---|");
    for (const r of rows) out.push(`| ${locale === "ar" ? r.nameAr : r.nameEn} (${r.symbol}) | ${r.market} | ${formatNumber(r.price, locale)} | ${formatNumber(r.pe, locale, 1)} | ${formatNumber(r.dy, locale, 1)}% |`);
    if (!rows.length) out.push(locale === "ar" ? "لا نتائج مطابقة." : "No matches.");
  } else if (hit) {
    const market = hit.market as MarketCode;
    const r = await getReading(market, hit.symbol, locale);
    const qt = await getQuote(market, hit.symbol);
    if (qt) out.push(`**${locale === "ar" ? hit.nameAr : hit.nameEn}** — ${formatNumber(qt.price, locale)} (${formatPct(qt.changePct, locale)})`, "");
    if (r) out.push(...r.summary);
    out.push("", `[[chart:${market}:${hit.symbol}:3M]]`);
    if (qt) out.push("", dataLine(market, qt.asOf, locale));
  } else {
    const p = await getPulse("EGX", locale);
    out.push(...p.sentences);
    if (p.asOf) out.push("", dataLine("EGX", p.asOf, locale));
  }
  out.push("", locale === "ar" ? "_رد آلي محدود لأن مفتاح الذكاء الاصطناعي غير مضبوط._" : "_Limited automatic reply: no AI key configured._");
  yield { type: "text", delta: out.join("\n") };
  yield { type: "done", generatedBy: "rules" };
}

export function dataLine(market: MarketCode, asOf: string, locale: Locale): string {
  const m = getMarket(market)!;
  const time = formatTime(new Date(asOf), m.timezone, locale);
  return locale === "ar"
    ? `البيانات حتى ${time} بتوقيت ${m.cityAr}، متأخرة ${m.delayMinutes} دقيقة.`
    : `Data as of ${time} ${m.cityEn} time, delayed ${m.delayMinutes} minutes.`;
}

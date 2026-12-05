import { z } from "zod";
import { parseScreenerText, runScreen, type Filters } from "@/lib/screener";
import { getClient, MODEL, FALLBACK_BETA } from "@/lib/ai/client";
import { limitsFor } from "@/lib/server/account";
import { currentUser } from "@/lib/server/session";

/** Filters every plan may use; the rest (valuation, indicators, size) need screenerAdvanced. */
const BASIC_KEYS = new Set<keyof Filters>(["markets", "sectors", "changeMin", "changeMax"]);
const basicOnly = (f: Filters): Filters => Object.fromEntries(Object.entries(f).filter(([k]) => BASIC_KEYS.has(k as keyof Filters))) as Filters;

export const dynamic = "force-dynamic";

const Body = z.object({ text: z.string().max(300).optional(), filters: z.record(z.string(), z.unknown()).optional() });

const FILTER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    markets: { type: "array", items: { type: "string", enum: ["EGX", "TASI", "ADX", "DFM", "QSE", "BK", "BHB", "MSX"] } },
    sectors: { type: "array", items: { type: "string", enum: ["banks", "financial_services", "real_estate", "basic_resources", "industrial", "telecom", "food", "healthcare", "energy", "construction", "consumer", "travel", "chemicals", "utilities", "insurance", "technology"] } },
    peMin: { type: "number" }, peMax: { type: "number" }, pbMax: { type: "number" }, dyMin: { type: "number" },
    rsiMin: { type: "number" }, rsiMax: { type: "number" }, changeMin: { type: "number" }, changeMax: { type: "number" },
    aboveSma50: { type: "boolean" },
  },
} as const;

/** Natural language -> visible, editable filters. AI when available, rules otherwise. */
async function parse(text: string): Promise<{ filters: Filters; by: "ai" | "rules" }> {
  const rules = parseScreenerText(text);
  const client = getClient();
  if (!client) return { filters: rules, by: "rules" };
  try {
    const msg = await client.beta.messages.create({
      model: MODEL, max_tokens: 2000, betas: [FALLBACK_BETA], fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: FILTER_SCHEMA } },
      system: "Convert a stock-screener request (Arabic MSA, Egyptian or Gulf dialect, or English) into filters. Markets: EGX=Egypt, TASI=Saudi, ADX=Abu Dhabi, DFM=Dubai, QSE=Qatar, BK=Kuwait, BHB=Bahrain, MSX=Oman; 'Gulf' means all six Gulf markets. Percent values in percent units. Omit anything not stated.",
      messages: [{ role: "user", content: text }],
    });
    const b = msg.stop_reason !== "refusal" ? msg.content.find((x) => x.type === "text") : undefined;
    if (b && b.type === "text") return { filters: JSON.parse(b.text) as Filters, by: "ai" };
  } catch (e) {
    console.error("[screener] AI parse failed", (e as Error).message);
  }
  return { filters: rules, by: "rules" };
}

export async function POST(req: Request) {
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const { limits } = await limitsFor(await currentUser());
  if (p.data.text && !limits.screenerText) return Response.json({ error: "pro_only" }, { status: 403 });
  let filters = (p.data.filters ?? {}) as Filters;
  let by: "ai" | "rules" | "manual" = "manual";
  if (p.data.text) ({ filters, by } = await parse(p.data.text));
  if (!limits.screenerAdvanced) filters = basicOnly(filters);
  const rows = await runScreen(filters);
  return Response.json({ filters, parsedBy: by, rows: rows.slice(0, 200) });
}

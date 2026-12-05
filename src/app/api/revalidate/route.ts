import { revalidatePath } from "next/cache";

/**
 * Called by the worker after each successful cycle, before browsers are told
 * to refresh, so statically cached pages pick up the new candles at once.
 */
export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  const ok = secret ? req.headers.get("x-revalidate-secret") === secret : process.env.NODE_ENV !== "production";
  if (!ok) return Response.json({ error: "forbidden" }, { status: 403 });
  revalidatePath("/[lang]", "layout");
  return Response.json({ revalidated: true, at: new Date().toISOString() });
}

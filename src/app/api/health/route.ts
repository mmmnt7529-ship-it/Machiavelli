import { appDb } from "@/lib/server/appdb";

export const dynamic = "force-dynamic";

/** Health check for the hosting platform: the app answers and its database opens. */
export async function GET() {
  try {
    const db = await appDb();
    await db.query("SELECT 1");
    return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[health]", (e as Error).message);
    return Response.json({ ok: false }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

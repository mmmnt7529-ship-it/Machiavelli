import { clockItems } from "@/lib/clocks";

export const dynamic = "force-dynamic";

/** Live open/closed status of every market (pages are cached, status must not be). */
export async function GET() {
  return Response.json(clockItems(), { headers: { "Cache-Control": "no-store" } });
}

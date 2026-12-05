import { logoManifest } from "@/lib/logos/store";

export const dynamic = "force-dynamic";

/** Which companies have a logo, with a version stamp for cache-busting. Lets the UI skip requests for missing ones. */
export async function GET() {
  const logos = await logoManifest().catch(() => ({}));
  return Response.json({ logos }, { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=3600" } });
}

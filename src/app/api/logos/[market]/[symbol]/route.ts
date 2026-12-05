import { readLogo, validKey } from "@/lib/logos/store";

export const dynamic = "force-dynamic";

/**
 * Serves the cached webp from public/logos/<MARKET>/<SYMBOL>.webp. Files are
 * written at runtime (uploads, monthly refresh), after the build, so they are
 * served from here rather than as static public files.
 */
export async function GET(req: Request, { params }: { params: Promise<{ market: string; symbol: string }> }) {
  const { market, symbol } = await params;
  const key = validKey(market, symbol.replace(/\.webp$/i, ""));
  if (!key) return new Response(null, { status: 404 });
  const bytes = await readLogo(key.market, key.symbol);
  if (!bytes) return new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=300" } });
  // A versioned URL never changes content: a new logo gets a new ?v=.
  const versioned = new URL(req.url).searchParams.has("v");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": versioned ? "public, max-age=31536000, immutable" : "public, max-age=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

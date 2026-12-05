import { exportUser } from "@/lib/server/privacy";
import { currentUser } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The server half of "export my data"; the browser adds what it stores locally. */
export async function GET() {
  const user = await currentUser();
  const data = user ? await exportUser(user.id) : { user: null };
  return Response.json({ exportedAt: new Date().toISOString(), server: data }, { headers: { "Cache-Control": "no-store" } });
}

import { cookies } from "next/headers";
import { z } from "zod";
import { deleteUser } from "@/lib/server/privacy";
import { currentUser, SESSION_COOKIE } from "@/lib/server/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ confirm: z.literal(true) });

export async function POST(req: Request) {
  if (!Body.safeParse(await req.json().catch(() => null)).success) return Response.json({ error: "confirm_required" }, { status: 400 });
  const user = await currentUser();
  if (user) await deleteUser(user.id);
  (await cookies()).delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}

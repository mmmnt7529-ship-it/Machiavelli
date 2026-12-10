import { z } from "zod";
import { createRequest, userRequests } from "@/lib/server/payments";
import { currentUser } from "@/lib/server/session";
import { paymentError, publicRequest } from "../_shared";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await currentUser();
  if (!user) return Response.json({ requests: [] });
  return Response.json({ requests: (await userRequests(user.id)).map(publicRequest) }, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.object({
  period: z.enum(["monthly", "yearly"]),
  method: z.string().max(40),
  bundle: z.enum(["single", "duo"]).default("single"),
  friendEmail: z.string().max(254).optional(),
});

/** Opens a payment request. Signing in first is required so the subscription has an owner who can be reached. */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user?.email) return Response.json({ error: "sign_in" }, { status: 401 });
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    return Response.json({ request: publicRequest(await createRequest(user, p.data.period, p.data.method, { bundle: p.data.bundle, friendEmail: p.data.friendEmail })) });
  } catch (e) {
    return paymentError(e);
  }
}

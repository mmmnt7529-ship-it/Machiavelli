import { accountView } from "@/lib/server/account";
import { currentUser } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** The visitor's plan, effective limits and today's usage. Never creates an account. */
export async function GET() {
  const view = await accountView(await currentUser());
  return Response.json(view, { headers: { "Cache-Control": "private, no-store" } });
}

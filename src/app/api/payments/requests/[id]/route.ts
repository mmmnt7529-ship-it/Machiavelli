import { confirmFawry, getRequest } from "@/lib/server/payments";
import { currentUser } from "@/lib/server/session";
import { publicRequest } from "../../_shared";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  let r = await getRequest(id);
  if (!user || !r || r.user_id !== user.id) return Response.json({ error: "not_found" }, { status: 404 });
  // Gateway payments: ask Fawry directly in case its notification hasn't arrived yet.
  if (r.method === "fawry" && r.status === "awaiting_payment") {
    await confirmFawry(r.reference);
    r = (await getRequest(id))!;
  }
  return Response.json({ request: publicRequest(r) }, { headers: { "Cache-Control": "no-store" } });
}

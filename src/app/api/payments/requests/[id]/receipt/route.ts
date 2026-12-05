import { getRequest, readReceipt } from "@/lib/server/payments";
import { currentUser, requireAdmin } from "@/lib/server/session";

export const dynamic = "force-dynamic";

/** The uploaded receipt, for the payer and the admin only. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getRequest(id);
  if (!r?.receipt_path) return new Response(null, { status: 404 });
  const user = await currentUser();
  if (user?.id !== r.user_id && !(await requireAdmin(req))) return new Response(null, { status: 404 });
  const bytes = await readReceipt(r.receipt_path);
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}

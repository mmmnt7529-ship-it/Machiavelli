import { z } from "zod";
import { requireAdmin } from "@/lib/server/session";
import { adminRequests, approveRequest, dailyPayments, listMethods, rejectRequest, updateMethod } from "@/lib/server/payments";
import { getPaymentSettings, getPrices, writeSetting } from "@/lib/server/settings";
import { paymentError, publicRequest } from "../../payments/_shared";

export const dynamic = "force-dynamic";

const STATUSES = ["pending_review", "awaiting_payment", "approved", "rejected", "paid", "expired", "all"] as const;

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) return Response.json({ error: "forbidden" }, { status: 403 });
  const s = new URL(req.url).searchParams.get("status") ?? "pending_review";
  const status = (STATUSES as readonly string[]).includes(s) ? (s as (typeof STATUSES)[number]) : "pending_review";
  const [requests, methods, prices, settings] = await Promise.all([adminRequests(status), listMethods(), getPrices(), getPaymentSettings()]);
  return Response.json({
    requests: requests.map((r) => ({ ...publicRequest(r), email: r.email, reviewedBy: r.reviewed_by, reviewedAt: r.reviewed_at })),
    methods, prices, settings,
  }, { headers: { "Cache-Control": "no-store" } });
}

const Action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), id: z.string().uuid() }),
  z.object({ action: z.literal("reject"), id: z.string().uuid(), reason: z.string().trim().min(3).max(300) }),
  z.object({ action: z.literal("method"), id: z.string().max(40), numbers: z.array(z.string().max(20)).max(5).optional(), status: z.enum(["available", "soon", "disabled"]).optional() }),
  z.object({ action: z.literal("prices"), monthly: z.number().positive().max(100000), yearly: z.number().positive().max(1000000) }),
  z.object({ action: z.literal("settings"), reviewHoursAr: z.string().max(200), reviewHoursEn: z.string().max(200), reminderDays: z.number().int().min(1).max(30) }),
  z.object({ action: z.literal("daily") }),
]);

export async function POST(req: Request) {
  const admin = await requireAdmin(req);
  if (!admin) return Response.json({ error: "forbidden" }, { status: 403 });
  const p = Action.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad_request" }, { status: 400 });
  const a = p.data;
  try {
    switch (a.action) {
      case "approve": await approveRequest(a.id, admin.by); break;
      case "reject": await rejectRequest(a.id, admin.by, a.reason); break;
      case "method": await updateMethod(a.id, { numbers: a.numbers, status: a.status }); break;
      case "prices": await writeSetting("plans", { monthly: a.monthly, yearly: a.yearly, currency: "EGP" }, admin.by); break;
      case "settings": await writeSetting("payments", { reviewHoursAr: a.reviewHoursAr, reviewHoursEn: a.reviewHoursEn, reminderDays: a.reminderDays }, admin.by); break;
      case "daily": return Response.json(await dailyPayments());
    }
    return Response.json({ ok: true });
  } catch (e) {
    return paymentError(e);
  }
}

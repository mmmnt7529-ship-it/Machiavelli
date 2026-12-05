import { fawryConfig } from "@/lib/server/fawry";
import { listMethods } from "@/lib/server/payments";
import { getPaymentSettings, getPrices } from "@/lib/server/settings";

export const dynamic = "force-dynamic";

/** Prices, payment methods (with wallet numbers) and review hours for the subscribe page. */
export async function GET() {
  const [methods, prices, settings] = await Promise.all([listMethods(), getPrices(), getPaymentSettings()]);
  const fawryReady = !!fawryConfig();
  return Response.json({
    prices,
    reviewHours: { ar: settings.reviewHoursAr, en: settings.reviewHoursEn },
    methods: methods
      .filter((m) => m.status !== "disabled")
      .map((m) => ({
        id: m.id, nameAr: m.name_ar, nameEn: m.name_en, kind: m.kind, numbers: m.numbers,
        // The gateway is offered only once the merchant account is configured.
        status: m.kind === "gateway" && m.status === "available" && !fawryReady ? "soon" : m.status,
      })),
  }, { headers: { "Cache-Control": "no-store" } });
}

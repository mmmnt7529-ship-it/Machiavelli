import Link from "@/components/ui/Link";
import type { TFn } from "@/lib/i18n";

/** Shown instead of numbers we can't source for real yet. Server component. */
export function ComingSoon({ t, kind, title }: { t: TFn; kind: "market" | "feature"; title?: string }) {
  return (
    <section className="card p-6 flex flex-col gap-3 items-start" aria-labelledby="soon-title">
      <span className="chip chip-warn">{t("soon.title")}</span>
      <h2 id="soon-title" className="!text-[20px]">{title ?? t(`soon.${kind}`)}</h2>
      {title && <p className="text-[16px]">{t(`soon.${kind}`)}</p>}
      <p className="text-text-2 max-w-2xl">{t(`soon.${kind}Why`)}</p>
      <Link href="/market/EGX" className="btn min-h-11 inline-flex items-center">{t("soon.browse")}</Link>
    </section>
  );
}

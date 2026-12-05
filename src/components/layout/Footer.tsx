import Link from "@/components/ui/Link";
import type { TFn } from "@/lib/i18n";
import { Logo } from "../ui/Logo";

export function Footer({ t }: { t: TFn }) {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto max-w-[1400px] px-3 lg:px-6 py-8 text-[13px] text-text-2 flex flex-col gap-3">
        <Link href="/" className="flex items-center gap-2 self-start" aria-label={t("brand.full")}>
          <Logo height={28} />
          <span className="font-kufi text-[18px] font-bold text-brand">{t("brand.full")}</span>
        </Link>
        <p>{t("footer.disclaimer")}</p>
        <p>
          {t("chart.attribution")}{" "}
          <a className="underline" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a>
        </p>
        <div className="flex flex-wrap gap-4">
          <Link href="/learn">{t("nav.learn")}</Link>
          <Link href="/pricing">{t("nav.pricing")}</Link>
          <Link href="/account">{t("nav.account")}</Link>
        </div>
        <p>© {new Date().getFullYear()} {t("footer.rights")}</p>
      </div>
    </footer>
  );
}

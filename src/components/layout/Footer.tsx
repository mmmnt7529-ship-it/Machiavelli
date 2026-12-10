import Link from "@/components/ui/Link";
import type { TFn } from "@/lib/i18n";
import { Logo } from "../ui/Logo";
import { CookieSettingsButton } from "../ConsentBanner";
import { LEGAL_SLUGS } from "@/lib/legal/content";

export function Footer({ t }: { t: TFn }) {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto max-w-[1400px] px-3 lg:px-6 py-8 text-[13px] text-text-2 flex flex-col gap-3">
        <Link href="/" className="flex items-center gap-2 self-start" aria-label={t("brand.full")}>
          <Logo height={28} />
          <span className="font-kufi text-[18px] font-bold text-brand">{t("brand.full")}</span>
        </Link>
        <p>{t("common.notAdvice")}</p>
        <p>
          {t("chart.attribution")}{" "}
          <a className="underline" href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView</a>
        </p>
        <div className="flex flex-wrap gap-x-4 [&>a]:inline-flex [&>a]:items-center [&>a]:min-h-11">
          <Link href="/learn">{t("nav.learn")}</Link>
          <Link href="/pricing">{t("nav.pricing")}</Link>
          <Link href="/newsletter">{t("newsletter.nav")}</Link>
          <Link href="/account">{t("nav.account")}</Link>
        </div>
        <nav aria-label={t("legal.nav")} className="flex flex-wrap gap-x-4 [&>a]:inline-flex [&>a]:items-center [&>a]:min-h-11 [&>button]:min-h-11">
          {LEGAL_SLUGS.map((s) => <Link key={s} href={`/legal/${s}`}>{t(`legal.${s}`)}</Link>)}
          <CookieSettingsButton className="underline-offset-2 hover:underline" />
        </nav>
        <p>© {new Date().getFullYear()} {t("footer.rights")}</p>
      </div>
    </footer>
  );
}

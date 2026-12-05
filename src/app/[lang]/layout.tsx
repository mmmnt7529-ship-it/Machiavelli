import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/seo";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Arabic, Reem_Kufi } from "next/font/google";
import { Providers } from "@/components/providers";
import { Header } from "@/components/layout/Header";
import { TickerBar } from "@/components/layout/TickerBar";
import { Footer } from "@/components/layout/Footer";
import { BottomNav } from "@/components/layout/BottomNav";
import { ConsentBanner } from "@/components/ConsentBanner";
import { ServiceWorker } from "@/components/ServiceWorker";
import { getI18n } from "@/lib/i18n/server";
import { getMainIndices } from "@/lib/data/repo";
import { isDemoData } from "@/lib/data/provider";
import { TV_WIDGETS_ENABLED } from "@/components/tradingview/config";
import { TVTickerTape } from "@/components/tradingview/widgets";
import { notFound } from "next/navigation";
import "../globals.css";

const kufi = Reem_Kufi({ weight: ["500", "700"], subsets: ["arabic", "latin"], display: "swap", variable: "--font-reem-kufi" });
const plexArabic = IBM_Plex_Sans_Arabic({ weight: ["400", "500", "600"], subsets: ["arabic", "latin"], display: "swap", variable: "--font-plex-arabic" });
const plexSans = IBM_Plex_Sans({ weight: ["400", "500", "600"], subsets: ["latin"], display: "swap", variable: "--font-plex-sans" });
const plexMono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], display: "swap", variable: "--font-plex-mono" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    metadataBase: new URL(SITE_URL),
    applicationName: t("brand.full"),
    title: { default: `${t("brand.full")} — ${t("brand.tagline")}`, template: `%s · ${t("brand.full")}` },
    description: t("home.hero"),
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/brand/icon-32.png", sizes: "32x32" }], apple: "/brand/icon-180.png" },
    appleWebApp: { capable: true, title: t("brand.short"), statusBarStyle: "black-translucent" },
    manifest: "/manifest.webmanifest",
  };
}

// Pages are static and regenerated every 15 minutes (and on demand after each worker cycle).
export const revalidate = 900;
export function generateStaticParams() {
  return [{ lang: "ar" }, { lang: "en" }];
}

/** Applies cookie preferences before first paint, so static HTML needs no per-user rendering. */
const PREFS_SCRIPT = `(function(){try{var c=document.cookie,d=document.documentElement,g=function(n){var m=c.match(new RegExp("(?:^|; )"+n+"=([^;]*)"));return m?decodeURIComponent(m[1]):null};var t=g("theme"),k=g("colors");if(t==="light"||t==="dark")d.dataset.theme=t;if(k==="classic"||k==="inverted"||k==="florence")d.dataset.colors=k;}catch(e){}})();`;

export const viewport: Viewport = { themeColor: "#13110F", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (lang !== "ar" && lang !== "en") notFound();
  const { prefs, messages, t } = await getI18n();
  const indices = await getMainIndices();
  return (
    <html
      lang={prefs.locale}
      dir={prefs.locale === "ar" ? "rtl" : "ltr"}
      data-theme="dark"
      data-colors="florence"
      className={`${kufi.variable} ${plexArabic.variable} ${plexSans.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body>
        <Providers prefs={prefs} messages={messages}>
          <a href="#main" className="skip-link">{t("common.skip")}</a>
          {isDemoData() && (
            <div role="note" className="text-center text-[12px] py-1 border-b border-line" style={{ color: "var(--warn)" }}>
              {TV_WIDGETS_ENABLED ? t("tv.banner") : t("demo.banner")}
            </div>
          )}
          <Header />
          {TV_WIDGETS_ENABLED ? (
            <div className="border-b border-line bg-surface min-h-[72px]"><TVTickerTape /></div>
          ) : (
          <TickerBar
              items={indices.map((i) => ({
                market: i.market, symbol: i.symbol, nameAr: i.nameAr, nameEn: i.nameEn, price: i.price,
                change: i.change, changePct: i.changePct, spark: i.spark,
              }))}
            />
          )}
          <main id="main" className="mx-auto max-w-[1400px] px-3 lg:px-6 py-6">{children}</main>
          <Footer t={t} />
          <BottomNav />
          {/* Room for the mobile bottom nav so the footer is never hidden behind it. */}
          <div aria-hidden className="h-[calc(3.5rem+env(safe-area-inset-bottom))] lg:hidden" />
          <ConsentBanner />
          <ServiceWorker />
        </Providers>
      </body>
    </html>
  );
}

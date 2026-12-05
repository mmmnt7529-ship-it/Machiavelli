import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, IBM_Plex_Sans_Arabic, Reem_Kufi } from "next/font/google";
import { Providers } from "@/components/providers";
import { Header } from "@/components/layout/Header";
import { TickerBar } from "@/components/layout/TickerBar";
import { Footer } from "@/components/layout/Footer";
import { getI18n } from "@/lib/i18n/server";
import { getMainIndices } from "@/lib/data/repo";
import { isDemoData } from "@/lib/data/provider";
import "./globals.css";

const kufi = Reem_Kufi({ weight: ["500", "700"], subsets: ["arabic", "latin"], display: "swap", variable: "--font-reem-kufi" });
const plexArabic = IBM_Plex_Sans_Arabic({ weight: ["400", "500", "600"], subsets: ["arabic", "latin"], display: "swap", variable: "--font-plex-arabic" });
const plexSans = IBM_Plex_Sans({ weight: ["400", "500", "600"], subsets: ["latin"], display: "swap", variable: "--font-plex-sans" });
const plexMono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], display: "swap", variable: "--font-plex-mono" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: { default: `${t("brand.full")} — ${t("brand.tagline")}`, template: `%s · ${t("brand.full")}` },
    description: t("home.hero"),
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/brand/icon-32.png", sizes: "32x32" }], apple: "/brand/icon-180.png" },
    manifest: "/manifest.webmanifest",
  };
}

export const viewport: Viewport = { themeColor: "#13110F", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { prefs, messages, t } = await getI18n();
  const indices = await getMainIndices();
  return (
    <html
      lang={prefs.locale}
      dir={prefs.locale === "ar" ? "rtl" : "ltr"}
      data-theme={prefs.theme}
      data-colors={prefs.colors}
      className={`${kufi.variable} ${plexArabic.variable} ${plexSans.variable} ${plexMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <Providers prefs={prefs} messages={messages}>
          <a href="#main" className="sr-only start-0 top-0 focus:not-sr-only focus:absolute focus:z-50 focus:p-2 focus:bg-surface">{t("common.skip")}</a>
          {isDemoData() && (
            <div role="note" className="text-center text-[12px] py-1 border-b border-line" style={{ color: "var(--warn)" }}>
              {t("demo.banner")}
            </div>
          )}
          <Header />
          <TickerBar
            items={indices.map((i) => ({
              market: i.market, symbol: i.symbol, nameAr: i.nameAr, nameEn: i.nameEn, price: i.price,
              change: i.change, changePct: i.changePct, spark: i.spark,
            }))}
          />
          <main id="main" className="mx-auto max-w-[1400px] px-3 lg:px-6 py-6">{children}</main>
          <Footer t={t} />
        </Providers>
      </body>
    </html>
  );
}

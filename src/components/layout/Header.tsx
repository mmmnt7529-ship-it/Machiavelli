"use client";

import Link from "@/components/ui/Link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Logo } from "../ui/Logo";
import { usePrefs } from "../providers";
import { SearchBox } from "./SearchBox";

const NAV = [
  ["/", "home"], ["/market/EGX", "markets"], ["/screener", "screener"], ["/heatmap", "heatmap"], ["/ask", "ask"],
  ["/news", "news"], ["/compare", "compare"], ["/calendar", "calendar"],
] as const;
const MORE = [["/watchlist", "watchlist"], ["/portfolio", "portfolio"], ["/alerts", "alerts"], ["/learn", "learn"], ["/pricing", "pricing"], ["/account", "account"]] as const;

export function Header() {
  const { t, prefs, setPref } = usePrefs();
  const path = usePathname();
  const [menu, setMenu] = useState(false);
  const isActive = (href: string) => (href === "/" ? path === "/" : path.startsWith(href.split("/").slice(0, 2).join("/")));

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto max-w-[1400px] px-3 lg:px-6 h-14 flex items-center gap-3">
        <Link href="/" className="flex items-center gap-2 shrink-0 text-brand" aria-label={t("brand.full")}>
          <Logo height={32} />
          <span className="font-kufi text-[22px] font-bold leading-none">{t("brand.name")}</span>
        </Link>
        <nav className="hidden xl:flex items-center gap-1 text-sm ms-4" aria-label="main">
          {NAV.map(([href, key]) => (
            <Link key={href} href={href} className={`px-2 py-1 rounded ${isActive(href) ? "text-brand" : "text-text-2 hover:text-text"}`}>
              {t(`nav.${key}`)}
            </Link>
          ))}
        </nav>
        <div className="flex-1 flex justify-end xl:justify-center">
          <SearchBox />
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Link href="/pricing" className="btn btn-brand hidden sm:inline-flex">{t("nav.subscribe")}</Link>
          <button className="btn !px-2" onClick={() => setPref("locale", prefs.locale === "ar" ? "en" : "ar")} aria-label={t("account.language")}>
            {prefs.locale === "ar" ? "EN" : "ع"}
          </button>
          <button className="btn !px-2" onClick={() => setPref("theme", prefs.theme === "dark" ? "light" : "dark")} aria-label={t("account.theme")}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
              {prefs.theme === "dark" ? <path d="M13 9.5A5.5 5.5 0 116.5 3a4.5 4.5 0 006.5 6.5z" /> : <><circle cx="8" cy="8" r="3" /><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3" /></>}
            </svg>
          </button>
          <div className="relative">
            <button className="btn !px-2" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-label={t("nav.more")}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M2 4h12M2 8h12M2 12h12" /></svg>
            </button>
            {menu && (
              <div className="absolute end-0 mt-1 w-56 card p-1 z-50" onClick={() => setMenu(false)}>
                {[...NAV.filter((_, i) => i > 0), ...MORE].map(([href, key]) => (
                  <Link key={href} href={href} className={`block px-3 py-2 rounded text-sm hover:bg-surface-2 ${isActive(href) ? "text-brand" : ""}`}>
                    {t(`nav.${key}`)}
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

"use client";

import { usePathname } from "next/navigation";
import Link from "@/components/ui/Link";
import { stripLocale } from "@/lib/i18n/paths";
import { usePrefs } from "../providers";

/** Five destinations within thumb reach on phones. Hidden from lg up, where the header nav shows. */
const ITEMS = [
  { href: "/", key: "home", icon: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /> },
  { href: "/market/EGX", match: "/market", key: "markets", icon: <path d="M3 20h18M6 16V9M11 16V5M16 16v-5M21 16V8" /> },
  { href: "/ask", key: "askShort", icon: <path d="M4 5h16v11H9l-5 4zM8 9h8M8 12h5" /> },
  { href: "/screener", key: "screener", icon: <path d="M3 5h18l-7 8v6l-4 2v-8z" /> },
  { href: "/watchlist", key: "watchlist", icon: <path d="m12 3 2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6L3.2 9.4l6.1-.8z" /> },
] as const;

export function BottomNav() {
  const { t } = usePrefs();
  const path = stripLocale(usePathname() ?? "/");
  return (
    <nav aria-label={t("nav.mobile")} className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-bg/95 backdrop-blur pb-[env(safe-area-inset-bottom)]">
      <ul className="grid grid-cols-5">
        {ITEMS.map((it) => {
          const base = "match" in it ? it.match : it.href;
          const active = base === "/" ? path === "/" : path.startsWith(base);
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-14 text-[11px] ${active ? "text-brand" : "text-text-2"}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{it.icon}</svg>
                <span>{t(`nav.${it.key}`)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

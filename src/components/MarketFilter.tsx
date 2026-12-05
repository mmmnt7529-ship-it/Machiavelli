import Link from "@/components/ui/Link";
import { enabledMarkets } from "@/lib/markets/calendar";
import type { Locale } from "@/lib/i18n";

/** Server-rendered market tabs that set ?m= on the current path. */
export function MarketFilter({ path, current, allLabel, locale }: { path: string; current?: string; allLabel: string; locale: Locale }) {
  const items = [{ code: "", label: allLabel }, ...enabledMarkets().map((m) => ({ code: m.code, label: locale === "ar" ? m.nameAr : m.code }))];
  return (
    <nav className="flex flex-wrap gap-2" aria-label="markets">
      {items.map((i) => (
        <Link key={i.code || "all"} href={i.code ? `${path}?m=${i.code}` : path} aria-current={(current ?? "") === i.code ? "page" : undefined}
          className={`chip ${(current ?? "") === i.code ? "!text-brand !border-brand" : ""}`}>{i.label}</Link>
      ))}
    </nav>
  );
}

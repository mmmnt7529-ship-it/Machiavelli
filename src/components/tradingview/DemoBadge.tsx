"use client";

import { usePrefs } from "../providers";

/** Marks a section whose figures still come from the demo provider while charts come from TradingView. */
export function DemoBadge() {
  const { t } = usePrefs();
  return <span className="chip chip-warn !text-[11px] align-middle ms-2">{t("tv.demoSection")}</span>;
}

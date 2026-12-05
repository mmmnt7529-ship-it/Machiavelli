"use client";

import { useEffect, useRef } from "react";
import { usePrefs } from "@/components/providers";
import { useAccount } from "@/lib/client/account";
import { useConsent } from "@/components/ConsentBanner";

const AD_CLIENT = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;

/**
 * "Light ads" for the free plan: one labelled slot, never on Pro, and nothing
 * at all until an ad network is configured (NEXT_PUBLIC_ADSENSE_CLIENT).
 * Kept out of data tables and charts; fixed height so it causes no layout shift.
 */
export function AdSlot({ slot }: { slot: string }) {
  const { t } = usePrefs();
  const account = useAccount();
  const pushed = useRef(false);
  const consent = useConsent();
  const show = !!AD_CLIENT && account?.limits.ads === true;
  useEffect(() => {
    if (!show || pushed.current) return;
    pushed.current = true;
    if (!document.querySelector("script[data-mb-ads]")) {
      const s = document.createElement("script");
      s.async = true; s.dataset.mbAds = "1"; s.crossOrigin = "anonymous";
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`;
      document.head.appendChild(s);
    }
    try {
      const w = window as unknown as { adsbygoogle: unknown[] & { requestNonPersonalizedAds?: number } };
      w.adsbygoogle ||= [];
      // Personalised ads only with explicit consent.
      w.adsbygoogle.requestNonPersonalizedAds = consent?.ads ? 0 : 1;
      w.adsbygoogle.push({});
    } catch { /* blocked */ }
  }, [show, consent?.ads]);
  if (!show) return null;
  return (
    <aside aria-label={t("lock.ad")} className="card p-2 flex flex-col gap-1">
      <span className="text-[11px] text-text-3">{t("lock.ad")}</span>
      <ins className="adsbygoogle block" style={{ display: "block", minHeight: 100 }} data-ad-client={AD_CLIENT} data-ad-slot={slot} data-ad-format="horizontal" data-full-width-responsive="true" />
    </aside>
  );
}

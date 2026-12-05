"use client";

import Link from "@/components/ui/Link";
import { usePrefs } from "@/components/providers";

/** Small gold padlock. Decorative: the text next to it says what is locked. */
export function LockIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" className="text-brand shrink-0" fill="currentColor">
      <path d="M8 1a3.5 3.5 0 0 0-3.5 3.5V7H4a1.5 1.5 0 0 0-1.5 1.5v5A1.5 1.5 0 0 0 4 15h8a1.5 1.5 0 0 0 1.5-1.5v-5A1.5 1.5 0 0 0 12 7h-.5V4.5A3.5 3.5 0 0 0 8 1Zm2 6H6V4.5a2 2 0 1 1 4 0V7Z" />
    </svg>
  );
}

/**
 * Shown in place of a paid feature: it stays visible with a gold lock and a
 * «اشترك» button instead of disappearing.
 */
export function ProLock({ text, compact = false, className = "" }: { text: string; compact?: boolean; className?: string }) {
  const { t } = usePrefs();
  if (compact) {
    return (
      <Link href="/subscribe" className={`inline-flex items-center gap-1 text-[13px] text-brand hover:underline min-h-11 ${className}`} title={text}>
        <LockIcon /> <span>{t("lock.subscribe")}</span><span className="sr-only">: {text}</span>
      </Link>
    );
  }
  return (
    <div className={`rounded border border-dashed border-brand/50 bg-brand/5 p-3 flex flex-wrap items-center gap-3 ${className}`}>
      <LockIcon size={18} />
      <p className="text-[14px] grow min-w-48">{text}</p>
      <Link href="/subscribe" className="btn btn-brand min-h-11">{t("lock.subscribe")}</Link>
    </div>
  );
}

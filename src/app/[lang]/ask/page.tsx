import { demoHidden } from "@/lib/data/provider";
import { ComingSoon } from "@/components/ComingSoon";
import { pageMeta } from "@/lib/seo";
import { AskClient } from "@/components/AskClient";
import { aiEnabled } from "@/lib/ai/client";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/ask", locale, t("nav.ask"), t("seo.ask")); }

export default async function AskPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { t } = await getI18n();
  if (demoHidden()) return <div className="flex flex-col gap-4"><h1>{t("nav.ask")}</h1><ComingSoon t={t} kind="feature" /></div>;
  const { q } = await searchParams;
  return (
    <div className="max-w-3xl mx-auto flex flex-col gap-4">
      <h1>{t("nav.ask")}</h1>
      <AskClient initialQuestion={q} aiOn={aiEnabled()} />
    </div>
  );
}

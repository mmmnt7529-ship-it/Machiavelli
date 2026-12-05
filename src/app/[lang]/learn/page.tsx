import { pageMeta } from "@/lib/seo";
import { GLOSSARY } from "@/lib/glossary";
import { tList } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata() { const { t, locale } = await getI18n(); return pageMeta("/learn", locale, t("learn.title"), t("seo.learn")); }

export default async function LearnPage() {
  const { t, locale, messages } = await getI18n();
  const lessons = tList(messages, "learn.lessonsList");
  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div><h1>{t("learn.title")}</h1><p className="text-text-2 mt-2">{t("learn.intro")}</p></div>
      <section className="flex flex-col gap-3">
        <h2>{t("learn.lessons")}</h2>
        <ol className="grid md:grid-cols-2 gap-3">
          {lessons.map((l, i) => (
            <li key={i} className="card p-4 flex gap-3"><span className="num text-brand">{String(i + 1).padStart(2, "0")}</span><span>{l}</span></li>
          ))}
        </ol>
      </section>
      <section className="flex flex-col gap-3">
        <h2>{t("learn.glossary")}</h2>
        <dl className="card divide-y divide-line">
          {GLOSSARY.map((g) => (
            <div key={g.key} id={g.key} className="p-4 grid md:grid-cols-[220px_1fr] gap-2">
              <dt className="font-medium">{g[locale].name}</dt>
              <dd className="text-text-2">{g[locale].def}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

import { SignInConfirm } from "@/components/SignInConfirm";
import { getI18n } from "@/lib/i18n/server";


export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: t("signin.title"), robots: { index: false } };
}

export default async function Page() {
  const { t } = await getI18n();
  return (
    <div className="max-w-md mx-auto flex flex-col gap-4 py-8">
      <h1>{t("signin.title")}</h1>
      <SignInConfirm />
    </div>
  );
}

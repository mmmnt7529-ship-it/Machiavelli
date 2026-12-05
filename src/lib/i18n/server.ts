import { lang } from "next/root-params";
import { createT, DEFAULT_PREFS, getMessages, type Locale, type Prefs } from "./index";

/**
 * Locale comes from the URL (/ = Arabic, /en = English) so pages can be
 * statically generated and revalidated. Theme, colours, digits and timezone
 * are applied on the client from cookies (see PrefsScript and Providers).
 */
export async function getLocale(): Promise<Locale> {
  return (await lang()) === "en" ? "en" : "ar";
}

export async function getI18n() {
  const locale = await getLocale();
  const prefs: Prefs = { ...DEFAULT_PREFS, locale };
  const messages = getMessages(locale);
  return { prefs, locale, messages, t: createT(messages) };
}

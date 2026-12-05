import "server-only";
import { cookies } from "next/headers";
import { createT, getMessages, parsePrefs, type Prefs } from "./index";

export async function getPrefs(): Promise<Prefs> {
  const c = await cookies();
  return parsePrefs((n) => c.get(n)?.value);
}

export async function getI18n() {
  const prefs = await getPrefs();
  const messages = getMessages(prefs.locale);
  return { prefs, locale: prefs.locale, messages, t: createT(messages) };
}

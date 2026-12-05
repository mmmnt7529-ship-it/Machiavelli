import ar from "../../../messages/ar.json";
import en from "../../../messages/en.json";

export type Locale = "ar" | "en";
export const LOCALES: Locale[] = ["ar", "en"];
export type Messages = typeof ar;

const ALL: Record<Locale, Messages> = { ar, en: en as Messages };

export function getMessages(locale: Locale): Messages {
  return ALL[locale] ?? ALL.ar;
}

export type TFn = (key: string, vars?: Record<string, string | number>) => string;

export function createT(messages: Messages): TFn {
  return (key, vars) => {
    let v: unknown = messages;
    for (const part of key.split(".")) v = (v as Record<string, unknown> | undefined)?.[part];
    let s = typeof v === "string" ? v : key;
    if (vars) for (const [k, val] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(val));
    return s;
  };
}

export function tList(messages: Messages, key: string): string[] {
  let v: unknown = messages;
  for (const part of key.split(".")) v = (v as Record<string, unknown> | undefined)?.[part];
  return Array.isArray(v) ? (v as string[]) : [];
}

export interface Prefs {
  locale: Locale;
  theme: "dark" | "light";
  digits: "latin" | "arab";
  colors: "florence" | "classic" | "inverted";
  tz: "market" | "user";
}

export const DEFAULT_PREFS: Prefs = { locale: "ar", theme: "dark", digits: "latin", colors: "florence", tz: "market" };

export function parsePrefs(get: (name: string) => string | undefined): Prefs {
  const pick = <T extends string>(name: string, allowed: readonly T[], def: T): T => {
    const v = get(name);
    return allowed.includes(v as T) ? (v as T) : def;
  };
  return {
    locale: pick("locale", ["ar", "en"], DEFAULT_PREFS.locale),
    theme: pick("theme", ["dark", "light"], DEFAULT_PREFS.theme),
    digits: pick("digits", ["latin", "arab"], DEFAULT_PREFS.digits),
    colors: pick("colors", ["florence", "classic", "inverted"], DEFAULT_PREFS.colors),
    tz: pick("tz", ["market", "user"], DEFAULT_PREFS.tz),
  };
}

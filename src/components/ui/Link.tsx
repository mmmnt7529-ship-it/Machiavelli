"use client";

import NextLink from "next/link";
import type { ComponentProps } from "react";
import { localizePath } from "@/lib/i18n/paths";
import { usePrefs } from "../providers";

/** next/link that keeps the current language in internal URLs. */
export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const { prefs } = usePrefs();
  const h = typeof href === "string" ? localizePath(href, prefs.locale) : href;
  return <NextLink href={h} {...rest} />;
}

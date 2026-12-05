"use client";

import { toDisplayDigits } from "@/lib/format";
import { usePrefs } from "../providers";
import { RichText } from "./primitives";

/** Generated prose: numbers isolated, digits per the reader's preference (client-side, so pages stay static). */
export function Prose({ text }: { text: string }) {
  const { prefs } = usePrefs();
  return <RichText text={toDisplayDigits(text, prefs.digits)} />;
}

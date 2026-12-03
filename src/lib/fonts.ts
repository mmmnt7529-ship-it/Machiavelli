import { useEffect, useState } from 'react';
import { continueRender, delayRender } from 'remotion';
import { CAIRO_DATA } from './font-data';

const toBuffer = (b64: string) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
};

const ARABIC =
  'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';
const LATIN =
  'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

const faces = [
  ['cairo-arabic-800-normal.woff2', '800', ARABIC],
  ['cairo-latin-800-normal.woff2', '800', LATIN],
  ['cairo-arabic-900-normal.woff2', '900', ARABIC],
  ['cairo-latin-900-normal.woff2', '900', LATIN],
] as const;

let loading: Promise<void> | null = null;

/** Adds the embedded Cairo faces to the document (idempotent). */
export const ensureFonts = (): Promise<void> => {
  if (typeof document === 'undefined') return Promise.resolve();
  if (!loading) {
    loading = Promise.all(
      faces.map(([file, weight, range]) => {
        const face = new FontFace('Cairo', toBuffer(CAIRO_DATA[file]), { weight, unicodeRange: range });
        (document.fonts as unknown as Set<FontFace>).add(face);
        return face.load();
      }),
    ).then(() => undefined);
  }
  return loading;
};

/** Component-level font gate: blocks rendering until Cairo is ready. */
export const useFonts = () => {
  const [handle] = useState(() => delayRender('Loading Cairo', { timeoutInMilliseconds: 60000 }));
  useEffect(() => {
    ensureFonts()
      .catch((e) => console.error(e))
      .finally(() => continueRender(handle));
  }, [handle]);
};

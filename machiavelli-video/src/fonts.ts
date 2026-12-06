import {useEffect, useState} from 'react';
import {continueRender, delayRender, staticFile} from 'remotion';

const AR = 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC';
const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
const SPECS: [string, string, string, string][] = [
  ['Cairo', 'fonts/cairo-arabic-800-normal.woff2', '800', AR],
  ['Cairo', 'fonts/cairo-latin-800-normal.woff2', '800', LAT],
  ['Plex', 'fonts/ibm-plex-sans-arabic-arabic-500-normal.woff2', '500', AR],
  ['Plex', 'fonts/ibm-plex-sans-arabic-latin-500-normal.woff2', '500', LAT],
];

let loading: Promise<unknown> | null = null;
const loadAll = () => {
  if (!loading) {
    loading = Promise.all(
      SPECS.map(async ([family, file, weight, unicodeRange]) => {
        const face = new FontFace(family, `url(${staticFile(file)}) format('woff2')`, {weight, unicodeRange});
        await face.load();
        (document.fonts as unknown as Set<FontFace>).add(face);
      }),
    );
  }
  return loading;
};

/** Blocks rendering until the local Cairo / IBM Plex Sans Arabic files are loaded. */
export const useLocalFonts = () => {
  const [handle] = useState(() => delayRender('Loading local fonts'));
  useEffect(() => {
    loadAll()
      .then(() => continueRender(handle))
      .catch((e) => {
        console.error('font load failed', e);
        continueRender(handle);
      });
  }, [handle]);
};

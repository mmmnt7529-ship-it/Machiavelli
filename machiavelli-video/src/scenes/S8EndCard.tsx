import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame} from 'remotion';
import {C, FONT_BODY, sp} from '../theme';
import {At, Head} from '../ui';

const LOGO_W = 420, LOGO_H = Math.round((420 * 1920) / 1218);

export const S8EndCard: React.FC = () => {
  const f = useCurrentFrame();
  const logo = sp(f, 0, 12);
  const title = sp(f, 6);
  const tag = sp(f, 12);
  const disc = sp(f, 16);
  return (
    <AbsoluteFill>
      <Img
        src={staticFile('logo.png')}
        style={{
          position: 'absolute', left: 500 - LOGO_W / 2, top: 760 - LOGO_H / 2, width: LOGO_W, height: LOGO_H,
          transform: `scale(${0.92 + 0.08 * logo})`, opacity: logo,
        }}
      />
      <At y={1170} style={{opacity: title}}>
        <Head size={96} color={C.gold}>ميكافيلي البورصة</Head>
      </At>
      <At y={1272} style={{opacity: tag}}>
        <span style={{fontFamily: FONT_BODY, fontWeight: 500, fontSize: 48, color: C.text}}>القوة لمن يفهم الأرقام</span>
      </At>
      <At y={1560} style={{opacity: 0.6 * disc}}>
        <span style={{fontFamily: FONT_BODY, fontWeight: 500, fontSize: 30, color: C.text}}>محتوى تعليمي، مش توصية بالشراء أو البيع</span>
      </At>
    </AbsoluteFill>
  );
};

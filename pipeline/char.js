/* Machiavelli character (flat cartoon, bold outline) — shared by stage + thumbnails */
const O='stroke="#111" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"';
const SK='#f7c8a0', SK2='#e9a982';
function capsule(x1,y1,x2,y2,w,fill){return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111" stroke-width="${w+14}" stroke-linecap="round"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${fill}" stroke-width="${w}" stroke-linecap="round"/>`}
function hand(type,x,y,rot){
  let h='';
  if(type==='open'){
    const fs=[-38,-13,12,36];
    fs.forEach((a,i)=>{const r=(a-90)*Math.PI/180,L=i==0||i==3?40:50;h+=capsule(0,-10,Math.cos(r)*L,-10+Math.sin(r)*L,22,SK)});
    h+=capsule(-8,6,-52,-6,22,SK);
    h+=`<ellipse cx="0" cy="8" rx="40" ry="34" fill="${SK}" ${O}/><path d="M-18 14 Q0 26 18 14" stroke="${SK2}" stroke-width="5" fill="none"/>`;
  }else if(type==='point'){
    h+=capsule(-20,-30,-26,-104,24,SK);
    h+=`<rect x="-42" y="-40" width="80" height="72" rx="24" fill="${SK}" ${O}/>`;
    h+=`<path d="M38 -24 q12 4 0 16 M38 -6 q12 4 0 16 M36 12 q10 4 0 14" stroke="#111" stroke-width="5" fill="none"/>`;
    h+=capsule(-30,8,14,0,22,SK);
  }
  return `<g transform="translate(${x} ${y}) rotate(${rot})">${h}</g>`;
}
function arm(sx,sy,ex,ey,hx,hy){
  const d=`M${sx} ${sy} Q${ex} ${ey} ${hx} ${hy}`;
  return `<path d="${d}" stroke="#111" stroke-width="84" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#d6283f" stroke-width="68" fill="none" stroke-linecap="round"/>
    <circle cx="${hx}" cy="${hy}" r="36" fill="#f2b630" stroke="#111" stroke-width="7"/>`;
}
const POSES={
  rest:t=>'',
  present:t=>arm(445,690,560,600,575,520+Math.sin(t*2)*6)+hand('open',598,470+Math.sin(t*2)*6,28),
  point:t=>arm(450,700,540,560,520,470)+hand('point',522,400+Math.sin(t*3)*5,8+Math.sin(t*3)*3),
  palm:t=>arm(450,700,560,620,540,520)+hand('open',548,450,6+Math.sin(t*2.4)*8),
  think:t=>arm(440,720,470,600,360,560)+hand('point',352,505,-24),
  whisper:t=>arm(200,720,120,600,190,520)+hand('open',205,440,-12),
  crown:t=>arm(445,690,560,600,575,520)+hand('open',598,470,28),
};
function charSVG(t,o){
  const {mouth,face,pose,blink,gx,gy,brow}=o;
  const lid=face==='smirk'?0.32:face==='think'?0.18:0; const L=Math.max(lid,blink);
  const ew=face==='shock'?1.12:1;
  const eye=(cx,side)=>`<g><clipPath id="ec${side}"><ellipse cx="${cx}" cy="318" rx="${31*ew}" ry="${36*ew}"/></clipPath>
    <ellipse cx="${cx}" cy="318" rx="${31*ew}" ry="${36*ew}" fill="#fff" ${O} stroke-width="6"/>
    <g clip-path="url(#ec${side})"><circle cx="${cx+gx}" cy="${322+gy}" r="${face==='shock'?11:14}" fill="#111"/><circle cx="${cx+gx+5}" cy="${316+gy}" r="5" fill="#fff"/>
    <rect x="${cx-40}" y="280" width="80" height="${76*L}" fill="${SK}"/>${L>0.05?`<line x1="${cx-34}" y1="${280+76*L}" x2="${cx+34}" y2="${280+76*L}" stroke="#111" stroke-width="6"/>`:''}</g></g>`;
  const bL=face==='shock'?-22:face==='think'?-4:4, bR=face==='shock'?-22:face==='think'?-18:-14;
  const brows=`<path d="M222 ${270+bL+brow} Q252 ${252+bL+brow} 284 ${266+bL+brow}" stroke="#111" stroke-width="15" fill="none" stroke-linecap="round"/>
    <path d="M316 ${266+bR+brow} Q350 ${248+bR+brow} 380 ${266+bR+brow}" stroke="#111" stroke-width="15" fill="none" stroke-linecap="round"/>`;
  let m;const h=mouth*34;
  if(face==='shock'&&mouth<.15) m=`<ellipse cx="300" cy="418" rx="20" ry="24" fill="#7a1022" ${O} stroke-width="6"/>`;
  else if(h<3) m=`<path d="M258 414 Q296 430 342 404" stroke="#111" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M336 398 q10 2 12 -8" stroke="#111" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  else m=`<clipPath id="mc"><path d="M258 408 Q300 414 342 400 Q336 ${414+h} 300 ${418+h} Q262 ${416+h} 258 408 Z"/></clipPath>
    <path d="M258 408 Q300 414 342 400 Q336 ${414+h} 300 ${418+h} Q262 ${416+h} 258 408 Z" fill="#7a1022" ${O} stroke-width="6"/>
    <g clip-path="url(#mc)"><rect x="250" y="398" width="100" height="13" fill="#fff"/><ellipse cx="300" cy="${424+h}" rx="26" ry="${8+h*.25}" fill="#ef6b7a"/></g>`;
  const crown=pose==='crown'?`<g transform="translate(470 120) rotate(18)"><path d="M-60 30 L-60 -20 L-30 8 L0 -36 L30 8 L60 -20 L60 30 Z" fill="#ffd21f" ${O}/><circle cx="0" cy="12" r="9" fill="#ff3b4a" stroke="#111" stroke-width="5"/></g>`:'';
  const front=pose==='think'||pose==='whisper';
  const handSVG=(POSES[pose]||POSES.rest)(t);
  return `
  ${front?'':handSVG}
  <path d="M70 820 C80 690 150 610 250 585 L390 585 C490 610 560 690 570 820 Z" fill="#d6283f" ${O}/>
  <path d="M160 820 C170 720 200 660 250 630 M480 820 C470 720 440 660 390 630" stroke="#a51a2f" stroke-width="10" fill="none"/>
  <path d="M250 585 L320 700 L390 585" fill="#fff4e4" ${O}/>
  <path d="M250 585 L320 700 L390 585" fill="none" stroke="#f2b630" stroke-width="14"/>
  <path d="M250 585 L320 700 L390 585" fill="none" stroke="#111" stroke-width="5"/>
  <path d="M262 640 Q320 700 378 640" stroke="#f2b630" stroke-width="6" fill="none"/>
  <g transform="translate(320 712)"><path d="M-24 14 L-24 -8 L-12 4 L0 -14 L12 4 L24 -8 L24 14 Z" fill="#ffd21f" stroke="#111" stroke-width="5" stroke-linejoin="round"/></g>
  <path d="M268 470 L268 595 Q320 620 372 595 L372 470 Z" fill="${SK2}" ${O}/>
  <g id="hd">
    <ellipse cx="178" cy="335" rx="26" ry="38" fill="${SK}" ${O}/><path d="M176 318 q-10 18 2 34" stroke="${SK2}" stroke-width="6" fill="none"/>
    <ellipse cx="422" cy="335" rx="26" ry="38" fill="${SK}" ${O}/><path d="M424 318 q10 18 -2 34" stroke="${SK2}" stroke-width="6" fill="none"/>
    <path d="M300 176 C392 176 424 246 422 330 C420 418 372 478 300 480 C228 478 180 418 178 330 C176 246 208 176 300 176 Z" fill="${SK}" ${O}/>
    <path d="M190 250 C186 300 192 320 204 340 L222 262 Z M410 250 C414 300 408 320 396 340 L378 262 Z" fill="#3a2418" ${O} stroke-width="5"/>
    <ellipse cx="222" cy="388" rx="28" ry="16" fill="#f2907e" opacity=".55"/><ellipse cx="380" cy="388" rx="28" ry="16" fill="#f2907e" opacity=".55"/>
    ${eye(252,'L')}${eye(348,'R')}${brows}
    <path d="M302 336 C306 362 322 372 314 388 C306 398 290 396 286 388" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round"/>
    ${m}
    <path d="M282 456 Q300 464 318 456" stroke="${SK2}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M150 250 C130 170 220 104 318 104 C420 104 484 156 456 236 C430 214 380 226 300 226 C220 226 180 236 150 250 Z" fill="#23232e" ${O}/>
    <path d="M168 246 C220 222 380 216 440 236" stroke="#f2b630" stroke-width="12" fill="none"/>
    <path d="M214 150 C250 126 300 120 344 124" stroke="#fff" stroke-width="10" fill="none" opacity=".25" stroke-linecap="round"/>
    <path d="M400 196 C430 150 470 112 508 92 C496 130 462 170 412 204 Z" fill="#d6283f" ${O} stroke-width="5"/>
    <circle cx="402" cy="202" r="17" fill="#f2b630" ${O} stroke-width="5"/>
    ${crown}
  </g>
  ${front?handSVG:''}`;
}

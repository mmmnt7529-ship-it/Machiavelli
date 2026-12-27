export const V=new URLSearchParams(location.search).has('v'),W=V?1080:1920,H=V?1920:1080,CX=W/2,CY=H/2,BG='#f3f3f6',INK='#17181b',GOLD='#f2a900',GOLD2='#d98f00',GREEN='#12a150',RED='#e5383b';
export const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,k)=>a+(b-a)*k;
export const p01=(a,b,t)=>cl((t-a)/(b-a));
export const ss=(a,b,t)=>{const x=p01(a,b,t);return x*x*(3-2*x)};
export const sm=(a,b,t)=>{const x=p01(a,b,t);return x*x*x*(x*(6*x-15)+10)};
export const eo=(a,b,t)=>1-Math.pow(1-p01(a,b,t),4);
export const ei=(a,b,t)=>Math.pow(p01(a,b,t),3);
// spring 0→1 with a small overshoot
export const spr=(t0,t,f=9,d=6)=>{const x=t-t0;return x<=0?0:1-Math.exp(-d*x)*(Math.cos(f*x)+d/f*Math.sin(f*x))};
export const rnd=(s)=>{let x=Math.sin(s*127.1+311.7)*43758.5453;return x-Math.floor(x)};
export const FACE=`....####.....
...######....
..########...
..#########..
.##########..
.#.....#####.
...##...#....
.......##..##
.##..#####...
##########...
.###########.
..######..##.
....###....#.
....###...##.
....###..##..
.............
.......###...
.............
.....####....
......####...
.......##....`.split('\n');
export function face(c,cx,cy,h,col){const s=h/21;c.fillStyle=col;const x0=cx-6.5*s,y0=cy-h/2;c.beginPath();
 FACE.forEach((r,j)=>{let i=0;while(i<13){if(r[i]=='#'){let k=i;while(r[k]=='#')k++;c.rect(x0+i*s,y0+j*s,(k-i)*s,s*1.02);i=k}else i++}});c.fill()}
export function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)))}
export const font=(px,w=700)=>`${w} ${px}px Alexandria, "Noto Color Emoji"`;
export function txt(c,s,x,y,px,o={}){c.font=o.font||font(px,o.w||700);c.fillStyle=o.col||INK;c.textAlign=o.al||'center';c.textBaseline=o.bl||'middle';c.direction=o.dir||'rtl';c.fillText(s,x,y)}
// headline: words rise out of a blur one after another, leave the same way
export function headline(c,s,cx,y,px,t,a,b,o={}){
 if(t<a||t>b+.6)return;const words=s.split(' ');c.save();c.font=font(px,o.w||700);c.direction='rtl';c.textBaseline='middle';c.textAlign='right';
 const sp=c.measureText(' ').width*.95,ws=words.map(w=>c.measureText(w).width),tot=ws.reduce((p,q)=>p+q,0)+sp*(words.length-1);
 let x=o.al=='right'?cx:o.al=='left'?cx+tot:cx+tot/2;
 words.forEach((w,i)=>{const t0=a+i*.11,k=eo(t0,t0+.75,t),out=ss(b+i*.05,b+.3+i*.05,t);const al=Math.min(1,k*1.15)*(1-out);
  if(al>.005){c.save();c.globalAlpha=al;const bl=(1-k)*16+out*14;if(bl>.4)c.filter=`blur(${bl.toFixed(1)}px)`;
   const yy=y+(1-k)*px*.6-out*px*.25;c.translate(x-ws[i]/2,yy);const rot=(1-k)*-.1;c.rotate(rot);
   c.fillStyle=o.col||INK;if(o.accent&&o.accent.includes(i))c.fillStyle=GOLD2;c.textAlign='center';c.fillText(w,0,0);c.restore()}
  x-=ws[i]+sp});c.restore()}
export function wrap(c,s,mw){const out=[];for(const ln of s.split('\n')){let cur='';for(const w of ln.split(' ')){const n=cur?cur+' '+w:w;if(c.measureText(n).width>mw&&cur){out.push(cur);cur=w}else cur=n}out.push(cur)}return out}
export function pill(c,x,y,s,k,o={}){if(k<=.01)return;c.save();c.globalAlpha=cl(k*1.5)*(o.a??1);c.translate(x,y);const z=.8+.2*k;c.scale(z,z);const px=o.px||26;c.font=font(px,600);const w=c.measureText(s).width+px*3.1,h=px*2.1;
 c.shadowColor='rgba(20,22,30,.22)';c.shadowBlur=26;c.shadowOffsetY=10;rr(c,-w/2,-h/2,w,h,h/2);c.fillStyle=o.bg||'#101114';c.fill();c.shadowColor='transparent';
 const cx=w/2-px*1.15,r=px*.58;c.lineWidth=px*.11;c.strokeStyle=o.ic||GOLD;c.beginPath();const d=o.done??1;c.arc(cx,0,r,-Math.PI/2,-Math.PI/2+Math.PI*2*cl(d*1.4));c.stroke();
 if(d>.6){const q=p01(.6,1,d);c.beginPath();c.moveTo(cx-r*.42,0);c.lineTo(cx-r*.1,r*.34*cl(q*2));if(q>.4)c.lineTo(cx-r*.1+r*.55*p01(.4,1,q),r*.34-r*.7*p01(.4,1,q));c.stroke()}
 txt(c,s,cx-px*1.0,px*.06,px,{w:600,col:o.col||'#fff',al:'right'});c.restore()}
export function avatar(c,x,y,r,o={}){c.beginPath();c.arc(x,y,r,0,7);c.fillStyle='#0b0b0d';c.fill();c.lineWidth=r*.07;c.strokeStyle='#d4af37';c.beginPath();c.arc(x,y,r*.9,0,7);c.stroke();face(c,x,y,r*1.15,'#f4efe2')}
export function plane(c,x,y,s,col='#fff'){// telegram-like paper plane
 c.save();c.translate(x,y);c.scale(s,s);c.fillStyle=col;c.beginPath();c.moveTo(-.52,-.02);c.lineTo(.5,-.42);c.lineTo(.33,.46);c.lineTo(.03,.24);c.lineTo(-.13,.4);c.lineTo(-.17,.12);c.closePath();c.fill();
 c.strokeStyle='#2ea3dc';c.lineWidth=.05;c.beginPath();c.moveTo(-.17,.12);c.lineTo(.32,-.26);c.lineTo(-.02,.2);c.stroke();c.restore()}

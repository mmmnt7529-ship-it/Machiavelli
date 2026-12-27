import {cl,lerp,p01,ss,eo,spr,rr,txt,font,wrap,avatar,plane,face,GOLD,INK,GREEN,RED} from './lib.js';
export const LW=392,LH=838;
// ---- timeline of the phone (seconds)
export const TL={on:5.75,tapTg:7.15,tg:7.3,type:7.95,typeEnd:8.85,tapRes:9.35,chat:9.5,start:10.25,hello:10.6,
 q:[{s:11.4,e:12.7,send:12.95,ans:13.75},{s:18.3,e:19.6,send:19.8,ans:20.5},{s:24.3,e:25.2,send:25.4,ans:26.05}]};
const Q=['يعني إيه وقف خسارة؟','اشتريت 100 ب 10 و 100 ب 8','يعني إيه دعم؟'];
const A=['وقف الخسارة سعر بتحدده قبل ما تشتري، لو السهم نزل له تبيع وتخرج بخسارة صغيرة بدل ما تبقى كبيرة. دي أهم قاعدة في البورصة.',
 '🧮 متوسط سعر الشرا\n• 100 سهم × 10.00\n• 100 سهم × 8.00\nإجمالي التكلفة: 1,800.00 جنيه\nالمتوسط: 9.00 جنيه للسهم',
 'الدعم سعر السهم نزل له قبل كده ورجع طلع منه، يعني فيه ناس بتشتري عنده. لو السهم كسره ونزل تحته بحجم كبير، ده بيبقى إشارة ضعف.'];
const HI='أهلًا بيك 👋 أنا ميكا.\nاسألني أي سؤال في البورصة، بالبلدي.';
const MSG=[{me:0,s:HI,t:TL.hello}];Q.forEach((q,i)=>{MSG.push({me:1,s:q,t:TL.q[i].send+.06});MSG.push({me:0,s:A[i],t:TL.q[i].ans,typ:TL.q[i].send+.35})});
function status(c,col){txt(c,'9:41',62,31,16,{w:600,col,dir:'ltr'});c.fillStyle=col;for(let i=0;i<4;i++){rr(c,306+i*5,34-i*2.6-4,3.4,4+i*2.6,1);c.fill()}rr(c,333,24,24,12,4);c.globalAlpha=.4;c.fill();c.globalAlpha=1;rr(c,335,26,18,8,2.4);c.fill();c.fillStyle='#000';rr(c,LW/2-58,13,116,34,17);c.fill()}
export function tap(c,x,y,t,t0){const k=p01(t0-.22,t0+.32,t);if(k<=0||k>=1)return;const d=t<t0?1-p01(t0-.22,t0,t):0;c.save();c.globalAlpha=.32*(t<t0?p01(t0-.22,t0-.08,t):1-p01(t0+.05,t0+.32,t));c.fillStyle='#111';c.beginPath();c.arc(x,y,19+d*14+(t>t0?p01(t0,t0+.32,t)*12:0),0,7);c.fill();c.restore()}
const APPS=[['الصور','#fff'],['الخريطة','#cfeccb'],['الكاميرا','#d9dbe0'],['الساعة','#15161a'],['الطقس','#4aa3f0'],['الملاحظات','#ffe08a'],['الحاسبة','#2b2d33'],['تليجرام','tg'],['الكتب','#ff9b3d'],['الموسيقى','#fb4a63'],['التقويم','#fff'],['الإعدادات','#9aa0a8']];
function home(c,t){const g=c.createLinearGradient(0,0,LW,LH);g.addColorStop(0,'#ffe9bd');g.addColorStop(.45,'#f7c765');g.addColorStop(1,'#de8f1f');c.fillStyle=g;c.fillRect(0,0,LW,LH);
 c.globalAlpha=.35;c.fillStyle='#fff3d6';c.beginPath();c.moveTo(0,640);c.bezierCurveTo(130,520,250,720,LW,560);c.lineTo(LW,LH);c.lineTo(0,LH);c.fill();c.globalAlpha=.25;c.fillStyle='#b96d0d';c.beginPath();c.moveTo(30,LH);c.lineTo(190,600);c.lineTo(350,LH);c.fill();c.globalAlpha=1;
 const e=i=>spr(TL.on+.12+i*.028,t,10,8);
 c.save();c.globalAlpha=cl(e(0));rr(c,24,84,344,158,30);c.fillStyle='rgba(255,255,255,.82)';c.fill();txt(c,'جلسة البورصة',346,116,17,{w:700,al:'right'});txt(c,'من الأحد للخميس',346,142,12.5,{w:400,col:'#6b6f78',al:'right'});txt(c,'10:00 ص',340,206,15,{w:600,al:'right'});txt(c,'2:30 م',52,206,15,{w:600,al:'left'});
 rr(c,46,176,300,9,5);c.fillStyle='#e6e3da';c.fill();const f=eo(TL.on+.2,TL.on+1.3,t)*.62;rr(c,346-300*f,176,300*f,9,5);c.fillStyle=GOLD;c.fill();c.restore();
 APPS.forEach(([n,b],i)=>{const k=e(i+1),x=346-22-(i%4)*92,y=316+Math.floor(i/4)*112;c.save();c.translate(x,y);const press=b=='tg'?1-.12*(ss(TL.tapTg-.12,TL.tapTg,t)-ss(TL.tapTg,TL.tapTg+.1,t)):1;c.scale((.6+.4*k)*press,(.6+.4*k)*press);c.globalAlpha=cl(k);c.shadowColor='rgba(80,50,0,.18)';c.shadowBlur=10;c.shadowOffsetY=4;rr(c,-31,-31,62,62,16);
  if(b=='tg'){const q=c.createLinearGradient(0,-31,0,31);q.addColorStop(0,'#38b6f1');q.addColorStop(1,'#1c93d6');c.fillStyle=q}else c.fillStyle=b;c.fill();c.shadowColor='transparent';icon(c,i);c.restore();c.globalAlpha=cl(k);txt(c,n,x,y+46,12,{w:600,col:'#3b2a08'});c.globalAlpha=1});
 rr(c,16,722,360,96,34);c.fillStyle='rgba(255,255,255,.42)';c.fill();[['#34c759','📞'],['#2f7bf6','🧭'],['#35c85a','💬'],['#1f6ff2','✉️']].forEach(([b,s],i)=>{const x=324-i*88;rr(c,x-29,741,58,58,15);c.fillStyle=b;c.fill();c.font=font(27);c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';c.fillText(s,x,772)});
 tap(c,324-3*92,316+112,t,TL.tapTg);status(c,'#2b1d02')}
function icon(c,i){c.textAlign='center';c.textBaseline='middle';const em=['🌸','🗺️','📷','','⛅️','','','','📖','🎵','','⚙️'][i];if(em){c.font=font(32);c.fillText(em,0,3)}
 if(i==3){c.fillStyle='#fff';c.beginPath();c.arc(0,0,23,0,7);c.fill();c.strokeStyle='#111';c.lineWidth=3;c.lineCap='round';c.beginPath();c.moveTo(0,-14);c.lineTo(0,0);c.lineTo(10,6);c.stroke()}
 if(i==5){c.fillStyle='#fff';rr(c,-20,-12,40,32,4);c.fill();c.fillStyle='#d8c27a';for(let k=0;k<3;k++)c.fillRect(-14,-5+k*8,28,2)}
 if(i==6){for(let a=0;a<3;a++)for(let b=0;b<3;b++){rr(c,-19+a*14,-17+b*13,10,9,3);c.fillStyle=a==2?GOLD:'#e9eaee';c.fill()}}
 if(i==7)plane(c,-1,1,42);if(i==10){txt(c,'27',0,6,27,{w:600,dir:'ltr'});txt(c,'الأحد',0,-17,10,{w:600,col:RED})}}
const CH=[['العيلة ❤️','ماما: متتأخرش على الغدا','9:38','#f58a5e','ع'],['صحاب الشغل','كريم: القهوة عليك النهارده','9:30','#5b8def','ش'],['الرسائل المحفوظة','قايمة قراءة','9:12','#4fb0e8','★'],['دفعة الجامعة','صورة','أمس','#8b6fe0','د'],['حجز الملعب','الخميس الساعة 9','أمس','#3fbf7f','ح'],['نادي القراءة','كتاب الشهر الجديد','السبت','#e06f9b','ن'],['أحمد','تمام يا كبير','السبت','#e0a13f','أ']];
function row(c,y,r,k=1,me=false){c.save();c.globalAlpha*=k;if(me)avatar(c,346,y,27);else{c.beginPath();c.arc(346,y,27,0,7);c.fillStyle=r[3];c.fill();txt(c,r[4],346,y+1,22,{w:600,col:'#fff'})}
 txt(c,r[0],306,y-12,16.5,{w:600,al:'right'});txt(c,r[1],306,y+13,13.5,{w:400,col:'#8a8f98',al:'right',dir:me?'ltr':'rtl'});if(r[2])txt(c,r[2],20,y-12,12,{w:400,col:'#9aa0a8',al:'left'});c.fillStyle='#ececf0';c.fillRect(20,y+36,286,1);c.restore()}
function typed(s,a,b,t){return s.slice(0,Math.round(s.length*p01(a,b,t)))}
function tgList(c,t){c.fillStyle='#fff';c.fillRect(0,0,LW,LH);const a=TL.tg;const s=ss(TL.type-.28,TL.type,t);txt(c,'تليجرام',LW/2,80-s*20,19,{w:700,col:`rgba(23,24,27,${1-s})`});
 const y=lerp(122,84,s);rr(c,lerp(18,76,s),y-20,lerp(356,298,s),40,13);c.fillStyle='#f0f1f4';c.fill();const q=typed('ميكافيلي',TL.type,TL.typeEnd,t);
 c.strokeStyle='#8a8f98';c.lineWidth=2;c.beginPath();c.arc(350,y-1,6,0,7);c.moveTo(345.6,y+3.6);c.lineTo(341,y+8);c.stroke();
 if(q){txt(c,q,330,y+1,16,{w:400,al:'right'});c.font=font(16,400);const w=c.measureText(q).width;if(Math.floor(t*2.6)%2==0||t<TL.typeEnd){c.fillStyle='#2f8fe0';c.fillRect(326-w,y-10,2,20)}}else txt(c,'بحث',330,y+1,16,{w:400,col:'#9aa0a8',al:'right'});
 if(s>.02)txt(c,'إلغاء',20,y+1,15,{w:600,col:`rgba(47,143,224,${s})`,al:'left'});
 if(s<1){c.save();c.globalAlpha=1-s;CH.forEach((r,i)=>row(c,184+i*78+(1-spr(a+.05+i*.03,t,9,8))*50,r,cl(spr(a+.05+i*.03,t,9,8))));c.restore()}
 if(s>0){c.save();c.globalAlpha=s;const n=q.length;if(n>=2){const k=spr(TL.type+.3,t,9,7);txt(c,'نتايج البحث',372,130,12.5,{w:600,col:'#8a8f98',al:'right'});const pr=ss(TL.tapRes-.1,TL.tapRes,t);if(pr>0){c.fillStyle=`rgba(30,40,60,${.07*pr})`;c.fillRect(0,144,LW,76)}
   row(c,182+(1-k)*30,['ميكافيلي البورصة','@Machiavelli_Borsa_bot',''],cl(k),true)}c.restore()}
 keyboard(c,t,ss(TL.type-.3,TL.type,t)*(1-ss(TL.tapRes-.02,TL.tapRes+.15,t)),'ميكافيلي',TL.type,TL.typeEnd);
 tap(c,200,182,t,TL.tapRes);status(c,'#111');}
const KB=['ضصثقفغعهخحج','شسيبلاتنمكط','ئءؤرىةوزظد'];
function keyboard(c,t,k,s,a,b){if(k<=.003)return;const h=276,y0=LH-h*k;c.save();c.fillStyle='#d3d6dd';c.fillRect(0,y0,LW,h+4);const kp=p01(a,b,t);let ch=null;if(kp>0&&kp<1){const f=s.length*kp,ix=Math.floor(f);if(f-ix<.72)ch=s[ix]}ch={'إ':'ا','أ':'ا','؟':'ظ'}[ch]||ch;
 const key=(x,y,w,l,sp)=>{c.fillStyle='#aab0ba';rr(c,x,y+1.4,w,41,6);c.fill();c.fillStyle=sp||'#fff';rr(c,x,y,w,41,6);c.fill();if(l)txt(c,l,x+w/2,y+21,l.length>2?14:20,{w:400,col:sp=='#2f8fe0'?'#fff':'#16171a'})};let pop=null;
 KB.forEach((r,j)=>{const n=r.length,cw=j==2?(LW-8-48)/n:(LW-8)/n;[...r].forEach((l,i)=>{const x=LW-4-(i+1)*cw+2.4,y=y0+10+j*53;key(x,y,cw-4.8,l);if(l==ch)pop=[x+cw/2-2.4,y,l]});if(j==2)key(6,y0+10+106,42,'⌫','#b9bec8')});
 const y=y0+169;key(LW-92,y,86,'123','#b9bec8');key(102,y,LW-200,'مسافة',ch==' '?'#c3c8d2':0);key(6,y,90,'إرسال','#2f8fe0');rr(c,LW/2-66,LH-10,132,5,3);c.fillStyle='#111';if(k>.98)c.fill();
 if(pop){c.shadowColor='rgba(0,0,0,.25)';c.shadowBlur=10;c.fillStyle='#fff';rr(c,pop[0]-23,pop[1]-54,46,62,11);c.fill();c.shadowColor='transparent';txt(c,pop[2],pop[0],pop[1]-26,30,{w:400})}c.restore()}
let meas=null;
function layoutMsgs(c){meas=MSG.map(m=>{c.font=font(15.5,400);c.direction='rtl';const L=wrap(c,m.s,262);const w=Math.max(...L.map(l=>c.measureText(l).width));return{...m,L,w:Math.max(74,w+30),h:L.length*25+31}})}
const MT=['10:01','10:02','10:02','10:03','10:03','10:04','10:04'];
function chat(c,t){if(!meas)layoutMsgs(c);const g=c.createLinearGradient(0,0,LW,LH);g.addColorStop(0,'#f7eccb');g.addColorStop(.5,'#efe3bd');g.addColorStop(1,'#e6d29a');c.fillStyle=g;c.fillRect(0,0,LW,LH);
 c.save();c.globalAlpha=.16;c.strokeStyle=c.fillStyle='#a67c1e';for(let i=0;i<9;i++)for(let j=0;j<5;j++){const x=30+j*84+(i%2)*40,y=130+i*86,h=16+((i*7+j*5)%4)*7;c.fillRect(x-1,y-h/2-8,2,h+16);rr(c,x-6,y-h/2,12,h,3);(i+j)%2?c.fill():c.stroke()}c.restore();
 let kb=0,cur=null;TL.q.forEach((q,i)=>{const k=ss(q.s-.38,q.s-.1,t)*(1-ss(q.send+.05,q.send+.35,t));if(k>kb){kb=k;cur=i}});const st=ss(TL.start,TL.start+.2,t);
 const bar=LH-84-kb*(276-24);let y=bar-12;
 const items=[];meas.forEach((m,i)=>{const typ=m.typ&&t>m.typ&&t<m.t;if(t>=m.t||typ){const k=typ?spr(m.typ,t,9,9):1;const hh=typ?44:m.typ?lerp(44,m.h,eo(m.t,m.t+.35,t)):m.h;items.push({m,i,typ,h:hh,k:m.typ?(typ?k:1):spr(m.t,t,9,9)})}});
 for(let j=items.length-1;j>=0;j--){const it=items[j],m=it.m,h=it.h;y-=(h+9)*cl(it.k,0,1.04);if(y<-h)break;if(y+h<90)continue;const w=it.typ?72:m.typ?lerp(72,m.w,eo(m.t,m.t+.35,t)):m.w,x=m.me?LW-12-w:12;c.save();c.globalAlpha=cl(it.k*1.3);const z=.85+.15*it.k;c.translate(m.me?LW-12:12,y+h);c.scale(z,z);c.translate(m.me?-(LW-12):-12,-(y+h));
  c.shadowColor='rgba(90,60,0,.16)';c.shadowBlur=5;c.shadowOffsetY=2;c.fillStyle=m.me?'#fff0c2':'#fff';c.beginPath();c.roundRect(x,y,w,h,m.me?[18,18,5,18]:[18,18,18,5]);c.fill();c.shadowColor='transparent';
  if(it.typ){for(let q=0;q<3;q++){c.fillStyle='#b98a1c';c.globalAlpha=.4+.6*Math.max(0,Math.sin(t*9-q*.9));c.beginPath();c.arc(x+22+q*14,y+h/2-Math.max(0,Math.sin(t*9-q*.9))*4,4.2,0,7);c.fill()}}
  else{rr(c,x,y,w,h,16);c.clip();m.L.forEach((l,n)=>{const kk=m.me?1:ss(m.t+.1+n*.09,m.t+.35+n*.09,t);const bold=/^المتوسط|^🧮|^أهلًا/.test(l);c.globalAlpha=kk;txt(c,l,x+w-15,y+22+n*25+(1-kk)*8,15.5,{w:bold?700:400,al:'right'})});c.globalAlpha=.75;txt(c,MT[it.i],x+12,y+h-11,10.5,{w:400,col:m.me?'#a3801f':'#9aa0a8',al:'left',dir:'ltr'});
   if(m.me){c.strokeStyle='#d29a12';c.lineWidth=1.6;for(const o of[0,4.5]){c.beginPath();c.moveTo(x+43+o,y+h-11);c.lineTo(x+46+o,y+h-8);c.lineTo(x+52+o,y+h-15);c.stroke()}}}
  c.restore()}
 c.fillStyle='rgba(255,255,255,.97)';c.fillRect(0,0,LW,112);c.fillStyle='#e6e6ea';c.fillRect(0,112,LW,1);avatar(c,320,82,21);txt(c,'ميكافيلي البورصة',290,73,16.5,{w:700,al:'right'});const ty=meas.some(m=>m.typ&&t>m.typ&&t<m.t);txt(c,ty?'بيكتب…':'بوت',290,95,12.5,{w:400,col:ty?'#2f8fe0':'#8a8f98',al:'right'});
 c.strokeStyle='#2f8fe0';c.lineWidth=2.6;c.lineCap='round';c.lineJoin='round';c.beginPath();c.moveTo(361,73);c.lineTo(370,82);c.lineTo(361,91);c.stroke();c.fillStyle='#2f8fe0';for(let i=0;i<3;i++){c.beginPath();c.arc(24,75+i*7,2,0,7);c.fill()}
 // input bar
 c.fillStyle='#fff';c.fillRect(0,bar,LW,LH-bar);if(st<1){const pr=1-.05*(ss(TL.start-.1,TL.start,t)-ss(TL.start,TL.start+.1,t));c.save();c.globalAlpha=1-st;c.translate(LW/2,bar+30);c.scale(pr,pr);rr(c,-176,-23,352,46,14);c.fillStyle='#2f8fe0';c.fill();txt(c,'ابدأ',0,1,18,{w:700,col:'#fff'});c.restore();tap(c,LW/2,bar+30,t,TL.start)}
 if(st>0){c.save();c.globalAlpha=st;rr(c,58,bar+9,LW-74,40,20);c.fillStyle='#f1f2f5';c.fill();let q='';if(cur!=null&&t<TL.q[cur].send)q=typed(Q[cur],TL.q[cur].s,TL.q[cur].e,t);const has=q.length>0;
  if(has){txt(c,q,LW-32,bar+30,15.5,{w:400,al:'right'});c.font=font(15.5,400);const w=c.measureText(q).width;c.fillStyle='#2f8fe0';c.fillRect(LW-36-w,bar+20,2,20)}else txt(c,'رسالة',LW-32,bar+30,15.5,{w:400,col:'#a0a5ad',al:'right'});
  const snd=cur!=null?TL.q[cur].send:0,pp=has?1-.15*ss(snd-.12,snd,t):1;c.translate(32,bar+29);c.scale(pp,pp);c.beginPath();c.arc(0,0,19,0,7);c.fillStyle=has?'#2f8fe0':'#e3e5ea';c.fill();c.scale(-1,1);plane(c,1,1,20,has?'#fff':'#a0a5ad');c.restore();if(cur!=null)tap(c,32,bar+29,t,snd)}
 if(cur!=null)keyboard(c,t,kb,Q[cur],TL.q[cur].s,TL.q[cur].e);if(kb<.02){rr(c,LW/2-66,LH-13,132,5,3);c.fillStyle='#111';c.fill()}status(c,'#111')}
export function drawUI(c,t){c.save();c.clearRect(0,0,LW,LH);c.fillStyle='#050506';c.fillRect(0,0,LW,LH);
 const on=eo(TL.on,TL.on+.6,t);const fx=k=>{face(c,LW/2,LH*.5,150,`rgba(244,239,226,${k})`)};
 if(on<1)fx(ss(3.9,4.2,t)*(1-on));
 if(on>0){c.save();c.beginPath();c.arc(LW/2,LH/2,on*480,0,7);c.clip();
  if(t<TL.tg+.45)home(c,t);
  if(t>=TL.tg-.05&&t<TL.chat+.5){const k=eo(TL.tg-.05,TL.tg+.4,t),x=lerp(48,LW/2,k),y=lerp(428,LH/2,k),w=lerp(62,LW,k),h=lerp(62,LH,k);c.save();rr(c,x-w/2,y-h/2,w,h,lerp(16,52,k));c.clip();c.translate(x-w/2,y-h/2);c.scale(w/LW,h/LH);tgList(c,t);if(k<.6){c.globalAlpha=1-k/.6;c.fillStyle='#2aa1e0';c.fillRect(0,0,LW,LH);plane(c,LW/2,LH/2,200)}c.restore()}
  if(t>=TL.chat){const k=eo(TL.chat,TL.chat+.45,t);c.save();c.fillStyle=`rgba(0,0,0,${.18*k})`;c.fillRect(0,0,LW,LH);c.translate(-(1-k)*LW,0);c.shadowColor='rgba(0,0,0,.2)';c.shadowBlur=20;c.beginPath();c.rect(0,0,LW,LH);c.clip();chat(c,t);c.restore()}
  c.restore()}c.restore()}

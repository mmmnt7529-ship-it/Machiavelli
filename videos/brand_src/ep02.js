import {THREE,RoundedBoxGeometry,W,H,BLUE,LIME,PAPER,INK,CORAL,cl,lerp,p01,eo,ei,sm,spr,rnd,loadImgs,runs,word,disp,sun,photo,photoSun,rr,cursor,mat,stage,render,at,text3,ar3,face3,face2,IMG} from './kit.js';
const Q=await(await fetch('cues02.json')).json();await loadImgs({night:'p/night.jpg',snack:'p/snack.jpg',pizza:'p/pizza.png'});
const q=k=>Q[k][0],w=(k,orig)=>Q[k][0]+orig-Q[k+'_src'];           // w: a word's time in the original recording -> video time
const main=document.getElementById('c'),X=main.getContext('2d'),buf=document.createElement('canvas');buf.width=W;buf.height=H;const Y=buf.getContext('2d');
const WH='#ffffff',mW=mat('#f7f6f1'),mL=mat('#b2f000'),mK=mat('#14141a',{roughness:.3,envMapIntensity:1}),mC=mat('#ff3a14'),mB=mat(BLUE,{roughness:.3});
const bg=(c,k)=>{c.fillStyle=k;c.fillRect(0,0,W,H)},hit=(t,a,n=1)=>t<a?0:Math.exp(-(t-a)*8)*Math.sin((t-a)*55)*n;
function glow(c,y=1500,col='rgba(33,64,255,.36)'){const g=c.createRadialGradient(W/2,y,0,W/2,y,950);g.addColorStop(0,col);g.addColorStop(1,col.replace(/[\d.]+\)$/,'0)'));c.fillStyle=g;c.fillRect(0,0,W,H)}
const box=(a,b,d,m,r=.08)=>{const o=new THREE.Mesh(new RoundedBoxGeometry(a,b,d,4,r),m);o.castShadow=o.receiveShadow=true;return o};
const shakeCtx=(c,t,a,n)=>{const h=hit(t,a,n);c.translate(h*14,h*22)};
const sub=(c,parts,y,px,t,a,b)=>runs(c,parts,540,y,px,t,a,b);
// 1 — the drop
const s1=stage(.4,-2.2);{s1.n=text3(mW,.32);s1.n.set('-33%');s1.b=box(2.6,1,1.2,mC,.1);s1.add(s1.n,s1.b);s1.u=[0,1,2,3].map(i=>{const o=box(1.15,1.5+i*.55,1,mL,.1);s1.add(o);return o})}
function a1(c,t){const k=w('A',.76)-.2;bg(c,INK);glow(c,1500,'rgba(255,58,20,.30)');c.save();shakeCtx(c,t,k+.42,1);
 const f=ei(k-.05,k+.42,t),h=lerp(.7,9,f);s1.b.scale.y=h;at(s1.b,540,650+h*50,-1.2);s1.b.rotation.y=.35;s1.b.visible=t>k-.1;s1.u.forEach((o,i)=>{const g=ei(k+.1+i*.03,k+.75+i*.03,t);at(o,170+i*215,1330-i*120-60*eo(0,.6,t)+g*1500,-.4);o.rotation.set(g*2,.35,g*(i-1.5)*1.2);o.visible=g<1});
 const y=t<k?-300:lerp(-200,1240,f)+hit(t,k+.42)*-70;at(s1.n,540,y,2.2);s1.n.scale.setScalar(2.9);s1.n.rotation.set(-.1,.14*Math.sin(t*2),-.05-hit(t,k+.42)*.1);render(c,s1);
 sub(c,[['سهمك',700,WH],['نزل',300,WH]],290,96,t,-.25);word(c,'التلـت',540,520,300,CORAL,t,w('A',1.04)-.08,99,3);sub(c,[['في',300,WH],['يوم',700,WH],['واحد',700,WH]],1560,84,t,w('A',1.56));c.restore()}
// 2 — and you lost nothing
const s2=stage(.22);{s2.f=face3(mK);s2.add(s2.f)}
function a2(c,t){bg(c,LIME);sun(c,540,1150,lerp(200,560,spr(q('B')-.2,t,8,6)),'#f3ffc4',LIME);const u=t-q('B');s2.f.build(t,q('B')-.35);at(s2.f,540,1150,1);s2.f.scale.setScalar(6);s2.f.rotation.set(.18*Math.sin(u*7)*Math.exp(-u),-.4+.5*u,0);render(c,s2);
 sub(c,[['وانت',300,INK],['ماخسرتش',900,INK]],310,100,t,q('B')-.1);word(c,'ولا جنيـه',540,540,260,BLUE,t,w('B',3.85),99,2.4)}
// 3 — not joking
const s3=stage(.25);{s3.f=face3(mK);s3.n=text3(mB,.3);s3.n.set('2026');s3.add(s3.f,s3.n)}
function a3(c,t){const a=q('C'),b=w('C',6.75),d=w('C',7.75);bg(c,PAPER);sun(c,540,960,lerp(0,480,spr(a-.1,t,8,6)),LIME,PAPER);
 s3.f.build(9);at(s3.f,540,lerp(980,900,sm(d-.2,d+.2,t)),0);s3.f.scale.setScalar(5.6);s3.f.rotation.y=t<b?.55*Math.sin((t-a)*11)*cl((t-a)*3)*Math.exp(-(t-a)*.7):.15*Math.sin(t);
 const k=spr(d,t,11,6);s3.n.visible=t>d;at(s3.n,540,1330,3);s3.n.scale.setScalar(Math.max(.001,2.7*k));s3.n.rotation.set(-.1,(1-k)*2+.12*Math.sin(t*2),-.05);render(c,s3);
 sub(c,[['لأ…',900,INK],['مش',300,INK],['بهزر',700,INK]],330,104,t,a,b-.25);word(c,'حصـل بجد',540,400,230,BLUE,t,b,99,2.6);sub(c,[['السنة',300,INK],['دي',700,INK]],1560,80,t,d+.1)}
// 4 — morning phone
function a4(c,t){const a=q('D');bg(c,INK);glow(c);photoSun(c,'night',540,960,lerp(0,420,spr(a-.15,t,8,6)),1.3-.05*(t-a),.35,.5);sub(c,[['تفتح',300,WH],['الموبايل',700,WH]],310,100,t,a-.05);word(c,'الصبـح',540,500,190,LIME,t,w('D',10.46),99,2.4)}
// 5 — red, a third flies away
const s5=stage(.28);{const g=(a,l,m)=>{const sh=new THREE.Shape();sh.moveTo(0,0);sh.absarc(0,0,3.3,a,a+l,false);sh.lineTo(0,0);const o=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.9,bevelEnabled:true,bevelSize:.05,bevelThickness:.05,bevelSegments:3,curveSegments:40}),m);o.castShadow=o.receiveShadow=true;return o};s5.g=new THREE.Group();s5.p=g(Math.PI*2/3,Math.PI*4/3,mW);s5.q=g(0,Math.PI*2/3,mK);s5.g.add(s5.p,s5.q);s5.add(s5.g)}
function a5(c,t){const a=q('E'),b=q('F');bg(c,CORAL);c.save();shakeCtx(c,t,a,1.2);if(t<b-.12)word(c,'أحمـر',540,1040,430,WH,t,a-.12,b-.4,2.6);
 if(t>b-.2){const k=spr(b-.2,t,10,7),f=ei(b+.12,b+.75,t);at(s5.g,540,1080,0);s5.g.scale.setScalar(Math.max(.001,k));s5.g.rotation.set(-.5,.15*Math.sin(t*2),0);s5.q.position.set(f*8+.12,f*11+.12,f*5);s5.q.rotation.set(f*2,f*2,f*3);render(c,s5);word(c,'التلـت طار',540,420,230,WH,t,b,99,2.4)}c.restore()}
// 6 — heart falls, thumb on SELL
const s6=stage(.45,-2);{const sh=new THREE.Shape();sh.moveTo(0,-1);sh.bezierCurveTo(-.6,-.45,-1.25,.05,-1.05,.62);sh.bezierCurveTo(-.85,1.1,-.2,1.05,0,.55);sh.bezierCurveTo(.2,1.05,.85,1.1,1.05,.62);sh.bezierCurveTo(1.25,.05,.6,-.45,0,-1);s6.h=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.35,bevelEnabled:true,bevelSize:.12,bevelThickness:.14,bevelSegments:6,curveSegments:24}),mC);s6.h.castShadow=true;s6.add(s6.h);s6.b=new THREE.Group();s6.b.add(box(5.4,2,.8,mC,.36));s6.b.t=ar3('بيـع',mW,.14);s6.b.t.scale.setScalar(1.5);s6.b.t.position.set(0,-.28,.5);s6.b.add(s6.b.t);s6.add(s6.b)}
function sell(s,c,x,y,k,press,rx=-.25,ry=0){at(s.b,x,y,0);s.b.scale.setScalar(Math.max(.001,k));s.b.rotation.set(rx,ry,0);s.b.position.z-=press*.5}
function a6(c,t){const a=q('G'),b=w('G',14.85);bg(c,INK);glow(c,1100);const f=ei(a+.35,a+.85,t);s6.h.visible=t<b+.2;at(s6.h,540,lerp(960,2300,f),1);const bt=1+.1*Math.max(0,Math.sin((t-a)*16));s6.h.scale.setScalar(2.5*bt*spr(a-.25,t,10,7)||.001);s6.h.rotation.set(0,.4*Math.sin(t*3),f*.8);
 const k=spr(b-.05,t,10,7);s6.b.visible=t>b-.05;sell(s6,c,540,1080,1.45*k,0,-.25,.12*Math.sin(t*2));render(c,s6);
 word(c,'قلبـك وقع',540,460,230,WH,t,a-.05,b-.2,2.4);sub(c,[['وصباعك',700,WH],['على',300,WH]],330,96,t,b);word(c,'زرار البيـع',540,540,220,CORAL,t,w('G',15.6),99,2.6);
 if(t>b+.2){const m=eo(b+.2,b+1.3,t);cursor(c,lerp(1000,620,m),lerp(1750,1130,m),5)}}
// 7 — WAIT
const s7=stage(.24,-2);{s7.f=face3(mK);s7.b=s6.b.clone();s7.add(s7.f,s7.b)}
function a7(c,t){const a=q('H'),i=q('I'),j=q('J');bg(c,t<i-.15?LIME:PAPER);c.save();shakeCtx(c,t,a+.05,1.6);if(t>=i-.15)sun(c,540,1080,lerp(200,470,spr(i-.15,t,8,6)),LIME,PAPER);
 const z=spr(a-.12,t,13,7);s7.f.build(9);at(s7.f,540,lerp(-900,1010,z),3);s7.f.scale.setScalar(6.3);s7.f.rotation.set(0,.25*Math.sin(t*1.6)+(1-z)*3,0);sell(s7,c,540,1420,1.05,0,-.2,0);s7.b.visible=t>i-.15;const T=Math.sin(t*40)*4;render(c,s7);
 if(t>i-.1)cursor(c,760+T,1540-Math.sin(p01(i-.1,j,t)*3.14)*30,4.2);
 word(c,'استنّـى',540,450,330,INK,t,a-.08,i-.35,3);sub(c,[['لو',300,INK],['دوست',900,INK],['دلوقتي',300,INK]],330,96,t,i-.05,j-.3);sub(c,[['تبقى',300,INK],['بعت',900,CORAL],['وانت',300,INK]],300,88,t,j);word(c,'مش فاهـم',540,480,220,BLUE,t,w('J',20.42),99,2.5);c.restore()}
// 8 — Edita
function a8(c,t){const a=q('K'),b=q('L'),m=q('M');bg(c,BLUE);const r=lerp(0,430,spr(a-.1,t,9,6));sun(c,582,940,r*1.05,'#8093ff',BLUE);if(t<b){c.save();c.beginPath();c.arc(540,970,r,0,7);c.clip();c.filter='blur(26px)';photo(c,'snack',540,970,1000,1000,1.25,.75,.5);c.restore();disp(c,'؟',540,1140,520,LIME,{k:cl(r/430)})}else photoSun(c,'snack',540,970,r*(1+.08*Math.exp(-(t-b)*7)),1.3-.03*(t-a),.75,.5);
 sub(c,[['السهم',300,WH],['ده',700,WH]],310,96,t,a-.05);word(c,'إيديتـا',540,540,290,LIME,t,b-.05,99,3);sub(c,[['بتاعة',300,WH],['المولتو',900,WH]],1550,92,t,m)}
// 9 — not a loss: a gift
const s9=stage(.45,-2);{s9.g=new THREE.Group();s9.g.add(box(4.2,3.2,4.2,mL,.1));const r1=box(.7,3.26,4.28,mB,.04),r2=box(4.28,3.26,.7,mB,.04);s9.g.add(r1,r2);s9.l=new THREE.Group();s9.l.add(box(4.6,.8,4.6,mL,.1),box(.74,.86,4.68,mB,.04),box(4.68,.86,.74,mB,.04));for(const s of[-1,1]){const o=new THREE.Mesh(new THREE.TorusGeometry(.6,.2,14,30),mB);o.position.set(s*.6,.9,0);o.rotation.z=s*-.5;o.castShadow=true;s9.l.add(o)}s9.l.position.y=2;s9.g.add(s9.l);s9.add(s9.g);s9.c=[...Array(26)].map((_,i)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(.34,.34,.1,26),i%3?mL:mW);o.castShadow=true;s9.add(o);return o})}
function a9(c,t){const a=q('N'),o=q('O'),p=q('P');bg(c,INK);glow(c,1100,'rgba(33,64,255,.5)');const j=t<p?Math.sin(t*38)*.05*p01(o,p,t):0,k=spr(a-.1,t,10,7),f=eo(p-.02,p+.7,t);at(s9.g,540,1240,0);s9.g.scale.setScalar(Math.max(.001,k*(1+hit(t,p)*.05)));s9.g.rotation.set(.38,.6+.25*Math.sin(t*1.2),j);s9.l.position.set(f*8,2+f*9,0);s9.l.rotation.z=-f*2.3;
 s9.c.forEach((m,i)=>{const u=t-p-rnd(i)*.12;m.visible=u>0;if(u>0){at(m,540+(rnd(i+3)-.5)*1300*Math.min(u*1.6,1.6),1060-(900+700*rnd(i+8))*u+1150*u*u,1+rnd(i)*3);m.rotation.set(u*9*rnd(i+4),u*7,u*5)}});render(c,s9);
 sub(c,[['اللي',300,WH],['حصل',300,WH],['في',300,WH],['سبتمبر',700,WH]],310,84,t,a-.05,o-.3);const out=ei(p-.25,p,t);if(t<p){word(c,'خسـارة',540,560,230,WH,t,w('O',27.48),p-.25,2.4);sub(c,[['ماكانش',700,WH]],310,100,t,o-.05,p-.25);const x=eo(o+.5,o+.75,t);if(x>0&&out<.4){c.strokeStyle=CORAL;c.lineWidth=24;c.lineCap='round';c.beginPath();c.moveTo(830,470);c.lineTo(830-580*x,520);c.stroke()}}
 sub(c,[['كان',300,WH]],300,90,t,p-.05);word(c,'هديـة',540,540,300,LIME,t,p+.05,99,3)}
// 10 — half a share free, 200 → 300
const s10=stage(.22,-1.2);const CG=new THREE.CylinderGeometry(1.7,1.7,.42,64),HG=new THREE.CylinderGeometry(1.7,1.7,.42,40,1,false,0,Math.PI);{const capd=(g,m)=>{const o=new THREE.Mesh(g,m);o.castShadow=o.receiveShadow=true;return o};s10.a=capd(CG,mB);mL.side=THREE.DoubleSide;s10.b=new THREE.Group();s10.b.add(capd(HG,mL));const fl=box(.02,.42,3.4,mL,.005);s10.b.add(fl);s10.n1=text3(mW,.12);s10.add(s10.a,s10.b);s10.t=text3(mW,.12);s10.t.set('1');s10.add(s10.t);s10.k=text3(mB,.32);s10.add(s10.k);const sg=new THREE.CylinderGeometry(.46,.46,.2,36);s10.g=[...Array(30)].map((_,i)=>{const o=capd(sg,i<20?mB:mL);s10.add(o);return o})}
function a10(c,t){const a=w('Q',30.38),b=w('Q',32.04),fr=w('Q',32.6),r=q('R'),s=q('S'),g2=sm(r-.3,r,t);bg(c,PAPER);sun(c,540,1000,lerp(0,470,spr(q('Q')-.15,t,8,6)),LIME,PAPER);
 const k=spr(q('Q')+.1,t,10,7),kb=spr(b-.1,t,10,7),off=-g2*14;s10.a.visible=s10.t.visible=s10.b.visible=t<r;const sx=lerp(0,-1.6,sm(b-.3,b,t));s10.a.position.set(sx+off,-.4,0);s10.a.scale.setScalar(Math.max(.001,k));s10.a.rotation.set(Math.PI/2,0,0);s10.t.position.set(sx+off,-.4,.3);s10.t.scale.setScalar(Math.max(.001,2.2*k));
 s10.b.position.set(lerp(12,1,kb)+off,-.4,.4);s10.b.rotation.set(Math.PI/2,0,(1-kb)*-4);s10.b.scale.setScalar(1);
 s10.k.visible=t>r-.1;s10.k.set(String(Math.round(lerp(200,300,eo(s-.05,s+.45,t)))));const kk=spr(r-.05,t,10,7);at(s10.k,540,720,2);s10.k.scale.setScalar(Math.max(.001,(3.4+.5*Math.max(0,hit(t,s)))*kk));s10.k.rotation.set(-.1,.18*Math.sin(t*2),0);
 s10.g.forEach((o,i)=>{const t0=i<20?r-.05+i*.018:s-.08+(i-20)*.03,u=spr(t0,t,11,7);o.visible=t>t0;const row=Math.floor(i/6),col=i%6;at(o,540+(col-2.5)*128,1010+row*118,1);o.rotation.x=Math.PI/2+(1-u)*2;o.scale.setScalar(Math.max(.001,u))});render(c,s10);
 sub(c,[['كل',300,INK],['سهم',900,INK],['معاك',300,INK]],310,96,t,a,b-.35);sub(c,[['خد',300,INK],['عليه',300,INK],['نص',900,BLUE],['سهم',900,BLUE]],310,96,t,b-.1,r-.35);word(c,'ببـلاش',540,560,250,BLUE,t,fr-.05,r-.35,3);
 sub(c,[['كان',300,INK],['معاك',300,INK],['200',900,INK],['سهم؟',700,INK]],310,90,t,r-.05,s-.25);sub(c,[['بقوا',300,INK],['300',900,BLUE]],310,110,t,s-.05)}
// 11 — so why did the price drop?
const s11=stage(.4,-2);{s11.q=ar3('؟',mC,.24);s11.add(s11.q)}
function a11(c,t){const a=q('T');bg(c,BLUE);sun(c,540,1120,lerp(0,480,spr(a-.1,t,8,6)),'#8093ff',BLUE);const k=spr(a+.1,t,10,6);at(s11.q,540,1330,1);s11.q.scale.setScalar(Math.max(.001,10*k));s11.q.rotation.set(0,(1-k)*3+.4*Math.sin(t*2.4),-.06);render(c,s11);sub(c,[['طب',300,WH],['والسعر',900,WH]],310,100,t,a-.05);word(c,'نزل ليـه؟',540,540,260,LIME,t,w('T',37.24),99,2.4)}
// 12 — the pizza: 4 slices → 6 slices, your half stays a half
function slice(c,a0,a1,off,R,al=1,tint){const m=(a0+a1)/2,dx=Math.cos(m)*off,dy=Math.sin(m)*off;c.save();c.translate(540+dx,1010+dy);c.globalAlpha=al;c.shadowColor='rgba(0,0,0,.35)';c.shadowBlur=26;c.shadowOffsetY=16;c.beginPath();c.moveTo(0,0);c.arc(0,0,R*1.04,a0,a1);c.closePath();c.save();c.clip();c.shadowColor='transparent';c.drawImage(IMG.pizza,-R*1.04,-R*1.04,R*2.08,R*2.08);if(tint){c.globalCompositeOperation='source-atop';c.fillStyle=tint;c.fillRect(-R*1.1,-R*1.1,R*2.2,R*2.2)}c.restore();c.restore()}
function a12(c,t){const a=q('U'),cut=w('U',40.56),v=q('V'),y=q('W');bg(c,PAPER);sun(c,540,1010,lerp(0,500,spr(a-.2,t,8,6)),LIME,PAPER);const k=spr(a-.15,t,9,6),R=400*k,spin=(1-k)*2,six=t>=cut,N=six?6:4,A=Math.PI*2/N,o0=-Math.PI/2+spin;
 const gap=six?18+22*Math.max(0,hit(t,cut)):10*eo(a+.5,a+.9,t),pull=eo(v-.05,v+.35,t)*(1-sm(y-.25,y,t)),half=eo(y-.02,y+.4,t);
 c.save();shakeCtx(c,t,cut,.7);for(let i=0;i<N;i++){const mine=i<N/2;let of=gap;if(i==0)of+=pull*95;if(half)of+=0;c.save();if(half)c.translate((mine?1:-1)*half*34,0);slice(c,o0+i*A,o0+(i+1)*A,of,R,half&&!mine?1-.62*half:1);c.restore()}
 if(pull>.02){const m=-Math.PI/2+Math.PI/6;c.save();c.translate(540+Math.cos(m)*(gap+95*pull),1010+Math.sin(m)*(gap+95*pull));c.setLineDash([16,16]);c.lineWidth=8;c.strokeStyle=BLUE;c.globalAlpha=pull;c.beginPath();c.moveTo(0,0);c.arc(0,0,R*1.0,-Math.PI/2-Math.PI/12+0,-Math.PI/2+Math.PI/2-Math.PI/12);c.closePath();c.stroke();c.restore()}
 if(half>0){c.save();c.lineWidth=14;c.strokeStyle=BLUE;c.lineCap='round';c.beginPath();c.arc(540+half*34,1010,R+58,-Math.PI/2,-Math.PI/2+Math.PI*half);c.stroke();c.restore()}
 if(t>cut-.18&&t<cut+.25){const e=p01(cut-.18,cut+.04,t);c.strokeStyle=BLUE;c.lineWidth=12*(1-p01(cut+.04,cut+.25,t));for(let i=0;i<3;i++){const g=o0+i*Math.PI/3;c.beginPath();c.moveTo(540-Math.cos(g)*560,1010-Math.sin(g)*560);c.lineTo(540-Math.cos(g)*560+Math.cos(g)*1120*e,1010-Math.sin(g)*560+Math.sin(g)*1120*e);c.stroke()}}c.restore();
 sub(c,[['عشان',300,INK],['البيتزا',900,INK]],310,100,t,a-.05,cut-.35);word(c,'هي هي',540,500,220,BLUE,t,w('U',39.2),cut-.35);word(c,'اتقطعـت',540,350,230,BLUE,t,cut-.02,v-.35,2.6);sub(c,[['حتت',900,INK],['أكتر',900,INK]],480,96,t,w('U',40.92),v-.35);
 sub(c,[['الحتة',900,INK]],290,96,t,v-.05,y-.3);word(c,'صغـرت',540,490,210,CORAL,t,v+.18,y-.3,2.5);sub(c,[['ونصيبك',900,INK]],290,96,t,y-.03);word(c,'زي ما هـو',540,490,220,BLUE,t,w('W',43.88),99,2.5);
 const lab=(s,u)=>{if(u<=0)return;c.save();c.globalAlpha=u;rr(c,300,1520,480,104,52);c.fillStyle=INK;c.fill();c.fillStyle=LIME;c.font='900 50px Alx';c.textAlign='center';c.textBaseline='middle';c.direction='rtl';c.fillText(s,540,1574);c.restore()};lab(six?(half>.1?'3 حتت = النص':'6 حتت'):'4 حتت',cl((t-a-.3)*5))}
// 13 — the market tests you
const s13=stage(.5,-2);{s13.f=face3(mW);s13.add(s13.f)}
function a13(c,t){const a=q('X'),b=q('Y');bg(c,INK);glow(c,1050,'rgba(33,64,255,.6)');s13.f.build(t,a-.45);at(s13.f,540,1090,lerp(0,6,sm(b-.1,b+1,t)));s13.f.scale.setScalar(6.6);s13.f.rotation.set(0,lerp(-.9,0,sm(b-.15,b+.25,t))+.08*Math.sin(t*2),0);render(c,s13);
 sub(c,[['السوق',700,WH]],290,100,t,a-.05);word(c,'مابيخدعكـش',540,500,200,WH,t,a+.2,b-.3,2);word(c,'بيختبـرك',540,520,270,LIME,t,b+.15,99,2.8)}
// 14 — two people
function a14(c,t){const a=q('Z'),f=w('Z',49.25),m=w('Z',50.05);bg(c,INK);const k=eo(f-.2,f+.25,t),l=eo(m-.2,m+.25,t);
 c.fillStyle=LIME;c.fillRect(0,lerp(-1000,0,k),W,960);c.fillStyle=CORAL;c.fillRect(0,lerp(1920,960,l),W,960);sub(c,[['والفرق',900,t>f-.05?INK:WH],['بين',300,t>f-.05?INK:WH]],330,88,t,a-.05);
 word(c,'فاهـم',540,700,340,INK,t,f,99,2.8);word(c,'مخضـوض',540,1330+hit(t,m)*20+Math.sin(t*45)*4*l,300,WH,t,m,99,2.2);
 if(k>.9){const x=170;c.strokeStyle=INK;c.lineWidth=22;c.lineCap=c.lineJoin='round'}}
// 15 — did it fall… or did it split?
const s15=stage(.42,-3);{s15.c=[0,1,2,3,4,5].map(i=>{const o=box(1.42,1.42,1.42,i%2?mL:mW,.07);s15.add(o);return o});s15.w=box(3.1,3.1,3.1,mC,.12);s15.add(s15.w)}
function a15(c,t){const a=q('a'),b=q('b'),d=q('c');bg(c,BLUE);sun(c,540,1150,lerp(0,490,spr(a-.15,t,8,6)),'#8093ff',BLUE);const f=ei(b-.3,b+.08,t);c.save();shakeCtx(c,t,b+.08,1.3);
 s15.w.visible=t>b-.3&&t<d;at(s15.w,540,lerp(-400,1160,f),0);s15.w.rotation.set(.45,.6+f*.2,hit(t,b+.08)*.12);s15.w.scale.set(1,1-.22*Math.max(0,hit(t,b+.08)),1);const e=eo(d,d+.5,t);s15.c.forEach((o,i)=>{o.visible=t>=d;const col=i%3-1,row=i<3?-.5:.5;o.position.set(col*lerp(1.45,2.35,e),-2.0+row*lerp(1.45,2.5,e),0);o.rotation.set(.35*e+.25*Math.sin(t*2+i)*e,.45+e*.6*Math.sin(t*1.5+i),0)});render(c,s15);
 word(c,'سؤال واحـد',540,430,240,LIME,t,a-.05,b-.42,2.6);sub(c,[['السهم',700,WH]],280,92,t,b-.1);word(c,'وقـع؟',540,480,240,t>d?'rgba(255,255,255,.45)':WH,t,b+.02,d-.02+99,2.4);word(c,'ولا اتقسـم؟',540,730,250,LIME,t,d,99,2.6);c.restore()}
// 16 — save it
const s16=stage(.25);{const sh=new THREE.Shape();sh.moveTo(-1.5,2.3);sh.lineTo(1.5,2.3);sh.lineTo(1.5,-2.3);sh.lineTo(0,-1.2);sh.lineTo(-1.5,-2.3);sh.closePath();s16.b=new THREE.Mesh(new THREE.ExtrudeGeometry(sh,{depth:.5,bevelEnabled:true,bevelSize:.12,bevelThickness:.1,bevelSegments:4}),mB);s16.b.castShadow=true;s16.add(s16.b)}
function a16(c,t){const a=q('d'),b=q('e');bg(c,PAPER);sun(c,540,1090,lerp(0,480,spr(a-.15,t,8,6)),LIME,PAPER);const k=spr(a-.05,t,10,6),p=Math.sin(p01(b-.15,b+.15,t)*Math.PI);at(s16.b,540,1090,1);s16.b.scale.setScalar(Math.max(.001,1.45*k*(1-.16*p)));s16.b.rotation.set(0,(1-k)*4+.35*Math.sin(t*2.2),0);render(c,s16);const m=eo(a+.2,b-.15,t);cursor(c,lerp(1050,640,m),lerp(1700,1180,m),4.6,p);word(c,'احفـظ السؤال',540,400,230,INK,t,a-.05,99,2.2);word(c,'هتحتاجـه',540,1600,200,BLUE,t,b-.02,99,2.6)}
// 17 — comment + signature
const s17=stage(.26);{s17.f=face3(mK);s17.add(s17.f)}
function a17(c,t){const a=q('f'),g=q('g'),h=q('h'),i=q('i'),j=q('j'),E=Q.end;bg(c,PAPER);sun(c,540,1130,lerp(0,370,spr(g,t,8,6)),LIME,PAPER);sub(c,[['وقولي',300,INK],['بصراحة…',900,INK]],340,104,t,a-.05,g-.1);
 if(t<h)sub(c,[['بعت',900,CORAL],['إيه',300,INK],['وانت',300,INK],['مخضوض؟',900,INK]],340,96,t,g+.2,h-.3);word(c,'وندمـت؟',540,370,230,CORAL,t,h-.02,i-.32,2.6);word(c,'اكتب اسمـه',540,370,230,BLUE,t,i-.02,99,2.4);
 const k=spr(a+.1,t,10,7);if(k>0){c.save();c.translate(540,570);c.scale(k,k);rr(c,-440,-66,880,142,71);c.fillStyle=INK;c.fill();rr(c,-440,-72,880,136,68);c.fillStyle='#fff';c.fill();c.lineWidth=6;c.strokeStyle=INK;c.stroke();c.beginPath();c.arc(-374,-4,46,0,7);c.fillStyle=LIME;c.fill();c.beginPath();c.moveTo(-374,18);c.lineTo(-374,-24);c.moveTo(-392,-7);c.lineTo(-374,-25);c.lineTo(-356,-7);c.lineWidth=8;c.lineCap=c.lineJoin='round';c.stroke();face2(c,376,-4,88,INK);
  const s='السهم اللي بعته مخضوض…',n=Math.floor(p01(g,g+1.4,t)*s.length);c.direction='rtl';c.textAlign='right';c.textBaseline='middle';c.font='700 43px Alx';c.fillStyle=INK;const z=s.slice(0,n);c.fillText(z,310,0);if(t%.6<.35||n<s.length){c.fillStyle=BLUE;c.fillRect(310-c.measureText(z).width-14,-32,6,60)}c.restore();const m=eo(h,i+.1,t),pr=Math.sin(p01(i+.1,i+.35,t)*Math.PI);if(t>h)cursor(c,lerp(700,176,m),lerp(1500,576,m),3.6,pr)}
 s17.f.build(t,g+.2);at(s17.f,540,1130,1);s17.f.scale.setScalar(5.6);s17.f.rotation.set(0,.35*Math.sin((t-g)*1.3-.8)+Math.PI*2*(1-eo(j-.3,j+.8,t))*(t>j-.3?1:0),0);render(c,s17);
 word(c,'ميكـافيلي',540,1580,165,BLUE,t,j,99,3);sub(c,[['المصدر:',700,'rgba(11,11,16,.62)'],['إفصاح',300,'rgba(11,11,16,.62)'],['الشركة،',300,'rgba(11,11,16,.62)'],['سبتمبر',300,'rgba(11,11,16,.62)'],['2026.',300,'rgba(11,11,16,.62)'],['مش',700,'rgba(11,11,16,.62)'],['توصية',700,'rgba(11,11,16,.62)']],1680,34,t,i+.1);
 const e=ei(E-.28,E,t);if(e>0){c.fillStyle=INK;c.beginPath();c.arc(540,1130,e*1500,0,7);c.fill()}}
const SC=[[a1,0,WH],[a2,q('B')-.17,INK,'wipe'],[a3,q('C')-.2,INK,'circ'],[a4,q('D')-.18,WH,'wipeL'],[a5,q('E')-.12,WH,'cut'],[a6,q('G')-.2,WH,'up'],[a7,q('H')-.13,INK,'cut'],[a8,q('K')-.2,WH,'circ'],[a9,q('N')-.2,WH,'wipe'],[a10,q('Q')-.22,INK,'circ'],[a11,q('T')-.22,WH,'wipeL'],[a12,q('U')-.2,INK,'circ'],[a13,q('X')-.22,WH,'wipe'],[a14,q('Z')-.18,WH,'cut'],[a15,q('a')-.18,WH,'up'],[a16,q('d')-.3,INK,'circ'],[a17,q('f')-.2,INK,'wipe']],D=.34;
const one=(c,i,t)=>{c.save();SC[i][0](c,t);let col=SC[i][2];if(i==13&&t>w('Z',49.25)-.05)col=INK;face2(c,W/2,150,66,col);c.restore()};
window.draw=t=>{let i=SC.findLastIndex((s,j)=>t>=s[1]-(s[3]&&s[3]!='cut'?D/2:0));i=Math.max(0,i);const m=SC[i][3],d=t-SC[i][1];if(i&&m!='cut'&&d<D/2){one(X,i-1,t);const k=sm(-D/2,D/2,d);one(Y,i,t);X.save();X.beginPath();if(m=='circ')X.arc(540,980,k*1300,0,7);else if(m=='up')X.rect(0,H*(1-k),W,H);else{if(m=='wipeL'){X.translate(W,0);X.scale(-1,1)}const p=k*(W+260);X.moveTo(W+300,-10);X.lineTo(W+130-p,-10);X.lineTo(W-p,H+10);X.lineTo(W+300,H+10);X.closePath();if(m=='wipeL'){X.scale(-1,1);X.translate(-W,0)}}X.clip();X.drawImage(buf,0,0);X.restore()}else one(X,i,t)};
window.grab=(t,z)=>{draw(t);return main.toDataURL('image/jpeg',z)};window.info={end:Q.end,cuts:SC.map(s=>+s[1].toFixed(2))};window.ready=true;

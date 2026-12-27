// Daily session wrap in the fixed style. All numbers + cue times live in wrap.json
import {THREE,RoundedBoxGeometry,W,H,BLUE,LIME,PAPER,INK,CORAL,cl,lerp,p01,eo,ei,sm,spr,rnd,loadImgs,runs,word,disp,sun,rr,cursor,mat,stage,render,at,text3,face3,face2} from './kit.js';
const Z=await(await fetch('wrap.json')).json(),q=k=>Z.T[k];
const main=document.getElementById('c'),X=main.getContext('2d'),buf=document.createElement('canvas');buf.width=W;buf.height=H;const Y=buf.getContext('2d');
const WH='#ffffff',mW=mat('#f7f6f1'),mL=mat('#b2f000'),mK=mat('#14141a',{roughness:.3,envMapIntensity:1}),mC=mat('#ff3a14'),mB=mat(BLUE,{roughness:.3});
const bg=(c,k)=>{c.fillStyle=k;c.fillRect(0,0,W,H)},hit=(t,a,n=1)=>t<a?0:Math.exp(-(t-a)*8)*Math.sin((t-a)*55)*n;
function glow(c,y=1500,col='rgba(33,64,255,.36)'){const g=c.createRadialGradient(W/2,y,0,W/2,y,950);g.addColorStop(0,col);g.addColorStop(1,col.replace(/[\d.]+\)$/,'0)'));c.fillStyle=g;c.fillRect(0,0,W,H)}
const box=(a,b,d,m,r=.08)=>{const o=new THREE.Mesh(new RoundedBoxGeometry(a,b,d,4,r),m);o.castShadow=o.receiveShadow=true;return o};
const shake=(c,t,a,n)=>{const h=hit(t,a,n);c.translate(h*14,h*22)},sub=(c,p,y,px,t,a,b)=>runs(c,p,540,y,px,t,a,b),S=k=>Math.max(.001,k);
const fmt=n=>Math.round(n).toLocaleString('en-US');
// A — the index stood still
const s1=stage(.4,-2.2);s1.n=text3(mW,.32);s1.n.set(Z.chg);s1.add(s1.n);s1.f=face3(mL);s1.add(s1.f);
function A(c,t){bg(c,INK);glow(c);const a=q('A2');c.save();shake(c,t,a+.3,1);s1.f.build(t,-.9);at(s1.f,540,900,0);s1.f.scale.setScalar(5);s1.f.rotation.y=.35*Math.sin(t*1.5);const f=ei(a-.2,a+.3,t);s1.n.visible=t>a-.1;at(s1.n,540,lerp(-300,1370,f)+hit(t,a+.3)*-60,2);s1.n.scale.setScalar(2.35);s1.n.rotation.set(-.1,.14*Math.sin(t*2),-.04);render(c,s1);
 sub(c,[['المؤشر',900,WH],['النهارده',300,WH]],300,100,t,-.3);word(c,'مكانـك سـر',540,510,230,LIME,t,q('A1')-.08,99,2.2);sub(c,[['ولا',300,WH],['كإن',300,WH],['حاجة',700,WH],['حصلت',700,WH]],1620,80,t,a+.05);c.restore()}
// B — touched 51,000 and came back
const s2=stage(.4,-2);s2.n=text3(mW,.3);s2.add(s2.n);s2.b=[...Array(7)].map((_,i)=>{const o=box(1.05,1,1,mL,.1);s2.add(o);return o});
function B(c,t){const a=q('B'),b=q('B2'),down=sm(b-.1,b+.6,t);bg(c,BLUE);sun(c,540,1080,lerp(0,500,spr(a-.1,t,8,6)),'#8093ff',BLUE);const v=t<b-.1?lerp(Z.close-60,Z.hi,eo(a+.1,a+1.1,t)):lerp(Z.hi,Z.close,down);
 s2.n.set(fmt(v));at(s2.n,540,1000,2);const k=spr(a,t,10,7);s2.n.scale.setScalar(S(2.35*k));s2.n.rotation.set(-.08,.12*Math.sin(t*2),-.03+.07*down);
 s2.b.forEach((o,i)=>{const h=(1.2+i*.42)*spr(a+.1+i*.06,t,10,7)*(1-down*(i>3?.16*(i-3):0));o.scale.y=S(h);at(o,540+(i-3)*128,1600-h*50,0);o.rotation.y=.3;o.material=(i==6&&down>.3)?mC:mL});render(c,s2);
 sub(c,[['لمس',900,WH],['الـ51',900,LIME],['ألف',300,WH]],330,110,t,a-.05);word(c,'ورجـع',540,600,270,LIME,t,b,99,2.8);sub(c,[['أعلى',300,WH],['نقطة',300,WH],['في',300,WH],['الجلسة',700,WH]],770,58,t,a+.2,b-.3);sub(c,[['إقفال',700,WH],['EGX30',900,WH]],770,58,t,b+.2)}
// C — but under it one stock flew: guess who
const s3=stage(.3,-2);s3.n=text3(mK,.34);s3.n.set(Z.top.pct);s3.add(s3.n);s3.u=[...Array(5)].map((_,i)=>{const o=box(1.3,1,1.1,mK,.1);s3.add(o);return o});
function C(c,t){const a=q('C'),b=q('C2'),g=q('Ch'),d=q('C3');bg(c,LIME);c.save();shake(c,t,g+.05,1.3);sun(c,540,1100,lerp(0,540,spr(a-.1,t,8,6)),'#f3ffc4',LIME);s3.u.forEach((o,i)=>{const h=(i==4?6.4:.9+i*.16)*(i==4?.35*spr(b+.55,t,10,7)+.65*spr(g-.08,t,10,7):spr(a+.05+i*.07,t,10,7));o.scale.y=S(h);at(o,540+(i-2)*178,1620-h*50,-.6);o.rotation.y=.3;o.material=i==4?mB:mK});
 const k=spr(g-.05,t,11,7);s3.n.visible=t>g-.05;at(s3.n,500,1190,2.4);s3.n.scale.setScalar(S(2.05*k));s3.n.rotation.set(-.1,(1-k)*2+.1*Math.sin(t*2),-.05);render(c,s3);
 sub(c,[['بس',300,INK],['تحت',900,INK],['المؤشر…',300,INK]],310,100,t,a-.05,b-.2);sub(c,[['سهم',900,INK],['واحد',900,INK],['طار',300,INK]],310,110,t,b);word(c,'خمّـن مين؟',540,560,250,BLUE,t,d,99,2.4);c.restore()}
// D — reveal
const s4=stage(.4,-2);s4.n=text3(mL,.32);s4.n.set(Z.top.px);s4.add(s4.n);s4.c=[...Array(24)].map((_,i)=>{const o=box(.42,.42,.42,i%2?mL:mW,.05);s4.add(o);return o});
function D(c,t){const a=q('D'),b=q('D2')+.55;bg(c,INK);glow(c,1100,'rgba(33,64,255,.55)');const k=spr(b-.05,t,10,7);s4.n.visible=t>b-.05;at(s4.n,540,1130,2);s4.n.scale.setScalar(S(3.1*k));s4.n.rotation.set(-.1,(1-k)*2+.16*Math.sin(t*2),-.04);
 s4.c.forEach((o,i)=>{const u=t-a-rnd(i)*.15;o.visible=u>0;at(o,540+(rnd(i+3)-.5)*1500*Math.min(u*1.5,1.5),900-(800+700*rnd(i+8))*u+1100*u*u,rnd(i)*2-1);o.rotation.set(u*6,u*7*rnd(i),0)});render(c,s4);
 word(c,'العالميـة',540,500,290,LIME,t,a,99,2.6);sub(c,[['للاستثمار',300,WH],['والتنمية',300,WH]],690,84,t,a+.58);sub(c,[['جنيه',700,WH]],1420,90,t,b+.2);sub(c,[['أكبر',300,WH],['صعود',700,WH],['في',300,WH],['الأسهم',300,WH],['النشطة',300,WH]],1600,62,t,q('D3'))}
// rows: name + bar, value in the bar
function rows(c,t,A,ks,mx,col,tc,nc,dir){A.forEach(([n,v],i)=>{const a=q(ks+(i+1)),k=spr(a,t,9,7),y=790+i*290;if(t<a)return;runs(c,n.split(' ').map((w,j)=>[w,j?300:900,nc]),540,y,72,t,a);const w=lerp(330,900,Math.abs(v)/mx)*k;c.save();if(w>40){const x=dir>0?90:990-w;rr(c,x,y+38,w,118,30);c.fillStyle=INK;c.globalAlpha=.25;c.translate(0,12);c.fill();c.translate(0,-12);c.globalAlpha=1;rr(c,x,y+38,w,118,30);c.fillStyle=col;c.fill();c.clip();c.fillStyle=tc;c.font='900 76px Alx';c.direction='ltr';c.textBaseline='middle';c.textAlign=dir>0?'right':'left';c.fillText((v>0?'+':'−')+(Math.abs(v)*cl(p01(a,a+.5,t))).toFixed(2)+'%',dir>0?x+w-36:x+36,y+100)}c.restore()})}
function E(c,t){const a=q('E');bg(c,PAPER);sun(c,540,1150,lerp(0,560,spr(a-.1,t,8,6)),LIME,PAPER,.75);word(c,'وراه علـى طول',540,460,220,BLUE,t,a-.05,99,2.2);rows(c,t,Z.up,'E',11,BLUE,WH,INK,1)}
// F — breadth: one cube = 10 stocks
const NU=Math.round(Z.nu/10),ND=Math.round(Z.nd/10),s6=stage(.4,-2);s6.u=[...Array(NU)].map(()=>{const o=box(1.25,1.25,1.25,mL,.1);s6.add(o);return o});s6.d=[...Array(ND)].map(()=>{const o=box(1.25,1.25,1.25,mC,.1);s6.add(o);return o});
function F(c,t){const a=q('F1'),b=q('F2'),pos=(i,n)=>{const w=Math.ceil(n/2);return[540+(i%w-(w-1)/2)*160,i<w?0:165]};bg(c,INK);glow(c,1300);c.save();shake(c,t,b+.25,1);
 s6.u.forEach((o,i)=>{const t0=a+i*.05,k=spr(t0,t,10,7),[x,y]=pos(i,NU);o.visible=t>t0;at(o,x,770+y+(1-k)*300,0);o.scale.setScalar(S(k));o.rotation.set(.3,.45+.15*Math.sin(t*1.5+i),0)});
 s6.d.forEach((o,i)=>{const t0=b-.2+(ND-1-i)*.035,f=ei(t0,t0+.35,t),[x,y]=pos(i,ND);o.visible=t>t0;at(o,x,lerp(-200,1530+y,f),0);o.rotation.set(.3,.45+.15*Math.sin(t*1.4+i),hit(t,t0+.35)*.2)});render(c,s6);
 sub(c,[[String(Z.nu),900,LIME],['سهم',300,WH]],310,120,t,a-.03);word(c,'طالعيـن',540,560,230,LIME,t,a+.85,99,2.4);sub(c,[[String(Z.nd),900,CORAL],['سهم',300,WH]],1148,112,t,b-.05);word(c,'نازليـن',540,1378,210,CORAL,t,b+.88,99,2.6);c.restore()}
// G — most traded
const s7=stage(.4,-2);s7.n=text3(mW,.32);s7.n.set(Z.act.val);s7.add(s7.n);s7.c=[...Array(46)].map((_,i)=>{const o=new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,.17,36),i%3?mL:mW);o.castShadow=o.receiveShadow=true;s7.add(o);return o});
function G(c,t){const a=q('G'),b=q('G2');bg(c,BLUE);s7.c.forEach((o,i)=>{const col=i%8,row=Math.floor(i/8),t0=a+.05+row*.13+rnd(i)*.12,f=ei(t0,t0+.45,t);o.visible=t>t0;at(o,120+col*120+(rnd(i+2)-.5)*50,lerp(-200,1800-row*62,f),rnd(i+4)*1.6-1);o.rotation.set(.35+(1-f)*6,0,(rnd(i+7)-.5)*.35)});const k=spr(b-.05,t,10,7);s7.n.visible=t>b-.05;at(s7.n,540,960,2);s7.n.scale.setScalar(S(3.7*k));s7.n.rotation.set(-.1,(1-k)*2+.14*Math.sin(t*2),-.04);render(c,s7);
 sub(c,[['الفلوس',900,WH],['راحت',300,WH],['فين؟',300,WH]],310,100,t,a-.05);word(c,'القلعـة',540,600,300,LIME,t,q('G1')-.03,99,2.8);sub(c,[['مليون',900,WH],['جنيه',300,WH],['تداول',300,WH]],1240,84,t,b+.15);
 const u=spr(q('G3'),t,10,7);if(t>q('G3')){c.save();c.translate(540,1370);c.scale(u,u);rr(c,-190,-58,380,116,58);c.fillStyle=LIME;c.fill();c.fillStyle=INK;c.font='900 62px Alx';c.direction='ltr';c.textAlign='center';c.textBaseline='middle';c.fillText(Z.act.pct,0,5);c.restore()}}
function Hh(c,t){const a=q('H');bg(c,INK);glow(c,1300,'rgba(255,58,20,.32)');sub(c,[['وفي',300,WH],['الناحية',300,WH],['التانية',300,WH]],290,84,t,a-.05);word(c,'أحمـر',540,560,270,CORAL,t,q('H0')-.03,99,2.8);rows(c,t,Z.dn,'H',3.6,CORAL,WH,WH,-1)}
// I — the market lost 3bn: less than one in a thousand
function I(c,t){const a=q('I'),b=q('I2');bg(c,PAPER);sub(c,[['السوق',900,INK],['خسر',300,INK],['3',900,CORAL],['مليار',900,CORAL]],300,104,t,a-.05);
 const n=25,g=36;for(let j=0;j<40;j++)for(let i=0;i<n;i++){if(j*n+i>=1000)break;const x=540+(i-12)*g,y=760+j*g*.68,me=i==12&&j==20,k=cl((t-a-.05-(i+j)*.009)*7);if(k<=0||me)continue;c.globalAlpha=t>b?lerp(1,.28,p01(b,b+.4,t)):1;c.fillStyle=BLUE;c.beginPath();c.arc(x,y,9*k,0,7);c.fill()}c.globalAlpha=1;
 if(t>a+.4){const k=spr(b-.1,t,10,6),r=t>b-.1?lerp(9,150,k):9;c.fillStyle=CORAL;c.beginPath();c.arc(540,760+20*g*.68,Math.max(0,r),0,7);c.fill();if(t>b){c.fillStyle=WH;c.font='900 170px Alx';c.textAlign='center';c.textBaseline='middle';c.globalAlpha=cl((t-b)*5);c.fillText('1',540,760+20*g*.68+10);c.globalAlpha=1}}
 sub(c,[['من',300,INK],['4',900,INK],['تريليون',900,INK]],460,96,t,a+.75,q('I1')-.32);sub(c,[['رقم',300,INK],['يخض؟',900,CORAL]],460,110,t,q('I1')-.03,b-.3);sub(c,[['يعني',300,INK],['أقل',900,INK],['من',300,INK]],440,84,t,b-.02);word(c,'واحـد في الألف',540,620,190,BLUE,t,b+.5,99,1.8)}
// J — your stock?
const s9=stage(.26);s9.f=face3(mK);s9.add(s9.f);
function J(c,t){const a=q('J'),b=q('J2'),d=q('J3'),e0=q('end');bg(c,PAPER);sun(c,540,1130,lerp(0,370,spr(a,t,8,6)),LIME,PAPER);sub(c,[['وسهمك',900,INK],['كان',300,INK]],270,96,t,a-.05,b-.3);word(c,'مع ميـن؟',540,450,210,CORAL,t,q('J1')-.03,b-.3,2.4);word(c,'اكتب اسمـه',540,400,230,BLUE,t,b,99,2.4);
 const k=spr(a+.3,t,10,7);if(k>0){c.save();c.translate(540,645);c.scale(k,k);rr(c,-440,-66,880,142,71);c.fillStyle=INK;c.fill();rr(c,-440,-72,880,136,68);c.fillStyle='#fff';c.fill();c.lineWidth=6;c.strokeStyle=INK;c.stroke();c.beginPath();c.arc(-374,-4,46,0,7);c.fillStyle=LIME;c.fill();c.beginPath();c.moveTo(-374,18);c.lineTo(-374,-24);c.moveTo(-392,-7);c.lineTo(-374,-25);c.lineTo(-356,-7);c.lineWidth=8;c.lineCap=c.lineJoin='round';c.stroke();face2(c,376,-4,88,INK);
  const s='سهمي النهارده كان مع الـ…',n=Math.floor(p01(a+.6,b+.5,t)*s.length);c.direction='rtl';c.textAlign='right';c.textBaseline='middle';c.font='700 43px Alx';c.fillStyle=INK;const z=s.slice(0,n);c.fillText(z,310,0);if(t%.6<.35){c.fillStyle=BLUE;c.fillRect(310-c.measureText(z).width-14,-32,6,60)}c.restore();const m=eo(b,b+.8,t);if(t>b)cursor(c,lerp(700,176,m),lerp(1500,651,m),3.6,Math.sin(p01(b+.8,b+1.05,t)*Math.PI))}
 s9.f.build(t,a+.1);at(s9.f,540,1165,1);s9.f.scale.setScalar(5.4);s9.f.rotation.set(0,.3*Math.sin(t*1.3)+Math.PI*2*(1-eo(d-.3,d+.8,t))*(t>d-.3?1:0),0);render(c,s9);const g='rgba(11,11,16,.62)';
 word(c,'ميكـافيلي',540,1590,165,BLUE,t,d,99,3);sub(c,[['إقفال',300,g],...Z.date.split(' ').map(x=>[x,300,g]),['·',300,g],['مش',700,g],['توصية',700,g]],1695,38,t,b+.2);const e=ei(e0-.28,e0,t);if(e>0){c.fillStyle=INK;c.beginPath();c.arc(540,1130,e*1500,0,7);c.fill()}}
const SC=[[A,0,WH],[B,q('B')-.2,WH,'wipe'],[C,q('C')-.2,INK,'circ'],[D,q('D')-.15,WH,'cut'],[E,q('E')-.2,INK,'circ'],[F,q('F')-.1,WH,'wipeL'],[G,q('G')-.2,WH,'up'],[Hh,q('H')-.2,WH,'wipe'],[I,q('I')-.2,INK,'circ'],[J,q('J')-.2,INK,'wipeL']],Dd=.34;
const one=(c,i,t)=>{c.save();SC[i][0](c,t);face2(c,W/2,150,66,SC[i][2]);c.restore()};
window.draw=t=>{let i=SC.findLastIndex(s=>t>=s[1]-(s[3]&&s[3]!='cut'?Dd/2:0));i=Math.max(0,i);const m=SC[i][3],d=t-SC[i][1];if(i&&m!='cut'&&d<Dd/2){one(X,i-1,t);const k=sm(-Dd/2,Dd/2,d);one(Y,i,t);X.save();X.beginPath();if(m=='circ')X.arc(540,980,k*1300,0,7);else if(m=='up')X.rect(0,H*(1-k),W,H);else{if(m=='wipeL'){X.translate(W,0);X.scale(-1,1)}const p=k*(W+260);X.moveTo(W+300,-10);X.lineTo(W+130-p,-10);X.lineTo(W-p,H+10);X.lineTo(W+300,H+10);X.closePath();if(m=='wipeL'){X.scale(-1,1);X.translate(-W,0)}}X.clip();X.drawImage(buf,0,0);X.restore()}else one(X,i,t)};
window.grab=(t,z)=>{draw(t);return main.toDataURL('image/jpeg',z)};window.info={end:q('end'),cuts:SC.map(s=>s[1])};window.ready=true;

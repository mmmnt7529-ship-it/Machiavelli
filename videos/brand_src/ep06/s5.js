function type(c,t){const D=isD(setAt(t)[1]),ink=D?WH:INK;
 if(t<C.me-.08){face2(c,540,112,64,ink);c.globalAlpha=.6;T(c,'الحلقة 6',905,112,30,700,ink);T(c,'حصاد 2026',175,112,30,700,ink);c.globalAlpha=1}
 beat(c,t,7.22,C.g-.07,330,112,[['مين',7.28,WH],['فيهم',7.55,WH],['كسب',7.72,INK,LIME],['السنة؟',7.94,WH]]);
 beat(c,t,C.g+.3,C.nah-.07,265,120,[['طبعًا!',9.1,INK,GOLD]]);
 beat(c,t,C.g96-.05,C.d-.07,310,108,[['الدهب',C.g96,INK],['رجّعهم',11.38,INK],['96 ألف',C.n96,WH,CORAL]]);beat(c,t,C.d-.05,C.e-.07,310,108,[['الدولار',C.d,WH],['عملهم',13.69,WH],['112 ألف',C.n112,INK,LIME]]);
 wd(c,'البورصـة',330,220,WH,t,C.e-.02,C.e2-.06);beat(c,t,C.e2-.04,C.n123-.46,310,104,[['مؤشرها',C.e2,WH],['الرئيسي',17.12,INK,LIME]]);beat(c,t,C.n123-.45,C.k-.07,310,104,[['حوالي',17.83,WH],['123 ألف',C.n123,INK,LIME]]);
 beat(c,t,C.k-.05,C.wait-.05,310,112,[['البورصة',19.93,WH],['كسبت؟',20.29,INK,LIME]]);
 wd(c,'نفس السـوق',330,215,WH,t,C.s-.03,C.s2+.2);wd(c,'نفس السنـة',330,215,LIME,t,C.s3-.05,C.b-.07);
 beat(c,t,C.b60-.06,C.x-.07,330,118,[['بقوا',24.67,WH],['ستين ألف',C.b60+.05,WH,CORAL]]);wd(c,'نص مليـون',335,230,BLUE,t,C.half-.05,C.r-.07);
 beat(c,t,C.r-.05,C.lis-.06,330,104,[['هتقولي:',C.r,WH]]);wd(c,'اسمـع دي',360,250,LIME,t,C.lis+.02,C.c-.07);
 beat(c,t,C.c+.0,C.aug-.06,320,104,[['ناس',32.12,WH],['اشترت',32.31,WH],['جلاكسو',32.67,INK,LIME],['نفسه',33.03,WH]]);wd(c,'أغسطـس',335,225,LIME,t,C.aug-.02,C.fly-.05);
 beat(c,t,C.top-.02,C.fall-.06,320,118,[['اشتروا بـ',C.top,WH],['520 جنيه',35.75,INK,LIME]]);wd(c,'قفـل السنـة',330,210,WH,t,C.fall-.02,C.n316-.1);beat(c,t,C.n316-.08,C.los-.07,320,118,[['على',37.61,WH],['316 جنيه',C.n316,WH,CORAL]]);
 wd(c,'زي بلتـون',335,225,CORAL,t,C.eq+.05,C.m-.07);beat(c,t,C.m+.0,C.mar-.06,320,112,[['والدهب',C.m,INK,GOLD],['نفس',42.68,WH],['الحكاية',42.95,WH]]);
 beat(c,t,C.loss-.02,C.qrt-.06,320,112,[['خسر',C.loss,WH,CORAL],['أكتر من',46.6,WH]]);beat(c,t,C.qrt-.05,C.z-.07,320,118,[['ربع',47.2,WH,CORAL],['فلوسه',47.53,INK]]);
 wd(c,'أحسن سهـم',335,225,LIME,t,C.z-.02,C.zl-.06);
 wd(c,'اشتريـت إمتـى؟',330,205,BLUE,t,C.when-.05,C.y-.07);
 beat(c,t,C.y-.03,C.yr-.15,320,112,[['المية',C.y,WH],['ألف',54.07,WH],['بتوعك',54.26,INK,LIME]]);wd(c,'فلوسـك فيـن؟',335,215,WH,t,C.yr-.1,C.o1-.06);
 wd(c,'تحت البلاطـة',330,215,LIME,t,C.o4+.1,C.wr-.07);wd(c,'اكتـبلي',330,215,WH,t,C.wr-.02,C.me-.09);
 if(t>=C.o1-.02&&t<C.wr-.07){const n=t<C.o2-.05?1:t<C.o3-.05?2:t<C.o4-.05?3:4,a=[0,C.o1,C.o2,C.o3,C.o4][n],k=spr(a,t,13,7);c.save();c.translate(540,n==4?1480:1500);c.scale(k,k);c.fillStyle=isD(setAt(t)[1])?LIME:INK;c.beginPath();c.arc(0,0,74,0,7);c.fill();T(c,String(n),0,4,92,900,isD(setAt(t)[1])?INK:LIME);c.restore()}
 const note=(s,a,b,y=1650)=>{const k=eo(a,a+.35,t)*(t<b?1:0);pill(c,s,y,k,D?'rgba(8,8,16,.72)':'rgba(11,11,16,.86)',WH,31)};
 note('كل رزمة = 10 آلاف جنيه · من قفل 31-12-2025 لقفل 31-12-2026',C.jan+.6,C.q-.06);note('عيار 21 من غير مصنعية: 5,830 ← 5,595 جنيه',C.g96+.3,C.d-.07,432);note('الدولار: 47.69 ← 53.35 جنيه',C.d+.3,C.e-.07,432);note('EGX30: من 41,828 لـ 51,328 نقطة (+22.7%)',C.e2,C.k-.07,432);
 note('بلتون BTFH: من 3.42 لـ 2.04 جنيه',C.b+.3,C.x-.07);note('جلاكسو BIOC: من 63.65 لـ 316.02 جنيه',C.x+.3,C.r-.07);note('أسعار القفل الحقيقية · يوليو لديسمبر 2026',C.c+.2,C.top-.05);note('قفل 13-8: 521 جنيه · قفل 31-12: 316 جنيه',C.top+.2,C.eq-.07);note('نتيجة 100 ألف لقفل السنة، من غير عمولات',C.eq+.2,C.m-.07);
 note('عيار 21: قمة 1-3-2026 عند 7,600 جنيه (آي صاغة)',C.n76+.1,C.qrt-.06);note('من 7,600 لـ 5,595 جنيه للجرام: خسارة 26.4%',C.qrt+.2,C.z-.07,440);note('لو اشتريت جلاكسو آخر كل شهر: كسبان ولا خسران آخر السنة',C.one+.2,C.y-.07);
 if(t>C.no-.1)pill(c,'مش توصية · الأرقام من غير عمولات ومصنعية وتوزيعات',1700,spr(C.no-.1,t,11,7),LIME,INK,36)}
// ================= LIGHT
function light(t){const i=setAt(t),d=isD(i[1]);kA.color.set(i[3]);kB.color.set(i[4]);let a=d?110:45,b=d?110:45;const v=rig(t),cx=t>=C.c-.06&&t<C.los-.06?cartP(t).x:0;kA.position.set(cx-8,2.5,6);kB.position.set(cx+8,1,6);key.color.set(i[7]);let kp=i[5];key.position.set(cx-5+4*Math.sin(t*.35),17,15);key.target.position.set(cx,-3,0);key.target.updateMatrixWorld();sc.environmentIntensity=d?.75:.95;sc.environmentRotation.set(0,.5*Math.sin(t*.45)+(v[0]-cx)*.03,0);amb.intensity=d?.18:.55;E.shF.material.opacity=d?.55:.24;E.refl(i[6]);
 post.exp=1;post.bloom=d?.8:.16;post.vig=d?.5:.16;post.flash=0;
 if(t>=C.nah-.06&&t<C.g96-.06){post.bloom=.35;post.vig=.35}
 if(t>=C.lis-.05&&t<C.c-.06){a=120;b=120;kA.position.set(-7,3,2);kB.position.set(7,-2,2)}
 if(t>=C.s2&&t<C.b-.06){kA.position.set(-5,-2,5);kB.position.set(5,-2,5);kA.color.set(CORAL);kB.color.set(LIME);a=b=40+70*eo(C.s2,C.s2+.4,t)}
 if(t>=C.b60-.05&&t<C.x-.06||t>=C.los&&t<C.eq-.06){b=120+120*Math.sin(t*19)*Math.sin(t*7.3)}
 if(t>=C.wait-.02&&t<C.s-.06){kp*=.85+.3*Math.sin(t*26)*Math.exp(-(t-C.wait)*3)}
 kA.intensity=a;kB.intensity=b;key.intensity=kp;
 const[b0,b1,b2]=bm;
 if(t>=C.q-.05&&t<C.g-.06){const w=(f,x)=>lerp(5*Math.sin(t*f),x,sm(C.g-.5,C.g-.15,t));b0.set(-7,13,-3,w(2.4,2.8),FL,0,.55,GOLD);b1.set(7,13,-3,-w(2.9,-2.8),FL,0,.5,'#8affc0');b2.set(0,15,-2,w(3.5,0),FL,0,.5,'#8fa4ff')}
 else if(d){const o=t-i[0],k=sm(0,.5,o);b0.set(cx-8,14,-5,cx+1.5*Math.sin(t*.7),-6,-3,.26*k,i[3]);b1.set(cx+8,14,-5,cx-1.5*Math.sin(t*.6),-6,-3,.2*k,i[4]);const sp=t>=C.g-.06&&t<C.nah-.06||t>=C.ask-.06&&t<C.one-.06||t>=C.z-.06&&t<C.zl;b2.set(cx,15,-1,cx,FL,0,(sp?.5:.15)*k,sp?i[4]:'#aab8ff')}else for(const q of bm)q.visible=false;
 dust.visible=true;for(let j=0;j<dust.n;j++){const z=rnd(j+3);dust.put(j,cx+(rnd(j)-.5)*18+Math.sin(t*.4+j)*.8,((rnd(j+20)*20+t*(.25+.5*z))%20)-7.5,(rnd(j+40)-.6)*18,.05+z*z*.16,d?(j%4?'#ffffff':i[4]):BLUE,(d?.5:.0)*(.3+.7*Math.abs(Math.sin(t*1.1+j))))}dust.up();
 let any=false;const E0=(j,x,y,z,s,c,al)=>{any=any||al>0;emb.put(j,x,y,z,s,c,al)};
 const burst=(j,T0,L,x,y,z,sp,c1,c2,g=3)=>{const u=(t-T0)/L;if(u<0||u>1)return false;const an=rnd(j)*6.28,r=sp*(.4+rnd(j+3));E0(j,x+Math.cos(an)*r*eo(0,1,u),y+Math.sin(an)*r*eo(0,1,u)-g*u*u,z+2*rnd(j+5)*u,(.05+.1*rnd(j+8))*(1-u*.7),j%3?c1:c2,2.8*(1-u));return true};
 const fire=(b,end)=>{for(let j=0;j<160;j++){const q=6+j%4,T0=b+(9-q)*.07+.06+rnd(j)*.45,u=(t-T0)/(.5+.6*rnd(j+9));if(u<0||u>1||t>end)continue;const s=q%2?1:-1,m=T0-b-(9-q)*.07;E0(j,s*m*6.2+(rnd(j+2)-.5)*1.8+Math.sin(u*7+j)*.3,-.5+5*m-9*m*m+(rnd(j+5)-.5)+u*(2+3*rnd(j+6)),m*3+1+(rnd(j+7)-.5),(.07+.15*rnd(j+8))*(1-u*.6),j%3?'#ff8a2a':'#ffd27a',2.8*(1-u))}};
 for(let j=0;j<emb.n;j++)emb.put(j,0,-99,0,0,'#000',0);
 if(t<C.jan-.04)for(let j=0;j<70;j++)burst(j,.62,.6,0,-.2,1,4,LIME,WH,2);
 [[C.w1-.05,C.w2-.05,C.w1b,-.75,GOLD],[C.w3-.05,C.q-.05,C.w3b,-.75,LIME]].forEach(([a0,b0_,c0,x,cc])=>{if(t>=a0&&t<b0_)for(let j=0;j<90;j++)burst(j,c0-.05+.1*rnd(j+11),.7,x,-3.6,1,4.5,cc,WH)});
 if(t>=C.g-.06&&t<C.nah-.06)for(let j=0;j<120;j++)burst(j,C.cr+.18,.75,0,-1.2,1,6,GOLD,LIME);
 if(t>=C.s2-.02&&t<C.b-.06)for(let j=0;j<150;j++){const s=j%2?1:-1,T0=C.s2+rnd(j)*.8,u=(t-T0)/.8;if(u<0||u>1)continue;E0(j,s*(.2+u*2.5*rnd(j+4)),FL+.5+rnd(j+1)*5.5+u*1.6,1+rnd(j+2)*1.5,(.05+.08*rnd(j+6))*(1-u*.5),s>0?LIME:'#ff7a50',2.6*(1-u))}
 if(t>=C.b-.06&&t<C.x-.06)fire(C.b60-.08,C.x);if(t>=C.los-.06&&t<C.eq-.06)fire(C.los+.35,C.eq);
 if(t>=C.c-.06&&t<C.los-.06){const p=cartP(t),sp=Math.abs(cartP(t+.02).x-cartP(t-.02).x)+Math.abs(cartP(t+.02).y-cartP(t-.02).y),c2=t>C.fall?'#ff8a2a':LIME;if(sp>.03)for(let j=0;j<90;j++){const T0=t-rnd(j)*.35,u=(t-T0)/.35,q=cartP(T0);E0(j,q.x+(rnd(j+2)-.5)*.5,q.y+.05+u*(.6*rnd(j+3))-u*u*1.4,(j%2?.46:-.46)+(rnd(j+4)-.5)*u*1.5,(.04+.07*rnd(j+5))*(1-u),j%3?c2:WH,2.6*(1-u)*Math.min(1,sp*9))}if(t>C.top+.1&&t<C.fall)for(let j=90;j<200;j++){const pk=at_(PK_);burst(j,C.top+.14,.9,pk.x,pk.y+1.4,.5,4.5,LIME,WH,2)}}
 if(t>=C.n76-.05&&t<C.qrt-.04)for(let j=0;j<110;j++)burst(j,C.n76+.42,.8,0,-.4,2,6,GOLD,WH);
 if(t>=C.qrt&&t<C.z-.06)for(let j=0;j<90;j++)burst(j,C.qrt+.34,.5,.6,.9,1,4,'#ff8a2a',GOLD);
 if(t>=C.zl-.05&&t<C.ask-.06)for(let j=0;j<100;j++)burst(j,C.zl,.7,0,-.4,1.4,6,'#ff8a2a',GOLD);
 if(t>=C.o4&&t<C.wr-.06)for(let j=0;j<120;j++){const T0=C.o4+.25+rnd(j)*.9,u=(t-T0)/.9;if(u<0||u>1)continue;E0(j,(rnd(j+1)-.5)*2.2*(1+u),FL+1.9+u*4.5*rnd(j+3),(rnd(j+2)-.5)*2.2*(1+u),(.05+.09*rnd(j+6))*(1-u*.5),j%3?LIME:WH,2.4*(1-u)*Math.min(1,u*6))}
 if(t>=C.me)for(let j=0;j<90;j++)burst(j,C.me+.3+rnd(j+12)*.35,1.5,0,2,1,8,LIME,'#8fa4ff',2);
 emb.visible=any;emb.up()}
// ================= FRAME
const HITS=[[.62,.22],[C.jan+.48,.1],[C.w1b+.05,.12],[C.w2b+.05,.12],[C.w3b+.05,.14],[C.cr+.18,.16],[C.nah+.06,.5],[C.n96,.08],[C.n112,.12],[C.n123+.05,.18],[C.wait,.34],[C.s2+.03,.34],[C.b60,.24],[C.x5+.05,.16],[C.half,.16],[C.lis+.1,.14],[C.top+.14,.16],[C.fall+.15,.18],[C.n316+.35,.2],[C.los+.35,.14],[C.p40,.26],[C.eq+.72,.1],[C.n76+.45,.2],[C.loss+.72,.16],[C.qrt+.34,.2],[C.zl,.34],[C.ask+.05,.12],[C.when+.1,.12],[C.y+.1,.12],[C.o1+.05,.07],[C.o2+.05,.07],[C.o3+.05,.07],[C.o4+.5,.16],[C.me+.45,.12]];
const FL_=[[.62,.16],[C.nah+.04,.5],[C.wait,.3],[C.s2,.4],[C.b60,.18],[C.top+.14,.18],[C.p40,.2],[C.n76+.45,.18],[C.qrt+.34,.2],[C.zl,.3],[C.cr+.18,.16]];
const FO=[[-1,1.5,2.4],[C.jan-.04,.5,2.2],[C.w1-.05,.8,2.4],[C.q-.05,0,1.6],[C.q2-.02,.5,3],[C.g-.06,.5,2.4],[C.nah-.06,1.8,2],[C.g96-.06,.6,2.8],[C.n96-.16,.8,3.4],[C.d-.06,.6,2.8],[C.n112-.14,.8,3.4],[C.e-.06,.6,2.6],[C.n123-.1,.6,3],[C.n123+.4,0,1.2],[C.k-.06,0,1.5],[C.wait-.04,0,2],[C.s-.06,1,1.8],[C.b-.06,1.2,2.2],[C.x-.06,1,2.2],[C.x5-.05,.6,1.4],[C.r-.06,3,2.8],[C.lis-.05,.4,2],[C.c-.06,.3,2.2],[C.los-.06,1.6,2],[C.eq-.06,.8,1.6],[C.m-.06,1.8,3.6],[C.mar-.05,.4,2],[C.n76-.05,1.8,2.2],[C.qrt-.04,.5,1.8],[C.z-.06,.6,2],[C.ask-.06,.3,2],[C.one-.06,.3,1.4],[C.y-.06,1.4,2.2],[C.o4-.05,0,2],[C.wr-.06,2.2,2.2],[C.me-.08,.4,2]];
// [cut, kind 0 whip-x 1 whip-y 2 zoom 3 glitch 4 burn 5 voxel flip 6 brand slats 7 shatter, length, direction]
const TR=[[C.jan-.04,1,.3,-1],[2.12,2,.2],[C.w1-.05,0,.32,-1],[C.w2-.05,0,.3,1],[C.w3-.05,0,.3,-1],[C.q-.05,6,.58,1],[C.q2-.02,2,.2],[C.g-.06,2,.3],[C.nah-.06,2,.16],[C.g96-.06,7,.8],[C.n96-.16,2,.2],[C.d-.06,0,.32,-1],[C.n112-.14,2,.2],[C.e-.06,0,.32,-1],[C.e2-.05,2,.2],[C.n123-.1,2,.2],[C.k-.06,1,.3,1],[20.45,2,.2],[C.wait-.04,3,.24],[C.s-.06,5,.56],[C.b-.06,4,.6],[C.b60-.05,2,.18],[C.x-.06,6,.56,-1],[C.x5-.05,1,.24,-1],[C.r-.06,0,.3,1],[C.lis-.05,3,.34],[C.c-.06,2,.36],[C.aug-.05,0,.24,1],[C.fly-.04,2,.2],[C.top-.03,2,.2],[C.fall-.05,1,.24,-1],[C.los-.06,3,.34],[C.eq-.06,5,.56],[C.m-.06,2,.36],[C.mar-.05,1,.3,1],[C.n76-.05,2,.22],[C.loss-.05,0,.24,-1],[C.qrt-.04,2,.24],[C.z-.06,6,.56,1],[C.zl-.05,2,.18],[C.ask-.06,4,.56],[C.one-.06,7,.5],[C.when-.04,2,.2],[C.y-.06,5,.56],[C.yr-.14,2,.2],[C.o1-.05,0,.24,-1],[C.o2-.05,0,.24,-1],[C.o3-.05,0,.24,-1],[C.o4-.05,1,.28,-1],[C.wr-.06,2,.26],[C.me-.08,7,.7]];

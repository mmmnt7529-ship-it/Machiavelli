import {THREE,RoundedBoxGeometry,W,H,BLUE,LIME,PAPER,INK,CORAL,cl,lerp,p01,eo,ei,sm,spr,rnd,loadImgs,runs,word,disp,sun,photo,photoSun,rr,cursor,line,mat,stage,render,at,text3,ar3,face3,face2,card3,IMG} from './kit.js';
const EP=await(await fetch('ep.json')).json();await loadImgs(EP.img);
const main=document.getElementById('c'),X=main.getContext('2d');const buf=document.createElement('canvas');buf.width=W;buf.height=H;const Y=buf.getContext('2d');
const WHITE='#ffffff',mW=mat('#f7f6f1'),mL=mat('#b2f000',{envMapIntensity:.3}),mK=mat('#14141a',{roughness:.3,envMapIntensity:1}),mC=mat('#ff3a14'),mB=mat(BLUE,{roughness:.3});
const bg=(c,col)=>{c.fillStyle=col;c.fillRect(0,0,W,H)};
function glow(c,y=1700,col='rgba(33,64,255,.34)'){const g=c.createRadialGradient(W/2,y,0,W/2,y,900);g.addColorStop(0,col);g.addColorStop(1,'rgba(33,64,255,0)');c.fillStyle=g;c.fillRect(0,0,W,H)}
function mark(c,col){face2(c,W/2,150,66,col)}
const T=EP.cuts;
// ---- 1 hook
const s1=stage(.34);{s1.n=text3(mL,.3);s1.n.set('5');s1.f=face3(mW);s1.add(s1.n,s1.f)}
function sc1(c,t){bg(c,BLUE);sun(c,540,1090,lerp(0,560,spr(.0,t,8,5)),'#8093ff','#2140ff',.85);
 const d=spr(.1,t,10,5),q=eo(1.45,1.9,t);at(s1.n,540,lerp(-500,1230,d));s1.n.scale.setScalar(6.6);s1.n.rotation.set(-.12,.42-.55*eo(.1,1.6,t)+.1*Math.sin(t*1.4),(1-d)*.6);
 const hop=Math.abs(Math.sin(p01(1.5,2.0,t)*Math.PI))*90+Math.abs(Math.sin(p01(2.0,2.35,t)*Math.PI))*34;at(s1.f,lerp(540,560,1),760-hop,.6);s1.f.scale.setScalar(4.1);s1.f.rotation.set(0,-.35+.5*Math.sin(t*1.3)+q*Math.PI*2,0);s1.f.build(t,.35);
 render(c,s1);runs(c,[['خمس',700,WHITE],['شركات',300,WHITE]],540,300,92,t,0.02,1.35);runs(c,[['إنت',300,WHITE],['بتدفع',700,WHITE],['لهم',300,WHITE]],540,300,84,t,1.55);word(c,'كل يـوم',540,500,230,LIME,t,1.8,99,3.2)}
// ---- 2 the question
const s2=stage(.22);{s2.c=['milk','car','snack','kiosk','net'].map(k=>{const g=card3(k,2.7,3.9);s2.add(g);return g});s2.q=ar3('؟',mB,.2);s2.add(s2.q)}
function sc2(c,t){bg(c,PAPER);sun(c,540,1100,lerp(0,470,spr(0,t,8,6)),LIME,PAPER);
 const pk=sm(1.25,1.75,t),fl=sm(1.7,2.2,t);s2.c.forEach((g,i)=>{const k=spr(.05+i*.09,t,10,7),u=i-2,me=i==4;let x=540+u*165*k,y=1100+u*u*26+(1-k)*1100,r=-u*.13*k;let z=i*.22,s=1;
  if(me){x=lerp(x,540,pk);y=lerp(y,1080,pk);r=lerp(r,0,pk);z=lerp(z,3,pk);s=lerp(1,1.12,pk);g.rotation.y=fl*Math.PI}else{y+=pk*pk*1300;x+=u*120*pk;r+=u*.5*pk}
  at(g,x,y,z);g.rotation.z=r;g.rotation.x=(1-k)*.8;g.scale.setScalar(s)});
 const qk=spr(1.95,t,12,6);s2.q.visible=t>1.95;at(s2.q,540,1240,5.2);s2.q.scale.setScalar(Math.max(.001,6*qk*.9));s2.q.rotation.set(0,(1-qk)*2+.35*Math.sin(t*2.2),-.08);
 render(c,s2);runs(c,[['سهمها',300,INK],['زاد',700,INK],['أكتر',700,INK],['من',300,INK],['الضعف',900,BLUE]],540,520,80,t,.75,2.1);word(c,'واحـدة',540,380,210,BLUE,t,.15,2.05,3);word(c,'خمّـن مين؟',540,430,240,INK,t,2.4,99,2)}
// ---- company scenes
const DARK={bg:INK,hi:LIME,tx:WHITE,sub:'rgba(255,255,255,.6)',base:'rgba(255,255,255,.4)',dot:INK},LIGHT={bg:PAPER,hi:BLUE,tx:INK,sub:'rgba(11,11,16,.6)',base:'rgba(11,11,16,.35)',dot:'#fff'},BL={bg:BLUE,hi:LIME,tx:WHITE,sub:'rgba(255,255,255,.75)',base:'rgba(255,255,255,.5)',dot:BLUE};
function company(o){const s=stage(o.th==LIGHT?.16:.35,1.5);s.n=text3(o.m,.26);s.add(s.n);const v=Math.abs(o.v),h=o.th;
 return(c,t)=>{bg(c,h.bg);if(h==DARK)glow(c);const r=lerp(0,365,spr(.05,t,9,6));sun(c,540+34,850-26,r*1.05,h==LIGHT?LIME:h==BL?'#8093ff':'#2140ff',h.bg,.95*cl(t*4));photoSun(c,o.im,540,850,r,1.28-.045*t,o.fx,o.fy);
  runs(c,o.q,540,262,70,t,.1);word(c,o.name,540,412,170,h.hi,t,.95,99,o.mx||2.6);
  const a=o.at||1.75,k=spr(a,t,11,6);s.n.visible=t>a;const cu=v*eo(a,a+.75,t);s.n.set((o.v<0?'-':o.v>0?'+':'')+(o.dec?cu.toFixed(o.dec):Math.round(cu))+'%');
  at(s.n,540,1200,2.4);s.n.scale.setScalar(Math.max(.001,2.5*k));s.n.rotation.set(-.1,(1-k)*-1.2+.16*Math.sin(t*1.7),o.v<0?-.07:o.v>0?.05:0);render(c,s);
  line(c,o.s,96,1370,888,150,sm(a-.35,a+1.25,t),o.lc||h.hi,{base:h.base,dot:h.dot});runs(c,[['من',300,h.sub],['31-12-2025',700,h.sub],['لحد',300,h.sub],['24-12-2026',700,h.sub]],540,1590,38,t,a+.2)}}
const C=EP.co;
const sc3=company({s:'JUFO',v:0,m:mW,th:BL,im:'milk',fx:.5,fy:.55,q:[['كوباية',300,WHITE],['اللبن',700,WHITE],['الصبح؟',300,WHITE]],name:'جهينـة',lc:'#ffffff'}),
 sc4=company({s:'GBCO',v:-30.6,dec:1,m:mC,th:DARK,im:'car',fx:.05,fy:.6,q:[['زحمة',300,WHITE],['العربيات؟',700,WHITE]],name:'جي بي كورب',lc:CORAL}),
 sc5=company({s:'EFID',v:20.8,dec:1,m:mB,th:LIGHT,im:'snack',fx:.75,fy:.5,q:[['المولتو',700,INK],['اللي',300,INK],['في',300,INK],['إيدك؟',700,INK]],name:'إيديتـا'}),
 sc6=company({s:'FWRY',v:11.5,dec:1,m:mL,th:BL,im:'kiosk',fx:.5,fy:.72,q:[['فاتورة',700,WHITE],['من',300,WHITE],['الكشك؟',700,WHITE]],name:'فـوري'});
// ---- 7 reveal
const s7=stage(.4,2);{s7.n=text3(mL,.32);s7.add(s7.n);s7.f=face3(mW);s7.add(s7.f)}
function sc7(c,t){bg(c,INK);glow(c,1500);const A=3;
 if(t<A){const r=lerp(0,400,spr(.75,t,8,6));photoSun(c,'night',540,960,r,1.25-.03*t,.35,.5);
  runs(c,[['فاضل',300,WHITE],['واحدة…',700,WHITE]],540,300,84,t,.05,1.0);runs(c,[['بتدفع',700,WHITE],['لها',300,WHITE]],540,300,84,t,1.25,2.75);word(c,'حتى وإنت نايـم',540,480,190,LIME,t,1.5,2.75,2.4)}
 else{const u=t-A,b=sm(.1,.8,u),r=lerp(400,420,b);photoSun(c,'te',540,lerp(960,870,b),r*(1+.12*Math.exp(-u*6)),1.35-.05*u,lerp(.45,.86,eo(0,1.6,u)),.5);
  if(b>0){c.save();c.lineWidth=10;c.strokeStyle=LIME;c.beginPath();c.arc(540,870,r+22,-1.57,-1.57+6.284*eo(.4,1.4,u));c.stroke();c.restore()}
  word(c,'المصرية',540,300,170,WHITE,u,.35);word(c,'للاتصـالات',540,452,150,WHITE,u,.5,99,2.2);
  const a=1.5,k=spr(a,u,10,5);s7.n.visible=u>a;s7.f.visible=false;s7.n.set('+'+Math.round(120*eo(a,a+1.1,u))+'%');at(s7.n,540,1215,2.6);s7.n.scale.setScalar(Math.max(.001,2.75*k));s7.n.rotation.set(-.12,(1-k)*-2+.2*Math.sin(u*1.8),.05);
  render(c,s7);line(c,'ETEL',96,1370,888,170,sm(a-.3,a+1.4,u),LIME,{base:DARK.base,dot:INK,lw:12});runs(c,[['من',300,DARK.sub],['31-12-2025',700,DARK.sub],['لحد',300,DARK.sub],['24-12-2026',700,DARK.sub]],540,1610,38,u,a+.2)}}
// ---- 8 board
const s8=stage(.2,-1.2);const BD=[['المصرية للاتصالات',220,mL],['إيديتا',121,mB],['فوري',112,mB],['جهينة',100,mK],['جي بي كورب',69,mC]];{s8.b=BD.map(([n,v,m])=>{const q=new THREE.Mesh(new RoundedBoxGeometry(1.4,1,1.1,4,.06),m);q.castShadow=q.receiveShadow=true;s8.add(q);return q})}
function sc8(c,t){bg(c,PAPER);sun(c,540,880,lerp(0,470,spr(0,t,8,6)),LIME,PAPER,.8);runs(c,[['100',900,INK],['ألف',700,INK],['في',300,INK],['أول',300,INK],['السنة…',300,INK]],540,300,76,t,.05);runs(c,[['بقوا',300,INK],['كام؟',900,BLUE]],540,420,92,t,.55);
 const base=1395,X0=i=>924-i*192;s8.b.forEach((q,i)=>{const k=spr(.7+i*.16,t,8,6),h=Math.max(.05,BD[i][1]*3.6/100*k);q.scale.set(1,h,1);at(q,X0(i),base-h*50,0);q.rotation.y=.0});s8.cam.position.y=1.2;s8.cam.lookAt(0,0,0);s8.cam.position.x=lerp(-3,1.5,sm(0,4.5,t));s8.cam.lookAt(0,0,0);render(c,s8);
 const v=new THREE.Vector3();BD.forEach(([n,val],i)=>{const k=spr(.7+i*.16,t,8,6),a=cl((t-.8-i*.16)*4);if(a<=0)return;const P=(x,y,z)=>{v.set(x,y,z).project(s8.cam);return[(v.x+1)*540,(1-v.y)*960]};const h=val*3.6/100*k,b=s8.b[i].position;const[tx,ty]=P(b.x,b.y+h/2,.55),[bx,by]=P(b.x,b.y-h/2,.55);
  c.save();c.globalAlpha=a;c.textAlign='center';c.direction='rtl';c.fillStyle=INK;c.font=`900 ${i==0?84:64}px Alx`;c.fillText(Math.round(val*cl(k)),tx,ty-(i==0?70:62));c.font='700 32px Alx';c.fillText('ألف',tx,ty-22);c.font='700 34px Alx';n.split(' ').length>1&&i==0?(c.fillText('المصرية',bx,by+48),c.fillText('للاتصالات',bx,by+88)):i==4?(c.fillText('جي بي',bx,by+48),c.fillText('كورب',bx,by+88)):c.fillText(n,bx,by+48);c.restore()});
 runs(c,[['فرق',300,LIGHT.sub],['السعر',300,LIGHT.sub],['بس،',300,LIGHT.sub],['من',300,LIGHT.sub],['غير',300,LIGHT.sub],['التوزيعات.',300,LIGHT.sub],['مش',700,LIGHT.sub],['توصية',700,LIGHT.sub]],540,1590,38,t,1.2)}
// ---- 9 twist : product ≠ stock
const s9=stage(.5);{const g=new THREE.Group(),b=(w,h,x,y,r)=>{const m=new THREE.Mesh(new RoundedBoxGeometry(w,h,.7,4,.09),mC);m.position.set(x,y,0);m.rotation.z=r;m.castShadow=m.receiveShadow=true;g.add(m);return m};s9.a=b(4,.85,0,.75,0);s9.b=b(4,.85,0,-.75,0);s9.c=b(.8,4.2,0,0,-.5);s9.g=g;s9.add(g)}
function sc9(c,t){bg(c,INK);glow(c,1000,'rgba(33,64,255,.5)');runs(c,[['إنك',300,WHITE],['تحب',700,WHITE]],540,330,84,t,.35);word(c,'المنتـج',540,515,240,WHITE,t,.65,99,2.6);
 const k=spr(1.35,t,10,6),k2=spr(1.5,t,10,6),k3=spr(1.95,t,13,6);s9.a.position.x=lerp(-16,0,k);s9.b.position.x=lerp(16,0,k2);s9.c.position.y=lerp(16,0,k3);s9.c.scale.y=1;at(s9.g,540,840,1);const sh=t>2.05?Math.exp(-(t-2.05)*7)*Math.sin((t-2.05)*50)*.09:0;s9.g.rotation.set(-.15,.35*Math.sin(t*1.3)+sh,sh);render(c,s9);
 runs(c,[['غير',700,WHITE],['إنك',300,WHITE],['تشتري',300,WHITE]],540,1250,84,t,2.1);word(c,'السهـم',540,1455,260,LIME,t,2.35,99,3)}
// ---- 10 comment + signature
const s10=stage(.26);{s10.f=face3(mK);s10.add(s10.f)}
function sc10(c,t){bg(c,PAPER);const L=EP.end-T[9];sun(c,540,1120,lerp(0,370,spr(.9,t,8,6)),LIME,PAPER);word(c,'بتدفع لمـين؟',540,360,200,INK,t,.05,99,2);
 const k=spr(.4,t,10,7);if(k>0){c.save();c.translate(540,560);c.scale(k,k);rr(c,-440,-66,880,142,71);c.fillStyle=INK;c.fill();rr(c,-440,-72,880,136,68);c.fillStyle='#fff';c.fill();c.lineWidth=6;c.strokeStyle=INK;c.stroke();c.beginPath();c.arc(-374,-4,46,0,7);c.fillStyle=LIME;c.fill();c.beginPath();c.moveTo(-374,18);c.lineTo(-374,-24);c.moveTo(-392,-7);c.lineTo(-374,-25);c.lineTo(-356,-7);c.lineWidth=8;c.lineCap=c.lineJoin='round';c.stroke();face2(c,376,-4,88,INK);
  const s='اكتب اسم شركة في الكومنتات',n=Math.floor(p01(.8,2.0,t)*s.length);c.direction='rtl';c.textAlign='right';c.textBaseline='middle';c.font='700 41px Alx';c.fillStyle=INK;const w=s.slice(0,n);c.fillText(w,310,0);if(t%.6<.35||n<s.length){c.fillStyle=BLUE;c.fillRect(310-c.measureText(w).width-14,-32,6,60)}c.restore();
  const m=eo(1.9,2.4,t),pr=Math.sin(p01(2.45,2.65,t)*Math.PI);if(t>1.9)cursor(c,lerp(700,176,m),lerp(1500,566,m),3.6,pr)}
 runs(c,[['والأكتر',300,INK],['تكرارًا:',300,INK],['الحلقة',700,INK],['الجاية',700,BLUE]],540,745,56,t,2.7);
 s10.f.build(t,1.0);at(s10.f,540,1120,1);s10.f.scale.setScalar(5.6);s10.f.rotation.set(0,.4*Math.sin(t*1.25-1.2)+Math.PI*2*(1-eo(1,2.6,t)),0);render(c,s10);
 word(c,'ميكـافيلي',540,1570,165,BLUE,t,2.2,99,3);runs(c,[['محتوى',300,LIGHT.sub],['تعليمي،',300,LIGHT.sub],['مش',700,LIGHT.sub],['توصية',700,LIGHT.sub],['بيع',300,LIGHT.sub],['أو',300,LIGHT.sub],['شراء',300,LIGHT.sub]],540,1668,32,t,2.6);
 const e=ei(L-.3,L,t);if(e>0){c.fillStyle=BLUE;c.beginPath();c.arc(540,1120,e*1500,0,7);c.fill()}}
const SC=[sc1,sc2,sc3,sc4,sc5,sc6,sc7,sc8,sc9,sc10],MK=[WHITE,INK,WHITE,WHITE,INK,WHITE,WHITE,INK,WHITE,INK];
const TR=['wipe','circ','wipeL','circ','wipe','up','circ','wipeL','wipe'],D=.36;
function one(c,i,T0){c.save();SC[i](c,T0-T[i]);mark(c,MK[i]);c.restore()}
window.draw=t=>{let i=T.findLastIndex(x=>t>=x-D/2);i=Math.max(0,i);const d=t-T[i];if(i>0&&d<D/2){one(X,i-1,t);const k=sm(-D/2,D/2,d);one(Y,i,t);X.save();const m=TR[i-1];X.beginPath();
  if(m=='circ')X.arc(540,i==6?960:900,k*1250,0,7);else if(m=='up')X.rect(0,H*(1-k),W,H);else{const s=m=='wipe'?1:-1,q=k*(W+260);X.save();if(s<0){X.translate(W,0);X.scale(-1,1)}X.moveTo(W+300,-10);X.lineTo(W+130-q,-10);X.lineTo(W-q,H+10);X.lineTo(W+300,H+10);X.restore()}X.closePath();X.clip();X.drawImage(buf,0,0);X.restore()}else one(X,i,t)};
window.grab=(t,q)=>{draw(t);return main.toDataURL('image/jpeg',q)};window.info={end:EP.end};window.ready=true;

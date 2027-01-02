// Machiavelli brand kit: colours, type, kashida, sun, voxel face, 3D digits, photos
import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
export {THREE,RoundedBoxGeometry};
export const W=1080,H=1920,BLUE='#2140ff',LIME='#d2ff2b',PAPER='#f2f2ec',INK='#0b0b10',CORAL='#ff5a36';
export const cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),lerp=(a,b,k)=>a+(b-a)*k,p01=(a,b,t)=>cl((t-a)/(b-a));
export const eo=(a,b,t)=>1-Math.pow(1-p01(a,b,t),4),ei=(a,b,t)=>Math.pow(p01(a,b,t),3),sm=(a,b,t)=>{const x=p01(a,b,t);return x*x*x*(x*(6*x-15)+10)};
export const spr=(t0,t,f=11,d=6.5)=>{const x=t-t0;return x<=0?0:1-Math.exp(-d*x)*(Math.cos(f*x)+d/f*Math.sin(f*x))};
export const rnd=s=>{let x=Math.sin(s*127.1+311.7)*43758.5453;return x-Math.floor(x)};
export const SH=await(await fetch('shapes.json')).json(),SER=await(await fetch('series.json')).json();
for(const w of[300,700,900])await Promise.all([document.fonts.load(`${w} 40px Alx`,'اب'),document.fonts.load(`${w} 40px Alx`,'12')]);
export const IMG={};export async function loadImgs(m){await Promise.all(Object.entries(m).map(([k,u])=>new Promise((r,j)=>{const i=new Image();i.onload=()=>{IMG[k]=i;r()};i.onerror=()=>j(u);i.src=u})))}
// ---------- 2D type
export function runs(c,parts,cx,y,px,t,a,b=99,gap=.26){ // parts [[word,weight,col]] : each word rises from behind a mask
 if(t<a||t>b+.4)return;c.save();c.direction='rtl';c.textAlign='right';c.textBaseline='alphabetic';
 const f=w=>`${w} ${px}px Alx`,ws=parts.map(p=>{c.font=f(p[1]);return c.measureText(p[0]).width}),tot=ws.reduce((p,q)=>p+q,0)+gap*px*(parts.length-1);
 let s=Math.min(1,960/tot),x=cx+tot*s/2;
 parts.forEach((p,i)=>{const k=eo(a+i*.1,a+i*.1+.5,t),o=ei(b+i*.03,b+.3+i*.03,t);c.save();c.beginPath();c.rect(x-ws[i]*s-px*.3,y-px*1.15*s,ws[i]*s+px*.6,px*1.72*s);c.clip();
  c.translate(x,y+(1-k)*px*1.5-o*px*1.7);c.scale(s,s);c.font=f(p[1]);c.fillStyle=p[2];c.fillText(p[0],0,0);c.restore();x-=(ws[i]+gap*px)*s});c.restore()}
const P2={};function gp(k){return P2[k]??=SH[k].g.map(g=>{const p=new Path2D();let o=0;for(const c of g.c){if(c[0]=='M'){if(o)p.closePath();o=1;p.moveTo(c[1],-c[2])}else if(c[0]=='L')p.lineTo(c[1],-c[2]);else if(c[0]=='Q')p.quadraticCurveTo(c[1],-c[2],c[3],-c[4]);else p.bezierCurveTo(c[1],-c[2],c[3],-c[4],c[5],-c[6])}p.closePath();return p})}
// display word; its tatweel stretches: st = length multiplier (0 = closed)
export function disp(c,s,cx,y,px,col,o={}){const d=SH['lz:'+s],P=gp('lz:'+s);const st=o.st??1,k=o.k??1,out=o.out??0;if(k<=0||out>=1)return;
 let w=0;for(const g of d.g)w+=g.a*(g.t?st:1);const S=px*Math.min(1,(o.mw||980)/(w*px));c.save();
 c.beginPath();c.rect(0,y-S*1.25,W,S*1.85);c.clip();c.translate(cx-w*S/2,y+(1-k)*S*1.6-out*S*1.9);if(o.rot)c.rotate(o.rot);c.scale(S,S);c.fillStyle=col;let x=0;
 d.g.forEach((g,i)=>{c.save();if(g.t){c.translate(x,0);c.scale(st,1);c.translate(-g.x,0)}else c.translate(x-g.x,0);c.fill(P[i]);c.restore();x+=g.a*(g.t?st:1)});c.restore()}
export const word=(c,s,cx,y,px,col,t,a,b=99,mx=2.2,o={})=>{if(t<a||t>b+.35)return;disp(c,s,cx,y,px,col,{k:eo(a,a+.45,t),st:lerp(.15,mx,spr(a+.22,t,8,6)),out:ei(b,b+.3,t),...o})};
export function sun(c,x,y,r,a,b,al=1){if(r<=0)return;const g=c.createLinearGradient(0,y-r,0,y+r);g.addColorStop(0,a);g.addColorStop(1,b);c.save();c.globalAlpha=al;c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.restore()}
export function photo(c,im,x,y,w,h,z=1,fx=.5,fy=.5){const i=IMG[im],s=Math.max(w/i.width,h/i.height)*z,dw=i.width*s,dh=i.height*s;c.drawImage(i,x-w/2-(dw-w)*fx,y-h/2-(dh-h)*fy,dw,dh)}
export function photoSun(c,im,x,y,r,z,fx,fy){if(r<=1)return;c.save();c.beginPath();c.arc(x,y,r,0,7);c.clip();photo(c,im,x,y,r*2,r*2,z,fx,fy);const g=c.createLinearGradient(0,y,0,y+r);g.addColorStop(0,'rgba(0,0,0,0)');g.addColorStop(1,'rgba(0,0,0,.45)');c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);c.restore()}
export function rr(c,x,y,w,h,r){c.beginPath();c.roundRect(x,y,w,h,Math.max(0,Math.min(r,w/2,h/2)))}
export function cursor(c,x,y,s,press=0){c.save();c.translate(x,y);c.scale(s*(1-.15*press),s*(1-.15*press));c.beginPath();for(const[i,j]of[[0,0],[0,27],[6.5,21],[11,31],[16,29],[11.5,19],[20,19]])c.lineTo(i,j);c.closePath();c.fillStyle='#0b0b10';c.strokeStyle='#fff';c.lineWidth=2.4;c.lineJoin='round';c.stroke();c.fill();c.restore()}
// real price line, from the first session of the year to the last close
export function line(c,s,x,y,w,h,k,col,o={}){if(k<=0)return;const v=SER[s],lo=Math.min(...v,1),hi=Math.max(...v,1),n=v.length-1,m=k*n,Y=q=>y+h-(q-lo)/(hi-lo)*h;
 c.save();c.lineJoin=c.lineCap='round';c.setLineDash([4,16]);c.strokeStyle=o.base||'rgba(255,255,255,.45)';c.lineWidth=4;c.beginPath();c.moveTo(x,Y(1));c.lineTo(x+w*cl(k*1.5),Y(1));c.stroke();c.setLineDash([]);
 c.beginPath();let ex,ey;for(let i=0;i<=m;i++){ex=x+w*i/n;ey=Y(v[i]);c.lineTo(ex,ey)}const i=Math.floor(m);if(i<n){ex=x+w*m/n;ey=Y(lerp(v[i],v[i+1],m-i));c.lineTo(ex,ey)}
 c.strokeStyle=col;c.lineWidth=o.lw||10;c.stroke();c.lineTo(ex,y+h+30);c.lineTo(x,y+h+30);const g=c.createLinearGradient(0,y,0,y+h+30);g.addColorStop(0,col+'55');g.addColorStop(1,col+'00');c.fillStyle=g;c.fill();
 c.fillStyle=o.dot||'#fff';c.beginPath();c.arc(ex,ey,15,0,7);c.fill();c.lineWidth=7;c.strokeStyle=col;c.stroke();c.restore()}
// ---------- 3D  (1 unit = 100 px on the z=0 plane, origin = canvas centre)
export const R=new THREE.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});R.setSize(W,H);R.shadowMap.enabled=true;R.shadowMap.type=THREE.VSMShadowMap;R.toneMapping=THREE.NoToneMapping;
const pm=new THREE.PMREMGenerator(R),ENV=pm.fromScene(new RoomEnvironment(),.04).texture;
export const mat=(c,o={})=>new THREE.MeshStandardMaterial({color:c,roughness:.42,metalness:0,envMapIntensity:.3,...o});
export function stage(shadow=.3,wall=-1.6){const s=new THREE.Scene();s.environment=ENV;const cam=new THREE.PerspectiveCamera(30,W/H,.1,200);cam.position.z=9.6/Math.tan(Math.PI/12);
 const l=new THREE.DirectionalLight('#fff',1.15);l.position.set(-5,8,17);l.castShadow=true;l.shadow.mapSize.set(1024,1024);const q=l.shadow.camera;q.left=-9;q.right=9;q.top=12;q.bottom=-12;q.far=60;l.shadow.radius=14;l.shadow.blurSamples=20;l.shadow.bias=-.0006;s.add(l);s.add(new THREE.AmbientLight('#fff',.5));
 const w=new THREE.Mesh(new THREE.PlaneGeometry(60,60),new THREE.ShadowMaterial({opacity:shadow}));w.position.z=wall;w.receiveShadow=true;s.add(w);s.cam=cam;s.wall=w;return s}
export function render(c,s){R.render(s,s.cam);c.drawImage(R.domElement,0,0)}
const px2=(x,y)=>[(x-W/2)/100,(H/2-y)/100];export const at=(o,x,y,z=0)=>{const[a,b]=px2(x,y);o.position.set(a,b,z);return o};
const GEO={};function geo(k,i,dep){return GEO[k+i+dep]??=(()=>{const sp=new THREE.ShapePath();let cu;for(const c of SH[k].g[i].c){if(c[0]=='M')sp.moveTo(c[1],c[2]);else if(c[0]=='L')sp.lineTo(c[1],c[2]);else if(c[0]=='Q')sp.quadraticCurveTo(c[1],c[2],c[3],c[4]);else sp.bezierCurveTo(...c.slice(1))}
 const a=q=>THREE.ShapeUtils.area(q.getPoints()),big=sp.subPaths.reduce((p,q)=>Math.abs(a(q))>Math.abs(a(p))?q:p);const g=new THREE.ExtrudeGeometry(sp.toShapes(a(big)>0),{depth:dep,bevelEnabled:true,bevelThickness:.028,bevelSize:.014,bevelSegments:3,curveSegments:8});g.translate(0,0,-dep/2);return g})()}
// text3: digits "+120%" with one mesh per character, centred on its own origin
export function text3(m,dep=.24){const g=new THREE.Group();g.ch=[];g.set=(s,size=1)=>{if(g.cur==s)return;g.cur=s;for(const q of g.ch)g.remove(q);g.ch=[];let x=0;const A=[...s].map(ch=>{const k='ax:'+ch,w=SH[k].w*.95;const r=[k,x,w];x+=w;return r});
  A.forEach(([k,xx,w])=>{const p=new THREE.Group(),me=new THREE.Mesh(geo(k,0,dep),m);me.castShadow=me.receiveShadow=true;const e=SH[k].g.length;for(let i=1;i<e;i++){const m2=new THREE.Mesh(geo(k,i,dep),m);m2.castShadow=true;m2.position.x=-w/2;p.add(m2)}me.position.x=-w/2;p.add(me);p.children.forEach(q=>q.position.y=-.36);p.position.x=xx+w/2-x/2;g.add(p);g.ch.push(p)});g.w=x};return g}
export function ar3(s,m,dep=.22){const k='lz:'+s,g=new THREE.Group(),d=SH[k];g.ch=d.g.map((q,i)=>{const me=new THREE.Mesh(geo(k,i,dep),m);me.castShadow=me.receiveShadow=true;me.position.x=-d.w/2;g.add(me);return me});return g}
const FACE=`....####.....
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
const VOX=[];FACE.forEach((r,j)=>[...r].forEach((q,i)=>{if(q=='#')VOX.push([(i-6)/21,(10-j)/21])}));
export function face3(m,h=1){const n=VOX.length,me=new THREE.InstancedMesh(new RoundedBoxGeometry(1/20.9,1/20.9,.17,2,.0035),m,n),d=new THREE.Object3D(),g=new THREE.Group();me.castShadow=me.receiveShadow=true;me.frustumCulled=false;g.add(me);
 g.build=(t,a=0,mode=1)=>{ // voxels fly in and lock into the face
  VOX.forEach(([x,y],i)=>{const t0=a+.45*rnd(i)+.25*(.5-y),k=mode?eo(t0,t0+.65,t):1,u=1-k;d.position.set(x+u*(rnd(i+9)-.5)*2.6,y+u*(rnd(i+33)-.5)*2.6,u*(1+rnd(i+77)*2));d.rotation.set(u*6*rnd(i+5),u*6*rnd(i+6),0);const s=cl(k*3);d.scale.set(s,s,s||.001);d.updateMatrix();me.setMatrixAt(i,d.matrix)});me.instanceMatrix.needsUpdate=true};g.build(9);g.scale.setScalar(h);return g}
export function face2(c,x,y,h,col){c.fillStyle=col;const s=h/21;c.beginPath();for(const[i,j]of VOX)c.rect(x+i*h-s/2,y-j*h-s/2,s*1.04,s*1.04);c.fill()}
export function card3(im,w,h){const cv=document.createElement('canvas');cv.width=640;cv.height=Math.round(640*h/w);const c=cv.getContext('2d');rr(c,0,0,cv.width,cv.height,56);c.clip();photo(c,im,320,cv.height/2,640,cv.height);const t=new THREE.CanvasTexture(cv);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;
 const g=new THREE.Group(),b=new THREE.Mesh(new RoundedBoxGeometry(w+.22,h+.22,.16,4,.08),mat('#fff'));b.castShadow=true;const f=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:t,transparent:true}));f.position.z=.085;g.add(b,f);return g}

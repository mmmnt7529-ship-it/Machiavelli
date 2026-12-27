import * as THREE from 'three';import {W,H,V,face,GOLD,cl,lerp} from './lib.js';
// Logo lock-up → distance fields, so black glossy drops can melt into the letters and back into the phone / cards.
const S=2,w=W/S,h=H/S;
export const LOGO=V?{cy:780,px:204,fy:470,fh:370,l1:870,l2:1085,px2:160,r:1.2}:{cy:490,px:166,fy:484,fh:262,r:1};
export function drawLogo(c,part='all',col='#17181b'){// crisp vector version
 c.save();c.font=`${LOGO.px}px CairoB`;c.direction='rtl';c.textBaseline='alphabetic';c.textAlign='right';c.fillStyle=col;
 if(V){c.textAlign='center';if(part!='face'&&part!='l2')c.fillText('ميكافيلي',W/2,LOGO.l1);c.font=`${LOGO.px2}px CairoB`;if(part!='face'&&part!='l1')c.fillText('البورصة',W/2,LOGO.l2)}else if(part!='face')c.fillText('ميكافيلي البورصة',LOGO.tx,LOGO.cy+54);
 if(part!='text'&&part!='l1'&&part!='l2')face(c,LOGO.fx,LOGO.fy,LOGO.fh,col);c.restore()}
export function layout(c){c.font=`${LOGO.px}px CairoB`;const tw=c.measureText('ميكافيلي البورصة').width,fw=262*13/21,gap=54,tot=tw+gap+fw;const x1=W/2+tot/2;LOGO.fx=x1-fw/2;LOGO.tx=x1-fw-gap;LOGO.tw=tw;LOGO.x0=LOGO.tx-tw;LOGO.sx=LOGO.x0+tw/2;LOGO.sy=LOGO.cy+178;LOGO.sl=tw*.86;if(V){LOGO.fx=W/2;LOGO.sx=W/2;LOGO.sy=1200;LOGO.sl=740}}
function edt1(f,n,d,v,z){let k=0;v[0]=0;z[0]=-1e20;z[1]=1e20;for(let q=1;q<n;q++){let s;do{const r=v[k];s=(f[q]-f[r]+q*q-r*r)/(q-r)/2}while(s<=z[k]&&--k>-1);k++;v[k]=q;z[k]=s;z[k+1]=1e20}k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const r=v[k];d[q]=f[r]+(q-r)*(q-r)}}
function edt(g){const m=Math.max(w,h),f=new Float64Array(m),d=new Float64Array(m),v=new Int32Array(m),z=new Float64Array(m+1);for(let x=0;x<w;x++){for(let y=0;y<h;y++)f[y]=g[y*w+x];edt1(f,h,d,v,z);for(let y=0;y<h;y++)g[y*w+x]=d[y]}for(let y=0;y<h;y++){for(let x=0;x<w;x++)f[x]=g[y*w+x];edt1(f,w,d,v,z);for(let x=0;x<w;x++)g[y*w+x]=d[x]}return g}
function sdf(a){const o=new Float64Array(w*h),i=new Float64Array(w*h);for(let k=0;k<w*h;k++){const v=a[k];o[k]=v>=1?0:v<=0?1e20:Math.max(0,.5-v)**2;i[k]=v>=1?1e20:v<=0?0:Math.max(0,v-.5)**2}edt(o);edt(i);const r=new Float32Array(w*h);for(let k=0;k<w*h;k++)r[k]=(Math.sqrt(o[k])-Math.sqrt(i[k]))*S;return r}
export class Goo{
 constructor(renderer){this.r=renderer;
  const cv=new OffscreenCanvas(w,h),c=cv.getContext('2d',{willReadFrequently:true});const m=document.createElement('canvas').getContext('2d');layout(m);c.scale(1/S,1/S);
  const grab=()=>{const d=c.getImageData(0,0,w,h).data,a=new Float32Array(w*h);for(let k=0;k<w*h;k++)a[k]=d[k*4+3]/255;return a};
  drawLogo(c,'face','#000');const F=grab();const masks=[F];this.cx=[LOGO.fx];this.cy=[V?LOGO.fy:LOGO.cy+4];this.hw=[80*LOGO.r];
  for(const part of V?['l1','l2']:['text']){c.clearRect(0,0,W,H);drawLogo(c,part,'#000');const T=grab();const lab=new Int32Array(w*h),comps=[];let n=0;
  for(let s=0;s<w*h;s++)if(T[s]>.3&&!lab[s]){n++;const st=[s];lab[s]=n;let a=1e9,b=-1,cnt=0;while(st.length){const q=st.pop(),x=q%w;cnt++;a=Math.min(a,x);b=Math.max(b,x);for(const e of[1,-1,w,-w,w+1,w-1,-w+1,-w-1]){const p=q+e;if(p>=0&&p<w*h&&T[p]>.02&&!lab[p]){lab[p]=n;st.push(p)}}}comps.push({id:n,a,b,x:(a+b)/2,cnt})}
  const big=comps.filter(q=>q.cnt>900&&q.b-q.a>20).sort((p,q)=>q.x-p.x);const own={};comps.forEach(q=>{let best=0,bd=1e9;big.forEach((g,i)=>{const d=q.x>=g.a&&q.x<=g.b?0:Math.min(Math.abs(q.x-g.a),Math.abs(q.x-g.b));const e=d+(q===g?-1:0);if(e<bd){bd=e;best=i}});own[q.id]=best});
  big.forEach((g,i)=>{const a=new Float32Array(w*h);for(let k=0;k<w*h;k++)if(lab[k]&&own[lab[k]]==i)a[k]=T[k];masks.push(a);this.cx.push(g.x*S);this.cy.push(V?(part=='l1'?LOGO.l1-70:LOGO.l2-58):LOGO.cy+4);this.hw.push((g.b-g.a)*S/2)})}
  this.groups=this.cx;this.n=masks.length;
  const f=masks.map(sdf);const mk=(o)=>{const d=new Float32Array(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)for(let j=0;j<4;j++)d[((h-1-y)*w+x)*4+j]=f[o+j]?f[o+j][y*w+x]:9999;const h16=new Uint16Array(d.length);for(let k=0;k<d.length;k++)h16[k]=THREE.DataUtils.toHalfFloat(d[k]);const t=new THREE.DataTexture(h16,w,h,THREE.RGBAFormat,THREE.HalfFloatType);t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t};
  const A=mk(0),B=mk(4);
  this.u={A:{value:A},B:{value:B},box:{value:[...Array(8)].map(()=>new THREE.Vector4(-3000,-3000,10,10))},rad:{value:new Float32Array(8)},k:{value:new Float32Array(8)},off:{value:[...Array(8)].map(()=>new THREE.Vector2())},g:{value:20},flat_:{value:0},alpha:{value:1},pm:{value:0},pbox:{value:new THREE.Vector4(960,540,210,430)},prad:{value:64},R:{value:20},tint:{value:new THREE.Vector3(.085,.088,.1)}};
  this.scene=new THREE.Scene();this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
  this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),new THREE.ShaderMaterial({uniforms:this.u,transparent:true,depthTest:false,blending:THREE.NoBlending,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`precision highp float;varying vec2 v;uniform sampler2D A,B;uniform vec4 box[8];uniform float rad[8];uniform float k[8];uniform vec2 off[8];uniform float g,flat_,alpha,pm,prad,R;uniform vec4 pbox;uniform vec3 tint;
  float rb(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
  float sm(float a,float b,float s){float h=max(s-abs(a-b),0.)/s;return min(a,b)-h*h*s*.25;}
  vec2 uvp(vec2 p){return vec2(p.x/${W}.,1.-p.y/${H}.);}
  float el(int i,vec2 p){float c=rb(p-box[i].xy,box[i].zw,rad[i]);if(k[i]<.001)return c;vec2 q=uvp(p-off[i]);vec4 a=i<4?texture2D(A,q):texture2D(B,q);int j=i<4?i:i-4;float l=j==0?a.x:j==1?a.y:j==2?a.z:a.w;return mix(c,l,k[i]);}
  float F(vec2 p){float d=el(0,p);for(int i=1;i<8;i++)d=sm(d,el(i,p),g);if(pm>.001)d=mix(d,rb(p-pbox.xy,pbox.zw,prad),pm);return d;}
  void main(){vec2 p=vec2(v.x*${W}.,(1.-v.y)*${H}.);float d=F(p);float e=1.2;vec2 gr=vec2(F(p+vec2(e,0.))-d,F(p+vec2(0.,e))-d)/e;gr/=max(length(gr),.6);
   float x=clamp(-d/R,0.,1.);float s=1.-x;vec3 N=normalize(vec3(gr.x*s,-gr.y*s,sqrt(max(1.-s*s,.02))));
   vec3 L=normalize(vec3(-.35,.75,.62));float sp=pow(max(dot(reflect(-L,N),vec3(0,0,1)),0.),26.);float sky=smoothstep(.35,.95,N.y);float rim=smoothstep(.55,1.,s);
   vec3 gl=tint+vec3(.95,.97,1.)*(sp*.75+sky*.34)+vec3(.30,.32,.37)*rim*.55;vec3 fl=vec3(.0902,.0941,.1059);vec3 col=mix(gl,fl,flat_);
   float a=clamp(.5-d,0.,1.);float sh=(1.-flat_)*.20*smoothstep(34.,-14.,F(p-vec2(0.,22.)));float A_=a+(1.-a)*sh;gl_FragColor=vec4(col*a,A_)*alpha;}`})))}
 draw(ctx){this.r.setViewport(0,0,W,H);this.r.setScissorTest(false);this.r.setClearColor(0,0);this.r.clear();const cs=this.r.outputColorSpace;this.r.render(this.scene,this.cam);ctx.drawImage(this.r.domElement,0,0)}
}
// gold swoosh: a curve that ends like a rising chart, with an arrow head
export function swoosh(c,a,b,o={}){const s=o.s||1,cx=o.cx??W/2,cy=o.cy??LOGO.cy+175,L=(o.len||980)*s;if(b<=a)return;
 const P=u=>{const x=(u-.5)*L;return[cx+x,cy+(Math.sin(u*Math.PI)*74-u*40+4)*s]};c.save();c.fillStyle=o.col||GOLD;c.beginPath();const N=70,up=[],dn=[];
 for(let i=0;i<=N;i++){const u=lerp(a,b,i/N),[x,y]=P(u),[x2,y2]=P(u+.001),l=Math.hypot(x2-x,y2-y),nx=-(y2-y)/l,ny=(x2-x)/l,th=(4+15*Math.sin(Math.min(1,u*1.15+.05)*Math.PI*.62))*s*Math.min(1,(b-a)*8);up.push([x+nx*th,y+ny*th]);dn.push([x-nx*th,y-ny*th])}
 [...up,...dn.reverse()].forEach((q,i)=>i?c.lineTo(...q):c.moveTo(...q));c.closePath();c.fill();const[ex,ey]=P(b);
 const hk=o.head??cl((b-.9)*10);if(hk>.01){const[qx,qy]=P(b-.01),an=Math.atan2(ey-qy,ex-qx);c.translate(ex,ey);c.rotate(an);c.scale(hk*s,hk*s);c.lineJoin='round';c.lineWidth=12;c.strokeStyle=c.fillStyle;c.beginPath();c.moveTo(38,0);c.lineTo(-22,-38);c.lineTo(-6,0);c.lineTo(-22,38);c.closePath();c.fill();c.stroke()}else{c.beginPath();c.arc(ex,ey,Math.max(9*s,(4+15*Math.sin(Math.min(1,b*1.15+.05)*Math.PI*.62))*s*Math.min(1,(b-a)*8)),0,7);c.fill()}
 c.restore()}

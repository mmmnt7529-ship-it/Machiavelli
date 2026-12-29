"""Grade, flow-interpolate to 60 fps and brand type. comp.py out.mp4 i0 i1 | comp.py s t1 t2 ..."""
import sys,os,math,json,glob,subprocess
sys.path.insert(0,'cv')
import numpy as np,cv2
from PIL import Image,ImageDraw,ImageFont,ImageFilter
DIR=os.environ.get('DIR','f');cv2.setNumThreads(1);W,H=1080,1920;FACE=json.load(open('vox.json'))
LIME=(210,255,43);BLUE=(33,64,255);INK=(11,11,16);WHT=(255,255,255);CORAL=(255,90,54)
SH=dict(A1=(0,2.25,15),A2=(2.2,4.4,15),A3=(4.35,6.5,15),A4=(6.43,10.0,30),B=(9.97,17.2,15),C1=(17.16,20.6,20),C2=(20.5,23.7,20),E=(38.0,47.65,24),F=(47.55,53.0,15),H=(60.65,65.7,15))
cl=lambda x,a=0,b=1:max(a,min(b,x));sm=lambda x:cl(x)**2*(3-2*cl(x));ez=lambda t,a,d:sm((t-a)/d)
# (start,end,shot,time map,zoom(t)->(z,cx,cy),dim)
CUT=[(0,2.23,'A1',lambda t:t,None),(2.23,4.35,'A2',lambda t:t,None),(4.35,6.43,'A3',lambda t:t,None),(6.43,9.9,'A4',lambda t:t,None),(9.9,17.16,'B',lambda t:max(t,9.97),None),(17.16,20.52,'C1',lambda t:t,None),(20.52,23.62,'C2',lambda t:t,None),
(23.62,30.88,'B',lambda t:13.3+(t-23.62)*.12,'calc'),(30.88,34.2,'A4',lambda t:min(9.95,9.2+(t-30.88)*.25),lambda t:(1+.42*ez(t,31.2,1.8)+.06*ez(t,33.05,.18),.12,.62)),(34.2,37.95,'A1',lambda t:1.9-(t-34.2)*.45,lambda t:(1.12-.02*(t-34.2),.5,.4)),
(37.95,47.55,'E',lambda t:max(t,38.),None),(47.55,52.93,'F',lambda t:t,None),(52.93,57.55,'C2',lambda t:20.5+min(3.15,(t-52.93)*(.18 if t<54.4 else .18)+max(0,t-54.4)*.95),None),(57.55,60.68,'C2',lambda t:max(20.55,23.6-3.05*ez(t,57.55,1.5)),lambda t:(1+.05*ez(t,57.6,3),.5,.5)),(60.68,67.6,'H',lambda t:min(65.65,t),lambda t:(1+.07*ez(t,65,2.6),.5,.42))]
IM={};FL={}
def load(s,k):
    n=len(glob.glob(f'{DIR}/{s}/????.png')) if (s,'n') not in IM else IM[s,'n'];IM[s,'n']=n;k=cl(k,1,max(1,n))
    if(s,k)not in IM:
        if len(IM)>60:
            for q in [q for q in IM if q[1]!='n'][:20]:IM.pop(q)
        IM[s,k]=cv2.imread(f'{DIR}/{s}/{k:04d}.png')
    return IM[s,k]
DIS=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
def flow(s,k):
    if(s,k)not in FL:
        if len(FL)>24:FL.clear()
        a,b=[cv2.cvtColor(load(s,q),cv2.COLOR_BGR2GRAY) for q in(k,k+1)];FL[s,k]=(DIS.calc(a,b,None),DIS.calc(b,a,None))
    return FL[s,k]
def plate(s,t):
    a,_,fps=SH[s];f=(t-a)*fps+1;k=int(math.floor(f+1e-6));u=f-k;A=load(s,k)
    if u<.02 or load(s,k+1) is A:return A
    B=load(s,k+1);h,w=A.shape[:2];F,G=flow(s,k);y,x=np.mgrid[0:h,0:w].astype('f')
    # backward warp to the in-between instant; trust each side by its flow consistency
    a_=cv2.remap(A,x-u*F[...,0],y-u*F[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype('f');b_=cv2.remap(B,x-(1-u)*G[...,0],y-(1-u)*G[...,1],cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype('f')
    # where the two flows disagree (covered/uncovered areas) fade to a plain cross-blend, softly: no torn patches
    if (s,k,'w') not in FL:
        def bad(P,Q):
            Q=cv2.remap(Q,x+P[...,0],y+P[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);e=np.linalg.norm(P+Q,axis=2);return np.clip((e-1.5-.05*np.linalg.norm(P,axis=2))/3,0,1).astype('f')
        FL[s,k,'w']=cv2.GaussianBlur(cv2.dilate(np.maximum(bad(F,G),bad(G,F)),np.ones((7,7))),(0,0),5)[...,None]
    w=FL[s,k,'w'];m=a_*(1-u)+b_*u;m=m*(1-w)+(A.astype('f')*(1-u)+B.astype('f')*u)*w
    return np.clip(m,0,255).astype('u1')
yy,xx=np.mgrid[0:H,0:W].astype('f');VG=(1-.40*np.clip(((xx/W-.5)**2*1.5+(yy/H-.5)**2*1.7),0,1)**.9)[...,None].astype('f')
rng=np.random.default_rng(1);GR=[cv2.resize(rng.normal(0,2.6,(H,W)).astype('f'),(W,H))[...,None] for _ in range(4)]
CV=np.arange(256,dtype='f')/255;CV=np.clip((CV-.03)*1.14,0,1);CV=CV*.62+(CV*CV*(3-2*CV))*.38;CV=(CV*255).astype('f')
def grade(im,z,cx,cy,dx,dy,i,fl,dim):
    h,w=im.shape[:2];s=max(W/w,H/h)*z;M=np.array([[s,0,W*cx-cx*w*s*1+dx],[0,s,H*cy-cy*h*s+dy]],'f')
    big=cv2.warpAffine(im,M,(W,H),flags=cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_REPLICATE)
    if dim:big=cv2.resize(cv2.GaussianBlur(cv2.resize(big,(270,480)),(0,0),9),(W,H),interpolation=cv2.INTER_CUBIC)
    a=big.astype('f')
    if not dim:a+= .75*(a-cv2.GaussianBlur(a,(0,0),1.7))
    sml=cv2.resize(big,(270,480),interpolation=cv2.INTER_AREA).astype('f');hi=np.clip(sml-196,0,None)*1.9
    b=sum(cv2.GaussianBlur(hi,(0,0),r)*q for r,q in((3,.45),(10,.5),(30,.6)));b=np.clip(cv2.resize(b,(W,H),interpolation=cv2.INTER_CUBIC),0,225)
    a=255-(255-np.clip(a,0,255))*(1-b/255);a=CV[np.clip(a,0,255).astype('u1')];g=a.mean(2,keepdims=True);a=(g+(a-g)*1.2)*VG
    if dim:a*=.42
    return np.clip(a+GR[i%4]+fl*255,0,255).astype('u1')[...,::-1]
# ---- type
FC={}
def F(f,s):
    if(f,s)not in FC:FC[f,s]=ImageFont.truetype(f,s,layout_engine=ImageFont.Layout.RAQM)
    return FC[f,s]
import re
def runs(t):return [r for r in re.findall(LT+r"(?:[ ]*"+LT+r")*|[^0-9A-Za-z.,+×÷=%·\-]+",t)]
LT=r"[0-9A-Za-z.,+×÷=%·\-]+"
PC={}
def lab(txt,size,fg,bg=None,font='lz.ttf',pad=None,rad=None,num=.82,flat=False):
    k=(txt,size,fg,bg,font,flat)
    if k in PC:return PC[k]
    pad=pad or(int(size*.32),int(size*.13));P=[]
    for r in runs(txt):
        nm=bool(re.match(LT,r));f=F('alex.ttf',int(size*num)) if nm else F(font,size);kw={} if nm else dict(direction='rtl',language='ar');core=r.strip();G=size*.24;P.append((core,f,kw,(f.getlength(core,**kw) if core else 0),(len(r)-len(r.lstrip()))*G if core else G,(len(r)-len(r.rstrip()))*G if core else 0))
    w=int(sum(p[3]+p[4]+p[5] for p in P));asc=int(size*1.02);h=int(size*1.36);im=Image.new('RGBA',(w+2*pad[0]+80,h+2*pad[1]+80));d=ImageDraw.Draw(im);R=rad or int(size*.24)
    def draw(col,dy=0):
        x=40+pad[0]+w
        for c,f,kw,l,lead,trail in P:
            x-=lead+l
            if c:d.text((x,40+pad[1]+asc+dy),c,font=f,fill=col,anchor='ls',**kw)
            x-=trail
    if flat:draw(fg);PC[k]=im;return im
    if bg:d.rounded_rectangle((44,50,im.width-44,im.height-34),R,fill=(0,0,0,150))
    else:draw((0,0,0,235),4)
    im=im.filter(ImageFilter.GaussianBlur(9 if bg else 11));d=ImageDraw.Draw(im)
    if not bg:draw((0,0,0,150),3);im=im.filter(ImageFilter.GaussianBlur(2));d=ImageDraw.Draw(im)
    if bg:d.rounded_rectangle((40,40,im.width-40,im.height-40),R,fill=bg)
    draw(fg)
    if len(PC)>900:PC.clear()
    PC[k]=im;return im
def spr(t,a,o=None):
    u=t-a;v=0 if u<=0 else 1-math.exp(-10*u)*math.cos(15*u)
    if o is not None and t>o:v*=max(0,1-((t-o)/.14)**2)
    return v
def put(im,p,x,y,s=1,al=1,rot=0):
    if s<.02 or al<.02:return
    if rot:p=p.rotate(rot,Image.BICUBIC,expand=True)
    w,h=max(1,p.width*s),max(1,p.height*s)
    x0,y0=x-w/2,y-h/2;ix,iy=math.floor(x0),math.floor(y0);q=p.transform((int(w)+3,int(h)+3),Image.AFFINE,(1/s,0,-(x0-ix)/s,0,1/s,-(y0-iy)/s),Image.BICUBIC) if s>=.75 else p.resize((int(w),int(h)),Image.LANCZOS)
    if al<1:q.putalpha(q.getchannel('A').point(lambda v:int(v*al)))
    im.paste(q,(ix,iy),q)
def logo(d,cx,cy,h,c=WHT):
    s=h/21
    for i,j in FACE:d.rectangle((cx+i*s-s/2,cy-j*s-s/2,cx+i*s+s/2,cy-j*s+s/2),fill=c)
def card(w,h,bg,r=44):
    k=('card',w,h,bg)
    if k not in PC:
        im=Image.new('RGBA',(w+80,h+80));d=ImageDraw.Draw(im);d.rounded_rectangle((44,56,w+36,h+52),r,fill=(0,0,0,170));im=im.filter(ImageFilter.GaussianBlur(13));ImageDraw.Draw(im).rounded_rectangle((40,40,w+40,h+40),r,fill=bg);PC[k]=im
    return PC[k]
def fmt(v,d):return f'{v:.{d}f}'
def type_(im,t):
    P=lambda txt,size,fg,bg,x,y,a,o,rot=0,**k:(a<=t<o+.14) and put(im,lab(txt,size,fg,bg,**k),x,y+3*math.sin(t*1.7+x),spr(t,a,o),1,rot)
    note=lambda txt,a,o:(a<=t<o) and put(im,lab(txt,31,(238,238,244),(11,11,16,175),'axa.ttf',(22,10)),540,205,1,cl((t-a)/.25)*cl((o-t)/.2))
    c=540
    def P2(top,ts,ta,main,ms,ma,fg,bg,x,y,o,rot=0):P(top,ts,WHT,None,x,y-.81*ms-.78*ts,ta,o);P(main,ms,fg,bg,x,y,ma,o,rot)
    P2('سهم بـ',110,-.4,'29 قرش',165,.62,INK,LIME,c,1580,2.1)
    P2('وسهم بـ',110,2.25,'299 جنيه',165,2.62,WHT,BLUE,c,455,4.25)
    P2('مين فيهم',115,4.38,'الأرخـص؟',185,4.85,INK,LIME,c,440,6.35)
    P2('لو قلت أبو',95,6.45,'29 قرش',130,6.8,INK,LIME,c,405,8.2)
    P2('الميـزان ليه',100,8.3,'رأي تانـي',145,8.68,WHT,BLUE,c,420,9.8)
    P('المطورون العـرب',118,INK,LIME,c,1440,10.1,12.95);P('قفل النهارده على 29 قرش',74,WHT,None,c,1585,11.4,12.95)
    P('ممفيس للأدويـة',118,WHT,BLUE,c,1440,13.72,17.05);P('وقفل على 299 جنيه',74,WHT,None,c,1585,15.05,17.05)
    note('إقفال الثلاثاء 29-12-2026 · TradingView',10.1,17.1)
    P('متقسمة على حوالي',74,WHT,INK,c,1385,17.75,20.42)
    if 19.0<=t<20.56:v=24*ez(t,19.0,.55);P(f'{round(v)} مليـار سهم',138,INK,LIME,c,1560,19.0,20.42)
    P('والتانـي على حوالي',74,WHT,INK,c,1385,20.6,23.5)
    if 21.8<=t<23.66:v=23*ez(t,21.8,.5);P(f'{round(v)} مليـون سهم',138,WHT,BLUE,c,1560,21.8,23.5)
    note('عدد الأسهم من رأس المال المنشور ÷ القيمة الاسمية',17.3,23.5)
    # calculator
    P('السعـر × عدد الأسهم',98,INK,LIME,c,400,23.95,30.75)
    for a,y,bg,n1,e1,v,v0,v1,b in((25.2,740,(242,242,236),'المطورون العرب','0.292 × 23.9 مليار',6.98,25.9,26.45,INK),(27.5,1170,BLUE,'ممفيس للأدوية','298.99 × 22.75 مليون',6.80,28.1,29.0,WHT)):
        s=spr(t,a,30.75)
        if s>.02:
            put(im,card(900,380,bg),540,y,s);put(im,lab(n1,66,b,flat=True),540,y-125,s);put(im,lab(e1,54,b,flat=True),540,y-25,s*spr(t,a+.2))
            if t>=v0:put(im,lab(fmt(v*ez(t,v0,v1-v0),2)+' مليار جنيه',94,INK,LIME),540,y+98,s*spr(t,v0))
    # verdict
    P('الشركة أم 29 قرش',92,WHT,None,c,262,30.98,34.1);P('هي الأغلـى',185,WHT,CORAL,c,520,33.02,34.1,rot=-4)
    if 31.6<=t<34.3:s=spr(t,31.7,34.1);put(im,lab('6.98 مليار',78,INK,LIME),245,1690,s);put(im,lab('6.80 مليار',62,WHT,BLUE),900,1290,s)
    # what if 299
    P('ده بقـروش',165,INK,LIME,c,1560,34.5,35.25);P('تخيل لو وصل',92,WHT,None,c,1400,35.35,37.85)
    if 35.6<=t<38.0:
        v=.292*(298.99/.292)**ez(t,35.7,1.2);P((fmt(v,2) if v<100 else fmt(v,0))+' جنيه',150,WHT,BLUE,c,1570,35.6,37.85)
    # towers
    P('تخيـل معايا',110,WHT,None,c,330,38.05,39.9)
    if 40.2<=t<42.55:v=7.15*ez(t,40.2,1.9);P(fmt(v,2)+' تريليون جنيه',104,INK,LIME,c,1520,40.2,42.4)
    P('لو السهم وصل 299',70,WHT,INK,c,1380,40.3,42.4)
    if t>=44.1:P('الشركة لوحدها',54,WHT,None,775,190,44.15,47.45);P('7.15 تريليون',70,INK,LIME,775,290,44.25,47.45)
    P('كل شركات البورصة',58,WHT,None,300,765,44.4,47.45)
    if 45.9<=t<47.65:v=4.04*ez(t,45.6,.5);P(fmt(v,2)+' تريليون',74,WHT,BLUE,300,875,45.9,47.45)
    note('القيمة السوقية: أموال الغد + جريدة المال · 29-12-2026',44.9,47.4) if 0 else None
    P('إقفال 29-12-2026 · المصدر أموال الغد وجريدة المال',30,(238,238,244),(11,11,16,175),c,1590,44.6,47.45,font='axa.ttf')
    # ten coins
    P('من كل 10 أسهم',104,WHT,None,c,330,48.5,52.8);P('اتداولوا النهارده',84,WHT,None,c,450,48.9,52.8)
    P('حوالي 7 منهم',118,INK,LIME,c,1450,50.1,52.8);P('أقل من جنيـه',118,WHT,BLUE,c,1640,51.55,52.8)
    note('محسوبة من بيانات TradingView · 29-12-2026',48.6,52.8)
    # lesson
    P('سعر السهم بيقولك',80,WHT,INK,c,1365,53.05,55.85);P('اتقطعت كام حتـة',122,INK,LIME,c,1545,54.35,55.85)
    P('غاليـة',150,WHT,CORAL,770,1410,56.55,57.5,rot=-5);P('ولا رخيصـة؟',140,INK,LIME,400,1590,56.92,57.5,rot=4)
    P('الشركة كلها بكـام؟',108,INK,LIME,c,1400,57.95,60.55);P('وبتكسـب كام؟',108,WHT,BLUE,c,1605,59.3,60.55)
    # comment + brand
    P('محفظتك فيها كام',84,WHT,INK,c,1385,60.85,63.4);P('سهم بقـروش؟',124,INK,LIME,c,1560,61.65,62.38)
    if 62.4<=t<63.55:
        s=spr(t,62.42,63.4);put(im,card(820,130,WHT,64),540,1550,s);n=int(cl((t-62.75)/.45)*13);tx='اكتبلي الرقم 👇'[:n].replace('👇','').strip()
        if tx and s>.8:p=lab(tx,66,INK,flat=True);put(im,p,880-p.width/2,1550,1)
    P('ميكافيلـي',175,INK,LIME,c,1575,63.55,99);P('محتوى معلوماتي · مش توصيـة',56,WHT,INK,c,1735,64.75,99)
HIT=[(2.23,.5),(4.35,.35),(8.55,1.),(17.76,.6),(33.1,1.),(42.12,.8),(46.1,.8),(51.62,.45),(57.95,.5),(63.55,.8)]
CUTS=[c[0] for c in CUT[1:]]
def frame(i):
    t=i/60
    for a,b,s,m,z in CUT:
        if t<b:break
    q=m(t);zz=z(t) if callable(z) else(1,.5,.5);hx=hy=fl=0;zz=list(zz);dim=z=='calc'
    for a,g in HIT:
        if 0<=t-a<.7:e=g*math.exp(-8*(t-a));zz[0]*=1+.04*e;hx+=11*e*math.sin((t-a)*68);hy+=14*e*math.cos((t-a)*59);fl+=.12*max(0,e-.55*g)
    # zoom-punch into every cut
    for c_ in CUTS:
        if -.10<=t-c_<0:zz[0]*=1+.22*((t-c_+.10)/.10)**2
        elif 0<=t-c_<.28:zz[0]*=1+.13*math.exp(-13*(t-c_))
    P=plate(s,q);im=grade(P,*zz,hx,hy,i,fl,dim)
    k=min((abs(t-c_) for c_ in CUTS));mv=next((c_ for c_ in CUTS if -.10<=t-c_<.12),None)
    if mv:  # radial blur through the cut
        a=im.astype('f');w=1-abs(t-mv)/.12;acc=a.copy()
        for j in range(1,19):
            zf=1+.0093*w*j;acc+=cv2.warpAffine(a,np.array([[zf,0,W/2*(1-zf)],[0,zf,H/2*(1-zf)]],'f'),(W,H),borderMode=cv2.BORDER_REPLICATE)
        im=np.clip(acc/19,0,255).astype('u1')
    im=Image.fromarray(np.ascontiguousarray(im));logo(ImageDraw.Draw(im),W/2,112,56);type_(im,t)
    if t>67.1:im=Image.blend(im,Image.new('RGB',(W,H)),cl((t-67.1)/.35))
    return im
if __name__=='__main__':
    if sys.argv[1]=='s':
        for t in sys.argv[2:]:frame(int(float(t)*60)).save(f'c/{float(t):05.2f}.png')
    else:
        p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','60','-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-preset','fast','-crf','12','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',sys.argv[1]],stdin=subprocess.PIPE)
        for i in range(int(sys.argv[2]),int(sys.argv[3])):p.stdin.write(frame(i).tobytes())
        p.stdin.close();sys.exit(p.wait())

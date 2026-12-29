"""Grade + bloom + brand type over the Cycles frames -> 1080x1920@60. python3 post.py src out.mp4 [still_t...]"""
import sys,os,math,json,subprocess,numpy as np
from PIL import Image,ImageDraw,ImageFont,ImageFilter
SRC,OUT=sys.argv[1:3];ST=[float(x) for x in sys.argv[3:]];W,H=1080,1920;N=150
AN=json.load(open('anch.json'));FACE=json.load(open('vox.json'))
LIME=(210,255,43);BLUE=(33,64,255);INK=(11,11,16)
F=lambda f,s:ImageFont.truetype(f,s,layout_engine=ImageFont.Layout.RAQM)
def pill(txt,size,fg,bg,font='lz.ttf',pad=(46,16)):
    f=F(font,size);b=f.getbbox(txt,direction='rtl',language='ar');w,h=b[2]-b[0]+2*pad[0],b[3]-b[1]+2*pad[1]
    im=Image.new('RGBA',(w+60,h+60));d=ImageDraw.Draw(im)
    if bg:
        d.rounded_rectangle((34,38,34+w-8,38+h-4),28,fill=(0,0,0,110));im=im.filter(ImageFilter.GaussianBlur(9));d=ImageDraw.Draw(im);d.rounded_rectangle((30,30,30+w,30+h),28,fill=bg)
    else:
        d.text((30+pad[0]-b[0],34+pad[1]-b[1]),txt,font=f,fill=(0,0,0,210),direction='rtl',language='ar');im=im.filter(ImageFilter.GaussianBlur(10));d=ImageDraw.Draw(im)
    d.text((30+pad[0]-b[0],30+pad[1]-b[1]),txt,font=f,fill=fg,direction='rtl',language='ar');return im
P={'a':pill('مين فيهم',112,(255,255,255),None),'b':pill('الأرخـص؟',150,INK,LIME),'c':pill('الميـزان ليه',104,(255,255,255),None),'d':pill('رأي تانـي',146,(255,255,255),BLUE),'l':pill('جنيه',50,INK,LIME,pad=(26,10)),'r':pill('جنيه',50,INK,LIME,pad=(26,10)),'n':pill('إقفال 29-12 · المطورون العرب / ممفيس للأدوية',30,(235,235,240),(11,11,16,150),'axa.ttf',(24,12))}
cl=lambda x:max(0,min(1,x))
def spr(t,a):
    u=t-a
    return 0 if u<=0 else 1-math.exp(-9*u)*math.cos(15*u)
def put(im,k,x,y,s,al=1):
    if s<=.01 or al<=0:return
    p=P[k];p=p.resize((max(1,int(p.width*s)),max(1,int(p.height*s))),Image.LANCZOS)
    if al<1:p=p.copy();p.putalpha(p.getchannel('A').point(lambda v:int(v*al)))
    im.alpha_composite(p,(0,0)) if False else im.paste(p,(int(x-p.width/2),int(y-p.height/2)),p)
def logo(d,cx,cy,h):
    s=h/21
    for i,j in FACE:d.rectangle((cx+i*s-s/2,cy-j*s-s/2,cx+i*s+s/2,cy-j*s+s/2),fill=(255,255,255))
yy,xx=np.mgrid[0:H,0:W];VG=(1-.42*np.clip(((xx/W-.5)**2*1.5+(yy/H-.5)**2*1.7),0,1)**.9)[...,None].astype('f');C={}
def base(k):
    if k in C:return C[k]
    im=Image.open(f'{SRC}/{k:04d}.png').convert('RGB').resize((W,H),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6,70,2));a=np.asarray(im,'f')/255
    hi=np.clip(a-.72,0,1)*1.7;sm=Image.fromarray((np.clip(hi,0,1)*255).astype('u1')).resize((270,480),Image.BILINEAR);bl=sum(np.asarray(sm.filter(ImageFilter.GaussianBlur(r)).resize((W,H),Image.BICUBIC),'f')/255*w for r,w in((4,.5),(16,.6),(45,.6)))
    a=1-(1-a)*(1-np.clip(bl,0,.9));a=np.clip((a-.035)*1.12,0,1);a=a*(1-.35)+(a*a*(3-2*a))*.35;g=a.mean(2,keepdims=True);a=np.clip(g+(a-g)*1.16,0,1)*VG
    if len(C)>3:C.clear()
    C[k]=a;return a
rng=np.random.default_rng(1);G=[rng.normal(0,.011,(H,W,1)).astype('f') for _ in range(5)]
def frame(i):
    t=i/60;f=min(N,t*30+1);k=int(f);u=f-k;a=base(k)
    hit=math.exp(-7*(t-2.15)) if t>=2.15 else 0
    z=1+.035*hit;dx=9*hit*math.sin(t*70);dy=12*hit*math.cos(t*61)
    im=Image.fromarray((np.clip(a+G[i%5]+.10*hit*(hit>.45),0,1)*255).astype('u1'))
    if hit>.02:im=im.transform((W,H),Image.AFFINE,(1/z,0,W/2-W/2/z+dx,0,1/z,H/2-H/2/z+dy),Image.BICUBIC)
    A=np.array(AN[str(k)])*(1-u)+np.array(AN[str(min(N,k+1))])*u
    d=ImageDraw.Draw(im);logo(d,W/2,112,58)
    o=1-cl((t-2.0)/.15)
    put(im,'a',W/2+40,1436,spr(t,-.4),o);put(im,'b',W/2+40,1592,spr(t,.12),o)
    put(im,'c',W/2+60,1450,spr(t,2.85));put(im,'d',W/2+60,1600,spr(t,2.95))
    e=cl((t-2.6)/.3);put(im,'l',max(170,A[0]),A[1]+0,e);put(im,'r',min(W-170,A[2]),A[3],e)
    return im
if ST:
    for t in ST:frame(int(t*60)).save(f'st_{t}.png')
else:
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r','60','-i','-','-c:v','libx264','-preset','slow','-crf','15','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709',OUT],stdin=subprocess.PIPE)
    for i in range(300):p.stdin.write(frame(i).tobytes())
    p.stdin.close();p.wait()

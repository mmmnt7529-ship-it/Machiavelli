from scipy.ndimage import uniform_filter1d
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;import json;C=json.load(open('ep03.json'))['T'];D=C['end'];N=int(D*SR);rg=np.random.default_rng(7)
mus=np.zeros((N,2));fx=np.zeros((N,2));bt=np.zeros((N,2))
def T(d):return np.arange(int(d*SR))/SR
def put(b,t,s,g=1,p=0):
    i=int(t*SR)
    if i>=N:return
    s=s[:N-i];b[i:i+len(s),0]+=s*g*np.cos((p+1)*np.pi/4)*1.2;b[i:i+len(s),1]+=s*g*np.sin((p+1)*np.pi/4)*1.2
def flt(x,k,f):return sosfilt(butter(2,f,k,fs=SR,output='sos'),x)
f0=lambda m:440*2**((m-69)/12)
def fade(s,a=.004,r=.02):
    n=int(a*SR);m=int(r*SR);s=s.copy();s[:n]*=np.linspace(0,1,n);s[-m:]*=np.linspace(1,0,m);return s
# ---- instruments
def pluck(m,d=1.3,br=.5):   # oud-like string
    f=f0(m);L=int(SR/f);b=flt(rg.uniform(-1,1,L),'lowpass',5200);n=int(d*SR);o=np.zeros(n);b=b.copy();
    for i in range(0,n,L):
        k=min(L,n-i);o[i:i+k]=b[:k];b=.996*(br*b+(1-br)*np.roll(b,1))
    return fade(flt(o,'highpass',90),.001,.1)
def pad(ms,d):
    t=T(d);o=0
    for m in ms:
        for dt in(-.06,.0,.07):
            f=f0(m+dt);o=o+sum(np.sin(2*np.pi*f*h*t+rg.uniform(0,6))/h**1.7 for h in(1,2,3,4))
    e=np.minimum(1,t/.7)*np.minimum(1,(d-t)/.9);return o*e/len(ms)/3
def dum():t=T(.42);return np.sin(2*np.pi*(62*t+38*(1-np.exp(-t*28))/28*2.2))*np.exp(-t*9)+.25*flt(rg.normal(0,1,len(t)),'lowpass',900)*np.exp(-t*70)
def tak():t=T(.16);return flt(rg.normal(0,1,len(t)),'bandpass',[1900,5200])*np.exp(-t*52)*1.1+.5*np.sin(2*np.pi*760*t)*np.exp(-t*60)
def ka():return tak()*.55
def shk():t=T(.07);return flt(rg.normal(0,1,len(t)),'highpass',7000)*np.exp(-t*60)
def kick():t=T(.3);return np.sin(2*np.pi*(46*t+9*(1-np.exp(-t*34))))*np.exp(-t*11)

def clap():t=T(.22);return flt(rg.normal(0,1,len(t)),'bandpass',[1100,4200])*(np.exp(-t*30)+.6*np.exp(-np.abs(t-.012)*400)+.5*np.exp(-np.abs(t-.024)*400))
def hat():t=T(.05);return flt(rg.normal(0,1,len(t)),'highpass',8000)*np.exp(-t*90)
def sub(m,d):t=T(d);f=f0(m);return fade(np.tanh(1.6*(np.sin(2*np.pi*f*t)+.3*np.sin(4*np.pi*f*t)))*np.exp(-t*2.2),.004,.04)
def stab(ms,d=.34):
    t=T(d);o=0
    for m in ms:
        for dt in(-.08,.08):
            f=f0(m+dt);o=o+sum(np.sin(2*np.pi*f*h*t)/h for h in range(1,9))
    return flt(o/len(ms)/2,'lowpass',2600)*np.exp(-t*9)
# ---- sfx
def whoosh(d=.6,lo=300,hi=5000,up=True):
    n=int(d*SR);x=rg.normal(0,1,n);o=np.zeros(n);K=14;t=np.arange(n)/n
    for i in range(K):
        u=(i+.5)/K;f=lo*(hi/lo)**(u if up else 1-u);o+=flt(x,'bandpass',[f*.75,min(f*1.35,20000)])*np.exp(-((t-u)*K/1.5)**2)
    return o*np.sin(np.pi*t)**.8*1.2
def pop(f=500,d=.12):t=T(d);return np.sin(2*np.pi*(f*t+f*.9*(1-np.exp(-t*40))/40))*np.exp(-t*34)
def tick():t=T(.035);return flt(rg.normal(0,1,len(t)),'bandpass',[1800,6500])*np.exp(-t*190)+.3*np.sin(2*np.pi*1500*t)*np.exp(-t*220)
def bell(m,d=1.4):t=T(d);f=f0(m);return sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*k) for r,a,k in((1,1,3.4),(2,.45,5),(3.01,.22,8),(5.4,.1,14)))
def thud(d=.5,f=70):t=T(d);return np.sin(2*np.pi*(f*t+f*.05*(1-np.exp(-t*30))))*np.exp(-t*10)+.5*flt(rg.normal(0,1,len(t)),'lowpass',700)*np.exp(-t*26)
def coin():t=T(.3);f=rg.uniform(3300,3900);return sum(np.sin(2*np.pi*f*r*t)*np.exp(-t*k)*a for r,k,a in((1,24,1),(1.51,30,.6),(2.27,40,.4)))
def rip(d=.4):n=int(d*SR);t=np.arange(n)/n;return flt(rg.normal(0,1,n)*(rg.uniform(0,1,n)>.6),'bandpass',[900,6000])*np.sin(np.pi*t)*np.linspace(.5,1.3,n)
def drop():t=T(.35);return np.sin(2*np.pi*np.cumsum(900*np.exp(-t*6)+140)/SR)*np.sin(np.pi*np.minimum(1,t/.35))

B=.5;END=D;q=lambda k:C[k]
CH=[[50,57,62,65],[46,53,58,62],[43,50,58,62],[45,52,57,61]]
R=[74,None,77,76,74,None,69,72,74,None,None,69,70,69,67,None]
def mode(t):
    for k,o,m in (('B',-.1,1),('C',-.1,2),('D',.6,-1),('F',-.1,1),('G',-.2,0),('G3',0,1),('J',-.2,3),('J2',0,-1),('K',-.2,3),('L',-.2,0),('L4',0,3)):
        if t<q(k)+o:return m
    return -1
for b0 in np.arange(0,END-.6,B/2):
    k=int(round(b0/(B/2)));ch=CH[int(b0//2)%4];M=mode(b0)
    if M<0:continue
    if M==0:
        if k%4==0:put(bt,b0,dum(),.5);put(bt,b0+.19,dum(),.3)
        continue
    if k%2==0:put(bt,b0,kick(),.75)
    if M>1 and k%4==2:put(bt,b0,clap(),.38)
    if M>1:put(bt,b0+.125,hat(),.14,.3)
    if 'D-TKD-T-'[k%8]!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}['D-TKD-T-'[k%8]](),.3,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.42),.5)
    if M>1 and k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.13,.25)
    m=R[k%16]
    if m:put(mus,b0,pluck(m-(12 if k//16%2 else 0),1,.55),.3,-.25)

put(mus,q('C')-.1,pad([38,50,53,57],q('D')-q('C')+.2),.22);put(mus,q('J')-.1,pad([50,57,62,65],q('J2')-q('J')+.2),.22)
put(mus,q('L4'),stab([50,57,62,65,69],1.4),.25);put(mus,q('L4'),sub(38,1.1),.45)
p=lambda *a,**k:put(fx,*a,**k)
# rocket engine: rumble + hiss, dies at C
L=q('C')+.1;n=int(L*SR);t=np.arange(n)/SR;ns=rg.normal(0,1,n);eng=flt(ns,'lowpass',160)*3+flt(ns,'bandpass',[400,2600])*(.25+.5*t/L);eng*=np.interp(t,[0,.08,.6,L-.45,L],[.2,1,.6,.62,0])*(1+.25*np.sin(2*np.pi*23*t));p(0,eng,.16)
p(0,thud(.9,42),1.3);p(.0,whoosh(.7,250,7000),.45)
def sw(d,f1,f2):
    n=int(d*SR);return np.sin(2*np.pi*np.cumsum(np.geomspace(f1,f2,n))/SR)*np.sin(np.pi*np.linspace(0,1,n)).clip(0)**.6
p(.1,sw(1.2,300,1200),.08)
p(q('B')-.1,whoosh(.5,300,7000),.35);p(q('B')+.2,pop(420),.35);p(q('B2')+.16,tick(),1.2);p(q('B2')+.17,thud(.25,110),.8);[p(q('B2')+.18+i*.05,coin(),.16,-.4+i*.15) for i in range(6)]
[p(q('C')+x,thud(.12,90),.7*(1-x)) for x in(0,.13,.3)];p(q('C')+.2,pop(240,.2),.5)
p(q('C2'),sw(q('D')+.1-q('C2'),1500,260),.2);p(q('D')-.75,whoosh(.85,300,5000),.45)
h=q('D')+.14;p(h,thud(1.2,38),1.9);p(h,rip(.5),.6);[p(h+.03+i*.05,tick(),.7,rg.uniform(-.7,.7)) for i in range(9)];p(q('D2'),thud(.45,60),1.)
for k in 'EGHIJKL':p(q(k)-.36,whoosh(.42,400,8000),.4)
p(q('E')+.3,pop(500),.3);p(q('E')+.6,pop(620),.3);dE=q('E3')-q('E2');[p(q('E2')+dE*x**.34,thud(.18,120),.5) for x in(.02,.12,.35,.7)];p(q('E2')+.1,sw(dE,900,220),.14);p(q('E3'),thud(.9,46),1.5)
p(q('F')-.05,thud(1.,44),1.5);p(q('F')-.05,rip(.25),.4);p(q('F2')+.3,pop(520),.4)
p(q('G')+.3,thud(.35,95),.7);p(q('G3')-.28,whoosh(.4,500,9000),.5);p(q('G3')+.1,thud(.6,60),1.1);[p(q('G3')+.1+i*.06,bell(m,1.6),.2,-.4+i*.2) for i,m in enumerate((74,78,81,86,90))]
p(q('H2')-.3,sw(.7,400,1100),.14);p(q('H2')+.4,bell(86,1.6),.3);p(q('H2')+.42,bell(93,1.6),.2);p(q('H2')+.4,thud(.5,70),.9)
[p(q('I')+.36+i*.045,coin(),.16,(-.5 if i%2 else .5)) for i in range(11)];p(q('I2'),pop(230,.2),.5);p(q('I2')+.02,thud(.35,80),.8);[p(q('I3')+i*.04,coin(),.2,.5) for i in range(6)];p(q('I3')+.1,bell(86,1.2),.24)
p(q('J')+.25,pop(300),.3);[p(q('J2')-.25+i*.09,thud(.2,rg.uniform(80,140)),.5,rg.uniform(-.7,.7)) for i in range(18)]
p(q('K')+.4,thud(.4,75),.7)
[p(q('L')+.5+i*.085,tick(),rg.uniform(.3,.5),-.2) for i in range(26)];p(q('L')+.6,whoosh(1.0,300,2500),.2);p(q('L3')+.92,tick(),1.);p(q('L3')+.94,bell(84,.9),.24);p(q('L4')+.02,thud(.6,55),.9)
p(D-.4,whoosh(.4,300,5000),.35)
def rev(x,d,g):
    n=int(d*SR);t=np.arange(n)/SR;o=[]
    for c in(0,1):
        ir=flt(rg.normal(0,1,n)*np.exp(-t*5.5/d),'bandpass',[250,6500]);ir/=np.sqrt((ir**2).sum());o.append(fftconvolve(x[:,c],ir)[:len(x)])
    return x+g*np.stack(o,1)
mus=rev(mus,1.8,.35);fx=rev(fx,1.1,.2);bt=rev(bt,.5,.1)
env=np.abs(fx).max(1);k=int(.03*SR);env=uniform_filter1d(env,k);duck=1-.35*np.clip(env/.5,0,1)[:,None]



m=(mus+bt*.85)*duck+fx*.85;m*=np.interp(np.arange(N)/SR,[0,D-.25,D],[1,1,0])[:,None];m=np.tanh(m*1.15)/1.05;m/=max(1,np.abs(m).max()/.93);wavfile.write('ep03_music.wav',SR,(m*32767).astype(np.int16))

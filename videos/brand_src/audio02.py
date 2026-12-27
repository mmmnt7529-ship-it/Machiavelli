from scipy.ndimage import uniform_filter1d
import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;import json;C=json.load(open('cues02.json'));D=C['end'];N=int(D*SR);rg=np.random.default_rng(7)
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

B=.5;END=D;q=lambda k:C[k][0];w=lambda k,o:C[k][0]+o-C[k+'_src']
CH=[[50,57,62,65],[46,53,58,62],[43,50,58,62],[45,52,57,61]]
R=[74,None,77,76,74,None,69,72,74,None,None,69,70,69,67,None]
# beat rests: the fear part is sparse, the gift opens the groove, the question is a breakdown
def mode(t):
    if t<q('B')-.1:return 1
    if t<q('D'):return 2
    if t<q('H')-.1:return 0
    if t<q('K')-.1:return 1
    if t<q('O'):return 2
    if t<q('P'):return -1
    if t<q('X'):return 3
    if t<q('Z'):return 1
    if t<q('d')-.3:return 0
    return 3 if t<q('j')+.7 else -1
for b0 in np.arange(0,END-.6,B/2):
    k=int(round(b0/(B/2)));ch=CH[int(b0//2)%4];M=mode(b0)
    if M<0:continue
    if M==0:
        if k%4==0:put(bt,b0,dum(),.5);put(bt,b0+.19,dum(),.3)
        if k%8==0:put(mus,b0,sub(ch[0]-12,.9),.4)
        continue
    if k%2==0:put(bt,b0,kick(),.6)
    if M>1 and k%4==2:put(bt,b0,clap(),.3)
    if M>1:put(bt,b0+.125,hat(),.11,.3)
    if 'D-TKD-T-'[k%8]!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}['D-TKD-T-'[k%8]](),.2,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.42),.4)
    if M>1 and k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.09,.25)
    m=R[k%16]
    if m and M>=2:put(mus,b0,pluck(m-(12 if k//16%2 else 0),1,.55),.19,-.25)
for a,b,ch in((q('D')-.2,q('H')-.1,[38,50,53,57]),(q('Z')-.2,q('d'),[38,50,57,62])):put(mus,a,pad(ch,b-a+.6),.2)
n=int((q('P')-q('N'))*SR);t=np.arange(n)/SR;put(bt,q('N'),flt(rg.normal(0,1,n),'highpass',2500)*(t/t[-1])**2*.2,.8)
put(mus,q('j')+.72,stab([50,57,62,65,69],1.1),.2);put(mus,q('j')+.72,sub(38,.95),.4)
p=lambda *a,**k:put(fx,*a,**k)
for c in(q('B')-.17,q('C')-.2,q('D')-.18,q('G')-.2,q('K')-.2,q('N')-.2,q('Q')-.22,q('T')-.22,q('U')-.2,q('X')-.22,q('a')-.18,q('d')-.3,q('f')-.2):p(c-.28,whoosh(.5,300,6500),.34)
k=w('A',.76)-.2
for i in range(4):p(.02+i*.1,pop(330+i*90),.25,-.5+i*.3)
t=T(.5);p(k,np.sin(2*np.pi*np.cumsum(900*np.exp(-t*4))/SR)*np.exp(-t*2),.2);p(k+.42,thud(.9,48),1.4);[p(k+.45+i*.05,tick(),.6,rg.uniform(-.6,.6)) for i in range(7)]
p(w('B',3.85),bell(81,1),.2);p(w('B',3.85)+.1,bell(86,1),.2)
p(q('C'),pop(300),.3);p(w('C',7.75),thud(.45,85),.8)
p(q('E')-.12,thud(.9,46),1.4);p(q('F')+.12,rip(.5),.5);p(q('F')+.2,whoosh(.6,500,7000),.35)
for i in range(3):p(q('G')-.2+i*.33,thud(.22,70),.8);p(q('G')-.05+i*.33,thud(.18,60),.5)
p(q('G')+.35,whoosh(.6,250,3000,False),.4);p(w('G',14.85),pop(260,.2),.4)
p(q('H')-.03,thud(1.0,44),1.6);p(q('H')-.03,rip(.25),.4);p(w('J',20.42),pop(240,.2),.35)
p(q('L')-.03,thud(.4,95),.7);[p(q('L')+i*.07,bell(m,1),.16,-.3+i*.2) for i,m in enumerate((74,78,81,86))];p(q('M'),pop(520),.25)
p(q('O')+.5,whoosh(.25,900,6000),.35)
p(q('P'),thud(.6,60),1.);[p(q('P')+.03+i*.06,bell(m,1.6),.18,-.4+i*.2) for i,m in enumerate((74,78,81,86,90))];[p(q('P')+.05+i*.05,coin(),.1,rg.uniform(-.7,.7)) for i in range(20)]
p(w('Q',30.38),pop(320),.35);p(w('Q',32.04)-.1,coin(),.35,.3);p(w('Q',32.04),thud(.3,110),.5);p(w('Q',32.6),bell(86,1),.2)
[p(q('R')-.05+i*.018,tick(),.35) for i in range(20)];[p(q('S')-.08+i*.03,coin(),.13,.3) for i in range(10)];p(q('S'),thud(.4,90),.7)
p(q('T')+.1,pop(260,.2),.4);p(w('U',38.74),thud(.35,100),.5)
c=w('U',40.56);p(c-.2,whoosh(.25,1500,9000),.45);p(c,thud(.4,85),.9);p(c,rip(.2),.4)
p(q('V'),pop(460),.3);p(q('W'),whoosh(.35,400,4000),.25);p(w('W',43.88),bell(81,1.2),.2)
p(q('Y')-.1,whoosh(.4,300,6000),.35);p(q('Y')+.15,thud(.6,58),1.)
p(w('Z',49.25)-.1,thud(.35,100),.6);p(w('Z',49.25),bell(81,.8),.16);p(w('Z',50.05)-.1,thud(.6,52),1.)
p(q('b')+.08,thud(1.,42),1.6);p(q('c'),rip(.25),.4);[p(q('c')+i*.05,pop(360+i*70),.3,-.5+i*.2) for i in range(6)];[p(q('c')+.05+i*.06,bell(m,1.3),.16) for i,m in enumerate((74,81,86))]
p(q('d'),thud(.35,100),.6);p(q('e'),tick(),1.);p(q('e')+.02,bell(84,1),.24)
[p(q('g')+i*1.4/24,tick(),rg.uniform(.3,.5),-.2) for i in range(24)];p(q('h'),thud(.35,75),.6);p(q('i')+.22,tick(),1.);p(q('i')+.24,bell(84,.9),.2);p(q('j')+.02,thud(.6,55),.9)
p(D-.4,whoosh(.4,300,5000),.35)
def rev(x,d,g):
    n=int(d*SR);t=np.arange(n)/SR;o=[]
    for c in(0,1):
        ir=flt(rg.normal(0,1,n)*np.exp(-t*5.5/d),'bandpass',[250,6500]);ir/=np.sqrt((ir**2).sum());o.append(fftconvolve(x[:,c],ir)[:len(x)])
    return x+g*np.stack(o,1)
mus=rev(mus,1.8,.35);fx=rev(fx,1.1,.2);bt=rev(bt,.5,.1)
env=np.abs(fx).max(1);k=int(.03*SR);env=uniform_filter1d(env,k);duck=1-.35*np.clip(env/.5,0,1)[:,None]


vo=wavfile.read('../ep2/vo_cut.wav')[1].astype(float)/32768;vo=np.pad(vo,(0,max(0,N-len(vo))))[:N];vo=np.stack([vo,vo],1)
e=np.abs(vo).max(1);e=uniform_filter1d(e,int(.06*SR));e=uniform_filter1d(np.clip(e/.06,0,1),int(.22*SR))[:,None]
vr=np.sqrt((vo[np.abs(vo).max(1)>.02]**2).mean());vo*=.17/vr
m=(mus+bt*.85)*duck*(.62*(1-.70*e))+fx*.62*(1-.45*e)+vo
m*=np.interp(np.arange(N)/SR,[0,D-.25,D],[1,1,0])[:,None];m=np.tanh(m*1.1)/1.02;m/=max(1,np.abs(m).max()/.94)
wavfile.write('ep02.wav',SR,(m*32767).astype(np.int16))
bed=(m-0)-0;b=(mus+bt*.85)*duck*(.62*(1-.70*e))+fx*.62*(1-.45*e);a=np.abs(vo).max(1)>.05
print('voice/bed dB during speech',20*np.log10(np.sqrt((vo[a]**2).mean())/np.sqrt((b[a]**2).mean())))

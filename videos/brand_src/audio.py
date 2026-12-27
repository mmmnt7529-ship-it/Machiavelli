import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;D=46.5;N=int(D*SR);rg=np.random.default_rng(7)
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

B=.5;CUT=[0,3.5,7.5,11.5,15.5,19.5,23.5,31.5,36,40.5];END=46.5
def clap():t=T(.22);return flt(rg.normal(0,1,len(t)),'bandpass',[1100,4200])*(np.exp(-t*30)+.6*np.exp(-np.abs(t-.012)*400)+.5*np.exp(-np.abs(t-.024)*400))
def hat():t=T(.05);return flt(rg.normal(0,1,len(t)),'highpass',8000)*np.exp(-t*90)
def sub(m,d):t=T(d);f=f0(m);return fade(np.tanh(1.6*(np.sin(2*np.pi*f*t)+.3*np.sin(4*np.pi*f*t)))*np.exp(-t*2.2),.004,.04)
def stab(ms,d=.34):
    t=T(d);o=0
    for m in ms:
        for dt in(-.08,.08):
            f=f0(m+dt);o=o+sum(np.sin(2*np.pi*f*h*t)/h for h in range(1,9))
    return flt(o/len(ms)/2,'lowpass',2600)*np.exp(-t*9)
CH=[[50,57,62,65],[46,53,58,62],[43,50,58,62],[45,52,57,61]]
quiet=lambda t:23.5<=t<28
for b0 in np.arange(0,END-.6,B/2):
    k=int(round(b0/(B/2)));bar=int(b0//2);ch=CH[bar%4];q=quiet(b0);beat=k%2==0
    if q or b0>=45.5:continue
    if beat:put(bt,b0,kick(),.62)
    if k%4==2:put(bt,b0,clap(),.34)
    put(bt,b0+.125,hat(),.12,.3);put(bt,b0,hat(),.05,-.3)
    if 'D-TKD-T-'[k%8]!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}['D-TKD-T-'[k%8]](),.2,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.42),.42)
    if k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.10,.25)
# oud riff
R=[74,None,77,76,74,None,69,72,74,None,None,69,70,69,67,None]
for i,b0 in enumerate(np.arange(0,END-1.5,B/2)):
    m=R[i%16]
    if m and not quiet(b0):put(mus,b0,pluck(m-(12 if i//16%2 else 0),1,.55),.2,-.25)
for b0,ch in((23.5,[38,50,57]),(26.5,[41,53,57])):put(mus,b0,pad(ch,3.2),.22)
for t0 in np.arange(23.75,26.4,.75):put(bt,t0,dum(),.42);put(bt,t0+.2,dum(),.24)
n=int(1.5*SR);t=np.arange(n)/SR;put(bt,26.5,np.sin(2*np.pi*np.cumsum(180*2**(t*1.3))/SR)*.16*t/1.5+flt(rg.normal(0,1,n),'highpass',3000)*(t/1.5)**2*.3,.8)
for i in range(12):put(bt,26.5+1.5*(1-(1-i/12)**1.6),clap(),.05+.02*i)
put(mus,45.5,stab([50,57,62,65,69],1.0),.2);put(mus,45.5,sub(38,.95),.4)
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
p=lambda *a,**k:put(fx,*a,**k)

p=lambda *a,**k:put(fx,*a,**k)
for i,c in enumerate(CUT[1:]):p(c-.3,whoosh(.55,300,6500,i%2==0),.42)
p(.12,thud(.5,80),.8)
for i in range(14):p(.4+i*.06,pop(420+rg.uniform(0,500),.06),.14,rg.uniform(-.7,.7))
p(1.0,bell(81),.12);p(1.75,whoosh(.4,500,5000),.25);p(2.0,pop(380),.3)
for i in range(5):p(3.55+i*.09,tick(),.7,-.4+i*.2);p(3.57+i*.09,pop(300+60*i),.25,-.4+i*.2)
p(4.75,whoosh(.5,300,2500,False),.35);p(5.25,whoosh(.45,600,5000),.3);p(5.5,thud(.3,110),.5);p(5.52,bell(74,1),.2);p(5.9,pop(500),.25)
for c,k in((7.5,0),(11.5,-1),(15.5,1),(19.5,1)):
    p(c+.05,pop(260,.2),.35);p(c+.95,whoosh(.3,700,5000),.2);p(c+1.72,thud(.4,95),.65)
    for i in range(14 if k else 3):p(c+1.78+.6*(i/14)**1.5,tick(),.3,.2)
    if k==0:p(c+1.8,bell(69,.7),.2)
    if k>0:p(c+2.4,bell(81,.9),.18);p(c+2.5,bell(86,1),.18)
    if k<0:
        t=T(.7);p(c+1.8,np.sin(2*np.pi*np.cumsum(520*np.exp(-t*2))/SR)*np.exp(-t*3),.22);p(c+2.4,thud(.5,55),.7)
p(25.0,whoosh(.4,400,3000),.25);p(26.45,whoosh(.6,200,6000),.4)
p(28.0,thud(.9,50),1.3);p(28.0,coin(),.3)
for i in range(22):p(28.05+1.0*(i/22)**1.6,tick(),.35,.2);p(28.1+i*.045,coin(),.07,rg.uniform(-.7,.7))
for i,m in enumerate((74,78,81,86,90)):p(29.1+i*.07,bell(m,1.6),.16,-.4+i*.2)
for i in range(5):p(32.2+i*.16,thud(.3,120-12*i),.5,.6-i*.3);p(32.24+i*.16,bell([86,81,79,74,69][i],.6),.14,.6-i*.3)
p(37.3,whoosh(.35,500,4000),.3);p(37.5,thud(.35,90),.6);p(37.65,thud(.35,80),.6);p(38.03,thud(.7,52),1.2);p(38.4,whoosh(.3,600,5000),.25)
p(40.9,pop(420),.35)
for i in range(26):p(41.3+i*1.2/26,tick(),rg.uniform(.35,.6),-.2)
for i in range(18):p(41.6+i*.055,pop(300+rg.uniform(0,500),.06),.14,rg.uniform(-.7,.7))
p(43.0,tick(),1.0);p(43.02,pop(700),.3);p(43.05,bell(84,.9),.2);p(42.65,thud(.4,85),.6)
p(46.05,whoosh(.45,300,5000),.4)
# ---- mix
def rev(x,d,g):
    n=int(d*SR);t=np.arange(n)/SR;o=[]
    for c in(0,1):
        ir=flt(rg.normal(0,1,n)*np.exp(-t*5.5/d),'bandpass',[250,6500]);ir/=np.sqrt((ir**2).sum());o.append(fftconvolve(x[:,c],ir)[:len(x)])
    return x+g*np.stack(o,1)
mus=rev(mus,1.8,.35);fx=rev(fx,1.1,.2);bt=rev(bt,.5,.1)
env=np.abs(fx).max(1);k=int(.03*SR);env=np.convolve(env,np.ones(k)/k,'same');duck=1-.35*np.clip(env/.5,0,1)[:,None]

for name,g in(('full',1.),('voice',.34)):
    m=(mus*1.0+bt*.85)*duck*g+fx*.8*(1 if g==1 else .55)
    m*=np.interp(np.arange(N)/SR,[0,46.2,46.5],[1,1,0])[:,None]
    if g==1:m=np.tanh(m*1.3)/1.05
    m/=max(1,np.abs(m).max()/.93);print(name,np.abs(m).max(),np.sqrt((m**2).mean()));wavfile.write(name+'.wav',SR,(m*32767).astype(np.int16))

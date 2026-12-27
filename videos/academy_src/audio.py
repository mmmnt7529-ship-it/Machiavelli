import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000;D=65.0;N=int(D*SR);rg=np.random.default_rng(7)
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
# ---- music: 120 bpm, Dm Bb F C, maqsum rhythm
B=.5;CH=[[50,57,62,65],[46,53,58,62],[53,57,60,65],[48,55,60,64]]
A0,A1=4.0,60.5
for i,b0 in enumerate(np.arange(0,62,4)):put(mus,b0,pad([m+(0) for m in CH[i%4]],4.8),.17 if b0>=4 else .12)
put(mus,60.75,pad([50,57,62,66,69],4.2),.2)
MEL=[[74,None,77,76,74,None,69,None],[74,None,77,79,77,76,74,None],[72,None,77,76,77,None,81,None],[79,77,76,None,72,None,76,None]]
for bar,b0 in enumerate(np.arange(A0,A1-1,2)):
    ch=CH[int(b0//4)%4];quiet=S_=(28.6<b0<29) or 46.9<b0<49.9
    lvl=.5 if b0<9 else 1
    if not quiet:
        for s,g in((0,1),(1.5*B*0+1.0,.55),(1.75*B*2,.0)):
            if g:put(mus,b0+s,(lambda t:np.sin(2*np.pi*f0(ch[0]-12)*t)*np.exp(-t*2.6)+.35*np.sin(2*np.pi*f0(ch[0])*t)*np.exp(-t*4))(T(.9)),.34*g*lvl)
        # maqsum: D T - T D - T -
        for k,x in enumerate('DT-TD-T-'):
            t=b0+k*B/2
            if x=='D':put(bt,t,dum(),.62*lvl)
            if x=='T':put(bt,t,tak(),.3*lvl,.2)
        for k in(5,7):put(bt,b0+k*B/2+ .125,ka(),.18*lvl,-.3)
        if b0>=13:
            for k in range(16):put(bt,b0+k*.125,shk(),(.10 if k%2 else .05),.4)
        if b0>=28.9:
            for k in range(4):put(bt,b0+k*B,kick(),.42)
    for k,m in enumerate(MEL[(int(b0//4))%4]):
        if m and (bar%2==0 or k<5) and b0>=6:put(mus,b0+k*B/2,pluck(m-(12 if b0<28 else 0)),.24*(.6 if quiet else 1),-.25+.1*(k%3))
    if b0>=13:
        for k in range(8):put(mus,b0+k*.25,pluck(ch[[1,2,3,2,1,3,2,3][k]],.5,.6),.09,.5)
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
p(.2,drop(),.35);p(.62,thud(.35,95),.7);p(.68,whoosh(.4,500,3500),.3)
for i in range(6):p(1.12+i*.12,pop(300+i*55),.4,.6-i*.22)
p(1.45,whoosh(.9,400,6000),.3);p(2.25,bell(81),.18);p(2.3,bell(86),.12)
p(3.4,whoosh(.6,250,2500,False),.5);p(3.95,thud(.3,110),.4);p(4.2,whoosh(1.3,200,4200),.5)
p(5.75,bell(74,.8),.14);[p(6.05+i*.07,pop(420+i*45),.24,-.4+i*.1) for i in range(9)]
for t in(7.15,9.35,10.25,57.75):p(t,tick(),.8);p(t+.01,pop(700,.06),.2)
p(7.25,whoosh(.4,500,4000),.22);p(9.5,whoosh(.4,400,3000),.22)
for a,b,n in((7.95,8.85,8),(11.4,12.7,19),(18.3,19.6,26),(24.3,25.2,13)):
    for i in range(n):p(a+(b-a)*i/n+rg.uniform(0,.012),tick(),rg.uniform(.35,.6),-.4)
for t in(12.95,19.8,25.4):p(t,whoosh(.28,900,6500),.32);p(t+.03,pop(620),.3)
for t in(10.6,13.75,20.5,26.05):p(t,bell(79,.7),.16);p(t+.09,bell(84,.9),.16)
p(13.15,whoosh(.7,300,3500),.38)
for i in range(9):p(14.05+i*.16,pop([350,340,390,440,430,500,440,380,300][i]),.32,-.2+i*.07)
p(15.5,thud(.6,80),.6);p(15.55,bell(69,1.2),.28);[p(16+i*.16,pop(260-i*40,.2),.26,.5) for i in range(3)]
p(17.7,whoosh(.5),.3)
for i in range(10):p(19.34+i*.075,coin(),.13,-.35)
for i in range(8):p(19.54+i*.075,coin(),.13,.35)
p(21.35,whoosh(.6,500,4000),.28);p(22.05,coin(),.35,.3);p(22.05,bell(81),.22);p(22.2,bell(86),.2)
p(23.4,whoosh(.5),.3)
for h in(.24,.56,.84):p(24.95+h*2.8,thud(.4,105),.6);p(24.95+h*2.8,bell(74,.6),.14)
p(28.0,whoosh(1.0,200,5000),.6)
t=T(6.3);hum=(flt(rg.normal(0,1,len(t)),'lowpass',240)*.5+np.sin(2*np.pi*55*t)*.12)*np.minimum(1,t/.5)*np.minimum(1,(6.3-t)/.6);p(28.7,hum,.4)
for u,m in((1.35,74),(2.5,79),(3.65,83)):p(28.7+u-.1,rip(.3) if u<2 else whoosh(.3,1500,7000),.3);p(28.7+u+.2,bell(m,.8),.24)
p(31.7,whoosh(1.4,120,900),.4);p(33.45,thud(.4,75),.7)
p(34.2,whoosh(1.1,180,4500),.6)
# engine bed + city events
t=T(11.8);e=np.sin(2*np.pi*np.cumsum(62+10*np.sin(t*1.1))/SR);e=flt(np.sign(e)*.3+e*.5,'lowpass',260)*np.minimum(1,t/.8)*np.minimum(1,(11.8-t)/1);p(35.2,e,.16)
def horn():t=T(.13);return fade(sum(np.sin(2*np.pi*f*t)+.3*np.sin(2*np.pi*3*f*t) for f in(415,520))*.4,.01,.03)
p(36.2,horn(),.14,-.2);p(36.38,horn(),.14,-.2)
for tt,m in((37.35,74),(39.75,69)):p(tt,thud(.45,95),.45);p(tt,bell(m,1),.24)
for tt in(37.95,41.0,44.25):p(tt,bell(86,.6),.12);p(tt,whoosh(.35,800,5000),.16)
p(42.9,whoosh(.5,300,6000),.45);p(43.35,thud(.7,60),1.0)
for i in range(26):p(43.36+rg.exponential(.16),coin()*np.exp(-T(.3)*8),.1,rg.uniform(-.7,.5))
p(43.45,bell(81,1.6),.25);p(43.6,bell(86,1.6),.22)
for tt in(44.4,45.3,45.95):p(tt,thud(.25,120),.35);p(tt,pop(380),.25,-.4)
p(46.3,bell(74),.18);p(46.42,bell(78),.18);p(46.54,bell(81),.2);p(46.7,whoosh(.8,250,5000),.45)
p(47.75,thud(.6,58),1.1);p(48.15,thud(.3,75),.4)
p(48.8,rip(.5),.55);p(49.15,whoosh(.5,300,2500),.35);[p(49.15+i*.07,thud(.18,150),.3) for i in range(4)]
p(49.9,whoosh(1.0,300,7000),.45);[p(50.2+i*.09,bell([74,78,81,86,90][i],1.3),.17,-.3+i*.15) for i in range(5)]
for i in range(4):p(50.85+i*.2,pop(560+i*70),.3,.4)
p(54.25,whoosh(.8,250,5000),.5);[p(54.6+x,pop(360+i*60),.32,.6-i*.25) for i,x in enumerate((.08,.2,.27,.34,.4,.46))]
p(56.8,pop(700),.3);p(56.85,bell(84,.7),.18)
for i in range(16):p(55.2+i*.1,tick(),.2,0)
for i,m in enumerate((86,86,86)):p(57.75+i*.13,bell(m,.6),.16,-.6)
p(60.3,whoosh(.6,250,2600,False),.5);p(60.75,whoosh(.8,300,4500),.45)
for i in range(6):p(61.2+i*.08,pop(300+i*55),.36,.6-i*.22)
p(61.35,whoosh(.8,400,6000),.3);p(61.95,thud(.6,65),.5);[p(61.95+i*.06,bell(m,2.6),.17,-.3+i*.2) for i,m in enumerate((74,78,81,86))];p(62.75,pop(640),.3)
# ---- mix
def rev(x,d,g):
    n=int(d*SR);t=np.arange(n)/SR;o=[]
    for c in(0,1):
        ir=flt(rg.normal(0,1,n)*np.exp(-t*5.5/d),'bandpass',[250,6500]);ir/=np.sqrt((ir**2).sum());o.append(fftconvolve(x[:,c],ir)[:len(x)])
    return x+g*np.stack(o,1)
mus=rev(mus,1.8,.35);fx=rev(fx,1.1,.2);bt=rev(bt,.5,.1)
env=np.abs(fx).max(1);k=int(.03*SR);env=np.convolve(env,np.ones(k)/k,'same');duck=1-.35*np.clip(env/.5,0,1)[:,None]
m=(mus*1.0+bt*.8)*duck+fx*.85
m*=np.interp(np.arange(N)/SR,[0,63.2,65],[1,1,0])[:,None]
m=np.tanh(m*1.15)/1.05;m/=max(1,np.abs(m).max()/.95);print(np.abs(m).max(),np.sqrt((m**2).mean()))
wavfile.write('a.wav',SR,(m*32767).astype(np.int16))

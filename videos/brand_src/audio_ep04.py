import json
src=open('audio_wrap_vo.py').read()
head=src[:src.index("B=.5;END=D")].replace("wrap.json","ep04.json")
tail=src[src.index("def rev(x,d,g)"):].replace("vo_wrap.wav","vo_ep04.wav").replace("wrap_vo.wav","ep04_mix.wav").replace('fx*.62*(1-.45*e)','fx*.62*(1-.58*e)')
exec(head)
def heart():
    t=T(.3);return np.sin(2*np.pi*(48*t+26*(1-np.exp(-t*30))/30*2))*np.exp(-t*15)
def riser(d):
    n=int(d*SR);t=np.arange(n)/SR;u=t/d;return (flt(rg.normal(0,1,n),'highpass',1800)*u**2.2*.5+np.sin(2*np.pi*np.cumsum(180*2**(u*2.2))/SR)*u**2*.25)
def boom():return thud(1.3,40)+.5*flt(rg.normal(0,1,int(1.3*SR)),'lowpass',260)*np.exp(-T(1.3)*4)
def creak(d=.7):
    n=int(d*SR);t=np.arange(n)/SR;f=170+50*np.sin(t*9)+90*t;return flt(np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*(.6+.4*np.sin(2*np.pi*23*t)),'bandpass',[400,2600])*np.sin(np.pi*t/d)
def rocketn(d=1.4):n=int(d*SR);t=np.arange(n)/n;return flt(rg.normal(0,1,n),'lowpass',900)*np.sin(np.pi*t**.5)*1.4
B=60/112;END=D;q=lambda k:C[k]
CH=[[50,57,62,65],[46,53,58,62],[43,50,58,62],[45,52,57,61]];R=[74,None,77,76,74,None,69,72,74,None,None,69,70,69,67,None]
def mode(t):   # 0 heartbeat only, 1 light, 2 full, 3 tense, -1 silence
    if t<q('B')-.15:return 0
    if t<q('C'):return 2
    if t<q('D')-.1:return 3
    if t<q('D1'):return -1
    if t<q('D4'):return 1
    if t<q('E'):return -1
    if t<q('F')-.1:return 2
    if t<q('G')-.1:return 3
    if t<q('G2'):return 1
    if t<q('G2')+.72:return -1
    if t<q('H')-.1:return 1
    if t<q('I')-.1:return 2
    if t<q('J')-.1:return 3
    return 2 if t<q('K')+.6 else -1
for b0 in np.arange(q('B')-.02,END-.6,B/2):
    k=int(round((b0-q('B'))/(B/2)));ch=CH[(k//8)%4];M=mode(b0)
    if M<=0:continue
    if k%2==0:put(bt,b0,kick(),.8)
    if M>1 and k%4==2:put(bt,b0,clap(),.4)
    if M>1:put(bt,b0+B/4,hat(),.14,.3)
    x='D-TKD-T-'[k%8]
    if x!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}[x](),.32,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.44),.52)
    if M>1 and k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.14,.25)
    m=R[k%16]
    if m and M!=3:put(mus,b0,pluck(m-(12 if k//16%2 else 0),1,.55),.3,-.25)
for a,b in(('D','D1'),('D4','E'),('G2','H')):put(mus,q(a),pad([38,50,53,57],q(b)-q(a)+.3),.24)
p=lambda *a,**k:put(fx,*a,**k)
for i in range(3):p(max(0,i*.82-.1),heart(),1.7);p(i*.82+.12,heart(),1.0)
p(.02,boom(),.8);p(.0,riser(1.8),.35);p(q('A1')-.3,pop(180,.2),1.1);p(q('A1')-.28,tick(),1);p(q('A1')-.02,boom(),.7);p(q('A1')+.4,bell(81,1),.16)
for s in('B','B2','C','C2','D3','E','F','F1','F2','F3','G','H','H1','H5','I','I1','J','K'):p(q(s)-.42,whoosh(.52,260,6500),.42,rg.uniform(-.4,.4))
[p(q('B')-.0+i*.055+.05,thud(.2,130-i*5),.34,-.6+i*.08) for i in range(15)];p(q('B1')-.02,boom(),1.4);p(q('B1')+.02,rip(.3),.35);[p(q('B1')+.2+i*.07,tick(),.2,rg.uniform(-.7,.7)) for i in range(16)]
p(q('B2')+.14,thud(.4,70),1);p(q('B2')+.56,thud(.4,62),1)
p(q('C1')+.4,thud(.3,60),.6);[p(q('C1')+.1+i*.41,heart(),1.2) for i in range(4)];p(q('C2'),rocketn(1.),.35)
p(q('C3')-.1,whoosh(.4,400,5000),.4);[p(q('C3')+.45+i*.24,tick(),1.,(-1)**i*.4) for i in range(5)]
p(q('D')-.1,thud(.5,50),1);p(q('D')+.02,tick(),1.1);p(q('D1')-.45,whoosh(.5,300,8000),.6)
[p(q('D1')+.05+i*.1,tick(),.55,(-1)**i*.3) for i in range(12)];p(q('D2')+.47,boom(),.8);p(q('D2')+.5,bell(78,1.1),.14)
p(q('D3')+.05,np.sin(2*np.pi*np.cumsum(700*np.exp(-T(.7)*2.6))/SR)*np.exp(-T(.7)*2.4),.2);p(q('D4')-.35,creak(.85),.16);p(q('D4')+.3,bell(74,2),.13);[p(q('D4')+.35+i*.35,thud(.12,150),.35) for i in range(4)]
[p(q('E')+.02+i*.09,bell(86,.8),.17,(-1)**i*.3) for i in range(8)];p(q('E1')-.1,riser(.6),.3);p(q('E1')+.52,boom(),.8);[p(q('E1')+.5+i*.07,bell(m,1.3),.15,-.4+i*.2) for i,m in enumerate((74,78,81,86,90))]
p(q('F')+.05,thud(.35,90),.8);[p(q('F')+1.05+i*.08,rip(.12),.3) for i in range(3)];p(q('F1')+.62,whoosh(.6,200,4000),.6);p(q('F1')+.95,thud(.5,55),.9)
p(q('F2')+.87,boom(),.8);p(q('F4'),pop(420),.4);p(q('F4')+.52,thud(.5,60),1.1)
p(q('G')+.05,thud(.6,48),1);p(q('G1')+.36,pop(300),.4);v=q('G2')+.72;p(v-.72,riser(.72),.5);p(v,boom(),2.);p(v,rip(.35),.45);p(v+.02,thud(.8,36),1.4);[p(v+.15+rg.uniform(0,.7),tick(),.25,rg.uniform(-.8,.8)) for i in range(14)]
[p(q('H')-.1+i*.04,coin(),rg.uniform(.08,.17),rg.uniform(-.8,.8)) for i in range(32)]
[p(q('H1')+rg.uniform(0,.8),pop(700+i*20,.05),.13,rg.uniform(-.7,.7)) for i in range(14)];p(q('H2')+.12,thud(.4,75),.9);p(q('H2')+.14,bell(81,1.2),.18);p(q('H3')-.1,whoosh(.5,300,7000),.4);p(q('H3')+.25,bell(86,1.2),.16)
p(q('H5')-.1,rocketn(1.7),.75);p(q('H6')+.07,thud(.4,70),.9);p(q('H6')+.1,bell(83,1.2),.18)
p(q('I')+.05,pop(260,.2),.5);p(q('I')+.76,pop(520,.07),.4)
p(q('I1')+.05,thud(.6,50),1.2);p(q('I3')+.05,thud(.6,64),1.2);[p(q('I1')+.7+i*.72,pop(240+i*22,.1),.3) for i in range(8)];p(q('I5')-.1,riser(1.4),.25);p(q('I5')+.35,rip(.2),.6);p(q('I5')+.35,thud(.3,95),.9)
p(q('J')+.05,pop(330,.2),.5);[p(q('J1')+.05+i*.13,pop(420+i*70),.28) for i in range(3)]
for i,k in enumerate(('J2','J3','J4')):p(q(k)-.02,thud(.35,80+i*10),1.1);p(q(k),bell((74,78,81)[i],1),.17)
[p(q('K')-.1+i*.045,pop(380+i*35),.2,-.4+i*.07) for i in range(12)];put(mus,q('K')+.62,stab([50,57,62,65,69],1.5),.3);put(mus,q('K')+.62,sub(38,1.2),.5);p(q('K')+.75,bell(86,1.6),.2);p(D-.42,whoosh(.4,300,5000),.35)
exec(tail)

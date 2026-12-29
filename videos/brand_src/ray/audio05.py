"""Ep4 «مين الأرخص؟» mix: owner's voice + ducked bed + one designed sound per key shot"""
import json
src=open('base_aud.py').read()
head=src[:src.index("B=.5;END=D")].replace("C=json.load(open('wrap.json'))['T'];D=C['end']","D=67.5")
tail=src[src.index("def rev(x,d,g)"):].replace("vo_wrap.wav","vo05.wav").replace("wrap_vo.wav","mix05.wav").replace('fx*.62*(1-.45*e)','fx*.74*(1-.66*e)').replace('1-.70*e','1-.77*e').replace('max()/.94','max()/.84').replace("rev(fx,1.1,.2)","rev(fx,2.2,.34)")
exec(head)
n_=lambda d:rg.normal(0,1,int(d*SR))
def riser(d):
    n=int(d*SR);t=np.arange(n)/SR;u=t/d;return (flt(n_(d),'highpass',1800)*u**2.2*.5+np.sin(2*np.pi*np.cumsum(160*2**(u*2.3))/SR)*u**2*.25)
def boom(f=40):return thud(1.6,f)+.6*flt(n_(1.6),'lowpass',230)*np.exp(-T(1.6)*3.4)
def heart():t=T(.3);return np.sin(2*np.pi*(48*t+26*(1-np.exp(-t*30))/30*2))*np.exp(-t*15)
def metal(f=520,d=2.2,b=1.):t=T(d);return sum(a*np.sin(2*np.pi*f*r*t+r)*np.exp(-t*k*b) for r,a,k in((1,1,1.6),(1.483,.7,2.1),(2.09,.6,2.6),(2.93,.5,4),(4.16,.35,6),(5.43,.25,8)))/2
def chain(d=.6,k=14):
    o=np.zeros(int((d+.2)*SR))
    for _ in range(k):
        c=metal(rg.uniform(2400,5200),.12,9);i=int(rg.uniform(0,d)**1*SR);o[i:i+len(c)]+=c*rg.uniform(.3,1)
    return o
def flutter(d):  # soft air, pulsed like a falling feather
    n=int(d*SR);t=np.arange(n)/SR;return flt(n_(d)[:n],'bandpass',[500,3800])*(.25+.75*np.abs(np.sin(2*np.pi*1.05*t))**1.6)*np.sin(np.pi*np.clip(t/d,0,1))**.5
def pour(d,f0_=5200):  # thousands of grains
    n=int(d*SR);g=(rg.uniform(0,1,n)>.985)*rg.normal(0,1,n)*3;t=np.arange(n)/n;return flt(g,'bandpass',[1500,f0_*1.8])*np.sin(np.pi*t**.45)*1.6+flt(rg.normal(0,1,n),'highpass',5000)*.15*np.sin(np.pi*t**.45)
def slice_():
    n=int(.16*SR);t=np.arange(n)/n;s=flt(rg.normal(0,1,n),'bandpass',[2500,11000])*np.sin(np.pi*t)**1.5;return s+.25*np.resize(metal(3100,.16,6),n)
def slab(k):t=T(.12);f=95+k*3.2;return np.sin(2*np.pi*f*t)*np.exp(-t*34)+.5*flt(n_(.12),'bandpass',[700,3200])*np.exp(-t*90)
def rumble(d):n=int(d*SR);t=np.arange(n)/n;return flt(rg.normal(0,1,n),'lowpass',130)*np.sin(np.pi*t**1.4)*3
def creak(d=.8):
    n=int(d*SR);t=np.arange(n)/SR;f=150+60*np.sin(t*7)+70*t;return flt(np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*(.6+.4*np.sin(2*np.pi*19*t)),'bandpass',[350,2200])*np.sin(np.pi*t/d)
def key_():o=.4*thud(.06,240);x=tick();o[:len(x)]+=x;return o
B=60/100;D_=D;CH=[[50,57,62,65],[46,53,58,62],[43,50,58,62],[45,52,57,61]];R=[74,None,77,76,74,None,69,72,74,None,None,69,70,69,67,None]
def mode(t):
    if t<8.55:return 0
    if t<9.97:return -1
    if t<17.1:return 1
    if t<23.6:return 2
    if t<30.8:return 2
    if t<33.0:return 3
    if t<34.2:return -1
    if t<37.9:return 1
    if t<44.9:return 3
    if t<47.5:return -1
    if t<52.9:return 2
    if t<60.6:return 1
    return 2 if t<65.6 else -1
for b0 in np.arange(9.97,D-1.6,B/2):
    k=int(round((b0-9.97)/(B/2)));ch=CH[(k//8)%4];M=mode(b0)
    if M<=0:continue
    if k%2==0:put(bt,b0,kick(),.75)
    if M>1 and k%4==2:put(bt,b0,clap(),.34)
    if M>1:put(bt,b0+B/4,hat(),.12,.3)
    x='D-TKD-T-'[k%8]
    if x!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}[x](),.34,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.5),.5)
    if M>1 and k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.12,.25)
    m=R[k%16]
    if m and M!=3:put(mus,b0,pluck(m-(12 if k//16%2 else 0),1.1,.55),.3,-.25)
for a,b,c in((0,4.3,[38,45,50]),(4.35,8.5,[38,45,50,53]),(9.97,17.1,[38,50,57]),(30.9,33,[38,45,51]),(38,42.4,[34,46,53,58]),(42.5,45.2,[33,45,52,57]),(52.9,60.6,[43,50,58]),(60.7,66.4,[38,50,57,62])):put(mus,a,pad(c,b-a+.4),.26)
p=lambda t,x,g=1,pan=0:put(fx,max(0,t),x,g,pan)
# hook: feather / gold / wide / fall
p(0,boom(44),.75);p(.05,metal(880,1.6),.10,-.4);p(.1,flutter(1.9),.28,-.3);p(.62,bell(86,1.2),.13,-.3);p(.7,pop(420,.1),.5)
p(1.85,whoosh(.5,260,6500),.5,.3);p(2.23,boom(36),1.1);p(2.24,metal(300,2.4),.36,.3);p(2.3,chain(.5),.2,.4);[p(2.62+i*.11,metal(520+i*60,1,2),.16,.3) for i in range(3)]
p(4.0,whoosh(.5,300,5000),.45);p(4.36,creak(.9),.10);[p(4.4+i*.82,heart(),1.5) for i in range(3)];[p(4.52+i*.82,heart(),.9) for i in range(3)]
p(6.82,tick(),1.1,-.4);p(6.84,metal(1900,.5,4),.16,-.4);p(6.9,flutter(1.7),.62,-.2);p(7.5,riser(1.05),.42)
p(8.55,boom(34),2.);p(8.55,thud(.8,38),1.2);p(8.56,metal(233,3.2),.55,-.2);p(8.6,chain(1.0,30),.42);p(8.7,creak(1.),.15);p(8.95,metal(311,2),.16,.4);p(9.05,thud(.3,95),.7)
# companies
p(9.6,whoosh(.5,260,6000),.5);p(10.16,thud(.4,72),.9,-.3);p(10.2,bell(74,1.2),.13,-.3);[p(12.16+i*.09,key_(),.45,-.2) for i in range(5)];p(12.62,bell(81,1),.16,-.2)
p(12.95,whoosh(1.1,200,4200),.55,.2);p(13.97,thud(.4,72),.9,.3);p(14.02,bell(77,1.2),.13,.3);[p(15.44+i*.09,key_(),.45,.2) for i in range(6)];p(16.05,bell(86,1),.16,.2)
# 24bn grains, 23 wedges
p(17.0,whoosh(.4,300,6000),.4);p(17.35,riser(.45),.35);p(17.76,boom(46),1.1);p(17.76,pour(2.7),.75);p(18.0,pour(2.2,7000),.4,.5);p(19.2,bell(90,1.3),.12)
p(20.3,whoosh(.4,300,6000),.4);[p(20.95+i*.045,slice_(),.34,-.7+1.4*i/22) for i in range(23)];p(22.0,thud(.5,58),1.2);p(22.02,metal(620,1.2,2),.12)
# calculator
p(23.35,whoosh(.5,300,5000),.45);[p(23.96+i*.14,key_(),.6,(-1)**i*.2) for i in range(6)]
for a in(25.3,27.6):p(a,pop(300,.14),.7);[p(a+.25+i*.055,tick(),.4,(-1)**i*.3) for i in range(14)]
p(26.4,thud(.4,66),1);p(26.42,bell(81,1.2),.17);p(28.95,thud(.4,66),1);p(28.97,bell(78,1.2),.17)
p(30.6,whoosh(.5,260,5000),.5);p(31.3,creak(1.),.12);p(32.1,riser(1.),.55);p(33.1,boom(36),2.2);p(33.1,metal(196,3),.5);p(33.12,rip(.3),.5);[p(33.2+i*.05,coin(),.16,rg.uniform(-.8,.8)) for i in range(16)]
# «ده بقروش» counter
p(33.95,whoosh(.45,300,6000),.4);p(34.56,pop(520,.12),.7);p(34.6,coin(),.3);[p(35.7+1.15*(i/26)**.75,pop(300+i*28,.05),.3,(-1)**i*.3) for i in range(27)];p(36.9,bell(86,1.4),.2);p(36.9,thud(.3,80),.7)
# towers: every slab lands
p(37.7,whoosh(.5,200,4000),.5);p(39.6,rumble(3.),.9);[p(40.0+2.1*i/71,slab(i),.42,.3) for i in range(71)];p(41.1,riser(1.),.4);p(42.12,boom(32),2.);p(42.14,metal(147,3),.35,.2)
p(42.3,whoosh(.45,300,5000),.35);[p(42.6+1.7*i/40,slab(i*.6),.36,-.4) for i in range(40)];p(44.32,thud(.7,52),1.1,-.4);p(45.35,riser(.75),.45);p(46.1,boom(34),2.);p(46.12,metal(262,2.6),.4,-.3)
# ten coins
p(47.3,whoosh(.45,300,6000),.45);[p(47.65+i*.06,metal(1500+i*90,.9,3),.13,-.6+i*.13) for i in range(10)];p(48.9,thud(.35,80),.7)
for i in range(7):p(50.15+i*.2,whoosh(.14,900,7000),.25);p(50.27+i*.2,metal(880*2**(i*2/12),1.3,2),.26,-.6+i*.2);p(50.27+i*.2,thud(.16,120+i*8),.55)
p(51.62,boom(44),1.1);p(52.05,pop(620,.1),.5)
# cake lesson
p(52.7,whoosh(.45,300,5000),.4);[p(54.7+i*.03,slice_(),.28,-.7+1.4*i/22) for i in range(23)];p(56.62,pop(300,.14),.6,.4);p(57.0,pop(240,.14),.6,-.4)
p(57.35,flt(whoosh(.7,300,7000)[::-1],'highpass',200),.6);p(57.95,thud(.5,56),1.3);p(57.97,bell(81,1.3),.2);p(59.3,thud(.4,64),1.);p(59.33,bell(86,1.3),.2)
# face
p(60.3,whoosh(.6,200,5000),.5);[p(60.75+rg.uniform(0,1)**.8*1.5,thud(.07,rg.uniform(140,320)),.34,rg.uniform(-.8,.8)) for i in range(60)];p(62.2,boom(42),1.)
[p(62.75+i*.085,key_(),.6,(-1)**i*.15) for i in range(5)];p(63.25,pop(700,.12),.6)
p(63.55,boom(36),1.6);p(63.57,metal(294,3),.4);put(mus,63.57,stab([50,57,62,65,69],1.5),.3);p(64.8,thud(.3,90),.8);p(65.6,bell(86,1.8),.15)
exec(tail)

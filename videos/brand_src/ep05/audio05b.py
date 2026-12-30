"""Mika commercial mix: owner's voice + ducked bed + one designed sound per action (cues from the film itself: cues.json)"""
import json
src=open('base_aud.py').read();I=json.load(open('cues.json'));c=I['C'];END_=I['end']
head=src[:src.index("B=.5;END=D")].replace("C=json.load(open('wrap.json'))['T'];D=C['end']","D=%r"%END_)
tail=src[src.index("def rev(x,d,g)"):].replace("vo_wrap.wav","voice.wav").replace("wrap_vo.wav","mix.wav").replace('fx*.62*(1-.45*e)','fx*.70*(1-.72*e)').replace('1-.70*e','1-.82*e').replace('max()/.94','max()/.84').replace("rev(fx,1.1,.2)","rev(fx,1.7,.24)")
exec(head)
a5=open('audio05.py').read();exec(a5[a5.index("n_=lambda d"):a5.index("B=60/100")])
def click():o=.5*thud(.07,190);x=tick();o[:len(x)]+=x*1.3;y=pop(900,.05);o[:len(y)]+=.35*y[:len(o)];return o
def key2():return key_()*rg.uniform(.75,1.1)
def sonar():t=T(1.6);return np.sin(2*np.pi*(1180*t-90*t*t))*np.exp(-t*3.4)*.6
def ring():return sum(np.pad(bell(m,1.1),(int(i*.09*SR),0))[:int(1.4*SR)] if 0 else 0 for i,m in enumerate(()))if 0 else metal(1318,1.9,.8)
def buzz(d=.42):t=T(d);return flt(np.sign(np.sin(2*np.pi*155*t)),'lowpass',620)*(.55+.45*np.sign(np.sin(2*np.pi*22*t)))*np.minimum(1,np.minimum(t,d-t)*60)
B=60/104;CH=[[50,57,62,65],[46,53,58,62],[43,50,58,62],[45,52,57,61]];R=[74,None,77,76,74,None,69,72,74,None,None,69,70,69,67,None];T0=c['cab']
def mode(t):
    if t<c['lie']:return 1
    if t<c['none']:return -1
    if t<c['cab']-.1:return 1
    if t<c['gap']:return 2
    if t<c['out']:return -1
    if t<c['sc']-.1:return 3
    if t<c['wait']-.3:return 2
    if t<c['sell']:return -1
    if t<c['forgot']:return 1
    if t<c['ran']-.1:return -1
    if t<c['bef']-.1:return 2
    if t<c['q1']:return 1
    if t<c['me']-.1:return 3
    return 2 if t<68.0 else -1
for b0 in np.arange(T0%(B*4)-B*4,END_-1.2,B/2):
    if b0<.02:continue
    k=int(round((b0-T0)/(B/2)));ch=CH[(k//8)%4];M=mode(b0)
    if M<=0:continue
    if k%2==0:put(bt,b0,kick(),.78)
    if M>1 and k%4==2:put(bt,b0,clap(),.36)
    if M>1:put(bt,b0+B/4,hat(),.12,.3)
    x='D-TKD-T-'[k%8]
    if x!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}[x](),.34,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.5),.52)
    if M>1 and k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.13,.25)
    m=R[k%16]
    if m and M>=2:put(mus,b0,pluck(m-(12 if k//16%2 else 0),1.1,.55),.3,-.25)
def pd(a,b,ch):put(mus,a,pad(ch,b-a+.4),.27)
pd(0,c['lie'],[38,45,50,53]);pd(c['lie'],c['none'],[33,45,51]);pd(c['none'],c['cab'],[38,50,57,62]);pd(c['gap'],c['out'],[33,45,52,57]);pd(c['out'],c['buy'],[41,53,57,60,65]);pd(c['v2'],c['wait']-.2,[46,53,58,62]);pd(c['wait'],c['exp'],[38,44,50]);pd(c['exp'],c['ran']-.3,[37,45,50,56]);pd(c['bef'],c['q1'],[45,52,57]);pd(c['me'],END_-.8,[38,50,57,62,65])
p=lambda t,x,g=1,pan=0:put(fx,max(0,t),x,g,pan);W=lambda t,g=.45,q=0:p(t-.3,whoosh(.5,260,6200),g,q)
def fire(d):
    n=int(d*SR);t=np.arange(n)/n;cr=(rg.uniform(0,1,n)>.9993)*rg.normal(0,1,n)*9
    return flt(rg.normal(0,1,n),'bandpass',[160,900])*(.35+.65*t)*1.1+flt(cr,'bandpass',[900,7000])*1.6*(.4+.6*t)
def zap():n=int(.22*SR);t=np.arange(n)/SR;return flt(np.sign(np.sin(2*np.pi*(95*t+3*np.sin(2*np.pi*47*t))))*rg.uniform(.2,1,n),'highpass',900)*np.exp(-t*16)
def glassy(f=1900,d=1.4):t=T(d);return sum(a*np.sin(2*np.pi*f*r*t)*np.exp(-t*k) for r,a,k in((1,1,5),(2.32,.6,8),(3.87,.4,12),(5.2,.2,18)))/2
def clang():return metal(210,2.6,.9)+.7*metal(523,2.6,1.6)
# hook
p(0,boom(40),1.2);p(.01,metal(294,2.4),.24);p(c['r2'],thud(.5,62),1.1);p(c['r2']+.01,metal(330,1.6),.18);p(c['r3'],thud(.5,56),1.2);p(c['r3']+.01,metal(392,1.6),.18)
W(c['l'],.6,-.3);p(c['dn']-.3,riser(.3),.3,-.4);p(c['dn']+.03,boom(34),1.9,-.2);p(c['dn']+.04,metal(156,2.2),.4,-.4);[p(c['dn']+.1+i*.07,pop(520-i*60,.1),.4,-.4) for i in range(6)]
W(c['r'],.6,.3);p(c['up']-.3,riser(.3),.35,.4);p(c['up']+.03,boom(42),1.5,.2);[p(c['up']+.05+i*.07,bell(74+i*3,.7),.13,.4) for i in range(6)]
W(c['lie']-.15,.5);[p(c['lie']+.1+i*.5,heart(),1.5) for i in range(3)];[p(c['lie']+.22+i*.5,heart(),1.) for i in range(3)];p(c['none']-.35,riser(.35),.45);p(c['none'],boom(36),1.9);p(c['none']+.01,metal(262,3),.42)
# cable
W(c['cab'],.7);[p(c['cab']+a,zap(),.6,q) for a,q in((.72,-.3),(.84,.4),(1.08,0))];p(c['cab']+.05,metal(720,1.8,1.5),.22);p(c['cab']+.3,rumble(1.2),.4)
# glass price
W(c['yes']-.1,.5);p(c['yes']-.05,glassy(1500),.3);p(c['p156'],thud(.4,72),1.);p(c['p156']+.02,glassy(1760),.3);p(c['p104']-.3,riser(.3),.3);p(c['p104']+.04,boom(38),1.6);[p(c['p104']+.06+i*.045,glassy(2600-i*170,.6),.18,(-1)**i*.5) for i in range(8)]
p(c['gap'],creak(.8),.12);p(c['gap'],pop(300,.16),.7);p(c['gap']+.45,heart(),1.2);p(c['out']-.35,riser(.35),.45);p(c['out'],boom(42),1.4);p(c['out']+.02,glassy(2100,2),.4,.2);p(c['out']+.1,chain(.9,14),.14)
W(c['mine']+.05,.5);[p(c['mine']+i*.16,whoosh(.16,700,6000),.26) for i in range(4)];p(c['mine']+.75,bell(86,1.2),.16);p(c['right']-.02,thud(.5,58),1.5);p(c['right'],metal(392,2),.26);p(c['right']+.05,bell(81,1.8),.2)
[p(c['news']-.12+i*.1,glassy(1300+i*160,.8),.24,-.6+i*.2) for i in range(7)];p(c['p20'],boom(46),1.1);p(c['p20']+.02,metal(880,1.6),.18);[p(c['p20']+.05+i*.06,coin(),.3,rg.uniform(-.7,.7)) for i in range(8)]
# 1000 + 980
W(c['had']-.15,.6);[p(c['had']-.2+i*.022,slab(10+i*.6),.4,-.7+1.4*rg.uniform()) for i in range(40)];p(c['k1'],thud(.4,64),1.1);p(c['k1']+.02,bell(79,1.2),.16);p(c['still'],click(),.8);[p(c['k98']+rg.uniform(0,1)*1.1,tick(),.5,rg.uniform(-.8,.8)) for i in range(60)];p(c['k98'],pour(1.3),.3);p(c['n98']+.35,bell(86,1.4),.2);p(c['n98']+.35,thud(.3,84),.8)
# columns
W(c['sc'],.6);p(c['sc'],glassy(1100,2),.3,-.4);[p(c['v1']+i*.045,tick(),.45,-.3) for i in range(16)];p(c['v1']+.75,bell(77,1),.16,-.3);p(c['v2n']-.1,glassy(1350),.3,.4);p(c['vr']+.18,thud(.5,58),1.4,.3);p(c['vr']+.2,glassy(2000),.35,.4);p(c['vt'],bell(84,1.5),.24,.2);p(c['vt'],boom(46),.9);p(c['paper'],rip(.35),.45,.3);p(c['paper']+.1,flutter(1.),.7,.3)
# trap
p(c['wait']-.3,flt(whoosh(.5,300,7000)[::-1],'highpass',150),.6);p(c['wait'],boom(31),2.1);p(c['wait']+.02,metal(131,3),.45);p(c['trap'],clang(),.35);p(c['trap'],thud(.6,44),1.5);p(c['trap']+.1,chain(.8,18),.35);p(c['trap']+.15,creak(.9),.2)
[p(c['exp']+.2+i*.5,tick(),1.1,(-1)**i*.3) for i in range(4)];p(c['exp2'],thud(.4,60),.9)
[p(c['d3']+.35+i*.047,tick(),.55,(-1)**i*.25) for i in range(24)];p(c['d27']+.3,bell(76,1),.18);p(c['d3'],fire(c['snap']-c['d3']+.05),.34);p(c['sub'],whoosh(.3,400,6000),.35);p(c['feb']-.15,click(),1.);p(c['feb']-.13,bell(79,1),.15)
p(c['forgot'],thud(.6,46),1.5);[p(c['forgot']+.2+i*.42,heart(),1.6) for i in range(4)];p(c['zero']+.2,riser(.72),.6);p(c['snap']-.01,boom(29),2.8);p(c['snap'],clang(),.85);p(c['snap']+.01,metal(98,3),.6);p(c['snap']+.06,chain(.6,20),.45)
# the buyer
W(c['ran'],.5);p(c['buy2']+.04,click(),1.5);p(c['buy2']+.05,pop(760,.08),.6);p(c['buy2']+.12,bell(88,.6),.12);p(c['cheap']-.2,whoosh(.3,400,6000),.4,.3);p(c['cheap']+.02,thud(.35,78),1.1,.3);p(c['got']+.45,thud(.5,56),1.3);p(c['got']+.47,glassy(1200),.3);p(c['without']+.35,boom(42),1.3);p(c['without']+.36,metal(185,1.8),.32);p(c['without']+.36,pop(180,.2),.8)
# before you panic
W(c['bef'],.4);p(c['red']-.12,whoosh(.25,3000,300),.5,-.4);p(c['red']+.08,boom(36),1.7,-.3);W(c['lime']+.2,.4,.3);p(c['lime']+.27,pop(640,.12),.7,.3);p(c['lime']+.3,coin(),.4,.3);W(c['ask'],.6);[p(c['ask']-.05+rg.uniform(0,1)**.8*1.,thud(.07,rg.uniform(150,340)),.34,rg.uniform(-.8,.8)) for i in range(50)];p(c['ask']+.75,bell(81,1.6),.2)
W(c['q1']-.1,.5);p(c['q1']+.15,whoosh(.45,2500,200),.45);p(c['q1']+.5,thud(.5,50),1.2);p(c['q2b']-.5,riser(.4),.3);p(c['q2b']-.1,glassy(2100,2),.4,.3);p(c['q2b']-.08,boom(46),1.)
# you
W(c['you'],.5);p(c['you']+.2,flutter(1.8),.6);p(c['for2'],thud(.4,62),1.);W(c['wr']-.1,.45);[p(x,key2(),.5,(-1)**i*.15) for i,x in enumerate(np.linspace(c['wr']+.1,c['wr']+1.1,20))]
W(c['me'],.7);[p(c['me']-.05+rg.uniform(0,1)**.8*.9,thud(.07,rg.uniform(140,320)),.34,rg.uniform(-.8,.8)) for i in range(55)];p(c['me']+.6,boom(34),1.9);p(c['me']+.62,metal(294,3),.4);p(c['no']-.05,pop(520,.1),.6);p(c['no'],bell(86,1.8),.18);put(mus,68.0,stab([50,57,62,65,69],1.6),.32)
exec(tail)

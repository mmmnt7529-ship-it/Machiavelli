"""Mika commercial mix: owner's voice + ducked bed + one designed sound per action (cues from the film itself: cues.json)"""
import json
src=open('base_aud.py').read();I=json.load(open('cues.json'));c=I['C'];END_=I['end']
head=src[:src.index("B=.5;END=D")].replace("C=json.load(open('wrap.json'))['T'];D=C['end']","D=%r"%END_)
tail=src[src.index("def rev(x,d,g)"):].replace("vo_wrap.wav","voice.wav").replace("wrap_vo.wav","mix.wav").replace('fx*.62*(1-.45*e)','fx*.70*(1-.62*e)').replace('1-.70*e','1-.77*e').replace('max()/.94','max()/.84').replace("rev(fx,1.1,.2)","rev(fx,1.7,.24)")
exec(head)
a5=open('audio05.py').read();exec(a5[a5.index("n_=lambda d"):a5.index("B=60/100")])
def click():o=.5*thud(.07,190);x=tick();o[:len(x)]+=x*1.3;y=pop(900,.05);o[:len(y)]+=.35*y[:len(o)];return o
def key2():return key_()*rg.uniform(.75,1.1)
def sonar():t=T(1.6);return np.sin(2*np.pi*(1180*t-90*t*t))*np.exp(-t*3.4)*.6
def ring():return sum(np.pad(bell(m,1.1),(int(i*.09*SR),0))[:int(1.4*SR)] if 0 else 0 for i,m in enumerate(()))if 0 else metal(1318,1.9,.8)
def buzz(d=.42):t=T(d);return flt(np.sign(np.sin(2*np.pi*155*t)),'lowpass',620)*(.55+.45*np.sign(np.sin(2*np.pi*22*t)))*np.minimum(1,np.minimum(t,d-t)*60)
B=60/100;CH=[[50,57,62,65],[46,53,58,62],[53,57,60,65],[48,55,60,64]];R=[74,None,77,81,79,None,77,74,72,None,74,77,76,74,72,None];T0=c['home']
def mode(t):
    if t<c['wait']:return 1
    if t<T0:return -1
    if t<c['logo']:return 1
    if t<c['four']-.4:return 2
    if t<c['pro']:return 1
    if t<c['pro']+.7:return -1
    if t<c['rad']-.4:return 3
    if t<c['wor']-.4:return 1
    if t<c['desk']-.3:return 2
    if t<c['gone']:return 1
    if t<c['mon']+2:return -1
    if t<c['all']:return 1
    if t<c['cta']-.4:return 3
    if t<c['px']:return 2
    if t<c['coy']+.95:return -1
    return 3 if t<END_-2.4 else -1
for b0 in np.arange(T0%(B*4)-B*4,END_-1.4,B/2):
    if b0<.02:continue
    k=int(round((b0-T0)/(B/2)));ch=CH[(k//8)%4];M=mode(b0)
    if M<=0:continue
    if k%2==0:put(bt,b0,kick(),.72)
    if M>1 and k%4==2:put(bt,b0,clap(),.34)
    if M>1:put(bt,b0+B/4,hat(),.12,.3)
    x='D-TKD-T-'[k%8]
    if x!='-':put(bt,b0,{'D':dum,'T':tak,'K':ka}[x](),.32,-.25)
    if k%8 in(0,3,6):put(mus,b0,sub(ch[0]-12,.5),.5)
    if M>1 and k%8 in(1,3,6):put(mus,b0,stab(ch[1:]),.13,.25)
    m=R[k%16]
    if m and M>=2:put(mus,b0,pluck(m-(12 if k//16%2 else 0),1.1,.55),.3,-.25)
def pd(a,b,ch):put(mus,a,pad(ch,b-a+.4),.26)
pd(0,c['wait'],[38,45,50]);pd(c['wait'],c['own'],[34,46,53,58]);pd(c['own'],T0,[38,45,50,53]);pd(c['logo'],c['start'],[41,53,57,60,65]);pd(c['pro'],c['rad'],[38,50,57,62]);pd(c['desk'],c['big'],[43,50,58]);pd(c['big'],c['plan'],[33,45,52,57]);pd(c['px'],c['coy']+1,[38,50,57]);pd(c['coy']+1,END_-1,[41,53,57,60,65])
p=lambda t,x,g=1,pan=0:put(fx,max(0,t),x,g,pan);W=lambda t,g=.45,q=0:p(t-.3,whoosh(.5,260,6200),g,q)
for t in I['PR']:p(t,click(),1.05,.12)
for a,b,n in I['types']:[p(x,key2(),.42,(-1)**i*.15) for i,x in enumerate(np.linspace(a,b,int(n)))]
# hook
p(0,boom(44),.9);p(.05,metal(523,1.6),.14);p(.1,pop(420,.1),.4);p(c['p40']-.15,whoosh(.3,400,7000),.4,-.3);p(c['p40'],boom(40),1.1);p(c['p40']+.02,bell(81,1.3),.2,-.3);p(c['p45']-.15,whoosh(.3,400,7000),.4,.3);p(c['p45'],boom(42),1.1);p(c['p45']+.02,bell(86,1.3),.2,.3);p(c['inv'],pop(620,.12),.6)
p(c['wait']-.12,riser(.12),.2);p(c['wait'],boom(32),2.2);p(c['wait']+.01,metal(147,3),.5);[p(c['wait']+.7+i*.85,heart(),1.4) for i in range(6)];[p(c['wait']+.82+i*.85,heart(),.8) for i in range(6)]
[p(c['less']+.1+i*.13+.9,coin(),.3,rg.uniform(-.7,.7)) for i in range(14)];p(c['less']+.12,thud(.5,58),1.2);p(c['same'],creak(.8),.1)
W(c['own']);p(c['own']+.1,thud(.4,80),.8,-.4);p(c['where'],pop(700,.14),.7,-.3);p(c['where'],bell(79,1),.12)
W(c['home']-.05,.7);p(c['tg']+.1,whoosh(.25,600,7000),.3);p(c['res'],pop(880,.08),.4);p(c['hitR']+.05,whoosh(.25,500,6000),.3)
p(c['logo']-.35,riser(.4),.4);p(c['logo'],boom(36),1.8);p(c['logo']+.02,metal(294,3),.42);[p(c['logo']+.1+rg.uniform(0,1)**.8*.9,thud(.07,rg.uniform(160,340)),.32,rg.uniform(-.8,.8)) for i in range(45)];p(c['logo']+.95,bell(86,2),.26);p(c['start']-1.15,flt(whoosh(.6,300,7000)[::-1],'highpass',200),.4)
for t in(c['start']+.45,c['q'],c['card'],c['fund'],c['pro']+.22,c['ask4']+.4,c['rad']+.3,c['wor']+.95,c['mil']+.35,c['plan']+.12,c['term']+.5,c['mc']+.3,c['mc']+1.75,c['mt']+.3,c['mn']+.3,c['ma']+1.1):p(t,pop(760,.07),.5);p(t+.05,bell(88,.5),.09)
for t in(c['send']+.08,c['ask4']-.12,c['wor']+.55,c['mc']+1.42,c['ma']+.85,c['name']+1.05):p(t,whoosh(.16,900,7000),.3)
# stock
[p(c['cand']+.12+i*.035,slab(20+i*2),.5,-.6+1.2*i/22) for i in range(22)];p(c['cand']+.75,metal(880,1,2),.12);p(c['cand']+.95,metal(660,1,2),.12);p(c['gain'],boom(44),1.);p(c['gain']+.02,bell(84,1.4),.22);p(c['debt'],thud(.4,64),1.);p(c['debt']+.02,metal(392,1.6),.16);W(c['fv'],.5);p(c['fv']+.75,creak(.9),.16);p(c['fv']+1.15,metal(700,1.6),.22,-.3);p(c['fv']+1.35,metal(930,1.4),.16,.3)
[p(c['four']-.02+i*.13,thud(.3,90+i*12),.8,-.5+i*.33) for i in range(4)]
# pro
p(c['pro']-.35,riser(.4),.45);p(c['pro']+.08,boom(32),2.1);p(c['pro']+.1,metal(262,3.2),.5);p(c['pro']+.2,chain(.7,16),.22);p(c['pro']+.35,bell(93,2),.16)
for i,k in enumerate(('r1','r2','r3','r4')):p(c[k]-.05,thud(.3,84+i*10),.9);p(c[k],bell(74+i*3,1),.2);p(c[k]-.02,rumble(.35),.35)
[p(c['tools']+.12+i*.09,metal(520+i*70,1,2.4),.17,-.6+i*.24) for i in range(6)];W(c['tools'],.4)
# radar
W(c['rad']+.4,.6);[p(c['rad']+.6+i*1.37,sonar(),.34,(-1)**i*.4) for i in range(5)];[p(c['t%d'%i]-.05,pop(420+i*60,.12),.7,(-1)**i*.3) for i in(1,2,3)];p(c['t4']-.05,thud(.4,56),1.3);p(c['t4'],metal(233,1.6),.22)
# world
W(c['wor']+1.15,.6);p(c['wor']+1.3,rumble(1.),.5);p(c['eg'],tak(),.8,-.3);p(c['eg']+.1,dum(),.8,-.3);p(c['gold'],metal(330,2.2,1),.34,.4);[p(c['btc']+i*.07,coin(),.35,-.4) for i in range(4)];[p(c['us']+i*.06,slab(18+i*6),.6,.4) for i in range(5)];p(c['one'],bell(86,1.4),.2)
# desk
W(c['desk'],.6);p(c['co'],thud(.35,86),.9,-.4);p(c['inve'],thud(.35,96),.9,.4);p(c['inve']+.4,coin(),.5);p(c['new'],riser(1.1),.3);p(c['off']+.02,boom(40),1.4);[p(c['off']+i*.13,pop(380+i*50,.1),.55,(-1)**i*.5) for i in range(6)]
[p(c['mil']+.6+i*.06,thud(.12,150-i*8),.6) for i in range(6)];[p(c['big']-.2+i*.07,pop(300+i*30,.1),.5,-.4+i*.2) for i in range(5)];p(c['gone'],boom(32),2.2);p(c['gone']+.02,whoosh(.8,300,8000),.6,.5);p(c['gone']+.03,metal(165,2.8),.4);[p(c['gone']+.3+i*.15,slab(30-i*5),.8) for i in range(6)];[p(c['mon']+.1+i*.6,heart(),1.3) for i in range(3)];[p(c['mon']+2.4+i*.16,slab(24+i*8),.7) for i in range(3)];p(c['mon']+2.8,bell(84,1.2),.2)
p(c['plan']+.4,thud(.4,62),1.,-.3);p(c['prom']+.1,thud(.5,48),1.3,.3);p(c['prom']+.15,metal(208,1.6),.22,.3)
p(c['p20']-.1,thud(.35,76),1,-.4);p(c['p20'],bell(77,1),.16,-.4);p(c['p15']-.05,thud(.35,88),1,.4);p(c['p15'],bell(81,1),.16,.4);[p(c['dif']+.45+i*.18,slab(12+i*14),.9,-.4+i*.4) for i in range(3)];p(c['which']+1.4,rumble(.5),.5);p(c['which']+1.75,bell(86,1.2),.18)
# free tools
W(c['all'],.5);W(c['free']-.4,.5);[p(c['free']+.25+i*.3,pop(400+i*45,.12),.6,(-1)**i*.5) for i in range(6)];p(c['m0'],boom(40),1.5);p(c['m0']+.02,bell(86,1.8),.26);p(c['m0']+.1,chain(.5,10),.14)
[p(c['mc']+1.85+i*.1,thud(.3,90),.7,-.4+.8*i) for i in range(2)];[p(c['mc']+2.08+i*.26,slab(24+i*6),.8) for i in range(5)];[p(c['mt']+[.75,.57,.45][i],thud(.4,60+i*16),1.1,[0,-.4,.4][i]) for i in range(3)];p(c['mt']+.8,bell(86,1.2),.2);p(c['mn']+.42,rip(.4),.35);p(c['mn']+.5,flutter(.9),.7);p(c['mn']+1.1,thud(.3,90),.7)
p(c['ma']+1.62,thud(.12,220),.7);p(c['ma']+1.95,buzz(),.3);p(c['ma']+2.0,metal(1318,1.8,.8),.34);p(c['ma']+2.2,metal(1318,1.8,.8),.28);p(c['ma']+2.42,metal(1760,1.6,.9),.22)
# finale
W(c['cta']-.3,.7);p(c['px'],pop(420,.12),.6);p(c['coy'],thud(.4,70),.9);p(c['coy']+.6,riser(.4),.4);[p(c['coy']+1.15+rg.uniform(0,1)**.8*.9,thud(.07,rg.uniform(140,320)),.32,rg.uniform(-.8,.8)) for i in range(50)];p(c['coy']+1.25,boom(38),1.8);p(c['coy']+1.27,metal(349,3),.36);p(c['end'],bell(89,1.6),.2);p(c['end']+.4,pop(520,.1),.5,.4);p(c['end']+2.2,bell(84,1.6),.2);p(END_-1.7,boom(40),.9);put(mus,END_-1.7,stab([53,57,60,65,69],1.6),.3)
exec(tail)

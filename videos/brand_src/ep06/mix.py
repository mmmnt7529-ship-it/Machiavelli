"""Episode 6 mix: owner's voice + two real loops cut to the story + real sound effects placed by their own peak"""
import json,numpy as np,subprocess
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.io import wavfile
SR=48000;I=json.load(open('cues.json'));c=I['C'];E=I['end'];N=int(E*SR)
def load(n):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'sfx/{n}.mp3','-f','f32le','-ar',str(SR),'-ac','2','-'],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
PK=dict(boom=.13,buzz=.06,cheer=2.6,coaster=11.89,coins=.34,count=3.9,crack=.05,down=1.7,fire=.91,flick=.23,glitch=.37,heart=0,impact=.16,kaching=.37,page=.27,pop=.03,riser=4.13,scratch=.13,shimmer=.61,slab=.37,smash=.05,stamp=.02,tick=.13,tile=0,typing=0,wad=0,wadb=.07,whoosh=1.46,whooshd=1.18,bar=0)
S={};G={}
for n in list(PK)+['loopA','loopB']:
    x=load(n);S[n]=x/np.abs(x).max()
f=lambda x,k,h:sosfilt(butter(2,h,k,fs=SR,output='sos'),x,axis=0)
fx=np.zeros((N,2));bed=np.zeros((N,2))
def p(t,n,g=1,pan=0,pre=9,post=9,rate=1,hp=0,lp=0,rev=0,b=None):
    x=S[n];pk=PK.get(n,0)
    if rate!=1:
        q=int(round(100/rate));x=resample_poly(x,q,100,axis=0);pk/=rate
    a=max(0,int((pk-pre)*SR));e=min(len(x),int((pk+post)*SR));x=x[a:e].copy();pk-=a/SR
    if rev:x=x[::-1];pk=len(x)/SR-pk
    if hp:x=f(x,'highpass',hp)
    if lp:x=f(x,'lowpass',lp)
    k=min(int(.012*SR),len(x)//4);r=min(int(.12*SR),len(x)//3)
    if a>0:x[:k]*=np.linspace(0,1,k)[:,None]
    x[-r:]*=np.linspace(1,0,r)[:,None]
    i=int((t-pk)*SR)
    if i<0:x=x[-i:];i=0
    x=x[:max(0,N-i)];o=fx if b is None else b
    o[i:i+len(x),0]+=x[:,0]*g*min(1,1-pan);o[i:i+len(x),1]+=x[:,1]*g*min(1,1+pan)
W=lambda t,g=.4,q=0,r=1.35:p(t,'whoosh',g,q,.5,.45,r)
WD=lambda t,g=.42,q=0:p(t,'whooshd',g,q,.6,.8,1.15)
IC=lambda t,g=.28,q=0,r=1:p(t+.05,'pop',g,q,rate=r)
RI=lambda t,d=.8,g=.35:p(t,'riser',g,0,d,.02)
# bundles landing one by one (the same times the picture uses)
def ST(a,step,n,g=.28,q=0,r=1,d=.24):
    for i in range(n):p(a+i*step+d*.85,'wadb',g*(1+.35*(i==n-1)),q,pre=.07,post=.16,rate=r+.018*i)
C=c
# ---------- hook: ten bundles, the number, the rain of notes
p(.03,'impact',.55,post=1.2)
for t in(.03,.1,.19,.30,.46):p(t+.02,'wadb',.55,rate=.95+t*.3)
p(.66,'wadb',.8,rate=.8);p(.66,'boom',.75,post=.8);p(.5,'kaching',.25);p(.5,'stamp',.45);p(.7,'count',.35,pre=.0,post=.6)
W(C['jan'],.5);[p(C['jan']+.2+i*.07,'page',.5,(-1)**i*.2,pre=.1,post=.14,rate=1.3) for i in range(4)];p(C['jan']+.48,'stamp',.6);p(C['jan']+.48,'page',.45,pre=.1);IC(1.95,.25,.4);W(2.14,.3);IC(2.25,.25,-.4)
# ---------- three people, three choices
W(C['w1'],.5,-.3);ST(C['w1']-.3,.045,10,.2,-.2);p(C['w1b'],'bar',.75,-.2,pre=0,post=1.1);p(C['w1b']+.05,'shimmer',.3,-.2);IC(3.95,.25,-.3)
W(C['w2'],.5,.3);ST(C['w2']-.3,.045,10,.2,.2);p(C['w2b'],'kaching',.5,.2,post=.55);p(C['w2b']+.1,'coins',.35,.2,post=.5);IC(5.1,.25,.3)
W(C['w3'],.5,-.3);ST(C['w3']-.3,.045,10,.2,-.2);p(C['w3b']+.05,'slab',.5,-.1,pre=.2,post=.3);p(C['w3b']+.05,'boom',.6,-.1);IC(6.75,.25,.3)
WD(C['q']+.18,.55);[ST(C['q']-.3+j*.07,.03,10,.13,(.5,0,-.5)[j]) for j in range(3)];[IC(t,.24,q) for t,q in((7.45,.5),(7.5,0),(7.55,-.5))];W(C['q2'],.45,.2);RI(C['g']-.05,.5,.3)
# ---------- gold, of course ... no
W(C['g']-.03,.35);p(C['g']-.02,'bar',.7,pre=0,post=.9);p(C['g']+.1,'bar',.5,.1,pre=0,post=.6,rate=1.08);p(C['cr']+.18,'stamp',.45);p(C['cr']+.18,'shimmer',.6);p(C['cr']+.7,'cheer',.32,post=.25,pre=1.0);IC(9.2,.2,-.4);IC(9.35,.2,.4)
p(C['nah']-.05,'scratch',.75);p(C['nah']+.06,'impact',1.0,post=.9);p(C['nah']+.06,'boom',.9);p(C['nah']+.06,'smash',.35);p(C['nah']+.2,'buzz',.2,post=.5);IC(10.35,.22,-.4)
p(C['g96']-.02,'smash',.8,post=1.0);p(C['g96']+.35,'coins',.12,.3)
# ---------- the scoreboard
ST(C['g96']-.1,.028,9,.12,.2);W(C['n96']-.14,.32);p(C['n96']+.02,'wadb',.5,.2);p(C['n96']+.06,'down',.28,.2,pre=.5,post=.3);p(C['n96']+.08,'stamp',.42);IC(12.0,.22,.2)
W(C['d']-.04,.45,-.2);p(C['n112']-.25,'count',.45,pre=.25,post=.35);ST(C['n112']-.4,.16,2,.35);p(C['n112']+.08,'kaching',.5,post=.7);IC(14.4,.22,.3)
W(C['e']-.04,.45,.2);W(C['e2']-.03,.35);RI(C['n123']-.02,.7,.32);ST(C['n123']-.45,.16,3,.4);p(C['n123']-.25,'count',.45,pre=.3,post=.35);p(C['n123']+.06,'kaching',.55);p(C['n123']+.06,'boom',.7);IC(18.4,.22)
WD(C['k']-.03,.45);RI(C['wait']-.03,1.15,.5);p(20.1,'shimmer',.35);W(20.47,.35);IC(19.95,.2,.4);p(C['wait']-.1,'cheer',.2,pre=1.1,post=.1)
p(C['wait']-.02,'scratch',.8);p(C['wait'],'glitch',.5,post=.5);p(C['wait']+.02,'impact',.8,lp=3000,post=2.2);IC(C['wait']+.04,.25,.4);IC(C['wait']+.2,.25,-.4);p(C['wait']+.25,'heart',.5,post=.55)
# ---------- same market, two worlds
WD(C['s']+.12,.4);p(C['s']+.1,'slab',.4,pre=.15,post=.3);RI(C['s2']-.02,.5,.3);p(C['s2']+.03,'crack',.95,post=.9);p(C['s2']+.03,'boom',.9);p(C['s2']+.1,'slab',.55,pre=.05,post=.75,rate=.85);IC(22.95,.25)
p(C['b']-.02,'fire',.55,pre=.35,post=.7);ST(C['b']-.3,.03,10,.16);RI(C['b60']-.08,.6,.3);p(C['b60']-.02,'down',.5,pre=.8,post=.5);[p(C['b60']-.06+i*.07,'wadb',.5,(-1)**i*.5,rate=.9-.05*i) for i in range(4)];p(C['b60']+.04,'boom',.7);p(C['b60']+.05,'fire',.4,post=.9);p(C['b60']+.52,'stamp',.7);p(C['b60']+.52,'buzz',.15,post=.4);IC(25.3,.2,-.4);IC(25.55,.2,.4)
WD(C['x']+.15,.5);ST(C['x']-.3,.03,10,.16);p(C['x']+.5,'pop',.4,.3,rate=.8);RI(C['x5']-.02,.55,.3);W(C['x5']-.02,.4)
p(C['x5']+.85,'count',.8,pre=.85,post=.25);[p(C['x5']+.25+i*.05,'wadb',.2,(i%3-1)*.4,rate=.85+.03*i) for i in range(16)];p(C['half'],'boom',.6);p(C['x5']+1,'kaching',.7);p(C['half']+.1,'cheer',.26,pre=.5,post=.7);p(C['x5']+1.05,'coins',.45,post=1);IC(27.05,.2,-.3);IC(27.9,.2,.3)
W(C['r']-.04,.45,-.3);p(C['r']+.15,'typing',.5,post=1.05);p(C['r']+1.25,'stamp',.25);IC(30.25,.24,.4);IC(30.45,.24,-.4)
p(C['lis']-.02,'glitch',.6,post=.5);p(C['lis']+.08,'impact',.7,lp=3500,post=1.0);[p(C['lis']-.3+i*.03,'pop',.1,(i%7-3)/4,rate=.65+.02*i) for i in range(20)]
# ---------- the ride
WD(C['c']-.04,.4);p(C['top']+.35,'coaster',.62,.0,pre=3.8,post=1.1);W(C['aug']-.03,.35,.2);W(C['fly']-.02,.35,-.2);RI(C['top'],1.0,.35);W(C['top']-.01,.3)
p(C['top']+.12,'stamp',.6);p(C['top']+.12,'boom',.45);p(C['top']+.3,'pop',.35);p(C['top']+.12,'shimmer',.25)
W(C['fall']-.03,.5);p(C['fall']+.25,'down',.7,pre=.35,post=.8);p(C['fall']+.15,'coaster',.42,pre=.15,post=1.1);p(C['fall']+.05,'cheer',.22,post=.6,pre=.05);p(C['n316']+.35,'impact',.75,post=1.0);p(C['n316']+.35,'boom',.8);p(C['n316']+.42,'stamp',.5)
p(C['los']-.02,'glitch',.55,post=.5);RI(C['los']+.34,.35,.2);[p(C['los']+.35+i*.07,'wadb',.5,(-1)**i*.5,rate=.9-.05*i) for i in range(4)];p(C['p40'],'stamp',.8);p(C['p40'],'boom',.85);p(C['p40']+.02,'buzz',.18,post=.45);IC(39.9,.2,.4);IC(40.1,.2,-.4)
WD(C['eq']+.1,.35);ST(C['eq']-.3,.035,6,.2,.35);ST(C['eq']+.2,.035,6,.24,-.35);p(C['eq']+.72,'stamp',.65);p(C['eq']+.72,'wadb',.5);IC(41.3,.25)
# ---------- gold, the same story
W(C['m']-.03,.35);p(C['m']+.05,'bar',.6,pre=0,post=1.3);p(C['m']+.35,'shimmer',.4);W(C['mar']-.03,.4,.2);p(C['mar']+.58,'page',.65,pre=.2);p(C['mar']+.7,'stamp',.4)
RI(C['n76']+.02,.5,.28);W(C['n76']-.03,.35);p(C['n76']+.3,'count',.4,pre=.3,post=.15);p(C['n76']+.46,'boom',.7);p(C['n76']+.46,'shimmer',.45);IC(45.2,.2,-.4)
W(C['loss']-.03,.45,-.2);p(C['loss']+.55,'down',.6,pre=1.0,post=.4);p(C['loss']+.3,'coins',.3,post=.6);p(C['loss']+.73,'impact',.5,post=.6)
W(C['qrt']-.02,.35);p(C['qrt']+.32,'crack',.85,.2,post=.5);p(C['qrt']+.34,'bar',.45,.2,pre=0,post=.9);p(C['qrt']+.42,'stamp',.6);p(C['qrt']+1.1,'whooshd',.2,.4,rate=1.1);IC(47.3,.2,.4)
# ---------- best stock, and who it hurt
WD(C['z']+.12,.45);p(C['z']+.2,'shimmer',.6);p(C['z']+.15,'stamp',.35);p(C['z']+.75,'cheer',.17,pre=.7,post=.3);IC(48.75,.2,-.4)
p(C['zl']-.03,'scratch',.2);p(C['zl']+.03,'impact',.5,post=.5);[p(C['zl']+.1+i*.055,'pop',.15,.1+.1*i,rate=1.25-.07*i) for i in range(8)];[p(C['zl']+.62+i*.05,'tile',.16,.3,pre=0,post=.15,rate=1.3) for i in range(5)];IC(50.1,.2,.4)
p(C['ask']-.02,'fire',.22,pre=.2,post=.5);p(C['ask']+.06,'boom',.6);p(C['ask']+.05,'heart',.45,post=.7);IC(51.05,.2,-.4);IC(51.25,.2,.4)
p(C['one']-.02,'smash',.6,post=.8);[p(C['one']+.47+i*.055,'flick',.4,.5-.5*(i%3),pre=.1,post=.14,rate=1+.03*i) for i in range(11)];W(C['when']-.02,.35);p(C['when']+.1,'stamp',.6);p(C['when']+.35,'buzz',.12,post=.3);p(C['when']+.45,'tick',.5,post=.75)
# ---------- you
WD(C['y']+.05,.35);ST(C['y']-.35,.04,10,.24);p(C['y']+.2,'stamp',.45);p(C['y']+.2,'kaching',.25);W(C['yr']-.12,.35);IC(54.95,.24,.4);IC(55.15,.24,-.4);p(C['yr']+.2,'tick',.6,post=.75)
W(C['o1']-.03,.4,-.3);p(C['o1'],'bar',.55,pre=0,post=.6);W(C['o2']-.03,.4,.3);p(C['o2']+.02,'kaching',.45,post=.5);W(C['o3']-.03,.4,-.3);p(C['o3']+.03,'slab',.45,pre=.1,post=.3);W(C['o4']-.03,.35)
p(C['o4']+.14,'slab',.7,pre=.1,post=.4,rate=1.1);p(C['o4']+.5,'tile',.9,pre=0,post=.5);p(C['o4']+.6,'pop',.4,rate=.7);p(C['o4']+.62,'wadb',.45)
for k in range(4):IC(C[f'o{k+1}']+.05,.2,0,1+.12*k)
W(C['wr']-.03,.4);p(C['wr']+.05,'typing',.45,post=.35);p(C['wr']+.5,'pop',.4,rate=1.3);[IC(59.42+i*.08,.16,.5-.33*i,1+.1*i) for i in range(4)]
p(C['me']-.03,'smash',.5,post=.6);[p(C['me']-.1+i*.03,'pop',.11,(i%7-3)/4,rate=.65+.02*i) for i in range(20)];p(C['me']+.45,'impact',.8);p(C['me']+.45,'boom',.5);p(C['me']+.5,'shimmer',.5);p(C['no'],'pop',.4);p(C['no']+.02,'shimmer',.2)
# ---------- bed: (start, end, loopA gain, loopB gain, lowpass, fade out)
Z=[(0,C['q']-.05,.75,.35,0,.05),(C['q']-.05,C['g']-.1,.0,.65,1500,.05),(C['g']-.06,C['nah']-.06,.8,.5,0,.01),(C['g96']-.06,C['k'],.6,.45,0,.03),(C['k'],C['wait']-.03,.8,.5,0,.01),(C['s']-.05,C['s2']-.05,.0,.6,1100,.03),(C['s2'],C['x']-.05,.7,.3,0,.03),(C['x']-.05,C['r']-.08,.85,.55,0,.03),(C['r']-.05,C['lis']-.05,.0,.65,1500,.03),(C['lis']+.05,C['c']-.05,.0,.55,700,.05),(C['c']-.05,C['top']-.02,.7,.55,0,.04),(C['top'],C['fall']-.05,.0,.6,1200,.05),(C['fall'],C['eq']-.05,.85,.4,0,.04),(C['eq']-.05,C['m']-.05,.35,.5,0,.04),(C['m']-.05,C['z']-.06,.65,.45,0,.04),(C['z']-.06,C['zl']-.03,.8,.5,0,.01),(C['ask']-.05,C['one']-.06,.0,.6,900,.05),(C['one']-.05,C['o1']-.06,.5,.55,0,.03),(C['o1']-.05,C['me']-.1,.8,.5,0,.03),(C['me']+.4,E-.05,.75,.5,0,1.3)]
bar=2.4;pos=0
for a,b,ga,gb,lp,fo in Z:
    n=int((b-a)*SR);x=np.zeros((n,2));ix=np.arange(n)
    for g,k in((ga,'loopA'),(gb,'loopB')):
        if g:L=S[k];x+=g*L[(ix+int((int(a/bar)%4)*bar*SR))%len(L)]
    if lp:x=f(f(x,'lowpass',lp),'lowpass',lp)*1.25
    r=int(min(fo,(b-a)/2)*SR)+1;x[-r:]*=np.linspace(1,0,r)[:,None];x[:200]*=np.linspace(0,1,200)[:,None];i=int(a*SR);bed[i:i+n]+=x[:N-i]

sr,v=wavfile.read('voice.wav');v=v.astype(float)/(32768 if v.dtype==np.int16 else 1);v=v if v.ndim==1 else v.mean(1);assert sr==SR
v=np.pad(v,(0,max(0,N-len(v))))[:N]
e=np.abs(v);k=int(.03*SR);e=np.sqrt(np.convolve(e**2,np.ones(k)/k,'same'));e=np.clip(e/np.percentile(e[e>.01],70),0,1);e=sosfiltfilt(butter(1,5,fs=SR,output='sos'),e).clip(0,1)[:,None]
# carve the voice band out of the music, then duck
mid=sosfilt(butter(2,[900,3600],'bandpass',fs=SR,output='sos'),bed,axis=0);bed=bed-mid*.45*e
mf=sosfilt(butter(2,[700,4200],'bandpass',fs=SR,output='sos'),fx,axis=0);fx=fx-mf*.5*e
rms=lambda x:np.sqrt((x**2).mean());act=(e[:,0]>.25)
vr=rms(v[act]);M=bed*(vr*.62/rms(bed))*(1-.60*e);F=fx*(vr*2.3/np.percentile(np.abs(fx[np.abs(fx)>1e-3]),98))*(1-.62*e)
mx=v[:,None]*1.0+M+F
# soft knee only above 0.7, so punches stay punchy
g=1/ max(vr*7.1,1e-9);mx*=g;a=np.abs(mx);mx=np.where(a>.55,np.sign(mx)*(.55+.27*np.tanh((a-.55)/.27)),mx)
q=int(.05*SR);mx[-q:]*=np.linspace(1,0,q)[:,None]
wavfile.write('mix.wav',SR,(mx*32767).astype(np.int16))
db=lambda x:20*np.log10(x+1e-9);print('voice',db(rms(v[act])*g),'music under voice',db(rms(M[act])*g),'fx under voice',db(rms(F[act])*g))

# words that must stay clear: fx+music vs voice in the speech band
bp=butter(4,[300,4000],'bandpass',fs=SR,output='sos');B=lambda x:sosfilt(bp,x.mean(1) if x.ndim>1 else x)
vb,ob=B(v),B(M+F);bad=[]
for w in json.load(open('../e6/wt.json')):
    a_,b_=(w['start'],w['end']) if isinstance(w,dict) else (w[1],w[2]);a_,b_=int(a_*SR),int(b_*SR)
    if b_-a_<2000 or b_>N:continue
    d=db(rms(vb[a_:b_]))-db(rms(ob[a_:b_]))
    if d<4:bad.append((round(a_/SR,2),w['word'] if isinstance(w,dict) else w[0],round(float(d),1)))
print('tight words',bad)

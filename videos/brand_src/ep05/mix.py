"""Episode 5 v2 mix: owner's voice + two real loops cut to the story + real sound effects placed by their own peak"""
import json,numpy as np,subprocess
from scipy.signal import butter,sosfilt,sosfiltfilt,resample_poly
from scipy.io import wavfile
SR=48000;I=json.load(open('cues.json'));c=I['C'];E=I['end'];N=int(E*SR)
def load(n):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'sfx/{n}.mp3','-f','f32le','-ar',str(SR),'-ac','2','-'],capture_output=True).stdout,np.float32).reshape(-1,2).astype(float)
PK=dict(boom=.13,button=.17,buzz=0,chain=3.84,chime=.24,clink=0,coins=.34,glitch=.37,heart=0,ignite=.54,impact=.09,kaching=.37,lego=1.36,page=1.91,pop=.02,reel=3.19,rev=1.52,riser=4.13,shimmer=.38,smash=.1,snap=.06,spark=0,stamp=.03,swish=.11,tick=0,typing=0,whoosh=1.47,whooshd=1.18,flutter=0,fire=0,drone=0)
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
W=lambda t,g=.4,q=0,r=1.35:p(t,'whoosh',g,q,.5,.45,r)          # whip / zoom
WD=lambda t,g=.45,q=0:p(t,'whooshd',g,q,.6,.8,1.15)
IC=lambda t,g=.3,q=0,r=1:(p(t+.03,'pop',g,q,rate=r),p(t+.02,'swish',g*.3,q,rate=1.4)) # every icon that lands
RI=lambda t,d=.8,g=.35:p(t,'riser',g,0,d,.02)
# ---------- hook
p(0.02,'impact',.8,post=2.5);p(.02,'glitch',.35,rate=1.2)
W(c['r2']-.03,.45,.3);p(c['r2']+.05,'stamp',.6);p(c['r2']+.05,'boom',.4,post=.8)
W(c['r3']-.03,.45,-.3);p(c['r3']+.05,'stamp',.7,rate=.9);p(c['r3']+.05,'boom',.5,post=.8)
W(c['l'],.5,-.4);RI(c['dn']+.02,.5,.3);p(c['dn']+.05,'smash',.55,-.2,post=1);p(c['dn']+.05,'boom',.85,-.2);p(c['dn']+.6,'whooshd',.2,-.4,rate=.8);p(5.1,'buzz',.13,-.4,post=.4)
W(c['r'],.5,.4);RI(c['up']+.02,.5,.3);p(c['up']+.05,'shimmer',.45,.3);p(c['up']+.05,'boom',.6,.2);p(c['up']+.5,'kaching',.25,.4)
p(c['lie']-.02,'glitch',.75,post=1);p(c['lie']+.1,'heart',1.05,post=1.35);[IC(t,.28,q) for t,q in((9.35,-.5),(9.6,.5),(9.85,-.5))];p(c['none'],'rev',.35,post=.03)
p(c['none']+.02,'smash',.95);p(c['none']+.02,'impact',.7,post=3);[(IC(t,.3,q),p(t+.05,'chime',.16,q)) for t,q in((10.85,-.5),(11.1,.5))]
# ---------- punch-ins
for t,q in((5.53,-.3),(8.32,.3),(12.68,0),(43.22,0),(15.2,.2),(22.08,-.2)):W(t+.02,.35,q);p(t+.05,'stamp',.35,q)
# ---------- cable
W(c['cab'],.6);p(c['cab']+.1,'spark',.5,post=1.7,hp=300);p(12.4,'spark',.4,-.4,post=.9);[IC(t,.3,q) for t,q in((12.4,-.4),(12.62,.5),(12.85,-.4))];p(c['cab']+.35,'boom',.5)
# ---------- 1.56 -> 1.04
p(c['yes']-.05,'lego',.4,post=.6);[p(c['yes']-.35+i*.055,'pop',.16,(i%5-2)/3,rate=1.2+.05*i) for i in range(10)];p(c['p156'],'stamp',.6);p(c['p156']+.02,'clink',.2)
[p(c['yes']+.3+i*.05,'button',.12,.4,rate=1.5) for i in range(11)];W(c['now']-.04,.45)
RI(c['p104'],.6,.3);p(c['p104']+.05,'smash',.6);p(c['p104']+.05,'boom',.8);p(c['p104']+.15,'whooshd',.3,rate=.85)
p(c['gap']+.05,'tick',.8,post=1.2);[IC(t,.26,q) for t,q in((18.55,-.5),(18.75,-.5),(18.95,.5))];p(c['out'],'rev',.6,post=.03)
p(c['out']+.02,'impact',.7,post=2.4);p(c['out']+.04,'smash',.5);p(c['out']+.1,'shimmer',.35,rate=.85)
# ---------- the right
WD(c['mine']-.05,.5);p(c['mine']+.1,'flutter',.35,post=.5);[IC(c['mine']+a,.26,q) for a,q in((.35,-.4),(.55,.4),(.8,-.4))];p(21.55,'chime',.2)
p(c['right']-.25,'swish',.35,rate=.8);p(c['right']+.02,'stamp',1.1);p(c['right']+.02,'boom',.75);p(c['right']+.08,'page',.18,pre=.05)
W(c['buy'],.45,-.3);IC(24.95,.26,-.4);p(25.7,'button',.35);IC(25.3,.26,.4)
[p(c['news']-.05+i*.11,'pop',.26,-.6+i*.2,rate=.8+.09*i) for i in range(7)];WD(c['news']-.05,.3)
W(c['p20']-.02,.4);p(c['p20']+.04,'kaching',.6);p(c['p20']+.1,'coins',.55,post=1.2);p(c['p20']+.04,'boom',.5);IC(27.7,.2,-.4);IC(27.85,.2,.4)
# ---------- 1000 + 980
p(c['had']-.1,'lego',.6,post=2.2);[p(c['had']-.3+i*.03,'pop',.12,(i%7-3)/4,rate=.8+.015*i) for i in range(30)];p(c['k1']+.05,'stamp',.7);p(c['k1']+.05,'boom',.4)
WD(c['still']-.02,.35);p(c['still']+.1,'button',.4);W(c['k98']-.02,.35);p(c['k98']+.15,'flutter',.55,post=1.5);[p(c['k98']+.1+i*.045,'pop',.1,(i%9-4)/5,rate=1.3+.01*i) for i in range(28)];p(c['n98']+.2,'chime',.35);p(c['n98']+.2,'stamp',.45)
# ---------- columns
WD(c['sc'],.5,.2);[p(c['v1']+i*.05,'button',.16,-.3,rate=1.2+.03*i) for i in range(14)];p(c['v1']+.75,'chime',.25,-.3);IC(33.35,.26,.4);IC(33.65,.26,.4)
W(c['v2'],.45,.3);p(c['v2n'],'whooshd',.25,.3,rate=1.3);p(c['v2n']+.25,'stamp',.4,.3);p(c['vr']+.22,'stamp',.7,.3);p(c['vr']+.22,'boom',.6,.3);p(c['vr']+.22,'shimmer',.25,.3);IC(37.25,.22);p(c['vt']+.02,'kaching',.4);p(c['vt'],'boom',.5)
W(c['paper']-.02,.35);p(c['paper']+.06,'page',.5,.2,pre=.5);IC(39.35,.24,-.3)
# ---------- trap
p(c['wait']+.02,'rev',.6,post=.03);p(c['wait']+.04,'impact',.95,lp=2500,post=3.5);p(c['trap']+.03,'chain',.8,pre=.6);p(c['trap']+.03,'boom',.8);IC(41.36,.22,-.4);IC(41.52,.22,.4);p(41.45,'buzz',.14,post=.35)
W(c['exp']-.02,.4);p(c['exp']+.1,'tick',1.6,post=4.0);IC(42.75,.26,-.4);IC(43.2,.26,.4)
WD(c['sell'],.2);p(c['sell']+.25,'button',.2);IC(c['sell']+.15,.24,.4);p(c['d3']-.1,'swish',.4);p(c['d3']+.02,'stamp',.45)
[p(c['d3']+.32+i*.058,'page',.2+.05*(i%2),(-1)**i*.2,pre=.05,post=.1,rate=1.35) for i in range(19)];p(c['d27']+.35,'stamp',.5);p(c['d3'],'ignite',.6);p(c['d3']+.1,'fire',.42,post=5.5)
W(c['sub']-.02,.4,-.3);IC(c['sub']+.1,.24,.4);p(c['feb']+.05,'page',.4,pre=.35);p(c['feb']+.08,'chime',.2)
W(c['forgot']-.02,.45);p(c['forgot']+.02,'boom',.7);p(c['forgot']+.15,'heart',.75,post=2.0,rate=1.25);p(c['snap'],'riser',.6,0,1.3,.02)
p(c['snap']+.01,'chain',.6,pre=.12);p(c['snap']+.01,'boom',.9);p(c['snap']+.01,'impact',.45);IC(50.75,.2,-.4)
# ---------- the buyer
p(c['ran']-.05,'ignite',.6);p(c['ran']-.3,'fire',.35,post=.8);IC(51.3,.25,-.4);p(c['buy2']+.05,'button',1.1);p(c['buy2']+.08,'chime',.25)
W(c['cheap']-.05,.35);p(c['cheap']+.05,'reel',.6,.2,pre=.75,rate=1.2);p(c['cheap']+.1,'clink',.25,.2)
WD(c['got']-.04,.4);p(c['got']+.45,'stamp',.6);p(c['without'],'swish',.35);p(c['without']+.38,'stamp',.9);p(c['without']+.38,'buzz',.24,post=.45);p(c['without']+.38,'boom',.6)
# ---------- before you panic
p(c['bef']-.03,'glitch',.6,post=.8);p(c['red']-.05,'whooshd',.45,-.3,rate=.95);p(c['red']+.08,'boom',.9,-.3);p(c['red']+.08,'smash',.3,-.3);IC(56.5,.25,.4);p(56.52,'buzz',.1,.4,post=.3)
W(c['lime']-.02,.45,.3);p(c['lime']+.27,'coins',.4,.3,post=.9);IC(58.0,.25,-.4);IC(58.2,.25,.4)
WD(c['ask']-.02,.5);[p(c['ask']+.0+i*.04,'pop',.12,(i%7-3)/4,rate=.7+.02*i) for i in range(20)];p(59.6,'swish',.3);p(59.62,'chime',.25);IC(59.5,.22,.4)
W(c['q1']-.13,.5);p(c['q1']+.3,'whooshd',.35,.3);p(c['q1']+.5,'boom',.7,.3);IC(60.5,.25,-.4);W(c['q2']-.04,.4,-.3);p(c['q2b']-.1,'rev',.35,post=.03);p(c['q2b']-.08,'shimmer',.45,.2);p(c['q2b']-.08,'boom',.4);IC(62.2,.22,-.4)
# ---------- you
p(c['you']-.05,'smash',.75);p(c['you']-.05,'impact',.45,post=1.6);p(c['you']+.2,'flutter',.4,post=1.6);[IC(t,.27,q) for t,q in((62.95,-.4),(63.25,.4),(64.0,-.3))];p(63.0,'buzz',.09,post=.4);p(c['for2']+.02,'stamp',.6);p(64.45,'buzz',.18,post=.35)
WD(c['wr']-.36,.4);p(c['wr']+.0,'typing',.8,post=1.25);[IC(t,.24,q) for t,q in((65.2,-.4),(65.75,.4),(65.95,.4))];p(65.78,'swish',.35)
WD(c['me']-.05,.5);[p(c['me']-.05+i*.035,'pop',.13,(i%7-3)/4,rate=.65+.02*i) for i in range(24)];p(c['me']+.45,'rev',.4,post=.02);p(c['me']+.47,'impact',.85);p(c['me']+.5,'shimmer',.4);p(c['no'],'chime',.4);p(c['no']-.03,'pop',.35)
# ---------- bed: (start, end, loopA gain, loopB gain, lowpass, fade out)
Z=[(0,c['lie']-.1,.0,.62,1500,.05),(c['none'],c['yes']-.2,.7,.4,0,.04),(c['yes']-.2,c['gap']-.02,.55,.45,0,.03),(c['out'],c['had']-.2,.7,.5,0,.04),(c['had']-.2,c['wait']-.15,.8,.35,0,.08),(c['exp'],c['zero']+.1,.0,.6,900,.4),(c['ran']-.05,c['bef']-.1,.75,.3,0,.03),(c['bef'],c['q1']-.2,.0,.6,1400,.05),(c['q1']-.14,c['you']-.1,.7,.5,0,.03),(c['you']-.05,c['me']-.1,.45,.6,0,.05),(c['me']+.45,E-.05,.8,.5,0,1.2)]
bar=2.4;pos=0
for a,b,ga,gb,lp,fo in Z:
    n=int((b-a)*SR);x=np.zeros((n,2));ix=np.arange(n)
    for g,k in((ga,'loopA'),(gb,'loopB')):
        if g:L=S[k];x+=g*L[(ix+int((int(a/bar)%4)*bar*SR))%len(L)]
    if lp:x=f(f(x,'lowpass',lp),'lowpass',lp)*1.25
    r=int(min(fo,(b-a)/2)*SR)+1;x[-r:]*=np.linspace(1,0,r)[:,None];x[:200]*=np.linspace(0,1,200)[:,None];i=int(a*SR);bed[i:i+n]+=x[:N-i]
p(0,'drone',1.0,post=10,b=bed);p(c['gap']-.4,'drone',1.0,post=2.2,b=bed);p(c['wait'],'drone',1.5,post=10.6,b=bed);p(c['bef'],'drone',1.0,post=4.4,b=bed)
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

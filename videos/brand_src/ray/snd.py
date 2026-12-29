import numpy as np,wave
R=48000;n=5*R;t=np.arange(n)/R;rg=np.random.default_rng(3);o=np.zeros((n,2))
def add(x,a,g=1,pan=0):
    i=int(a*R);x=x[:n-i];o[i:i+len(x),0]+=x*g*(1-max(0,pan));o[i:i+len(x),1]+=x*g*(1+min(0,pan))
def lp(x,f):
    X=np.fft.rfft(x);q=np.fft.rfftfreq(len(x),1/R);return np.fft.irfft(X/(1+(q/f)**4),len(x))
def bp(x,a,b):return lp(x,b)-lp(x,a)
dr=sum(np.sin(2*np.pi*f*t+p)*g for f,p,g in((55,0,.5),(82.5,1,.3),(110.4,2,.22),(165,3,.1)))*(.35+.65*np.clip(t/2.1,0,1)**2);dr[int(2.0*R):int(2.15*R)]*=np.linspace(1,0,int(.15*R)+0)[:int(2.15*R)-int(2.0*R)];add(dr,0,.16)
air=bp(rg.normal(size=n),300,2600);add(air*(.4+.6*np.sin(2*np.pi*.9*t)**2)*np.clip((t-.7)/.4,0,1)*np.clip((2.15-t)/.15,0,1),0,.10,.3)
def chime(f,L,dec):
    x=np.arange(int(L*R))/R;return sum(np.sin(2*np.pi*f*k*x)*np.exp(-x*dec*k**.6)*g for k,g in((1,1),(2.76,.6),(5.4,.35),(8.9,.18)))
for a in(.0,.12):add(chime(1900,.6,9),a,.045,-.4)
add(chime(2600,.5,12),.75,.05,.2)
x=np.arange(int(1.4*R))/R;add(np.sin(2*np.pi*(46*x+30*(1-np.exp(-x*14))/14*2.4))*np.exp(-x*3.4),2.15,.75);add(lp(rg.normal(size=int(.3*R)),900)*np.exp(-np.arange(int(.3*R))/R*22),2.15,.5);add(chime(392,2.6,1.6),2.17,.16)
for i in range(16):add(chime(2300+rg.uniform(-500,900),.25,26),2.2+i*.045+rg.uniform(0,.02),.035*(1-i/18),rg.uniform(-.7,.7))
w=np.arange(int(.35*R))/R
for a in(.1,2.83,2.93):add(bp(rg.normal(size=len(w)),500,5000)*np.sin(np.pi*w/.35)**2,a-.08,.16)
o/=np.abs(o).max()/.8;o[-int(.25*R):]*=np.linspace(1,0,int(.25*R))[:,None]
f=wave.open('hook.wav','wb');f.setnchannels(2);f.setsampwidth(2);f.setframerate(R);f.writeframes((o*32767).astype('<i2').tobytes())

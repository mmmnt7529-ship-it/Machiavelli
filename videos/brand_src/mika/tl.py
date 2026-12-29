# opens gaps in the voice at the quietest points -> voice.wav + tl.json (segments: original start, shift)
import numpy as np,json,scipy.io.wavfile as w
sr,x=w.read('../v48.wav');x=x.astype(float)/32768
x=x if x.ndim==1 else x.mean(1);e=np.convolve(x**2,np.ones(960)/960,'same')
G=[(16.2,1.3),(23.0,4.8),(29.6,1.5),(35.65,2.2),(42.1,.8),(48.8,.7),(56.75,.5),(64.3,1.4),(66.3,.5),(73.6,.3),(79.75,13.4),(85.4,.6),(88.4,.5)]
seg=[];out=[];p=0;sh=0
for t,g in G:
    a,b=int((t-.32)*sr),int((t+.32)*sr);q=a+int(np.argmin(e[a:b]));print(t,round(q/sr,3),round(10*np.log10(e[q]+1e-12)))
    s=x[p:q].copy();n=480;s[-n:]*=np.linspace(1,0,n);
    if p:s[:n]*=np.linspace(0,1,n)
    out+=[s,np.zeros(int(g*sr))];seg.append([round(p/sr,3),round(sh,3)]);p=q;sh+=g
s=x[p:].copy();s[:480]*=np.linspace(0,1,480);out+=[s];seg.append([round(p/sr,3),round(sh,3)])
v=np.concatenate(out);END=round(len(v)/sr+4.6,2);v=np.concatenate([v,np.zeros(int(END*sr)-len(v))])
w.write('voice.wav',sr,(v*32767).astype(np.int16));json.dump(dict(seg=seg,end=END),open('tl.json','w'));print(seg,END)

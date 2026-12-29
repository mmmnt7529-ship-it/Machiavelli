import json,re,subprocess,sys,numpy as np
from scipy.io import wavfile
V=sys.argv[1]
subprocess.run(["ffmpeg","-v","error","-y","-i",V,"-af","highpass=75,equalizer=f=220:t=q:w=1:g=-1.5,equalizer=f=3400:t=q:w=1.2:g=2,deesser=i=0.25,acompressor=threshold=-22dB:ratio=2.6:attack=8:release=140:makeup=3dB,alimiter=limit=0.9","-ar","48000","-ac","1","vc.wav"],check=True)
o=subprocess.run(["ffmpeg","-hide_banner","-nostats","-i",V,"-af","silencedetect=n=-38dB:d=0.28","-f","null","-"],capture_output=True,text=True).stderr
E=[float(x) for x in re.findall(r"silence_end: ([\d.]+)",o)];B=[float(x) for x in re.findall(r"silence_start: ([\d.]+)",o)]
sr,x=wavfile.read("vc.wav");x=x.astype(float)/32768;D=len(x)/sr
# longer beats where the picture needs air: {approx old silence end: gap}
KEEP={8.10:.95,12.30:.5,21.31:.45,28.73:.45,37.29:.45,39.48:.30,41.34:.75,45.87:.40,47.32:.42,51.01:.42,54.13:.34,56.79:.75,62.76:.55,66.16:.40,70.14:.34,71.78:.6,75.50:.5,77.0:.40}
segs=[];s0=0.0
for b,e in zip(B,E+[D]):segs.append([s0,b,e]);s0=e
if s0<D-.05:segs.append([s0,D,D])
t=.06;out=np.zeros(int(90*sr));M=[]
for a,b,e in segs:
    g=e-b;k=[v for q,v in KEEP.items() if abs(q-e)<.06];n=min(g,k[0] if k else min(.24,g))
    P=.05;Q=.10;i=max(0,int((a-P)*sr));j=min(len(x),int((b+Q)*sr));s=x[i:j].copy();f=int(.012*sr);s[:f]*=np.linspace(0,1,f);s[-3*f:]*=np.linspace(1,0,3*f)
    p=int((t-min(a,P))*sr);p=max(p,0);out[p:p+len(s)]+=s;M.append((a,b,t));t+=b-a+n
end=t-n+2.6;out=out[:int(end*sr)]
wavfile.write("vo.wav",sr,(np.clip(out,-1,1)*32767).astype('i2'));json.dump({"map":M,"end":round(end,2)},open("map.json","w"))
print(len(segs),"end",round(end,2));print([(round(a,2),round(b,2),round(c,2)) for a,b,c in M])

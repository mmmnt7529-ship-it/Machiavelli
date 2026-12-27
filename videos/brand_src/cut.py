import json,subprocess,numpy as np
from scipy.io import wavfile
A="/root/.claude/uploads/b778c72b-4a05-5d08-8657-9a7327ac6496/a3cd8c63-edita-vo.mp3"
subprocess.run(["ffmpeg","-v","error","-y","-i",A,"-af","highpass=75,afftdn=nr=10:nf=-45,equalizer=f=220:t=q:w=1:g=-2,equalizer=f=3400:t=q:w=1.2:g=2.5,acompressor=threshold=-22dB:ratio=3:attack=8:release=140:makeup=3dB,alimiter=limit=0.9","-ar","48000","-ac","1","vo48.wav"],check=True)
sr,x=wavfile.read("vo48.wav");x=x.astype(float)/32768
# name,start,end,gap-after (seconds of silence kept)
S=[("A",0,2.53,.35),("B",3.19,4.46,.5),("C",5.63,8.69,.35),("D",9.68,10.91,.3),("E",11.56,11.96,.3),("F",12.61,13.26,.3),("G",14.01,16.34,.35),("H",17.67,18.09,.4),("I",18.48,19.41,.25),("J",19.77,21.30,.4),("K",22.36,22.83,.3),("L",23.23,23.61,.35),("M",24.07,24.94,.4),("N",25.81,26.74,.25),("O",27.17,27.79,.55),("P",28.29,28.79,.6),("Q",29.59,33.16,.35),("R",33.82,34.48,.4),("S",35.06,35.61,.5),("T",36.53,37.76,.4),("U",38.32,41.58,.35),("V",42.17,42.85,.33),("W",43.21,44.63,.5),("X",45.62,46.57,.3),("Y",46.92,48.03,.4),("Z",48.57,50.56,.35),("a",51.03,51.69,.45),("b",52.25,52.96,.4),("c",53.33,53.98,.7),("d",55.13,55.77,.35),("e",56.19,56.61,.45),("f",57.58,58.30,.35),("g",58.82,60.31,.25),("h",60.56,61.12,.45),("i",61.78,62.34,.4),("j",62.89,63.55,0)]
t=.12;P=.07;Q=.12;cue={};out=np.zeros(int(70*sr))
for n,a,b,g in S:
    i=max(0,int((a-P)*sr));j=min(len(x),int((b+Q)*sr));s=x[i:j].copy();f=int(.02*sr);s[:f]*=np.linspace(0,1,f);s[-f*2:]*=np.linspace(1,0,2*f)
    o=int((t-min(a,P))*sr);out[o:o+len(s)]+=s;cue[n]=[round(t,3),round(t+b-a,3)];cue[n+"_src"]=a;t+=b-a+g
out=out[:int((t+1.6)*sr)];wavfile.write("vo_cut.wav",sr,(np.clip(out,-1,1)*32767).astype(np.int16));cue["end"]=round(t+1.6,2)
json.dump(cue,open("cues.json","w"));print({k:v for k,v in cue.items() if "_src" not in k})

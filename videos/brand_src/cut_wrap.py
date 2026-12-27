# voice-over -> tightened wav + cues in wrap.json. usage: python3 cut_wrap.py voice.mp3
import json,subprocess,sys,numpy as np
from scipy.io import wavfile
subprocess.run(["ffmpeg","-v","error","-y","-i",sys.argv[1],"-af","highpass=75,equalizer=f=220:t=q:w=1:g=-2,equalizer=f=3400:t=q:w=1.2:g=2.5,acompressor=threshold=-22dB:ratio=3:attack=8:release=140:makeup=3dB,alimiter=limit=0.9","-ar","48000","-ac","1","vo48w.wav"],check=True)
sr,x=wavfile.read("vo48w.wav");x=x.astype(float)/32768
# cue, start, end in the recording, silence kept after it
S=[("A",.13,1.20,.2),("A1",1.46,2.13,.42),("A2",2.68,4.0,.42),("B",4.66,5.86,.38),("B2",6.37,6.95,.42),("C",7.59,8.51,.4),("C2",8.99,10.04,.27),("Ch",10.35,11.56,.42),("C3",12.17,12.8,.85),("D",13.79,15.39,.35),("D2",15.79,17.49,.2),("D3",17.71,18.43,.45),("E",19.15,19.82,.25),("E1",20.10,21.36,.35),("E2",21.86,22.82,.33),("E3",23.23,23.75,.5),("F1",24.80,26.22,.33),("Fm",26.59,27.07,.2),("F2",27.29,28.83,.45),("G",29.49,30.59,.5),("G1",31.24,31.74,.45),("G2",32.35,34.27,.22),("G3",34.51,35.33,.42),("H",35.94,36.72,.24),("H0",36.98,37.34,.42),("H1",37.97,38.46,.28),("H2",38.76,39.70,.32),("H3",40.07,40.71,.42),("I",41.08,43.06,.45),("I1",43.73,44.28,.42),("I2",44.75,46.19,.55),("J",47.14,47.82,.4),("J1",48.57,49.04,.45),("J2",49.73,50.21,.3)]
t=.1;P=.06;Q=.13;c={};o=np.zeros(int(70*sr))
for n,a,b,g in S:
    i=max(0,int((a-P)*sr));j=min(len(x),int((b+Q)*sr));s=x[i:j].copy();f=int(.02*sr);s[:f]*=np.linspace(0,1,f);s[-2*f:]*=np.linspace(1,0,2*f)
    k=int((t-min(a,P))*sr);o[k:k+len(s)]+=s;c[n]=round(t,3);t+=b-a+g
c["A"]=0;c["F"]=round(c["F1"]-.15,3);c["J3"]=round(t,3);c["end"]=round(t+2.3,2);o=o[:int(c["end"]*sr)]
wavfile.write("vo_wrap.wav",sr,(np.clip(o,-1,1)*32767).astype(np.int16));Z=json.load(open("wrap.json"));Z["T"]=c;json.dump(Z,open("wrap.json","w"),ensure_ascii=False);print(c)

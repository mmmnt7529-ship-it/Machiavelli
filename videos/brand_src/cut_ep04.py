# ep04 voice: tighten pauses, drop «ست» and the Raya volume claim (their base differs between sources). usage: cut_ep04.py voice.mp3
import json,subprocess,sys,numpy as np
from scipy.io import wavfile
subprocess.run(["ffmpeg","-v","error","-y","-i",sys.argv[1],"-af","highpass=75,equalizer=f=220:t=q:w=1:g=-1.5,equalizer=f=3400:t=q:w=1.2:g=2,deesser=i=0.25,acompressor=threshold=-22dB:ratio=2.6:attack=8:release=140:makeup=3dB,alimiter=limit=0.9","-ar","48000","-ac","1","vo48e4.wav"],check=True)
sr,x=wavfile.read("vo48e4.wav");x=x.astype(float)/32768
S=[("A",.27,1.91,.3),("A1",2.82,3.64,.42),("B",4.50,5.57,.34),("B1",6.59,8.23,.28),("B2",8.99,10.35,.42),("C",11.45,12.25,.24),("C1",12.96,14.36,.34),("C2",15.47,16.03,.42),("C3",16.73,17.97,.5),
("D",19.60,20.88,.32),("D1",21.82,22.97,.2),("D2",23.29,24.90,.4),("D3",26.01,26.67,.42),("D4",27.91,28.87,.48),("E",30.29,30.80,.26),("E1",31.47,32.82,.5),("F",34.21,35.88,.42),("F1",37.10,38.21,.4),
("F2",39.27,41.32,.4),("F3",42.15,42.59,.24),("F4",43.04,44.31,.45),("G",45.23,45.97,.4),("G1",46.78,47.88,.5),("G2",48.64,50.31,.6),("H",51.44,52.19,.42),("H1",53.69,54.50,.22),("H2",54.98,55.94,.24),("H3",56.30,56.80,.1),("H4",57.27,57.80,.4),
("H5",59.16,59.77,.22),("H6",60.34,60.99,.5),("I",64.26,65.18,.4),("I1",66.33,66.95,.28),("I2",67.61,68.99,.36),("I3",69.71,70.23,.28),("I4",70.98,72.50,.4),("I5",73.59,74.89,.5),("J",76.10,76.68,.36),("J1",77.70,78.70,.36),("J2",79.71,80.12,.36),("J3",81.07,81.64,.36),("J4",82.92,83.54,.3)]
t=.1;c={};o=np.zeros(int(80*sr))
for n,a,b,g in S:
    P=.02 if n=="H4" else .06;Q=.05 if n=="H3" else .13
    i=max(0,int((a-P)*sr));j=min(len(x),int((b+Q)*sr));s=x[i:j].copy();f=int(.012*sr);s[:f]*=np.linspace(0,1,f);s[-2*f:]*=np.linspace(1,0,2*f)
    k=int((t-min(a,P))*sr);o[k:k+len(s)]+=s;c[n]=round(t,3);t+=b-a+g
c["A"]=0;c["K"]=round(t,3);c["end"]=round(t+2.5,2);o=o[:int(c["end"]*sr)]
wavfile.write("vo_ep04.wav",sr,(np.clip(o,-1,1)*32767).astype(np.int16))
json.dump({"T":c,"date":"الاثنين 28-12-2026"},open("ep04.json","w"),ensure_ascii=False);print(c)

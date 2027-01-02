import re,subprocess,json,numpy as np
from scipy.io import wavfile
o=subprocess.run("ffmpeg -hide_banner -i v.mp3 -af silencedetect=n=-38dB:d=0.25 -f null -",shell=True,capture_output=True,text=True).stderr
s=[float(x) for x in re.findall(r'silence_start: ([\d.]+)',o)];e=[float(x) for x in re.findall(r'silence_end: ([\d.]+)',o)]
keep={11.74:.72,13.02:.5,24.81:.48,37.53:.62,56.05:.55,61.37:.5,34.36:.45,49.4:.45,62.65:.5}
sr,x=wavfile.read('v48.wav');x=x.astype(float)/32768;out=[];cur=0;M=[(0,0)];n=0;f=int(.012*sr)
def app(seg):
    global n
    if out:
        a=out[-1];k=min(f,len(a),len(seg));w=np.linspace(0,1,k);a[-k:]=a[-k:]*(1-w)+seg[:k]*w;out.append(seg[k:]);n+=len(seg)-k
    else:out.append(seg);n+=len(seg)
for a,b in zip(s,e):
    if b-a<.3 or (abs(a-3.509)<.01):continue
    g=next((v for k,v in keep.items() if abs(k-a)<.03),.34)
    if b-a<=g:continue
    i,j=int((a+g*.45)*sr),int((b-g*.55)*sr);app(x[cur:i].copy());cur=j;M.append((a+g*.45,n/sr));M.append((b-g*.55,n/sr))
app(x[cur:].copy());y=np.concatenate(out);M.append((len(x)/sr,len(y)/sr))
y=np.concatenate([y,np.zeros(int(1.6*sr))]);wavfile.write('voice.wav',sr,(y*32767).astype(np.int16));json.dump(M,open('map.json','w'))
f_=lambda t:float(np.interp(t,[m[0] for m in M],[m[1] for m in M]))
W=[[w,round(f_(a),2),round(f_(b),2)] for w,a,b in json.load(open('w.json'))];json.dump(W,open('wt.json','w'),ensure_ascii=False)
print(len(y)/sr);print(' '.join(f'{w}@{a}' for w,a,b in W))
print('speech starts',[round(f_(b),2) for b in e])

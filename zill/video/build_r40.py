"""40-riddle long video (16:9, ~7 min, no voice). Usage: python3 build_r40.py OUT.mp4"""
import json, os, subprocess, sys, urllib.parse, wave
import numpy as np
ROOT = os.path.dirname(os.path.abspath(__file__)); W = os.environ.get('WORK', '/tmp/zill_r40'); os.makedirs(W, exist_ok=True)
OUT = sys.argv[1] if sys.argv[1:] else os.path.join(ROOT, 'ZILL_40_RIDDLES.mp4')
R = json.load(open(os.path.join(ROOT, 'riddles40.json')))
LV = ['EASY', 'MEDIUM', 'HARD', 'GENIUS']
TPL = 'file://' + os.path.join(ROOT, '..', 'brand', 'riddle_long.html') + '?'

plan, chapters, t = [], [], 0.0   # (params, seconds, sfx)
def add(p, d, x):
    global t; plan.append((p, d, x)); t += d
chapters.append((0, 'Start'))
add({'s': 'intro'}, 5.0, 'whoosh')
for i, (qq, e, a) in enumerate(R):
    lv = i // 10
    if i % 10 == 0:
        chapters.append((t, f'Level {lv+1}: {LV[lv].title()} (riddles {i+1}-{i+10})'))
        add({'s': 'level', 'lv': lv + 1, 'ln': LV[lv], 'r': f'RIDDLES {i+1} – {i+10}'}, 2.6, 'thud')
    base = {'lv': lv + 1, 'ln': LV[lv], 'n': f'{i+1:02d}', 't': qq}
    add({**base, 's': 'q', 'k': 0}, 1.8, 'whoosh')
    for k in (5, 4, 3, 2, 1):
        add({**base, 's': 'q', 'k': k}, 1.0, 'tick')
    add({**base, 's': 'a', 'e': e, 'a': a}, 2.7, 'ding')
chapters.append((t, 'Your score'))
add({'s': 'score'}, 8.0, 'thud')
add({'s': 'end'}, 20.0, 'whoosh')

# frames
jobs = [{'url': TPL + urllib.parse.urlencode(p), 'out': f'{W}/f{i:03d}.png'} for i, (p, d, x) in enumerate(plan)]
open(f'{W}/r.js', 'w').write("""const {chromium}=require('playwright');(async()=>{const jobs=JSON.parse(require('fs').readFileSync(process.argv[2]));
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
for(const j of jobs){await p.goto(j.url);await p.waitForSelector('body[data-ready]');await p.waitForTimeout(40);await p.locator('.st').screenshot({path:j.out});}
await b.close();})();""")
json.dump(jobs, open(f'{W}/jobs.json', 'w')); subprocess.run(['node', f'{W}/r.js', f'{W}/jobs.json'], check=True)
with open(f'{W}/list.txt', 'w') as f:
    for j, (p, d, x) in zip(jobs, plan):
        f.write(f"file '{j['out']}'\nduration {d}\n")
    f.write(f"file '{jobs[-1]['out']}'\n")

# audio
SR = 44100; N = int(t * SR) + SR; rng = np.random.default_rng(7)
tt = np.arange(N) / SR
mix = 0.05 * np.sin(2*np.pi*55*tt) * (0.6 + 0.4*np.sin(2*np.pi*0.05*tt)) + 0.03 * np.sin(2*np.pi*82.4*tt) * (0.6 + 0.4*np.sin(2*np.pi*0.031*tt+1))
def env(n, a): x = np.arange(n) / SR; return x, np.exp(-a * x)
def sfx(kind):
    if kind == 'tick': x, e = env(int(.25*SR), 80); return .35*np.sin(2*np.pi*1900*x)*e + .2*np.sin(2*np.pi*900*x)*np.exp(-60*x)
    if kind == 'thud': x, e = env(SR, 5); return .7*np.sin(2*np.pi*52*x)*e + .25*np.sin(2*np.pi*104*x)*np.exp(-9*x)
    if kind == 'ding': x, e = env(int(1.2*SR), 3.5); return .22*(np.sin(2*np.pi*880*x) + .5*np.sin(2*np.pi*1320*x) + .25*np.sin(2*np.pi*1760*x))*e
    n = int(.35*SR); w = rng.standard_normal(n); w = np.convolve(w, np.ones(6)/6, 'same') - np.convolve(w, np.ones(60)/60, 'same')
    x = np.arange(n)/n; return .25 * w * np.sin(np.pi*x)
pos = 0.0
for p, d, x in plan:
    s = sfx(x); i0 = int(pos*SR); mix[i0:i0+len(s)] += s[:N-i0]; pos += d
mix = np.clip(mix, -1, 1); st = (np.repeat(mix[:, None], 2, 1) * 32767).astype('<i2')
with wave.open(f'{W}/a.wav', 'wb') as wv:
    wv.setnchannels(2); wv.setsampwidth(2); wv.setframerate(SR); wv.writeframes(st.tobytes())

subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', f'{W}/list.txt', '-i', f'{W}/a.wav',
                '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-tune', 'stillimage',
                '-af', 'loudnorm=I=-14:TP=-1.5', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', OUT], check=True)
json.dump([(round(c), n) for c, n in chapters], open(OUT.rsplit('.', 1)[0] + '.chapters.json', 'w'))
print('duration', round(t, 1), 'chapters', [(f'{int(c)//60}:{int(c)%60:02d}', n) for c, n in chapters])

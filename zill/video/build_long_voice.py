"""Narrated long riddle video (16:9). Usage: python3 build_long_voice.py riddles30.json OUT.mp4
Each riddle item: [question_html, emoji, answer_on_screen, spoken_answer]."""
import json, os, re, subprocess, sys, urllib.parse, wave
import numpy as np
ROOT = os.path.dirname(os.path.abspath(__file__)); W = os.environ.get('WORK', '/tmp/zill_lv'); os.makedirs(W, exist_ok=True)
VOICE = os.environ['PIPER_VOICE']
R = json.load(open(os.path.join(ROOT, sys.argv[1]))); OUT = sys.argv[2]
TOT = len(R); PER = 10
LV = ['EASY', 'HARD', 'ZILL LEVEL'] if TOT == 30 else ['EASY', 'MEDIUM', 'HARD', 'GENIUS']
TPL = 'file://' + os.path.join(ROOT, '..', 'brand', 'riddle_long.html') + '?'
SR = 44100
LINES = {
 'intro': "I'm Zill. You've never seen my face. Tonight, you get my riddles. Thirty of them. Keep score. Be honest. I'll know.",
 'lv0': "Level one. Easy. Don't get comfortable.",
 'lv1': "Level two. Now I start to lie a little.",
 'lv2': "Level three. This is where most people quit.",
 'score': "Count your points. Zero to ten, you're warming up. Eleven to twenty, sharp. Twenty one and up, top two percent. Thirty out of thirty... you might be me.",
 'end': "Comment your score. A new riddle every day. I'll be watching.",
}

def plain(h): return re.sub(r'<[^>]+>', ' ', h).replace('*', '').replace('  ', ' ').strip()
def tts(key, text):
    raw, out = f'{W}/{key}_raw.wav', f'{W}/{key}.wav'
    if not os.path.exists(out):
        subprocess.run(['piper', '--model', VOICE, '--output_file', raw, '--length_scale', '1.08', '--sentence_silence', '0.35'],
                       input=text.encode(), check=True, capture_output=True)
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', raw, '-af',
                        'asetrate=22050*0.9,aresample=44100,atempo=1.1111,aecho=0.8:0.6:40:0.12,highpass=f=70',
                        '-ar', str(SR), '-ac', '1', out], check=True)
    with wave.open(out) as w: a = np.frombuffer(w.readframes(w.getnframes()), '<i2').astype(np.float32) / 32768
    return a

plan, chapters, t = [], [], 0.0   # (params, seconds, sfx, voice_array)
def add(p, d, x, v=None):
    global t; plan.append((p, d, x, v)); t += d
v = tts('intro', LINES['intro']); chapters.append((0, 'Start'))
add({'s': 'intro', 'tot': TOT, 'sub': f'{len(LV)} levels. Only <em>2%</em> solve all {TOT}.', 't': "Keep score. *Be honest.*"}, max(len(v)/SR + 0.8, 5), 'whoosh', v)
for i, (q, e, a, sa) in enumerate(R):
    lv = i // PER
    if i % PER == 0:
        v = tts(f'lv{lv}', LINES[f'lv{lv}'])
        chapters.append((t, f'Level {lv+1}: {LV[lv].title()} (riddles {i+1}-{i+PER})'))
        add({'s': 'level', 'lv': lv + 1, 'ln': LV[lv], 'r': f'RIDDLES {i+1} – {i+PER}'}, max(len(v)/SR + 0.7, 2.8), 'thud', v)
    base = {'lv': lv + 1, 'ln': LV[lv], 'n': f'{i+1:02d}', 't': q, 'tot': TOT}
    v = tts(f'q{i:02d}', f'Number {i+1}. ' + plain(q))
    add({**base, 's': 'q', 'k': 0}, max(len(v)/SR + 0.5, 2.5), 'whoosh', v)
    for k in (5, 4, 3, 2, 1):
        add({**base, 's': 'q', 'k': k}, 1.0, 'tick')
    v = tts(f'a{i:02d}', sa)
    add({**base, 's': 'a', 'e': e, 'a': a}, max(len(v)/SR + 1.0, 2.8), 'ding', v)
chapters.append((t, 'Your score'))
v = tts('score', LINES['score']); add({'s': 'score', 'tot': TOT}, len(v)/SR + 1.5, 'thud', v)
v = tts('end', LINES['end']); add({'s': 'end'}, max(len(v)/SR + 2, 20), 'whoosh', v)

jobs = [{'url': TPL + urllib.parse.urlencode(p), 'out': f'{W}/f{i:03d}.png'} for i, (p, d, x, v) in enumerate(plan)]
open(f'{W}/r.js', 'w').write("""const {chromium}=require('playwright');(async()=>{const jobs=JSON.parse(require('fs').readFileSync(process.argv[2]));
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
for(const j of jobs){await p.goto(j.url);await p.waitForSelector('body[data-ready]');await p.waitForTimeout(40);await p.locator('.st').screenshot({path:j.out});}
await b.close();})();""")
json.dump(jobs, open(f'{W}/jobs.json', 'w')); subprocess.run(['node', f'{W}/r.js', f'{W}/jobs.json'], check=True)
with open(f'{W}/list.txt', 'w') as f:
    for j, (p, d, x, v) in zip(jobs, plan): f.write(f"file '{j['out']}'\nduration {d:.3f}\n")
    f.write(f"file '{jobs[-1]['out']}'\n")

N = int(t * SR) + SR; tt = np.arange(N) / SR; rng = np.random.default_rng(7)
mix = 0.035 * np.sin(2*np.pi*55*tt) * (0.6 + 0.4*np.sin(2*np.pi*0.05*tt)) + 0.02 * np.sin(2*np.pi*82.4*tt) * (0.6 + 0.4*np.sin(2*np.pi*0.031*tt+1))
def sfx(kind):
    x = np.arange(int(SR*1.2)) / SR
    if kind == 'tick': x = x[:int(.25*SR)]; return .3*np.sin(2*np.pi*1900*x)*np.exp(-80*x) + .18*np.sin(2*np.pi*900*x)*np.exp(-60*x)
    if kind == 'thud': x = x[:SR]; return .6*np.sin(2*np.pi*52*x)*np.exp(-5*x) + .2*np.sin(2*np.pi*104*x)*np.exp(-9*x)
    if kind == 'ding': return .16*(np.sin(2*np.pi*880*x) + .5*np.sin(2*np.pi*1320*x) + .25*np.sin(2*np.pi*1760*x))*np.exp(-3.5*x)
    n = int(.35*SR); w = rng.standard_normal(n); w = np.convolve(w, np.ones(6)/6, 'same') - np.convolve(w, np.ones(60)/60, 'same')
    return .2 * w * np.sin(np.pi*np.arange(n)/n)
pos = 0.0
for p, d, x, v in plan:
    i0 = int(pos*SR); s = sfx(x); mix[i0:i0+len(s)] += s[:N-i0]
    if v is not None:
        j0 = i0 + int(.25*SR); mix[j0:j0+len(v)] += 0.9 * v[:N-j0]
    pos += d
st = (np.repeat(np.clip(mix, -1, 1)[:, None], 2, 1) * 32767).astype('<i2')
with wave.open(f'{W}/a.wav', 'wb') as wv: wv.setnchannels(2); wv.setsampwidth(2); wv.setframerate(SR); wv.writeframes(st.tobytes())
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', f'{W}/list.txt', '-i', f'{W}/a.wav',
                '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-tune', 'stillimage',
                '-af', 'loudnorm=I=-14:TP=-1.5', '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', OUT], check=True)
json.dump([(round(c), n) for c, n in chapters], open(OUT.rsplit('.', 1)[0] + '.chapters.json', 'w'))
print('duration', round(t, 1), [(f'{int(c)//60}:{int(c)%60:02d}', n) for c, n in chapters])

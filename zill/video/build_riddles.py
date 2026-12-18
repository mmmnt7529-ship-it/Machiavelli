"""Fast, voiceless, looping riddle Shorts (~10.5 s) from riddles.json."""
import json, os, subprocess, sys, urllib.parse
ROOT = os.path.dirname(os.path.abspath(__file__)); W = os.environ.get('WORK', '/tmp/zill_r'); os.makedirs(W, exist_ok=True)
FPS = 30
def run(*a): subprocess.run(a, check=True)
R = json.load(open(os.environ.get('RIDDLES', os.path.join(ROOT, 'riddles.json'))))
if sys.argv[1:]: R = [r for r in R if r['id'] in sys.argv[1:]]
def plan(r):  # (scene params, seconds, sfx)
    return [({'s': 'hook', 't': r['hook'], 'fs': 150, 'a': r.get('ha', 'ZILL<b>.</b> RIDDLES')}, 1.3, 'whoosh'),
            ({'s': 'riddle', 't': r['q'], 'a': r.get('lbl', 'RIDDLE · ' + r['id'][1:])}, 3.4, 'whoosh'),
            ({'s': 'count', 'k': '3', 't': r['q'].replace('<br>', ' ')}, 0.8, 'tick'),
            ({'s': 'count', 'k': '2', 't': r['q'].replace('<br>', ' ')}, 0.8, 'tick'),
            ({'s': 'count', 'k': '1', 't': r['q'].replace('<br>', ' ')}, 0.8, 'tick'),
            ({'s': 'reveal', 'e': r['e'], 'a': r['a'], 'p': r.get('p', 'IT’S'), 't': r.get('t', 'Did you get it?')}, 2.2, 'thud'),
            ({'s': 'ask', 't': r.get('ask', 'Got it<span class="dot">?</span>'), 'f': r.get('f', 'FOLLOW FOR DAILY FILES')}, 1.6, 'whoosh')]
run('ffmpeg','-y','-v','error','-f','lavfi','-i',"aevalsrc='1.6*sin(2*PI*52*t)*exp(-5*t)+0.5*sin(2*PI*104*t)*exp(-9*t)':d=1.0",'-ar','44100','-ac','2',f'{W}/thud.wav')
run('ffmpeg','-y','-v','error','-f','lavfi','-i',"aevalsrc='0.9*sin(2*PI*1900*t)*exp(-90*t)+0.5*sin(2*PI*900*t)*exp(-60*t)':d=0.25",'-ar','44100','-ac','2',f'{W}/tick.wav')
run('ffmpeg','-y','-v','error','-f','lavfi','-i','anoisesrc=c=white:a=0.6:d=0.35','-af','highpass=f=800,lowpass=f=6000,afade=t=in:d=0.12,afade=t=out:st=0.12:d=0.23,volume=0.5','-ar','44100','-ac','2',f'{W}/whoosh.wav')
jobs = []
for r in R:
    for i, (p, d, x) in enumerate(plan(r)):
        jobs.append({'url': 'file://' + os.path.join(ROOT, '..', 'brand', 'shorts.html') + '?' + urllib.parse.urlencode(p), 'out': f"{W}/{r['id']}_{i}.png"})
open(f'{W}/r.js','w').write("""const {chromium}=require('playwright');(async()=>{const jobs=JSON.parse(require('fs').readFileSync(process.argv[2]));
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
for(const j of jobs){await p.goto(j.url);await p.waitForSelector('body[data-ready]');await p.waitForTimeout(60);await p.locator('.st').screenshot({path:j.out});}
await b.close();})();""")
json.dump(jobs, open(f'{W}/jobs.json','w')); run('node', f'{W}/r.js', f'{W}/jobs.json')
for r in R:
    vl, sfx, t = [], [], 0.0
    for i, (p, d, x) in enumerate(plan(r)):
        fr = int(round(d * FPS))
        z = "1" if p['s'] == 'count' else f"if(lt(on,7),1.14-0.14*on/7,1+0.035*(on-7)/{fr})"
        vf = f"scale=2160:3840,zoompan=z='{z}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s=1080x1920:fps={FPS},format=yuv420p"
        run('ffmpeg','-y','-v','error','-loop','1','-i',f"{W}/{r['id']}_{i}.png",'-frames:v',str(fr),'-vf',vf,'-c:v','libx264','-preset','medium','-crf','24','-r',str(FPS),f"{W}/{r['id']}_{i}.mp4")
        vl.append(f"file '{r['id']}_{i}.mp4'\n"); sfx.append((t, x)); t += fr / FPS
    open(f"{W}/{r['id']}_vl.txt",'w').write(''.join(vl))
    run('ffmpeg','-y','-v','error','-f','concat','-i',f"{W}/{r['id']}_vl.txt",'-c','copy',f"{W}/{r['id']}_v.mp4")
    T = t
    ins = ['-f','lavfi','-i',f'sine=f=49:d={T}','-f','lavfi','-i',
           f"aevalsrc='0.9*sin(2*PI*55*t)*exp(-16*mod(t,0.5))':d={T}"]
    fc = ["[0]volume=0.35[a0]", "[1]volume=0.5,lowpass=f=150[a1]"]; mix = ['[a0]', '[a1]']
    for k, (st, x) in enumerate(sfx):
        ins += ['-i', f'{W}/{x}.wav']; fc.append(f"[{k+2}]adelay={int(st*1000)}:all=1[s{k}]"); mix.append(f'[s{k}]')
    fc.append(''.join(mix) + f"amix=inputs={len(mix)}:normalize=0:duration=first,alimiter=limit=0.9,loudnorm=I=-14:TP=-1.5[o]")
    run('ffmpeg','-y','-v','error',*ins,'-filter_complex',';'.join(fc),'-map','[o]','-ar','48000','-ac','2',f"{W}/{r['id']}_a.wav")
    run('ffmpeg','-y','-v','error','-i',f"{W}/{r['id']}_v.mp4",'-i',f"{W}/{r['id']}_a.wav",'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','160k','-shortest','-movflags','+faststart',os.path.join(ROOT,'riddles',f"ZILL_{r['id']}.mp4"))
    print(r['id'], round(T, 1))

"""Build a long-form ZILL file (16:9) from a scenes() script module."""
import importlib, json, os, subprocess, sys, urllib.parse
ROOT = os.path.dirname(os.path.abspath(__file__))
mod = importlib.import_module(sys.argv[1]); OUT = sys.argv[2]
W = os.environ.get('WORK', '/tmp/zill_long'); os.makedirs(W, exist_ok=True)
VOICE = os.environ['PIPER_VOICE']; FPS = 30
def run(*a): subprocess.run(a, check=True)
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
S = mod.scenes()
# sfx
run('ffmpeg','-y','-v','error','-f','lavfi','-i',"aevalsrc='1.6*sin(2*PI*52*t)*exp(-5*t)+0.5*sin(2*PI*104*t)*exp(-9*t)':d=1.2",'-ar','44100','-ac','2',f'{W}/thud.wav')
run('ffmpeg','-y','-v','error','-f','lavfi','-i',"aevalsrc='0.9*sin(2*PI*1900*t)*exp(-90*t)+0.5*sin(2*PI*900*t)*exp(-60*t)':d=0.3",'-ar','44100','-ac','2',f'{W}/tick.wav')
jobs = [{'url': 'file://' + os.path.join(ROOT, '..', 'brand', 'long.html') + '?' + urllib.parse.urlencode({k: v for k, v in sc.items() if k not in ('say','sfx','dur','dur_min')}),
         'out': f'{W}/f{i:03d}.png'} for i, sc in enumerate(S)]
open(f'{W}/r.js','w').write("""const {chromium}=require('playwright');(async()=>{const jobs=JSON.parse(require('fs').readFileSync(process.argv[2]));
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080}});
for(const j of jobs){await p.goto(j.url);await p.waitForSelector('body[data-ready]');await p.waitForTimeout(60);await p.locator('.st').screenshot({path:j.out});}
await b.close();})();""")
json.dump(jobs, open(f'{W}/jobs.json','w')); run('node', f'{W}/r.js', f'{W}/jobs.json')
vl, al, chapters, T = [], [], [], 0.0
for i, sc in enumerate(S):
    say = sc.get('say', '')
    if say:
        raw = f'{W}/v{i:03d}_raw.wav'
        subprocess.run(['python3','-m','piper','-m',VOICE,'--length_scale','1.12','--sentence_silence','0.35','-f',raw], input=say.encode(), check=True, capture_output=True)
        lead, tail = (0.35 if sc.get('sfx') else 0.2), 0.45
        D = round(max(lead + dur(raw) + tail, sc.get('dur_min', 0)), 2)
    else:
        raw, lead, D = None, 0, sc.get('dur', 1.0)
    fr = int(round(D * FPS)); D = fr / FPS
    zoom = 0.0 if sc['s'] == 'count' else 0.05
    vf = (f"scale=3840:2160,zoompan=z='1+{zoom}*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s=1920x1080:fps={FPS},"
          + ("" if sc['s'] == 'count' or i == 0 else "fade=t=in:st=0:d=0.15,") + "format=yuv420p")
    run('ffmpeg','-y','-v','error','-loop','1','-i',f'{W}/f{i:03d}.png','-frames:v',str(fr),'-vf',vf,'-c:v','libx264','-preset','medium','-crf','21','-r',str(FPS),f'{W}/c{i:03d}.mp4')
    ins, fc = ['-f','lavfi','-i',f'anullsrc=r=44100:cl=stereo:d={D}'], ['[0]atrim=0:%s[base]' % D]; mix = ['[base]']
    if raw:
        ins += ['-i', raw]; idx = 1
        fc.append(f"[{idx}]asetrate=22050*0.9,aresample=44100,atempo=1.1111,highpass=f=70,lowpass=f=7500,aecho=0.8:0.45:50:0.1,aformat=channel_layouts=stereo,volume=1.7,adelay={int(lead*1000)}:all=1[v]"); mix.append('[v]')
    if sc.get('sfx'):
        ins += ['-i', f"{W}/{sc['sfx']}.wav"]; idx = 2 if raw else 1
        fc.append(f"[{idx}]volume={'0.8' if sc['sfx']=='tick' else '1.0'}[x]"); mix.append('[x]')
    fc.append(''.join(mix) + f"amix=inputs={len(mix)}:normalize=0:duration=first[o]")
    run('ffmpeg','-y','-v','error',*ins,'-filter_complex',';'.join(fc),'-map','[o]','-ar','44100','-ac','2',f'{W}/a{i:03d}.wav')
    ch = sc.get('ch', '')
    if ch and (not chapters or chapters[-1][1] != ch): chapters.append((T, ch))
    T += D; vl.append(f"file 'c{i:03d}.mp4'\n"); al.append(f"file 'a{i:03d}.wav'\n")
open(f'{W}/vl.txt','w').write(''.join(vl)); open(f'{W}/al.txt','w').write(''.join(al))
run('ffmpeg','-y','-v','error','-f','concat','-i',f'{W}/vl.txt','-c','copy',f'{W}/video.mp4')
run('ffmpeg','-y','-v','error','-f','concat','-i',f'{W}/al.txt','-c','copy',f'{W}/fg.wav')
T = dur(f'{W}/fg.wav')
run('ffmpeg','-y','-v','error','-f','lavfi','-i',f'sine=f=49:d={T}','-f','lavfi','-i',f'sine=f=73.4:d={T}','-f','lavfi','-i',f'anoisesrc=c=brown:a=0.5:d={T}',
    '-filter_complex',f"[0]volume=0.45[a];[1]volume=0.2,tremolo=f=0.12:d=0.6[b];[2]lowpass=f=250,volume=0.3[c];[a][b][c]amix=inputs=3:normalize=0,volume=0.33,afade=t=in:d=2,afade=t=out:st={T-3}:d=3,aformat=channel_layouts=stereo[o]",
    '-map','[o]','-ar','44100',f'{W}/bed.wav')
run('ffmpeg','-y','-v','error','-i',f'{W}/fg.wav','-i',f'{W}/bed.wav','-filter_complex',"[0][1]amix=inputs=2:normalize=0,alimiter=limit=0.9,loudnorm=I=-14:TP=-1.5:LRA=11[o]",'-map','[o]','-ar','48000',f'{W}/mix.wav')
run('ffmpeg','-y','-v','error','-i',f'{W}/video.mp4','-i',f'{W}/mix.wav','-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',OUT)
fmt = lambda s: f"{int(s//60)}:{int(s%60):02d}"
json.dump([(fmt(t), c) for t, c in chapters], open(OUT + '.chapters.json', 'w'), indent=1)
print(round(dur(OUT), 1), 's'); print('\n'.join(f"{fmt(t)} {c}" for t, c in chapters))

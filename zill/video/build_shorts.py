"""Build ZILL vertical Shorts from shorts.json (Playwright frames + piper voice + ffmpeg)."""
import json, os, subprocess, sys, urllib.parse
ROOT = os.path.dirname(os.path.abspath(__file__))
W = os.environ.get('WORK', '/tmp/zill_shorts'); os.makedirs(W, exist_ok=True)
VOICE = os.environ['PIPER_VOICE']  # path to en_US-ryan-high.onnx
FPS = 30
def run(*a): subprocess.run(a, check=True)
def dur(f): return float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',f]))
spec = json.load(open(os.path.join(ROOT, 'shorts.json')))
only = sys.argv[1:] or list(spec)
jobs = []
for key in only:
    for i, sc in enumerate(spec[key]['scenes']):
        qs = {k: v for k, v in sc.items() if k != 'say'}
        jobs.append({'url': 'file://' + os.path.join(ROOT, '..', 'brand', 'shorts.html') + '?' + urllib.parse.urlencode(qs),
                     'out': f'{W}/{key}_{i}.png'})
js = f'{W}/render.js'
open(js, 'w').write("""const {chromium}=require('playwright');(async()=>{const jobs=JSON.parse(require('fs').readFileSync(process.argv[2]));
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920}});
for(const j of jobs){await p.goto(j.url);await p.waitForSelector('body[data-ready]');await p.waitForTimeout(80);await p.locator('.st').screenshot({path:j.out});}
await b.close();})();""")
json.dump(jobs, open(f'{W}/jobs.json', 'w')); run('node', js, f'{W}/jobs.json')
for key in only:
    scenes = spec[key]['scenes']; vl, al = [], []
    for i, sc in enumerate(scenes):
        raw = f'{W}/{key}_{i}_raw.wav'
        subprocess.run(['python3', '-m', 'piper', '-m', VOICE, '--length_scale', '1.08', '-f', raw], input=sc['say'].encode(), check=True, capture_output=True)
        lead = 0.15 if i == 0 else 0.25; tail = 0.35 if i < len(scenes) - 1 else 1.6
        D = round(lead + dur(raw) + tail, 2); fr = int(D * FPS)
        fade_in = '' if i == 0 else 'fade=t=in:st=0:d=0.12,'
        vf = (f"scale=2160:3840,zoompan=z='1+0.05*on/{fr}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d={fr}:s=1080x1920:fps={FPS},"
              f"{fade_in}fade=t=out:st={D-0.12}:d=0.12,format=yuv420p")
        run('ffmpeg', '-y', '-v', 'error', '-loop', '1', '-i', f'{W}/{key}_{i}.png', '-t', str(D), '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', f'{W}/{key}_{i}.mp4')
        af = (f"asetrate=22050*0.9,aresample=44100,atempo=1.1111,highpass=f=70,lowpass=f=7500,aecho=0.8:0.45:45:0.1,"
              f"adelay={int(lead*1000)}:all=1,apad,atrim=0:{D}")
        run('ffmpeg', '-y', '-v', 'error', '-i', raw, '-af', af, '-ar', '44100', '-ac', '2', f'{W}/{key}_{i}_v.wav')
        vl.append(f"file '{key}_{i}.mp4'\n"); al.append(f"file '{key}_{i}_v.wav'\n")
    open(f'{W}/{key}_vl.txt', 'w').write(''.join(vl)); open(f'{W}/{key}_al.txt', 'w').write(''.join(al))
    run('ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-i', f'{W}/{key}_vl.txt', '-c', 'copy', f'{W}/{key}_v.mp4')
    run('ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-i', f'{W}/{key}_al.txt', '-c', 'copy', f'{W}/{key}_voice.wav')
    T = dur(f'{W}/{key}_voice.wav')
    # bed: low drone + heartbeat pulse
    run('ffmpeg', '-y', '-v', 'error', '-f', 'lavfi', '-i', f'sine=f=49:d={T}', '-f', 'lavfi', '-i', f'sine=f=73.4:d={T}',
        '-f', 'lavfi', '-i', f'anoisesrc=c=brown:a=0.5:d={T}', '-f', 'lavfi', '-i', f"aevalsrc='0.9*sin(2*PI*55*t)*exp(-18*mod(t,0.857))+0.6*sin(2*PI*50*t)*exp(-18*mod(t-0.22,0.857))*gt(mod(t,0.857),0.22)':d={T}",
        '-filter_complex', f"[0]volume=0.45[a];[1]volume=0.2,tremolo=f=0.2:d=0.6[b];[2]lowpass=f=250,volume=0.3[c];[3]volume=0.55,lowpass=f=140[d];"
        f"[a][b][c][d]amix=inputs=4:normalize=0,volume=0.4,afade=t=out:st={T-1.2}:d=1.2,aformat=channel_layouts=stereo[o]",
        '-map', '[o]', '-ar', '44100', f'{W}/{key}_bed.wav')
    run('ffmpeg', '-y', '-v', 'error', '-i', f'{W}/{key}_voice.wav', '-i', f'{W}/{key}_bed.wav', '-filter_complex',
        "[0]volume=1.7[v];[1]volume=0.6[d];[v][d]amix=inputs=2:normalize=0,alimiter=limit=0.9,loudnorm=I=-14:TP=-1.5:LRA=11[o]",
        '-map', '[o]', '-ar', '48000', f'{W}/{key}_mix.wav')
    out = os.path.join(ROOT, 'shorts', f'ZILL_{key}.mp4')
    run('ffmpeg', '-y', '-v', 'error', '-i', f'{W}/{key}_v.mp4', '-i', f'{W}/{key}_mix.wav', '-map', '0:v', '-map', '1:a',
        '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out)
    print(key, round(dur(out), 1), 's')

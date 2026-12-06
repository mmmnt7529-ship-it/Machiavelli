# Builds public/mix.wav: VO (0 dB) + code-generated SFX + generated dark pad (-24 dB, sidechained under VO),
# then two-pass loudnorm to -14 LUFS / -1 dBTP, 48 kHz. No third-party audio files.
import json, os, subprocess
here = os.path.dirname(os.path.abspath(__file__)); pub = os.path.join(here, "..", "public"); tmp = os.path.join(here, "..", "out", "audio_tmp")
os.makedirs(tmp, exist_ok=True)
tl = json.load(open(f"{pub}/timeline.json")); FPS = tl["fps"]; DUR = tl["durationInFrames"] / FPS; S = tl["sceneStarts"]
ff = lambda *a: subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *a], check=True)
# --- sources
ff("-f", "lavfi", "-i", "aevalsrc='0.9*sin(2*PI*(42+70*exp(-t*16))*t)*exp(-t*3.2)':s=48000:d=1.4", "-af", "lowpass=f=180", f"{tmp}/bass.wav")
ff("-f", "lavfi", "-i", "anoisesrc=color=pink:sample_rate=48000:duration=0.5:amplitude=0.8",
   "-af", "highpass=f=350,lowpass=f=2600,volume='pow(sin(PI*t/0.5),2)':eval=frame", f"{tmp}/whoosh.wav")
ff("-f", "lavfi", "-i", "aevalsrc='0.6*sin(2*PI*2200*t)*exp(-t*220)':s=48000:d=0.05", f"{tmp}/tick.wav")
ff("-f", "lavfi", "-i", f"aevalsrc='(0.5*sin(2*PI*55*t)+0.35*sin(2*PI*82.41*t)+0.12*sin(2*PI*110.3*t))*(0.8+0.2*sin(2*PI*0.11*t))':s=48000:d={DUR}",
   "-af", f"lowpass=f=320,afade=t=in:d=1.5,afade=t=out:st={DUR-2.5}:d=2.5", f"{tmp}/pad.wav")
# --- events (seconds)
whooshes = [s / FPS - 0.18 for s in S[1:]]
ticks = [(S[1] + 6 + 5 * k) / FPS for k in range(9)] + [(S[3] + 4 + 5 * k) / FPS for k in range(13)]
events = [("bass", 0.0, -4)] + [("whoosh", t, -18) for t in whooshes] + [("tick", t, -22) for t in ticks]
inputs = ["-i", f"{pub}/vo.wav", "-i", f"{tmp}/pad.wav"]
fc, labels = [], []
for i, (name, t, db) in enumerate(events):
    inputs += ["-i", f"{tmp}/{name}.wav"]
    ms = max(0, int(t * 1000))
    fc.append(f"[{i+2}:a]volume={db}dB,adelay={ms}|{ms}[e{i}]"); labels.append(f"[e{i}]")
fc.append("[0:a]asplit=2[vo][key]")
fc.append("[1:a]volume=-24dB[padraw]")
fc.append("[padraw][key]sidechaincompress=threshold=0.02:ratio=6:attack=20:release=350[pad]")
fc.append(f"[vo][pad]{''.join(labels)}amix=inputs={len(labels)+2}:normalize=0:duration=longest,atrim=0:{DUR},apad=whole_dur={DUR}[mix]")
ff(*inputs, "-filter_complex", ";".join(fc), "-map", "[mix]", "-ar", "48000", "-ac", "2", f"{tmp}/premix.wav")
# --- two-pass loudnorm
r = subprocess.run(["ffmpeg", "-hide_banner", "-i", f"{tmp}/premix.wav", "-af", "loudnorm=I=-14:TP=-1:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True).stderr
m = json.loads(r[r.rindex("{"):r.rindex("}") + 1])
ff("-i", f"{tmp}/premix.wav", "-af",
   f"loudnorm=I=-14:TP=-1:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,alimiter=limit=0.85:level=false",
   "-ar", "48000", "-c:a", "pcm_s16le", f"{pub}/mix.wav")
print("events:", len(events), "| premix I:", m["input_i"])

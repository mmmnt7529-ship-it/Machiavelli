# Caps every silence longer than MAX_GAP to MAX_GAP (keeps PAD on both sides), then remaps the ElevenLabs alignment with the same cut list.
import json, subprocess, re, os, sys
pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
MAX_GAP, PAD = float(sys.argv[1]) if len(sys.argv) > 1 else 0.32, 0.10
src = f"{pub}/vo_raw.mp3"
log = subprocess.run(["ffmpeg","-i",src,"-af","silencedetect=noise=-35dB:d=%.2f" % MAX_GAP,"-f","null","-"],capture_output=True,text=True).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
cuts = []  # (cut_start, cut_end) removed from the audio
for s, e in zip(starts, ends):
    if s < 0.05: continue
    remove = (e - s) - MAX_GAP
    if remove > 0.02:
        cs = s + PAD; cuts.append((cs, cs + remove))
def remap(t):
    shift = 0.0
    for cs, ce in cuts:
        if t >= ce: shift += ce - cs
        elif t > cs: shift += t - cs
    return t - shift
# build keep segments and concat with tiny crossfade-free trims (cuts land inside silence)
keep, prev = [], 0.0
for cs, ce in cuts: keep.append((prev, cs)); prev = ce
keep.append((prev, None))
parts = "".join(f"[0:a]atrim=start={a}{'' if b is None else f':end={b}'},asetpts=PTS-STARTPTS[a{i}];" for i, (a, b) in enumerate(keep))
fc = parts + "".join(f"[a{i}]" for i in range(len(keep))) + f"concat=n={len(keep)}:v=0:a=1[out]"
subprocess.run(["ffmpeg","-loglevel","error","-y","-i",src,"-filter_complex",fc,"-map","[out]","-ar","48000","-c:a","pcm_s16le",f"{pub}/vo.wav"],check=True)
subprocess.run(["ffmpeg","-loglevel","error","-y","-i",f"{pub}/vo.wav","-b:a","192k",f"{pub}/vo.mp3"],check=True)
raw = json.load(open(f"{pub}/alignment_raw.json", encoding="utf-8"))
al = raw["alignment"]
al["character_start_times_seconds"] = [round(remap(t), 4) for t in al["character_start_times_seconds"]]
al["character_end_times_seconds"] = [round(remap(t), 4) for t in al["character_end_times_seconds"]]
raw["silence_cuts"] = cuts
json.dump(raw, open(f"{pub}/alignment.json", "w", encoding="utf-8"), ensure_ascii=False)
dur = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",f"{pub}/vo.wav"]))
print(f"cuts={len(cuts)} removed={sum(e-s for s,e in cuts):.2f}s final={dur:.2f}s")

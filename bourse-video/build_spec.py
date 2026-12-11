# -*- coding: utf-8 -*-
"""
Builds the final timeline from spec_source.py + the VO word timestamps.

Outputs:
  timeline.json              -> used by the HTML preview renderer
  voiceover/vo_full.wav      -> one continuous VO track with the scene gaps
  ae/build_bourse_video.jsx  -> SPEC is injected into the AE template
"""
import json, os, re, subprocess, importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
spec_mod = importlib.util.spec_from_file_location("spec_source", os.path.join(HERE, "spec_source.py"))
S = importlib.util.module_from_spec(spec_mod); spec_mod.loader.exec_module(S)

FPS = 30
LEAD = 0.25      # silence before VO in each scene
TAIL = 0.35      # breathing room after VO
INTRO = 1.45     # logo sting before the first line
OUTRO_HOLD = 1.2 # hold on the last frame

TASHKEEL = re.compile("[ً-ْٰـ]")
def norm(s):
    s = TASHKEEL.sub("", s)
    return s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ة", "ه").replace("ى", "ي")

PUNCT = re.compile(r"[^\w]", re.UNICODE)
def find_word(words, anchor):
    """exact word first, then word = prefix(و/ف/ب/ل)+anchor, then startswith, then substring."""
    key = norm(anchor)
    ws = [(w, PUNCT.sub("", norm(w["w"]))) for w in words]
    for test in (lambda x: x == key,
                 lambda x: len(x) > 1 and x[0] in "وفبل" and x[1:] == key,
                 lambda x: x.startswith(key) or (x[:1] == "و" and x[1:].startswith(key)),
                 lambda x: key in x):
        for w, x in ws:
            if test(x): return w
    return None

def dur(path):
    return float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path]))

def main():
    vo_dir = os.path.join(HERE, "voiceover")
    t = 0.0
    scenes = []
    concat = []
    for i, sc in enumerate(S.SCENES):
        mp3 = os.path.join(vo_dir, sc["id"] + ".mp3")
        words = json.load(open(os.path.join(vo_dir, sc["id"] + ".words.json"), encoding="utf-8"))
        vd = dur(mp3)
        lead = LEAD + (INTRO if i == 0 else 0)
        d = lead + vd + TAIL + (OUTRO_HOLD if i == len(S.SCENES) - 1 else 0)
        d = round(d * FPS) / FPS
        els = []
        for el in sc["elements"]:
            hit = find_word(words, el["at"])
            if hit is None:
                raise SystemExit("anchor not found: %s / %s" % (sc["id"], el["at"]))
            e = dict(el)
            e["t"] = round(max(0.15, lead + hit["t"] - 0.10), 3)   # land a hair before the word
            if "out" in el:
                ho = find_word(words, el["out"])
                if ho is None:
                    raise SystemExit("out anchor not found: %s / %s" % (sc["id"], el["out"]))
                e["out_t"] = round(lead + ho["t"] - 0.35, 3)
            els.append(e)
        scenes.append({"id": sc["id"], "icon": sc.get("icon"), "start": round(t, 3), "dur": d, "tint": sc["tint"], "image": sc["image"],
                       "vo_start": round(t + lead, 3), "vo_dur": round(vd, 3), "elements": els})
        concat.append((lead, mp3, d))
        t += d
    total = round(t, 3)
    timeline = {"fps": FPS, "w": 1920, "h": 1080, "duration": total, "palette": S.PALETTE, "fonts": S.FONTS,
                "ticker": [list(x) for x in S.TICKER], "brand": {"logo": "brand/logo_white.png", "logo_gold": "brand/logo_gold.png", "logo_aspect": 1212 / 1914, "intro": 1.45, "bug_text": "ملخص البورصة"}, "scenes": scenes}
    json.dump(timeline, open(os.path.join(HERE, "timeline.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # one continuous VO file (48 kHz stereo wav)
    parts = []
    tmp = os.path.join(vo_dir, "_parts"); os.makedirs(tmp, exist_ok=True)
    for k, (lead, mp3, sd) in enumerate(concat):
        out = os.path.join(tmp, "%02d.wav" % k)
        subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", mp3, "-af",
                               "aresample=48000,adelay=%d:all=1,apad" % (lead * 1000),
                               "-t", "%.4f" % sd, "-ac", "2", "-ar", "48000", out])
        parts.append(out)
    lst = os.path.join(tmp, "list.txt")
    open(lst, "w").write("".join("file '%s'\n" % p for p in parts))
    subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
                           "-af", "loudnorm=I=-16:TP=-1.5:LRA=9", "-ar", "48000", os.path.join(vo_dir, "vo_full.wav")])

    # inject into the AE template
    tpl = open(os.path.join(HERE, "ae", "template.jsx"), encoding="utf-8").read()
    data = json.dumps(timeline, ensure_ascii=True)
    tpl = re.sub(r'[^\x00-\x7f]', lambda m: '\\u%04X' % ord(m.group(0)), tpl)
    out = tpl.replace("/*__SPEC__*/null", data)
    open(os.path.join(HERE, "ae", "build_bourse_video.jsx"), "w", encoding="utf-8").write(out)

    print("total %.2fs" % total)
    for s in scenes:
        print("  %-11s start %6.2f  dur %5.2f  elements %s" % (s["id"], s["start"], s["dur"], [round(e["t"], 2) for e in s["elements"]]))

if __name__ == "__main__":
    main()

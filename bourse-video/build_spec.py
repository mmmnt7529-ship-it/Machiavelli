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
INTRO = 0.9      # cold-open hook montage before the first line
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

TRANS = ["glitch", "whip", "zoom", "glitch", "whip", "zoom", "glitch", "flash"]
BREAK = "،,.؟?!:…"

def captions(words, lead, maxw=3):
    """word-by-word captions: chunks of <= maxw words, broken at punctuation."""
    chunks, cur = [], []
    for w in words:
        cur.append({"w": w["w"].strip(".،,:"), "t": round(lead + w["t"], 3), "e": round(lead + w["t"] + w["d"], 3)})
        if len(cur) >= maxw or any(ch in w["w"] for ch in BREAK):
            chunks.append(cur); cur = []
    if cur: chunks.append(cur)
    out = []
    for k, c in enumerate(chunks):
        t1 = chunks[k + 1][0]["t"] if k + 1 < len(chunks) else c[-1]["e"] + 0.3
        t1 = min(t1, c[-1]["e"] + 0.45)
        out.append({"t0": round(c[0]["t"] - 0.04, 3), "t1": round(t1, 3), "words": [{"w": x["w"], "t": x["t"]} for x in c if x["w"]]})
    return out

SFX_FOR = {"kicker": [("pop", 0, .5)], "headline": [("swish", 0, .5)], "pill": [("pop", 0, .6)],
           "cards": [("pop", 0, .6), ("pop", .14, .55), ("pop", .28, .5)], "counter": [("impact", -.02, .8), ("ticks", 0, .5)],
           "ring": [("impact", -.02, .7), ("ticks", 0, .45)], "rate": [("ticks", .3, .5), ("pop", 0, .5)],
           "chart": [("riser_s", 0, .45)], "equation": [("pop", 0, .5), ("pop", .25, .45), ("hit", .45, .6)],
           "bars": [("swish", 0, .5), ("swish", .25, .45)], "timeline": [("swish", 0, .4), ("pop", .6, .6), ("pop", 1.3, .6), ("hit", 2.1, .7)],
           "question": [("boom", -.05, .9), ("heart", .3, .7)], "endcard": [("boom", 0, .7), ("bell", .9, .6)], "disclaimer": []}

def sfx_events(scenes):
    ev = [("boom", 0.0, 1.0), ("hit", 0.0, .8), ("shutter", 0.22, .7), ("hit", 0.22, .6), ("shutter", 0.44, .7), ("hit", 0.44, .6),
          ("riser_s", 0.30, .5), ("glitch", 0.84, .6)]
    for i, sc in enumerate(scenes):
        if i:
            ev += [("riser", sc["start"] - 1.1, .35), ("whoosh", sc["start"] - 0.35, .5)]
            if sc["trans"] == "glitch": ev.append(("glitch", sc["start"] - 0.05, .45))
            if sc["trans"] in ("zoom", "flash"): ev.append(("hit", sc["start"], .45))
        for e in sc["elements"]:
            for kind, dt, g in SFX_FOR.get(e["type"], []):
                ev.append((kind, sc["start"] + e["t"] + dt, g))
    return [{"k": k, "t": round(max(0, t), 3), "g": g} for k, t, g in sorted(ev, key=lambda x: x[1])]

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
        caps = captions(words, lead)
        scenes.append({"id": sc["id"], "icon": sc.get("icon"), "start": round(t, 3), "dur": d, "tint": sc["tint"], "image": sc["image"],
                       "vo_start": round(t + lead, 3), "vo_dur": round(vd, 3), "elements": els, "caps": caps,
                       "trans": TRANS[(i - 1) % len(TRANS)] if i else "cold"})
        concat.append((lead, mp3, d))
        t += d
    total = round(t, 3)
    timeline = {"fps": FPS, "w": 1920, "h": 1080, "duration": total, "palette": S.PALETTE, "fonts": S.FONTS,
                "ticker": [list(x) for x in S.TICKER], "brand": {"logo": "brand/logo_white.png", "logo_gold": "brand/logo_gold.png", "logo_aspect": 1212 / 1914, "intro": INTRO, "bug_text": "ملخص البورصة"},
                "coldopen": [{"t": 0.0, "img": "s03_wallst.jpg", "text": "-1,586", "sub": "نقطة", "color": "red"},
                             {"t": 0.22, "img": "s07_egypt.jpg", "text": "-42.6", "sub": "مليار جنيه", "color": "red"},
                             {"t": 0.44, "img": "s04_ai.jpg", "text": "95%", "sub": "أحمر", "color": "red"}],
                "scenes": scenes}
    timeline["sfx"] = sfx_events(scenes)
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

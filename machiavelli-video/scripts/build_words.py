# alignment.json (chars) -> words.json, sentences.json, captions.json
import json, os, re
pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public")
al = json.load(open(f"{pub}/alignment.json", encoding="utf-8"))["alignment"]
ch, st, en = al["characters"], al["character_start_times_seconds"], al["character_end_times_seconds"]
PUNCT = "…؟?،,.:!"
words, cur, sent = [], None, 0
for c, s, e in zip(ch, st, en):
    if c in " \n":
        if cur: words.append(cur); cur = None
        if c == "\n": sent += 1
        continue
    if cur is None: cur = {"raw": "", "start": s, "end": e, "sentence": sent}
    cur["raw"] += c; cur["end"] = e
if cur: words.append(cur)
for w in words:
    w["punct"] = "".join(x for x in w["raw"] if x in PUNCT)
    w["word"] = "".join(x for x in w["raw"] if x not in PUNCT)
    w["start"], w["end"] = round(w["start"], 3), round(w["end"], 3)
json.dump([{"word": w["word"], "start": w["start"], "end": w["end"], "sentence": w["sentence"] + 1} for w in words],
          open(f"{pub}/words.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
sentences = []
for i in range(8):
    ws = [w for w in words if w["sentence"] == i]
    sentences.append({"index": i + 1, "start": ws[0]["start"], "end": ws[-1]["end"], "text": " ".join(w["raw"] for w in ws)})
json.dump(sentences, open(f"{pub}/sentences.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

# --- caption tokens: spoken words -> display text (numbers as digits), timing kept from the spoken words
TASHKEEL = re.compile("[ً-ْٰـ]")
plain = lambda s: TASHKEEL.sub("", s)
MERGE = [  # (spoken sequence without tashkeel, display)
    ("إي جي إكس تلاتين", "EGX30"), ("إي جي إكس سبعين", "EGX70"),
    ("خمسين ألف وتمنمية وعشرة", "50,810"), ("أربع أضعاف", "4 أضعاف"),
    ("مية تمانية وعشرين", "128"), ("سبعتاشر مليار", "17 مليار"),
    ("وواحد وخمسين ألف وسبعمية", "و51,700"), ("واحد وخمسين ألف وأربعمية", "51,400"),
    ("خمسين ألف", "50,000"),
]
tokens, i = [], 0
while i < len(words):
    for seq, disp in MERGE:
        n = len(seq.split())
        if " ".join(plain(w["word"]) for w in words[i:i+n]) == seq:
            grp = words[i:i+n]; break
    else:
        grp, disp = [words[i]], plain(words[i]["word"])
    tokens.append({"text": disp, "start": grp[0]["start"], "end": grp[-1]["end"], "punct": grp[-1]["punct"], "sentence": grp[0]["sentence"] + 1})
    i += len(grp)
# chunk: split each phrase (between punctuation / sentence ends) into balanced chunks of <=4 tokens
phrases, cur = [], []
for t in tokens:
    if cur and t["sentence"] != cur[-1]["sentence"]: phrases.append(cur); cur = []
    cur.append(t)
    if t["punct"]: phrases.append(cur); cur = []
if cur: phrases.append(cur)
chunks = []
for ph in phrases:
    n = -(-len(ph) // 4); size = -(-len(ph) // n)
    chunks += [ph[k:k+size] for k in range(0, len(ph), size)]
json.dump([{"start": c[0]["start"], "end": c[-1]["end"], "sentence": c[0]["sentence"], "tokens": [{"text": t["text"], "start": t["start"], "end": t["end"]} for t in c]} for c in chunks],
          open(f"{pub}/captions.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for s in sentences: print(s["index"], s["start"], s["end"])
for c in chunks: print(f'{c[0]["start"]:6.2f}', " | ".join(t["text"] for t in c))

# --- cues: named moments (seconds) the animation hooks onto. Edit freely.
def at(seq, sentence):
    for t in tokens:
        if t["sentence"] == sentence and t["text"] == seq: return t["start"]
    raise SystemExit(f"cue not found: {seq}")
VO_END = words[-1]["end"]
cues = {
  "s1_wallet": at("محفظتك", 1), "s3_egx70": at("EGX70", 3), "s3_fourfold": at("4 أضعاف", 3),
  "s4_17bn": at("17 مليار", 4), "s5_arabs": at("العرب", 5), "s5_egyptians": at("والمصريين", 5),
  "s5_foreigners": at("والأجانب", 5), "s6_support": at("50,000", 6), "s6_resistance": at("والمقاومة", 6),
  "s7_wallet": at("ومحفظتك", 7), "s7_not": at("مش", 7), "s7_index": at("المؤشر", 7) if False else [t for t in tokens if t["sentence"]==7 and t["text"]=="المؤشر"][-1]["start"],
}
FPS = 30
total = min(round((VO_END + 2.5) * FPS), 40 * FPS)
timeline = {"fps": FPS, "durationInFrames": total, "voEnd": VO_END,
            "sceneStarts": [round(s["start"] * FPS) for s in sentences], "cues": {k: round(v * FPS) for k, v in cues.items()}}
json.dump(timeline, open(f"{pub}/timeline.json", "w", encoding="utf-8"), indent=1)
print(timeline)

"""
Build data/lyrics.json from the Whisper passes + manual Egyptian-dialect corrections.

Timing source per line: Whisper (large-v3) segment times — full mix for 0–28 s, vocal stem after.
Word starts: Whisper word times when the corrected word count matches, else spread by letter count;
then each start is refined to the nearest vocal onset (isolated vocal stem) within -120/+200 ms.
Sections come from the measured boundaries in data/analysis.json.

Run:  /home/user/venv/bin/python scripts/build_lyrics.py
"""
import json, subprocess, sys
import numpy as np

A = json.load(open("data/analysis.json"))
SECS = A["meta"]["sections"]
MIX = json.load(open("data/whisper_raw_large-v3.json"))
VOC = json.load(open("data/whisper_raw_large-v3_vocals.json"))

# (start, end, corrected text, hook, whisper source, note)  — note != "" means "please confirm"
DRAFT = [
    (1.66, 3.76, "ليل وسهر", True, "mix", ""),
    (4.10, 6.08, "وأفكاري دايماً بتجري", False, "mix", "whisper: أفغاري دايماً بتجري"),
    (6.08, 8.48, "بين تفكير وغدر", False, "mix", ""),
    (8.48, 10.28, "وصحابي اللي حواليا", False, "mix", "whisper: وساحبي اللي في حالي"),
    (10.28, 12.98, "وحبايبي اللي في قلبي", False, "mix", "whisper: حياتي عمالي قلبي / احتي حبالي قلبي"),
    (12.98, 15.02, "والنوم بيهرب مني", False, "mix", "whisper: وإنهم بيهرب مني"),
    (15.80, 17.90, "وأنا وحدي في زحمة الدنيا", False, "mix", "whisper: اللي وحدي في خبوة الدنيا"),
    (17.90, 20.66, "الدنيا", False, "mix", "BUILD stutter word"),
    (20.777, 23.06, "الدنيا مش راح يمر بيها", False, "mix", "whisper as-is, unsure"),
    (23.06, 24.18, "ليل وسهر", True, "mix", ""),
    (24.18, 25.08, "ليل وسهر", True, "mix", ""),
    (25.84, 28.00, "ليل وسهر", True, "mix", ""),
    (28.00, 31.38, "كانوا حواليا وسابوني أنا في سكة", False, "mix", "whisper: كانوا حوالي وصابوني انا اشي ستة / يعموني انا في ستة"),
    (31.38, 33.64, "بيحكوا عليا ويخونوني", False, "voc", "whisper: يحكوا عليا ويقولني / بيحبوا علي اوثوني"),
    (33.64, 35.74, "فاكرهم هما سنديني", False, "voc", "whisper: تكفرهم هم سنبني / فكرهم هم سنديني"),
    (35.74, 38.02, "واللي تاعبني ده أكتر", False, "voc", ""),
    (38.02, 40.24, "أعرفهم في كل كلمة", False, "voc", ""),
    (40.24, 42.42, "في كل لحظة بتتعبني", False, "voc", ""),
    (42.42, 44.50, "فيها تعب وزهق", False, "voc", ""),
    (44.50, 46.74, "مافيش راحة والوقت", False, "voc", "whisper: ماذوش رحاق والوقت / ما تشرا حوالي الوقت"),
    (46.74, 49.16, "ما بيرحمني بزهق", False, "voc", "whisper: ما يممني تزهق"),
    (49.16, 50.92, "هي دي سنة الدنيا دي", False, "voc", "whisper: حزيز اللي الدنيا دي / زي سنة الدنيا دي"),
    (51.00, 53.40, "مدتك معناها", False, "voc", "UNCLEAR — whisper: مدتك معناها / ديست تسمعنا نانا"),
    (53.50, 55.58, "وأنا بشوف ومبقولش", False, "voc", "whisper: وانا بصرف ومبيش / وانا بخنوف وما بليش"),
    (55.70, 57.54, "وصوتي مش بيتسمع", False, "mix", "whisper: لنسوتي مش يتسمع"),
    (57.64, 59.48, "وصوتي مش بيتسمع", False, "mix", ""),
    (60.00, 61.16, "وصوتي مش بيتسمع", False, "voc", ""),
    (61.16, 64.10, "اللي خانوني وغدروا بيا أنا", False, "voc", "whisper: اللي قاعدوني وقدروا بي اعناه / يجاوزوني وحضروا بي اعناه"),
    (64.414, 66.30, "ناس أنا كنت فاكرهم", False, "voc", "whisper: ناس انا كنت فاعلنو / في دنو"),
    (66.30, 68.24, "مش عارف ليه أنا", False, "voc", "whisper: اعرف ما ليه انا / اخف ما ليه انا"),
    (69.13, 70.82, "واسمي بيحكي ده كان", False, "voc", "UNCLEAR — whisper: واسطن بيحكي دكات / واسمي تحكي ده جان"),
    (71.58, 73.02, "ونظرة في دهر أنا", False, "voc", "UNCLEAR — whisper: وانظر في دهر انا / ونرف دهر انا"),
    (73.58, 74.98, "قولولي السبب ليه", False, "voc", "whisper: قوليني السبب ليه / ومين السبب ليه"),
    (75.58, 77.72, "الدنيا غريبة ليه", False, "voc", ""),
    (77.72, 79.82, "الوجع مش في جسمي", False, "voc", "whisper: ايه اللي انا مش في اسمي / ليلت عناق مش في جسمي"),
    (79.82, 81.54, "لا ده في روحي وعقلي", False, "voc", "whisper: لا ده في روحي وعلم"),
    (81.54, 83.84, "والسهر بقى صديقي", False, "voc", "whisper: والسعادة صديقي / ومساها بقى صديقي"),
    (83.84, 86.00, "ملازمني وقاعد جنبي", False, "voc", "whisper: لازمني في تلوحي جنبي"),
    (86.66, 88.14, "كل يوم وده غير", False, "mix", "whisper: كل يوم وهذا غير / يقول لي يبوى هذا غير"),
    (88.14, 90.32, "يا ريت أحسن إني أرتاح", False, "voc", "whisper: يصبح حسن اني ارتاح / يوز احسن اني ارتاح"),
    (90.32, 92.40, "بس الحياة", False, "voc", "UNCLEAR — whisper: بس الحياة اني / افشل الحياة"),
    (92.62, 94.54, "الجرح مافيهوش سماح", False, "voc", "whisper: الجرح مفهوش سماح"),
    (94.54, 97.26, "الجرح مافيهوش سماح", False, "voc", ""),
    (97.86, 100.96, "وأفكاري دايماً بتجري", False, "voc", "repeat of intro line"),
    (101.52, 104.16, "بين تفكير وغدر", False, "voc", "repeat of intro line"),
    (104.16, 105.80, "وصحابي اللي حواليا", False, "mix", "repeat of intro line"),
    (105.80, 107.86, "وحبايبي اللي في قلبي", False, "mix", "repeat of intro line"),
    (107.86, 109.90, "والنوم بيهرب مني", False, "voc", "repeat of intro line"),
]

def section_of(t):
    for s in SECS:
        if s["start"] <= t < s["end"]:
            return s["name"]
    return SECS[-1]["name"]

# ---- vocal onset envelope from the isolated stem
sr = 22050
pcm = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", "audio/stems/vocals.wav", "-ac", "1", "-ar", str(sr), "-f", "f32le", "-"],
                                   capture_output=True, check=True).stdout, dtype=np.float32)
hop = 220  # 10 ms
env = np.sqrt(np.convolve(pcm ** 2, np.ones(hop * 2) / (hop * 2), "same")[::hop])
lenv = np.log(env + 1e-4)
rise = np.maximum(np.diff(lenv, prepend=lenv[0]), 0)
rise = np.convolve(rise, np.ones(3) / 3, "same")

def refine(t, lo=-0.12, hi=0.20):
    a, b = int((t + lo) * 100), int((t + hi) * 100)
    a, b = max(a, 0), min(b, len(rise) - 1)
    if b <= a:
        return t
    i = a + int(np.argmax(rise[a:b]))
    return i / 100 if rise[i] > 0.05 else t

def whisper_words(src, start, end):
    segs = MIX if src == "mix" else VOC
    out = []
    for s in segs:
        for w in s["words"]:
            if start - 0.15 <= w["start"] < end - 0.05:
                out.append(w)
    return out

lines = []
for (start, end, text, hook, src, note) in DRAFT:
    words = text.split()
    ww = whisper_words(src, start, end)
    if len(ww) == len(words):
        starts = [max(start, w["start"]) for w in ww]
    else:
        lens = np.array([len(w) + 1 for w in words], dtype=float)
        span = (end - start) * 0.85
        starts = list(start + span * np.concatenate([[0], np.cumsum(lens)[:-1]]) / lens.sum())
    sec = section_of(start + 0.01)
    # Drop starts are hard-locked to the measured drop downbeat; everything else refined to vocal onsets.
    starts = [s if abs(s - start) < 1e-6 and sec in ("drop1", "drop2") and abs(start - [x for x in SECS if x["name"] == sec][0]["start"]) < 0.05 else refine(s) for s in starts]
    for i in range(1, len(starts)):  # keep monotonic, min 80 ms apart
        starts[i] = max(starts[i], starts[i - 1] + 0.08)
    wl = []
    for i, w in enumerate(words):
        we = starts[i + 1] if i + 1 < len(words) else end
        wl.append({"text": w, "start": round(starts[i], 3), "end": round(max(we, starts[i] + 0.1), 3)})
    line = {"start": round(starts[0], 3), "end": round(end, 3), "text": text, "section": sec, "hook": hook, "words": wl}
    if sec == "build":
        line["stutter"] = text
    if note:
        line["note"] = note
    lines.append(line)

json.dump(lines, open("data/lyrics.json", "w"), ensure_ascii=False, indent=1)
print(f"{len(lines)} lines → data/lyrics.json")
for l in lines:
    flag = "  ⚠ " + l["note"] if "note" in l else ""
    print(f"{l['start']:7.2f}–{l['end']:6.2f}  [{l['section']:8}] {'HOOK ' if l['hook'] else ''}{l['text']}{flag}")

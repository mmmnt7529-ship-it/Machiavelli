#!/usr/bin/env python3
"""
Generate Sham'a's six voice lines with ElevenLabs and write aligned timing JSON.

Usage:  ELEVENLABS_API_KEY=... python3 scripts/generate_voice.py
Needs:  ffmpeg/ffprobe on PATH.

For each line it:
  1. reads the exact subtitle text from src/content/lines.ts;
  2. speaks it (numbers are spelled out in Egyptian Arabic only for the TTS,
     the subtitle keeps its digits);
  3. turns ElevenLabs' character timestamps into word timings + visemes;
  4. measures a real loudness envelope from the MP3 for the body waveform;
  5. transcribes the result with ElevenLabs speech-to-text and fails if the
     words don't match the dialogue.
"""
import base64, json, os, re, subprocess, sys, statistics, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'audio' / 'shamaa'
API = 'https://api.elevenlabs.io/v1'
KEY = os.environ.get('ELEVENLABS_API_KEY', 'proxy-injected')

VOICE_ID = 'iP95p4xoKVk53GoZ742B'  # ElevenLabs premade "Chris" — young adult male, natural, conversational
MODEL_ID = 'eleven_v3'
SETTINGS = {'stability': 0.5, 'similarity_boost': 0.75}
SEED = 7

# Numbers are spoken in Egyptian Arabic; the subtitles keep the digits.
SPOKEN = {'535': 'خمسمية خمسة وتلاتين', '1070': 'ألف وسبعين', '900': 'تسعمية'}

def lines_with_audio():
    src = (ROOT / 'src/content/lines.ts').read_text(encoding='utf-8')
    out = {}
    for m in re.finditer(r"(\w+): \{\s*text: '([^']+)',\s*audio: '(\w+)'", src):
        out[m.group(3)] = (m.group(1), m.group(2))
    return out

def curl_json(args, data=None):
    r = subprocess.run(['curl', '-s', *args], input=data, capture_output=True, check=True)
    return json.loads(r.stdout)

def tts(text):
    body = json.dumps({'text': text, 'model_id': MODEL_ID, 'language_code': 'ar',
                       'voice_settings': SETTINGS, 'seed': SEED}, ensure_ascii=False).encode()
    d = curl_json(['-X', 'POST', f'{API}/text-to-speech/{VOICE_ID}/with-timestamps?output_format=mp3_44100_128',
                   '-H', f'xi-api-key: {KEY}', '-H', 'Content-Type: application/json', '--data-binary', '@-'], body)
    if 'audio_base64' not in d:
        sys.exit(f'TTS failed: {d}')
    return base64.b64decode(d['audio_base64']), d['alignment']

def stt(path):
    return curl_json(['-X', 'POST', f'{API}/speech-to-text', '-H', f'xi-api-key: {KEY}',
                      '-F', 'model_id=scribe_v1', '-F', 'language_code=ara', '-F', f'file=@{path}'])

def norm(s):
    s = unicodedata.normalize('NFKC', s)
    s = re.sub(r'[ً-ْ]', '', s)           # harakat
    s = re.sub('[أإآ]', 'ا', s).replace('ة', 'ه').replace('ى', 'ي')
    s = re.sub(r'[^ء-ي0-9 ]', ' ', s)
    return ' '.join(s.split())

def viseme(ch):
    if ch in 'مبف': return 'M'
    if ch in 'وؤ': return 'O'
    if ch in 'يئ': return 'E'
    if ch in 'اآأإىةعحهء': return 'A'
    if re.match(r'[ء-ي]', ch): return 'E' if ch in 'سشصزثذتدطظنلر' else 'A'
    return None

def envelope(mp3, rate=25):
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(mp3), '-ac', '1', '-ar', '8000', '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    import array
    a = array.array('h'); a.frombytes(pcm)
    win = 8000 // rate
    rms = [ (sum(x * x for x in a[i:i + win]) / max(1, len(a[i:i + win]))) ** 0.5 for i in range(0, len(a), win)]
    ref = sorted(rms)[int(len(rms) * 0.95)] or 1
    return [round(min(1.0, r / ref), 2) for r in rms]

def probe(mp3):
    d = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration:stream=codec_name,channels,sample_rate',
                                   '-of', 'json', str(mp3)], capture_output=True, check=True).stdout)
    vol = subprocess.run(['ffmpeg', '-v', 'info', '-i', str(mp3), '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    peak = float(re.search(r'max_volume: (-?[\d.]+) dB', vol).group(1))
    mean = float(re.search(r'mean_volume: (-?[\d.]+) dB', vol).group(1))
    return float(d['format']['duration']), d['streams'][0], peak, mean

def build(file_id, line_id, text):
    sub_words = text.split()
    spoken_parts = []
    for w in sub_words:
        m = re.match(r'^(\d+)(.*)$', w)
        spoken_parts.append(SPOKEN[m.group(1)] + m.group(2) if m else w)
    spoken = ' '.join(spoken_parts)

    audio, al = tts(spoken)
    mp3 = OUT / f'{file_id}.mp3'
    mp3.write_bytes(audio)
    chars, starts, ends = al['characters'], al['character_start_times_seconds'], al['character_end_times_seconds']
    if ''.join(chars) != spoken:
        sys.exit(f'{file_id}: alignment text differs from request')

    # character ranges of each subtitle word inside the spoken text
    words, pos = [], 0
    for sw, sp in zip(sub_words, spoken_parts):
        i0 = spoken.index(sp, pos); i1 = i0 + len(sp) - 1; pos = i1 + 1
        letters = [k for k in range(i0, i1 + 1) if re.match(r'[ء-ي]', chars[k])] or [i0]
        words.append({'text': sw, 'start': round(starts[letters[0]], 3), 'end': round(ends[letters[-1]], 3)})

    vis, last = [{'t': 0.0, 'v': 'rest'}], 'rest'
    for k, c in enumerate(chars):
        v = viseme(c)
        if v is None:
            gap = (starts[k + 1] - ends[k - 1]) if 0 < k < len(chars) - 1 else 1
            if gap > 0.12 or not c.isspace(): v = 'rest'
            else: continue
        if v != last:
            vis.append({'t': round(starts[k], 3), 'v': v}); last = v
    vis.append({'t': round(ends[-1], 3), 'v': 'rest'})

    duration, stream, peak, mean = probe(mp3)
    env = envelope(mp3)

    s = stt(mp3)
    heard = norm(s['text'])
    want_variants = {norm(spoken), norm(text)}
    ok = heard in want_variants
    conf = statistics.mean(w['logprob'] for w in s['words'] if w['type'] == 'word')

    timing = {'id': file_id, 'lineId': line_id, 'text': text, 'spoken': spoken,
              'audio': f'audio/shamaa/{file_id}.mp3', 'duration': round(duration, 3),
              'voice': {'provider': 'ElevenLabs', 'model': MODEL_ID, 'voice': 'Chris (premade)', 'seed': SEED},
              'words': words, 'visemes': vis, 'envRate': 25, 'env': env}
    (OUT / f'{file_id}.json').write_text(json.dumps(timing, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{file_id:9} {duration:5.2f}s {stream["codec_name"]} {stream["sample_rate"]}Hz ch{stream["channels"]} '
          f'peak {peak:5.1f}dB mean {mean:5.1f}dB  STT {"MATCH" if ok else "MISMATCH"} conf {conf:6.3f} | {s["text"]}')
    return ok

if __name__ == '__main__':
    only = set(sys.argv[1:])
    results = [build(fid, lid, txt) for fid, (lid, txt) in lines_with_audio().items() if not only or fid in only]
    if not all(results):
        sys.exit('some lines did not transcribe back to the dialogue')

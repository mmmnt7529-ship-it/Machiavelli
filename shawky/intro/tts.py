import sys, time, json, torch, torchaudio as ta
from huggingface_hub import snapshot_download
from safetensors.torch import load_file
from chatterbox import mtl_tts
torch.set_num_threads(4)
ck = snapshot_download(repo_id="NAMAA-Space/NAMAA-Egyptian-TTS")
import os
m = mtl_tts.ChatterboxMultilingualTTS.from_pretrained(device="cpu")
if os.environ.get("LOCAL"):
    m.conds = mtl_tts.Conditionals.load(f"{ck}/conds.pt", map_location="cpu")
m.t3.load_state_dict(load_file(f"{ck}/t3_mtl23ls_v2.safetensors", device="cpu")); m.t3.eval()
jobs = json.load(open(sys.argv[1]))
for j in jobs:
    t = time.time()
    torch.manual_seed(j.get("seed", 1))
    w = m.generate(j["text"], language_id="ar", audio_prompt_path=j.get("ref"),
                   exaggeration=j.get("ex", 0.7), cfg_weight=j.get("cfg", 0.4), temperature=j.get("temp", 0.8))
    ta.save(j["out"], w, m.sr)
    print(j["out"], round(w.shape[1] / m.sr, 2), "s audio in", round(time.time() - t, 1), "s", flush=True)

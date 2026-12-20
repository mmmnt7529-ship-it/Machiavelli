import sys, librosa
from transformers import pipeline
p = pipeline("audio-classification", model="alefiury/wav2vec2-large-xlsr-53-gender-recognition-librispeech", device="cpu")
for f in sys.argv[1:]:
    print(f, p(librosa.load(f, sr=16000)[0]))

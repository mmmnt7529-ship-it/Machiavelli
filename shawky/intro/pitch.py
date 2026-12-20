import sys, numpy as np, soundfile as sf
for f in sys.argv[1:]:
    x, sr = sf.read(f); x = x if x.ndim == 1 else x.mean(1)
    fr = int(sr * 0.04); f0 = []
    for i in range(0, len(x) - fr, fr // 2):
        s = x[i:i + fr]; s = s - s.mean()
        if np.sqrt((s ** 2).mean()) < 0.02: continue
        c = np.correlate(s, s, 'full')[fr - 1:]
        lo, hi = int(sr / 400), int(sr / 70)
        k = lo + np.argmax(c[lo:hi])
        if c[k] > 0.3 * c[0]: f0.append(sr / k)
    print(f, "median F0 %.0f Hz" % np.median(f0), "dur %.2f" % (len(x) / sr))

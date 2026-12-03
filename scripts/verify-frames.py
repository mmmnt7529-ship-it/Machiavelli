#!/usr/bin/env python3
"""Compares every frame of a rendered MP4 against independently rendered reference stills
(out/qc/ref/fNNN.png, rendered by scripts/render-stills.mjs --ref) and flags corrupted frames."""
import subprocess, sys, numpy as np
from PIL import Image
video = sys.argv[1]
W, H = 270, 480
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'scale={W}:{H}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
frames = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3).astype(np.float32)
bad = []
for i, fr in enumerate(frames):
    ref = np.asarray(Image.open(f'out/qc/ref/f{i:03d}.png').convert('RGB').resize((W, H)), np.float32)
    mse = ((fr - ref) ** 2).mean()
    psnr = 99 if mse == 0 else 10 * np.log10(255 ** 2 / mse)
    if psnr < 24:
        bad.append((i, round(psnr, 1)))
print(f'{len(frames)} frames checked; suspicious: {bad if bad else "none"}')
sys.exit(1 if bad else 0)

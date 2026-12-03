#!/usr/bin/env python3
"""Tiles QC stills from out/qc into contact sheets (4 per sheet) for visual review."""
import sys, glob, os
from PIL import Image, ImageDraw
files = sorted(glob.glob('out/qc/f*.png'))
per = int(sys.argv[1]) if len(sys.argv) > 1 else 4
os.makedirs('out/qc/sheets', exist_ok=True)
for f in glob.glob('out/qc/sheets/*.png'):
    os.remove(f)
for i in range(0, len(files), per):
    group = files[i:i + per]
    ims = [Image.open(p).convert('RGB') for p in group]
    w, h = ims[0].size
    sheet = Image.new('RGB', (w * per + 10 * (per - 1), h), 'white')
    for j, (im, p) in enumerate(zip(ims, group)):
        sheet.paste(im, (j * (w + 10), 0))
        d = ImageDraw.Draw(sheet)
        d.rectangle([j * (w + 10), 0, j * (w + 10) + 90, 28], fill='black')
        d.text((j * (w + 10) + 6, 6), os.path.basename(p)[:-4], fill='yellow')
    sheet.save(f'out/qc/sheets/sheet{i // per:02d}.png')
print(len(files), 'stills ->', (len(files) + per - 1) // per, 'sheets')

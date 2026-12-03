#!/usr/bin/env python3
"""Tile specific QC stills: python3 scripts/tile.py out.png 0 14 166 ..."""
import sys
from PIL import Image, ImageDraw
out, frames = sys.argv[1], sys.argv[2:]
ims = [Image.open(f'out/qc/f{int(f):03d}.png').convert('RGB') for f in frames]
w, h = ims[0].size
sheet = Image.new('RGB', (w * len(ims) + 10 * (len(ims) - 1), h), 'white')
for j, (im, f) in enumerate(zip(ims, frames)):
    sheet.paste(im, (j * (w + 10), 0))
    ImageDraw.Draw(sheet).text((j * (w + 10) + 6, 6), f'f{f}', fill='yellow')
sheet.save(out)

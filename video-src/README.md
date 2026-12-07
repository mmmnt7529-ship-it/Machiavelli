# Machiavelli × EGX — 3D short (source)

Three.js scene rendered frame-by-frame in headless Chromium.

```bash
cd video-src && npm i three@0.170.0
python3 -m http.server 8765 --bind 127.0.0.1 &
node render.mjs range 0 38.5 30 frames          # 1155 JPEG frames
ffmpeg -framerate 30 -i frames/f_%05d.jpg -i audio/mix.wav \
  -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest out.mp4
```

Timeline lives in `main.js` (`shotOffice`, `shotStairs`, `shotTop`); captions are in the `overlays` blocks.

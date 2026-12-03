#!/usr/bin/env bash
# Final master: broadcast-safe yuv420p (TV range) video + loudness-normalised audio (-14 LUFS, -1.5 dBTP).
set -euo pipefail
in=${1:-out/render-raw.mp4}
out=${2:-out/machiavelli-rescue.mp4}
ffmpeg -v error -y -i "$in" \
  -c:v libx264 -preset slow -crf 17 -pix_fmt yuv420p -vf "scale=in_range=full:out_range=tv" -color_range tv -movflags +faststart \
  -af "loudnorm=I=-14:TP=-1.5:LRA=9" -c:a aac -b:a 192k -ar 48000 \
  -t 20 "$out"
echo "wrote $out"

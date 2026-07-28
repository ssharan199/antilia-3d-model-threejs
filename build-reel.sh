#!/usr/bin/env bash
# Mux the rendered frame sequence with the voiceover into a 9:16 reel.
# Run `node render.mjs` first to produce frames/.
set -euo pipefail

# usage: bash build-reel.sh <voiceover.mp3> [out.mp4]
AUDIO="${1:?usage: build-reel.sh <voiceover.mp3> [out.mp4]}"
OUT="${2:-reel.mp4}"

[ -d frames ] || { echo "frames/ missing — run: node render.mjs"; exit 1; }
[ -f "$AUDIO" ] || { echo "voiceover not found: $AUDIO"; exit 1; }

ffmpeg -y -hide_banner -loglevel warning \
  -framerate 30 -i frames/f%05d.jpg \
  -i "$AUDIO" \
  -c:v libx264 -preset slow -crf 19 -pix_fmt yuv420p \
  -profile:v high -level 4.1 \
  -c:a aac -b:a 192k -ar 44100 \
  -movflags +faststart \
  -shortest \
  "$OUT"

echo "wrote $OUT"
ffprobe -v error -show_entries format=duration,size \
  -show_entries stream=codec_name,width,height,r_frame_rate \
  -of default=noprint_wrappers=1 "$OUT"

#!/usr/bin/env bash
# Run from the repo root on an isolated Blender 4.3 render machine.
set -eu
mkdir -p /tmp/bear
blender -b -P design/bear.py
montage /tmp/bear/[0-2][0-9].png -background none -tile 5x5 -geometry 310x310+0+0 -quality 92 assets/guide.webp
SIZE=900 SAMPLES=27 blender -b -P design/workshop.py
for i in 0 1 2 3; do
  convert "/tmp/workshop$i.png" -resize 720x720 -quality 93 "assets/world$i.webp"
done
TURN=1 SIZE=344 SAMPLES=5 blender -b -P design/workshop.py -- 1 2 3
for i in 1 2 3; do
  montage /tmp/spin"$i"-[1-9].png -background none -geometry 310x310+0+0 -tile 3x3 -quality 86 "assets/turn$i.webp"
done

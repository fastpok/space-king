#!/usr/bin/env bash
set -euo pipefail

BASE_URL="https://backblaze.pixellab.ai/file/pixellab-characters/70473e7f-7f96-4495-b5a3-3c2d40b702cf"
SPRITES_DIR="packages/client/public/assets/sprites"
TMPDIR="/tmp/slayer-sprites"
mkdir -p "$TMPDIR" "$SPRITES_DIR"

download_frames() {
  local char_id="$1"
  local anim_id="$2"
  local dir="$3"
  local start="$4"
  local end="$5"
  mkdir -p "$dir"
  for i in $(seq "$start" "$end"); do
    local url="${BASE_URL}/${char_id}/animations/${anim_id}/east/${i}.png"
    echo "  [${char_id:0:8}] frame $i"
    curl -sSfL -o "${dir}/${i}.png" "$url" || echo "WARN: failed $url"
  done
}

build_row() {
  local dir="$1" row="$2" rowW="$3" fw="$4" fh="$5"
  local out="${dir}/row_${row}.png"
  local proc="${dir}/${row}_proc"
  mkdir -p "$proc"
  for f in "${dir}/${row}"/*.png; do
    local bn=$(basename "$f")
    convert "$f" \
      -channel A -threshold 15% \
      +repage \
      -trim +repage \
      -background none -gravity south -extent "${fw}x${fh}" \
      "${proc}/${bn}"
  done
  if ls "${proc}"/*.png >/dev/null 2>&1; then
    convert "${proc}"/*.png +append -background none -gravity north-west -extent "${rowW}x${fh}" "$out"
    echo "  row ${row}: $(identify -format '%wx%h' "$out")"
  fi
}

build_sheet() {
  local name="$1" char_id="$2"
  local idle_id="$3" walk_id="$4" jump_id="$5" fall_id="$6" attack_id="$7"
  local FRAME_W=128 FRAME_H=128

  local d="$TMPDIR/$name"
  rm -rf "$d"
  mkdir -p "$d"/{idle,walk,jump,fall,attack}

  echo "=== $name ==="
  echo "  downloading idle..."
  download_frames "$char_id" "$idle_id" "$d/idle" 0 3
  echo "  downloading walk..."
  download_frames "$char_id" "$walk_id" "$d/walk" 0 3
  echo "  downloading jump..."
  download_frames "$char_id" "$jump_id" "$d/jump" 0 3
  echo "  downloading fall..."
  download_frames "$char_id" "$fall_id" "$d/fall" 0 3
  echo "  downloading attack..."
  download_frames "$char_id" "$attack_id" "$d/attack" 0 3

  echo "  assembling rows..."
  local rowW=$((FRAME_W * 4))

  build_row "$d" attack "$rowW" "$FRAME_W" "$FRAME_H"
  build_row "$d" fall   "$rowW" "$FRAME_W" "$FRAME_H"
  build_row "$d" idle   "$rowW" "$FRAME_W" "$FRAME_H"
  build_row "$d" jump   "$rowW" "$FRAME_W" "$FRAME_H"
  build_row "$d" walk   "$rowW" "$FRAME_W" "$FRAME_H"

  convert "$d"/row_*.png -append "$SPRITES_DIR/${name}.png"
  echo "  done: $SPRITES_DIR/${name}.png ($(identify -format '%wx%h' "$SPRITES_DIR/${name}.png"))"
}

# Blue Soldier: 39494b28-1bd8-43ed-9e30-660e18f6ba88
build_sheet "soldier-blue" \
  "39494b28-1bd8-43ed-9e30-660e18f6ba88" \
  "77d8e567-ea4f-45d4-86f9-f4308d4c4abf" \
  "fe5fe449-ce10-44f3-8fca-df44f6aaafe3" \
  "dfbd60b9-6f0f-416a-bafc-3505781cc56b" \
  "8d02066e-1caf-46e8-b6f7-8888ab2a41e3" \
  "58f181df-e7f9-4cbc-99c8-4e67f028b51f"

# Gold Soldier: 517d0e08-3c17-4c61-9b53-25917168e126
build_sheet "soldier-gold" \
  "517d0e08-3c17-4c61-9b53-25917168e126" \
  "d595de40-d69e-47de-b3e7-ee44c79e3ade" \
  "e4b1a149-683f-40d3-96e7-1be08dfb4c9f" \
  "47227d7d-1fd0-43d4-971b-6b19052f1a19" \
  "fbe8c38e-c409-4890-8bdb-8c89b02910e5" \
  "b498b5e4-f90d-4d30-bafa-df5361a28c6b"

# Blue King: 4a2b8703-4d87-418d-b4f2-86ab7a78a979
build_sheet "king-blue" \
  "4a2b8703-4d87-418d-b4f2-86ab7a78a979" \
  "49e3b623-3b29-4a2a-b9c0-4cb956517486" \
  "7cbe777a-01b9-41e8-af33-307e2424caed" \
  "0f6dbd15-cfb0-4498-ad2b-1d69f47c2a0c" \
  "550e0b5a-8c5d-486d-b7e3-a96f98047796" \
  "157c0197-29b1-4930-8ed7-e7e5b9d6dcfc"

# Gold King: cee7613f-b450-4458-8c1f-087a5291484f
build_sheet "king-gold" \
  "cee7613f-b450-4458-8c1f-087a5291484f" \
  "3bf1a25b-0e84-417e-bd2e-4a852cbf900b" \
  "b81779a4-43c0-4058-ad72-2ca05ddcd40b" \
  "9b6bc16d-6e65-44e1-b62a-53ae2ce2c117" \
  "e5c3042b-97a0-49f2-add0-a89ada6ade09" \
  "04cdd94f-ac70-4585-9fd9-d216ff3b3c9e"

echo ""
echo "=== DONE ==="
ls -la "$SPRITES_DIR"/*.png 2>/dev/null || echo "No spritesheets found"

# Cleanup
rm -rf "$TMPDIR"

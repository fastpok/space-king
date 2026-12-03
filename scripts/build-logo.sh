#!/usr/bin/env bash
# Regenerates the pixel-art title wordmark from the game's bitmap font.
# Requires ImageMagick 7 (`magick`).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FONT="$ROOT/packages/client/public/assets/fonts/space-king.ttf"
OUT="$ROOT/packages/client/public/assets/ui/logo.png"
TMP="$(mktemp -d /tmp/space-logo.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT

if ! command -v magick >/dev/null 2>&1; then
  echo "ImageMagick 7 (magick) is required" >&2
  exit 1
fi

# Render at 2x the final size so every outline/highlight lands on a whole pixel
# after the point-filter downscale.
magick -background none -font "$FONT" -pointsize 128 -kerning 4 -fill white \
  label:'SPACE KING' -trim +repage -bordercolor none -border 24 +repage "$TMP/text.png"

W="$(identify -format %w "$TMP/text.png")"
H="$(identify -format %h "$TMP/text.png")"
magick "$TMP/text.png" -alpha extract "$TMP/mask.png"

# Solid layers filled through the text alpha mask.
solid() {
  magick -size "${W}x${H}" "xc:$2" "$TMP/mask.png" -compose CopyOpacity -composite "$1"
}
solid "$TMP/outer.png" '#0a0500'
solid "$TMP/inner.png" '#3a1c00'
solid "$TMP/top.png" '#fff6c0'
solid "$TMP/bottom.png" '#5c2e00'
solid "$TMP/shadow.png" '#000000'

# Outer/inner outlines.
magick "$TMP/mask.png" -morphology Dilate Disk:8 "$TMP/dilated-outer.png"
magick "$TMP/mask.png" -morphology Dilate Disk:4 "$TMP/dilated-inner.png"
magick -size "${W}x${H}" xc:'#0a0500' "$TMP/dilated-outer.png" \
  -compose CopyOpacity -composite "$TMP/outer.png"
magick -size "${W}x${H}" xc:'#3a1c00' "$TMP/dilated-inner.png" \
  -compose CopyOpacity -composite "$TMP/inner.png"

# Drop shadow and bevel rims.
magick "$TMP/shadow.png" -roll +4+6 -channel A -evaluate multiply 0.5 +channel "$TMP/shadow.png"
magick "$TMP/top.png" -roll +0-4 "$TMP/top.png"
magick "$TMP/bottom.png" -roll +0+4 "$TMP/bottom.png"

# Gold gradient fill.
magick -size "${W}x${H}" gradient:'#fff6b0-#f0b818' "$TMP/grad-top.png"
magick -size "${W}x${H}" gradient:'#f0b818-#8a4b00' "$TMP/grad-bottom.png"
magick "$TMP/grad-top.png" "$TMP/grad-bottom.png" \
  -compose blend -define compose:args=50 -composite "$TMP/gradient.png"
magick "$TMP/gradient.png" "$TMP/mask.png" -compose CopyOpacity -composite "$TMP/gold.png"

# Color layers first so the flattened result keeps its sRGB colorspace.
magick "$TMP/outer.png" "$TMP/shadow.png" "$TMP/inner.png" "$TMP/bottom.png" \
  "$TMP/top.png" "$TMP/gold.png" -background none -flatten \
  -filter point -resize 50% "$OUT"

identify -format 'wrote %f (%wx%h)\n' "$OUT"

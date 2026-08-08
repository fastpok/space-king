# Sprite & Physics Rendering Architecture

## Terminology

| Term | Description | King | Soldier |
|------|-------------|------|---------|
| **Frame** | Canvas of one cell in the spritesheet | 96×96 px | 64×64 px |
| **Body / Hitbox** | Physics collision body (gravity, ground snap, attack detection) | 32×64 px | 24×48 px |
| **Ground anchor** | Pixel row where character feet touch ground | Bottom row of frame | Bottom row of frame |
| **Shadow padding** | Anti-alias/shadow pixels below feet (semi-transparent) | Must be trimmed away | Must be trimmed away |

## Frame Layout Standard: Bottom-Anchor

Industry standard for pixel-art sprites:

- Character feet sit at the **bottom edge** of every frame (`y = frameHeight - 1`).
- All ground animations (idle, walk, attack) share the same foot position.
- Air animations (jump, fall) show the character higher in the frame — physics sets the world position.
- Shadow/anti-alias pixels below feet are **cut off** during assembly (via `-fuzz 10% -trim`).

## Offset Formulas (works for any frame/body sizes)

```
sprite.origin = (0, 0)   // top-left corner

offsetX = -(frameWidth  - bodyWidth)  / 2
offsetY = -(frameHeight - bodyHeight)

sprite.x = body.x + offsetX
sprite.y = body.y + offsetY
```

### Verification

```
sprite.bottom = sprite.y + frameHeight
             = body.y - (frameHeight - bodyHeight) + frameHeight
             = body.y + bodyHeight
             = body.bottom                        // == ground level  ✓

sprite.centerX = body.x + offsetX + frameWidth / 2
               = body.x - (frameW - bodyW)/2 + frameW/2
               = body.x + bodyW/2
               = body.centerX                     // ✓
```

## Body Positioning

```
body.y = groundTop - body.height   // body stands exactly on the ground tile surface
```

All visual elements (sprite, HP bar, debug rectangles) derive from `body.x` / `body.y`.

## Layer Depth (Z-order)

| Depth | Layer |
|-------|-------|
| -1 | Map tiles |
| 1 | Sprites |
| 2 | HP bar background |
| 3 | HP bar fill |
| 4 | Role label (K/S) |
| 5 | Server ghost (red, server-authoritative body position) |
| 6 | Hitbox debug rect (yellow, locally predicted body position) |

## Debug Rectangles

| Rectangle | Size | Position | Meaning |
|-----------|------|----------|---------|
| **serverGhost** (red) | `bodyW × bodyH` | `(body.x, body.y)` — no offset | Server body position |
| **hitbox** (yellow) | `bodyW × bodyH` | `(body.x, body.y)` — no offset | Local body position |

Both rectangles match — they differ only when prediction diverges between snapshots.

## Spritesheet Assembly Pipeline

```bash
# 1. Extract frames from spritesheet
for r in 0..4; do
  for c in 0..7; do
    convert src.png -crop fWxfH+${c*fW}+${r*fH} +repage frame_${index}.png
  done
done

# 2. Bottom-anchor each frame (trim shadow padding, align to bottom)
for f in frame_*.png; do
  convert "$f" -fuzz 10% -trim +repage \
    -gravity south -background none -extent fWxfH "$f"
done

# 3. Reassemble spritesheet (8 columns × 5 rows)
montage frame_*.png -tile 8x5 -geometry fWxfH+0+0 -background none output.png
```

`-fuzz 10%` makes `-trim` treat pixels with alpha < 10% as background — anti-alias shadow under feet is discarded, so character feet land exactly on the bottom row of the frame.

## Verification

After assembly, the bottom row of active frames should have alpha mean > 0.5:

```bash
convert frame_00.png -crop fWx1+0+${fH_minus_1} +repage -alpha extract -format "%[fx:mean]" info:
# Should be > 0.5 (opaque feet), not ~0.005 (shadow only)
```

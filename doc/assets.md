# Assets

All character sprites are generated from code. There is no external art tool,
no ImageMagick step and no binary source files to keep in sync: run the
generator and the PNGs in `packages/client/public/assets/sprites/` are rebuilt.

```bash
pnpm run sprites:generate

# one role / team / animation while iterating
node scripts/sprites/generate.mjs --role soldier --team blue --anim idle
node scripts/sprites/generate.mjs --role king --team gold
```

Each run also writes review contact sheets to `screenshots/dev/`, which is
gitignored.

## How it works

| File | Role |
| --- | --- |
| `scripts/sprites/png.mjs` | Minimal PNG encoder (`node:zlib` + CRC32). No dependencies. |
| `scripts/sprites/raster.mjs` | RGBA raster: shape masks → material IDs → shaded pixels. |
| `scripts/sprites/palettes.mjs` | Human (blue) and orc (gold) palettes, three tones per material. |
| `scripts/sprites/rig.mjs` | Skeleton, body proportions, gear and drawing routines. |
| `scripts/sprites/poses.mjs` | Per-animation parametric pose cycles. |
| `scripts/sprites/generate.mjs` | CLI: renders frames, upscales ×2, writes filmstrips. |

The look comes from three rules:

1. **Hard edges only.** Shapes are filled at pixel centres with no
   anti-aliasing, so every art pixel is a deliberate square.
2. **One light, top-left.** Each material gets a light tone on the rim facing
   the light, a dark tone on the opposite rim, and a base tone in between.
3. **One-pixel outline.** Every part is painted with a dark rim that cuts into
   parts behind it, which is what separates overlapping limbs at small sizes.

## Output format

Sprites are drawn at half the frame size and upscaled ×2 with
nearest-neighbour, so the on-screen pixel grid stays aligned with the 64/80/56
pixel frames the client already uses.

| Role | Logical art | Frame | Attack frame | Frames (idle / walk / air / attack / death) |
| --- | --- | --- | --- | --- |
| Worker | 28×28 | 56×56 | reuses idle | 4 / 6 / 6 / – / 5 |
| Soldier | 32×32 | 64×64 | 64×104 | 4 / 6 / 8 / 4 / 5 |
| King | 40×40 | 80×80 | 80×120 | 4 / 6 / 8 / 4 / 5 |

Layout is one horizontal filmstrip per animation:
`packages/client/public/assets/sprites/<role>-<team>/<anim>.png`.

Invariants the client depends on:

- **Feet on the bottom row** for ground animations; `attack` keeps the same
  feet line and uses the extra height for the blade below the feet.
- **East-facing.** The client flips the sprite for west movement.
- **Frame counts and sizes** must match `characterAnims.ts`. The
  `spriteSheets.test.ts` suite reads every PNG header and fails if a strip no
  longer matches its declared grid.
- **No tinting.** Each team has its own palette, so the sprite is used as-is.

## Factions

Team ids stay `blue` and `gold` — they are part of the network schema and map
data. Visually:

- **blue = humans** — sealed power armour, cyan visor, steel blade.
- **gold = orcs** — green skin, tusks, bare arms, bronze armour, cleaver.

Role silhouettes are identical across factions (jetpack and blade on Soldier,
cape and crown on King, no weapon on Worker) so a role stays readable even
when the team colour is not.

## Tweaking the art

- Proportions, gear and frame sizes: `ROLES` in `rig.mjs`.
- Colours: `palettes.mjs`.
- Motion: `poses.mjs`. Each animation is a parametric cycle (`sin`/`cos` of the
  frame phase) rather than hand-placed pixels, so a change applies to all
  three body sizes at once.
- Add a role: add a `ROLES` entry, a sheet map in `characterAnims.ts`, and load
  it in `anims/index.ts`.
- Add an animation: add a branch in `poseFor`, a frame count in `SHEETS`
  (`generate.mjs`) and a count in `characterAnims.ts`.

`scripts/build-spritesheets.sh` and `scripts/build-logo.sh` are the old
PixelLab/ImageMagick importers. The character sprite script no longer matches
the current per-animation layout and is kept only as a record of the original
import; only the logo script is still used.

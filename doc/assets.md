# Space King artwork

The six [ImageGen pose sheets](../art/poses/) are the current art sources.
Each source has nine poses in a 3×3 grid. The transparent PNG strips in
`packages/client/public/assets/sprites/<role>-<team>/<anim>.png` are the
runtime assets. No art generation step is needed to build the game.

| Team | King | Soldier | Worker |
| --- | --- | --- | --- |
| Blue | Gold armour, red cape and ice sword | Blue dome helmet with silver grille | Bald porter with a blue strap and satchel |
| Gold | Tusked boar with crimson crest | Green orc with orange blade | Goblin with a yellow hard hat |

## Frame contract

| Role | Frame | Attack frame | Idle | Walk | Air | Attack | Death |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Worker | 56×56 | unused | 1 | 4 | 3 | — | 3 |
| Soldier | 96×64 | 96×104 | 1 | 4 | 2 | 4 | 2 |
| King | 112×80 | 112×120 | 1 | 4 | 2 | 4 | 2 |

- Use nearest-neighbour sampling. Centre the body horizontally and anchor
  boots to the bottom of the normal frame. Leave transparent space for swords.
  The attack adds 40 pixels below that baseline.
- All sprites face right. Phaser flips them for leftward movement.
- The walk cycle alternates strides with a passing pose. Worker jump frames
  follow vertical velocity. Fighters alternate flight poses and hold their
  sword down through the plunge. Idle is a single pose.
- Keep frame sizes in shared constants and counts in `characterAnims.ts`
  aligned. Run `corepack pnpm test` to check all 28 strip dimensions.

## Screens

Phaser renders a 1280×720 world, fitting the browser with its aspect ratio
preserved. Rules and matches use the native sprites. The title screen uses a
640×360 monochrome poster and a transparent 384×128 logo from
`public/assets/ui`, both scaled 2×. Secondary screens dim the poster.
See the [ImageGen prompts](../art/menu-prompts.md) for the source direction.
The arena sky uses a separate 640×360 background scaled 2×.
The two cargo terminals, crystal and steel girder live in `public/assets/decor`.
Shared dock rectangles drive collision and visible platform bounds.

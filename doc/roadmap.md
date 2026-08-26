# Slayer King — Roadmap

## Concept

**Slayer King** is a browser-based 2D platformer PvP game with multiplayer,
styled as a light parody of grimdark sci-fi war epics: armored super-soldiers
with jetpacks and swords. Two teams (Blue / Gold) fight on a symmetrical
arena. Everyone — **King** and **Soldier** alike — flies jetpack-style and
attacks with a downward dash; combat is Killer-Queen-style, 1 HP / 1 damage,
any hit kills. The King role was removed early on (commit `3938944`) for a
simpler soldier-only PvP, then reinstated later (Stage 12) once flight and
the dash-attack made an asymmetric "protect/hunt the King" role interesting
again.

Two win conditions run in parallel: **Military** — kill the enemy King 3
times — and **Economic** — Soldiers ferry resources to base 3 times. A team
with no King simply can't be beaten by Military; Economic stays open.

Players join a lobby, are auto-assigned to the smaller team, pick a role
(Soldier / King, 1 King max per team), ready up, and fight.
Bots are added manually as needed ("Add Bot" button in the lobby, not yet implemented).

## Tech Stack

| Layer | Technology |
|---|---|
| Client | TypeScript + Phaser 4 (WebGL) |
| Server | TypeScript + Colyseus (Node.js) |
| Shared | TypeScript — types, constants, schema, physics, map |
| Client bundler | Vite |
| Package manager | pnpm (corepack) |
| Maps | Tiled (JSON export, future) |

## Architecture

- **Authoritative server** — all game logic and physics run on the server.
- **Client-side prediction** — local player movement is predicted immediately and reconciled against server state.
- **Entity interpolation** — remote players rendered 50ms in the past with buffered snapshots for smooth movement.
- **Fixed tickrate** — server and client use accumulator loop at 60 Hz with catch-up clamp (250ms).
- **Input queue** — server enqueues client inputs per session, processes one per tick, tracks `lastProcessedInputSeq`.
- **Deterministic physics** — `applyInput` + `stepPhysics` shared between server and client via `@slayer-king/shared`.
- Server sends **state snapshots** at 20 Hz (Colyseus `setPatchRate`).
- Bots will live on the server, controlled by a finite state machine.

## Project Structure

```
slayer-king/
├── doc/
│   └── roadmap.md
├── packages/
│   ├── shared/               # shared types, constants, schema, physics, map
│   │   └── src/
│   │       ├── index.ts
│   │       ├── types.ts         # InputPayload, GamePhase
│   │       ├── constants.ts     # tick rate, flight/dash tuning, HP, damage, map size
│   │       ├── roles.ts         # ROLE_CONFIG (per-role stats), RoleKey, isRoleKey
│   │       ├── schema.ts        # PlayerSchema, ResourceSchema, GameRoomState (Colyseus)
│   │       ├── physics.ts       # EntityBody, createBody, applyInput, stepPhysics (flight + dash)
│   │       └── map.ts           # MapData type, LEVEL_MAP_DATA (hand-authored level)
│   ├── server/               # Colyseus + game logic
│   │   └── src/
│   │       ├── index.ts         # entry point, Express app, /rooms endpoint
│   │       └── rooms/
│   │           └── GameRoom.ts  # room lifecycle, phases, dash combat, resources, input queue
│   └── client/               # Phaser 4 + Vite
│       ├── index.html
│       └── src/
│           ├── main.ts          # Phaser.Game creation, scene registration
│           ├── settings.ts      # localStorage-persisted settings
│           ├── scenes/
│           │   ├── BootScene.ts     # Colyseus client connect → LobbyScene
│           │   ├── MenuScene.ts     # title screen, Play button
│           │   ├── LobbyScene.ts    # room list, join/ready (no role select)
│           │   ├── SettingsScene.ts # toggles: FPS, server ghost, hitboxes
│           │   ├── RulesScene.ts    # roles/combat/win conditions/controls reference
│           │   ├── GameScene.ts     # gameplay, prediction, interpolation, map render
│           │   └── FpsScene.ts      # FPS counter overlay
│           ├── input/
│           │   └── InputManager.ts  # keyboard state, multi-layout support
│           ├── anims/
│           │   ├── characterAnims.ts # idle/walk/air/attack/death anim definitions
│           │   └── index.ts
│           ├── render/
│           │   └── TilesetGenerator.ts # procedural tileset painted onto a CanvasTexture
│           └── ui/                  # design system (Stage 7.5)
│               ├── theme.ts         # colors, fonts
│               ├── typography.ts
│               └── components/      # Button, Panel, Label, RoomListItem, ToggleRow
├── package.json              # root workspace config
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── tsconfig.base.json
└── .gitignore
```

## Win Conditions

1. **Military** ✅ — kill the enemy King `KING_KILLS_TO_WIN` (3) times. Only King kills count;
   killing enemy Soldiers doesn't move this score. A team with no King can't be beaten this way.
2. **Economic** ✅ — Worker and King carry resources to their team's base zone; first to
   `RESOURCE_WIN_SCORE` (3) deliveries wins. Soldier can't collect.

The game ends the moment either condition is met.

## Roles

| Role | Per team | Description |
|---|---|---|
| King | 0-1 | Flies, attacks. Slower (speed=100), bigger hitbox (44×76). The military win-condition target — dying doesn't end the match, but 3 King deaths does. Can carry resources. |
| Soldier | 1+ | Flies, attacks. Speed=150, hitbox 36×62. The default combat role — can't carry resources. |
| Worker | 1+ | Ground-only (plain jump, no jetpack), unarmed (no dash-attack). Speed=170, hitbox 32×56. The dedicated gatherer — only Worker and King can carry resources to base. |

Everyone is a one-hit kill (1 HP / 1 damage). Capability per role (fly/jump/attack/carry) lives in
[`ROLE_CONFIG`](../packages/shared/src/roles.ts) — see [constants.ts](../packages/shared/src/constants.ts) for exact numbers.

## Roadmap

### Stage 0 — Project Setup ✅
- [x] `git init`, `.gitignore`
- [x] `package.json` + `pnpm-workspace.yaml` (pnpm via corepack)
- [x] `tsconfig.base.json` + per-package configs
- [x] `shared/` — base types, constants, schema, physics, map
- [x] Empty Colyseus server (listens on `ws://localhost:2567`)
- [x] Empty Phaser 4 client on Vite (black screen, 1184×800, `http://localhost:3000`)
- [x] `README.md`

### Stage 1 — Basic Physics and Multiplayer ✅
- [x] Server physics: gravity, movement, AABB collisions with platforms
- [x] Colyseus GameRoom: players join, receive positions
- [x] Client: connect to server via Colyseus SDK
- [x] Client: render simple sprites from server snapshots
- [x] Test map: floor and a couple of platforms
- [x] 2 players move around the map in real time
- [x] Multi-layout keyboard support (RU: ЦФЫВ)

### Stage 2 — Menu, Lobby, Roles and Military ✅
- [x] Main menu screen (title, "Play" button)
- [x] Lobby screen: room list from `GET /rooms`, create / join, refresh
- [x] Role selection in lobby (King / Soldier) before game starts — **King later removed** (commit `3938944`), then
      **reinstated + a third Worker role added** once flight/dash/economic landed (see Stage 12)
- [x] Countdown before round begins
- [x] ~~King: unique stats~~ — role removed
- [x] Soldier: unique stats (HP=3, damage=1, speed tuned since, see [constants.ts](../packages/shared/src/constants.ts))
- [x] Melee attack (key **J** / **О**), hitbox detection (AABB), cooldown 500ms
- [x] Death and respawn (3s timer)
- [x] **Military victory**: enemy King killed → opposing team wins — replaced by **kill-score victory**: first team to `WIN_SCORE` (5) kills wins
- [x] Game over screen → auto-reset to lobby after 5s

### Stage 2.5 — Netcode Polish ✅
- [x] Physics + map code moved from server to shared (`packages/shared/src/physics.ts`, `map.ts`)
- [x] Deterministic `applyInput` + `stepPhysics` on both client and server
- [x] Client-side prediction: local player movement applied immediately via fixed-timestep loop
- [x] Server reconciliation: snap to server x/y, replay unacknowledged pending inputs
- [x] Entity interpolation: remote players rendered 50ms in past via buffered snapshots
- [x] Fixed tickrate: accumulator loop on server (Colyseus Part 4) and client with 250ms clamp
- [x] Input queue on server: one input dequeued per tick, `lastProcessedInputSeq` tracked per consumed input
- [x] `vy` synced in `PlayerSchema`, restored during reconciliation
- [x] `serverGhost` overlay rectangle for debug visualization of server-authoritative position
- [x] FPS counter overlay on all scenes
- [x] Snake case (no)

### Stage 3 — Deployment ✅
- [x] BootScene auto-detect server URL from `window.location`
- [x] Dockerfile — multi-stage build (shared+server+client → server + nginx images)
- [x] nginx.conf — static serve, WebSocket proxy, `/rooms` proxy, `/matchmake` proxy
- [x] docker-compose.yml — server + nginx services
- [x] DNS: A-record `slayer-king.fastpok.ru` → VPS IP
- [x] HTTPS: certbot cert, host nginx on 18443 (443 in use by xray) proxy → docker nginx:8080
- [x] First deploy: `git clone`, `docker compose up -d --build`
- [x] Update command: `git pull && docker compose up -d --build`

### Stage 4 — Settings & Polish ✅
- [x] Settings screen with toggles (FPS, server ghost)
- [x] Settings persisted in localStorage (`slayer-king-settings`)
- [x] FPS counter and server ghost disabled by default
- [x] FPS counter controlled by setting — show/hide across all scenes
- [x] Server ghost controlled by setting — show/hide in GameScene

### Stage 5 — Character Sprites & Animations ✅ (Soldier only — King postponed, both later superseded)
All assets regenerated from scratch via PixelLab MCP. King was deliberately left out of
this pass (no sprite code existed for it yet either); it renders without a sprite for now.
Superseded by Stage 12: Soldier was fully regenerated and King/Worker added, all in a
different art direction (armored space-trooper parody instead of knights).
- [x] **5a. Generate characters (PixelLab MCP, v3 mode)**
  - [x] Soldier Blue: `"blue knight in plate armor, holding a short sword"`, view=side, size=64
  - [x] Soldier Gold: `"golden knight in plate armor, holding a short sword"`, view=side, size=64
  - v3 mode chosen over pro (2 generations/character vs 20-40) — budget-friendly, quality was sufficient
- [x] **5b. Generate animations (east-only + flipX, minimal 4-animation set)**
  - [x] idle → template `breathing-idle`, 4 frames
  - [x] walk → template `walking-6-frames`, 6 frames
  - [x] air → template `running-jump`, 8 frames (single clip covers both rising and falling — no separate jump/fall)
  - [x] attack → v3 custom `"swinging a plain steel sword sideways in a melee strike, no magic, no glow effects"`, 4 frames
  - [x] Dropped attack-idle/hit/turn from the old animation set: hit is now a white tween-flash, turn is an instant `flipX` (see 5d)
- [x] **5c. Build spritesheets**
  - [x] Downloaded animation frame PNGs from PixelLab (backblaze URLs — no auth header needed/accepted there)
  - [x] Per-frame: `-fuzz 10% -trim` then `-gravity south -extent 64x64` for bottom-anchor alignment
  - [x] Assembled horizontal filmstrip per animation via ImageMagick `+append`
  - [x] One file per animation in `packages/client/public/assets/sprites/soldier-{blue,gold}/{idle,walk,air,attack}.png`
- [x] **5d. Code integration**
  - [x] Load spritesheets in BootScene via `this.load.spritesheet()`
  - [x] `Sprite` game objects in GameScene (unchanged from before)
  - [x] Animation state machine simplified to `idle`/`walk`/`air`/`attack`
  - [x] Flip sprites horizontally based on movement direction (`flipX`)
  - [x] Hit feedback: white tween-flash (`setTint` + `setTintMode(FILL)`) instead of a dedicated hit animation
  - [x] Turn: instant flip, no dedicated turn animation
  - [x] Frame dimensions and hitbox constants updated in `@slayer-king/shared`: Soldier frame 64×64, hitbox now 36×62 (tuned since, see [constants.ts](../packages/shared/src/constants.ts))
  - [x] Debug: hitbox (yellow) and server ghost (red) rectangles at `bodyW × bodyH`
- [x] **5e. Death animation** — `death.png` spritesheet per team (7 frames, 10fps, no loop), plays once on `alive: false` and holds last frame until respawn

### Stage 6 — Map ✅ (superseded — procedural tileset replaced PixelLab tileset)
- [x] **6a. Generate assets (PixelLab MCP)**
  - [x] Sky: flat gradient drawn in code (`Phaser.GameObjects.Graphics.fillGradientStyle`) — no painted background image
  - [x] Decor: `create_map_object` — one pine tree (64×96) and one bush (48×32), side view, reused at multiple positions (still in use, [BootScene.ts](../packages/client/src/scenes/BootScene.ts))
  - [x] ~~Tileset: `create_sidescroller_tileset` ...~~ — dropped in favor of a procedural tileset (see 6c)
- [x] **6b. Level layout rewrite** — `createTestMap` replaced by a hand-authored symmetric arena
      (`LEVEL_RECTS` → `buildLevelMap` → `LEVEL_MAP_DATA` in [map.ts](../packages/shared/src/map.ts)):
      floor + 4 platforms mirrored left/right, sized to the ~9-row max jump
  - [x] Tile collision data from `MapData.isSolid(c, r)` (unchanged)
- [x] **6c. Procedural tileset + native Phaser tilemap** ([TilesetGenerator.ts](../packages/client/src/render/TilesetGenerator.ts))
  - [x] `MapRenderer` retired — replaced by `generateTileset()`, which paints a 3-frame tileset (grass cap, 2 dirt
        variants) onto a `CanvasTexture` pixel-by-pixel using a hash-noise function, no PixelLab asset involved
  - [x] Grid rendered via Phaser's built-in `Tilemap` / `addTilesetImage` / `putTilesAt` instead of a custom renderer
  - [x] Correct edge/frame picking per tile role, no gaps at platform edges

### Stage 7 — Sound
- [ ] Sounds: footsteps, sword hit, resource pickup, victory

### Stage 7.5 — UI Design System ✅
- [x] Custom bitmap font (`slayer-king.ttf`) and typography scale ([typography.ts](../packages/client/src/ui/typography.ts))
- [x] Theme tokens: colors, fonts ([theme.ts](../packages/client/src/ui/theme.ts))
- [x] Reusable components: `Button` (+ hover state), `Panel`, `Label`, `RoomListItem`, `ToggleRow`
      ([ui/components/](../packages/client/src/ui/components/))
- [x] Logo + panel/button art (PixelLab-generated, `assets/ui/`)
- [x] `MenuScene`, `LobbyScene`, `SettingsScene`, `FpsScene` restyled with the new components
- [x] Misc polish shipped alongside: death animation (see 5e), attack-hitbox debug toggle
      (`showAttackHitboxes` in [settings.ts](../packages/client/src/settings.ts)), and a server-side
      join guard rejecting joins once `phase === "gameover"`
- [x] `RulesScene` — a RULES button on the main menu opens a rules screen (roles, combat, win
      conditions, controls) built from the same `Panel`/`Label`/`Button` components, reading
      `KING_KILLS_TO_WIN`/`RESOURCE_WIN_SCORE` from shared constants so it can't drift out of sync
      with the actual thresholds

### Stage 8 — UI / HUD (partial — minimal readout only, see Stage 12)
- [x] Always-on score readout (kills + resources per team, "X/Y" progress toward each win threshold)
      — two `Label`s top-center, larger (`"heading"` variant), not a full HUD yet
- [x] Win / lose screen — shows winner + win condition ("Military"/"Economic")
- [ ] Proper HUD: team health, timer (visual, not text)
- [ ] Rematch button

### Stage 9 — Bots
- [ ] BotBrain: finite state machine (idle → patrol → chase → attack / collect)
- [ ] Bot added manually via "Add Bot" button in lobby
- [ ] Basic behavior: don't fall into pits, don't get stuck on walls

### Stage 10 — Economic ✅ (see Stage 12 for full mechanics — flight/roles changed since this was written)
- [x] Resource spawns on the map — 4 fixed points (floor center, open-air center, mirrored lower platforms),
      **no respawn**: fixed pool of `RESOURCE_COUNT` (4) for the whole match, `RESOURCE_WIN_SCORE` (3) needed
- [x] Worker/King pick up a resource (resource sprite follows the carrier, doubling as the "carrying" indicator)
- [x] Carrier delivers resource to base → team score +1, that resource is gone for the rest of the match.
      Delivery requires actually touching the base marker (AABB overlap against its footprint, both x
      and y) — being anywhere above the zone at any height no longer counts
- [x] A resource dropped by a killed carrier stays exactly where they died, active and pickup-able again
      immediately — no teleport back to spawn, no delay
- [x] **Economic victory**: `RESOURCE_WIN_SCORE` (3) resources collected → win

### Stage 11 — Polish & Balance
- [ ] Stat balance (HP, damage, speed)

### Stage 12 — Combat Redesign: Universal Flight, Dash-Attack, King & Worker Return ✅
Mid-project pivot to a light Warhammer-40k-style parody (armored super-soldiers, jetpacks,
swords) plus a full combat rework, prompted by wanting a more Killer-Queen-Arcade-like game:
flight for everyone, attack as a dive instead of a swing, and role specialization split three
ways instead of one.
- [x] **12a. Physics** ([physics.ts](../packages/shared/src/physics.ts))
  - [x] Jetpack flight: holding jump applies constant thrust (`FLY_THRUST`, no stamina), capped at
        `MAX_ASCEND_SPEED`; releasing falls under gravity, capped at `MAX_FALL_SPEED`
  - [x] Attack redesigned as a downward dash: `input.attack` (if the role can attack and cooldown is
        clear) pins `vy` to `DASH_SPEED` for `DASH_DURATION_MS`. Hitbox is a blade-shaped zone below
        the body's feet (`ATTACK_HITBOX_REACH` tall, body-width wide), not the body itself — see 12f
  - [x] `attackCooldown` countdown moved into shared `stepPhysics` (was server-only) so client-side
        prediction respects the same cooldown gate
- [x] **12b. Three-role system** ([roles.ts](../packages/shared/src/roles.ts))
  - [x] `ROLE_CONFIG`: per-role stats **and capability flags** (`canFly`, `canAttack`, `canCarry`),
        single source of truth for both physics (`createBody`) and rendering (frame/hitbox sizing)
  - [x] Combat rebalanced to Killer-Queen-style 1 HP / 1 damage for everyone — no more HP/damage
        asymmetry between roles
  - [x] **King** (0-1/team, enforced server-side): flies, attacks, slower (speed 100), bigger hitbox
        (44×76). Not a generic kill target — **military victory is 3 King kills specifically**
        (`KING_KILLS_TO_WIN`), tracked separately from any Soldier kills, which don't move that score.
        `canCarry` later flipped back to `true` — King can collect resources too, alongside Worker
  - [x] **Soldier**: flies, attacks, the default/combat role (speed 150, hitbox 36×62) — can't carry
        resources (that's Worker's and King's job)
  - [x] **Worker** (new): ground-only (`canFly: false`), unarmed (`canAttack: false`), `canCarry: true`
        — still a one-hit kill like everyone else, just defenseless. Speed 170, hitbox 32×56
- [x] **12c. Server** ([GameRoom.ts](../packages/server/src/rooms/GameRoom.ts))
  - [x] `selectRole` message: validates against `ROLE_CONFIG`, rejects a second King per team
  - [x] Continuous dash-hit detection replacing the old one-shot `performAttack`: tracks a per-dash
        hit-set (`dashHits`) so one dash can't multi-hit the same target across ticks
  - [x] `checkVictory()` checks both win conditions every call (kills vs `KING_KILLS_TO_WIN`,
        resources vs `RESOURCE_WIN_SCORE`) instead of taking which-condition as a parameter
- [x] **12d. Client**
  - [x] `LobbyScene`: three role buttons (SOLDIER / WORKER / KING), highlights the selected one
  - [x] `GameScene`: frame/hitbox sizing generalized to `ROLE_CONFIG[role]` everywhere (was hardcoded
        to `SOLDIER_*` constants); local dash prediction now checks `localBody.dashTimer` after
        stepping physics instead of firing the attack anim straight off raw input
  - [x] Base markers: a neutral PixelLab map-object (`base-marker.png`), placed once per team and
        tinted to team color, centered in each team's `BASE_ZONE_WIDTH` delivery zone — gives Economic
        victory an actual visible destination instead of an invisible edge zone
- [x] **12e. Art — full re-generation, new direction** (PixelLab MCP, same pipeline as Stage 5c)
  - [x] King ×2 teams (new): "towering armored super-soldier commander... flowing cape and a
        back-mounted jetpack... ceremonial sword", size=80
  - [x] Soldier ×2 teams (regenerated, not just the attack pose): "armored sci-fi trooper... jetpack...
        energy sword", size=64
  - [x] Worker ×2 teams (new): "hunched unarmed labor servitor... cybernetic attachments... no
        weapon, no jetpack", size=56 — smallest/plainest silhouette, reads as non-combatant on sight
  - [x] All three roles got a **flying** pose (thrusters firing) generated via v3 custom prompt,
        replacing the old `running-jump` template reuse — Worker instead got a **falling/tumbling**
        pose (it can still fall off ledges, just can't fly)
  - [x] All three roles got a **dive-attack** pose (v3 custom, "diving straight down sword-first")
        replacing the old sideways sword swing; Worker has no attack pose of its own — its `attack`
        animation key just points at its `idle` sheet since `canAttack: false` means it never plays
  - [x] Prompts deliberately avoid literal trademarked terms ("Warhammer", "Primarch", "Space
        Marine") — same visual territory via generic descriptive language
  - [x] Renaming the project to `space-king` was raised but **explicitly deferred** — this stage is
        visual-only, package names/repo/domain all stay `slayer-king`

- [x] **12f. Sword-below hitbox, HUD redesign, remove resource respawn** — playtest follow-up
  - [x] Dash-attack hitbox is now a blade-shaped zone below the attacker's feet
        (`{x: body.x, y: body.y + body.height, width: body.width, height: ATTACK_HITBOX_REACH}`),
        not the attacker's own body AABB — checked in `checkDashHits`, mirrored in the client's
        attack-hitbox debug overlay (recolored green so it reads apart from the red server-ghost box)
  - [x] Attack pose regenerated for King ×2 + Soldier ×2, replacing the original "diving straight down
        sword-first" pass from 12e. Two v3 custom-prompt attempts barely moved off the standing pose,
        so the final pass used PixelLab's **pro** mode (20 gens/character, 80 total, user-confirmed
        cost) — a real crouch-and-thrust-down swing with the blade extending below the feet in the
        later frames. Pro mode's frame count is fixed by character size (King 80px → 4 frames, Soldier
        64px → 16 frames), so the attack animation's frame rate is now derived from
        `frames / (DASH_DURATION_MS / 1000)` instead of a flat rate, keeping its real-time duration
        tied to the actual dash physics window regardless of per-role frame count
  - [x] HUD moved top-center, bigger (`"heading"` variant), shows progress as "X/Y" for both kills
        and resources instead of raw counts (see Stage 8)
  - [x] Resource respawn removed — fixed pool of 4, first team to 3 wins; a resource dropped by a
        killed carrier stays where it fell instead of teleporting back to spawn (see Stage 10)

### Stage 12g — Playtest follow-up round 2: taller attack canvas, cost transparency, more bugfixes ✅
- [x] **Blade actually clears the feet**: the sword still read as clipped inside the frame, so used
  `create_character_state` (`override_width`/`override_height`) to mint a dedicated taller "Attack
  Stance" base pose per character — King 80×80 → 80×120, Soldier 64×64 → 104px tall — *before*
  running `animate_character` pro mode on it, giving the blade genuine canvas room instead of relying
  on post-hoc crop/pad. New `SOLDIER_ATTACK_FRAME_HEIGHT`/`KING_ATTACK_FRAME_HEIGHT` constants; the
  attack sheet's per-animation `frameH` is now taller than idle/walk/air/death while width stays the
  same, and the existing sprite-offset math (calibrated off the role's base frame height) naturally
  extends the extra height downward from a fixed top-anchor — no GameScene changes needed. Side
  effect: pushing both roles' max canvas dimension past 64px means pro mode's built-in frame-count
  rule now gives *everyone* 4 frames (Soldier dropped from 16), which was also the user's ask
  ("не слишком много кадров"). Cost: `create_character_state` (~20-40 gen/character) +
  `animate_character` pro (20 gen/character/direction) ≈ 210 generations total, confirmed with the
  user beforehand — checked via `get_balance` (1712 remaining before, 1502 after)
- [x] **Bugfix**: attack frames showed an opaque white box behind the character instead of a
  transparent background — the ImageMagick `-extent` step pads with an opaque matte by default; fixed
  by adding `-background none` before `-extent` in the build pipeline and rebuilding all 4 attack
  sheets (confirmed `TrueColorAlpha` on the output, matching the other sheets)
- [x] Attack timing lengthened per playtest feedback: `DASH_DURATION_MS` 220→350ms, `ATTACK_COOLDOWN`
  500→900ms (animation frame rate auto-adjusts since it's derived from `DASH_DURATION_MS`)
- [x] **Bugfix**: economic delivery only checked the carrier's x-position, so being anywhere above the
  base zone at any height counted as a delivery. `GameRoom.updateResources`'s `inBase` check is now a
  full AABB overlap against the base marker's actual footprint — added `FLOOR_TOP_Y` (map.ts) and
  `BASE_ZONE_HEIGHT` (matches the marker sprite's 88px height) to constants
- [x] Attack-hitbox debug overlay recolored green (was orange, too close to the server-ghost's red)

Not yet done: full HUD, sound, bots (Stages 8/7/9) — flight/dash-attack feel and role balance also
haven't had a real playtest pass yet (Stage 11).

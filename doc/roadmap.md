# Slayer King — Roadmap

## Concept

**Slayer King** is a browser-based 2D platformer PvP game with multiplayer.
Two teams fight on a symmetrical arena. Each team has a **King** (powerful unit)
and **Soldiers** (mobile units for resource gathering).

Players join a lobby, pick a role, and fight 2v2.
Bots are added manually as needed ("Add Bot" button in the lobby).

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
│   │       ├── constants.ts     # tick rate, speeds, HP, damage, map size
│   │       ├── schema.ts        # PlayerSchema, GameRoomState (Colyseus)
│   │       ├── physics.ts       # EntityBody, createBody, applyInput, stepPhysics
│   │       └── map.ts           # MapData type, createTestMap
│   ├── server/               # Colyseus + game logic
│   │   └── src/
│   │       ├── index.ts         # entry point, Express app, /rooms endpoint
│   │       └── rooms/
│   │           └── GameRoom.ts  # room lifecycle, phases, combat, input queue
│   └── client/               # Phaser 4 + Vite
│       ├── index.html
│       └── src/
│           ├── main.ts          # Phaser.Game creation, scene registration
│           ├── scenes/
│           │   ├── BootScene.ts     # Colyseus client connect → LobbyScene
│           │   ├── MenuScene.ts     # title screen, Play button
│           │   ├── LobbyScene.ts    # room list, role select, ready
│           │   ├── GameScene.ts     # gameplay, prediction, interpolation
│           │   └── FpsScene.ts      # FPS counter overlay
│           ├── input/
│           │   └── InputManager.ts  # keyboard state, multi-layout support
│           └── render/
│               └── MapRenderer.ts   # tile rendering
├── package.json              # root workspace config
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
├── tsconfig.base.json
└── .gitignore
```

## Win Conditions

1. **Military** — kill the enemy King.
2. **Economic** — collect N resources (berries/crystals) and deliver them to base.

The game ends when either condition is met.

## Roles

| Role | Per team | Description |
|---|---|---|
| King | 1 | High HP (10), strong melee attack, slow (200 speed). Primary target for the enemy. |
| Soldier | 1+ | Low HP (3), weak attack, fast (300 speed). Can pick up resources and carry them to base. |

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
- [x] Role selection in lobby (King / Soldier) before game starts
- [x] Countdown before round begins
- [x] King: unique stats (HP=10, speed=200, damage=1)
- [x] Soldier: unique stats (HP=3, speed=300, damage=1)
- [x] Melee attack (key **J** / **О**), hitbox detection (AABB), cooldown 500ms
- [x] Death and respawn (3s timer)
- [x] **Military victory**: enemy King killed → opposing team wins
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

### Stage 5 — Character Sprites & Animations ✅ (Soldier only — King postponed)
All assets regenerated from scratch via PixelLab MCP. King was deliberately left out of
this pass (no sprite code existed for it yet either); it renders without a sprite for now.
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
  - [x] Frame dimensions and hitbox constants updated in `@slayer-king/shared`: Soldier frame 64×64, hitbox 24×48
  - [x] Debug: hitbox (yellow) and server ghost (red) rectangles at `bodyW × bodyH`

### Stage 6 — Map ✅ (minimal version)
- [x] **6a. Generate assets (PixelLab MCP)**
  - [x] Sky: flat gradient drawn in code (`Phaser.GameObjects.Graphics.fillGradientStyle`) — no painted background image
  - [x] Decor: `create_map_object` — one pine tree (64×96) and one bush (48×32), side view, reused at multiple positions
  - [x] Tileset: `create_sidescroller_tileset` — `lower: "brown dirt with small stones"`, `transition: "bright green grass"`, 16×16
- [x] **6b. Map renderer rewrite**
  - [x] `MapRenderer` uses the PixelLab tileset — simplified to 2 frame roles (`FILL`, `TOP`) picked by eye from the
        generated 4×4 wang/autotile sheet, instead of full edge-matching autotiling (out of scope for a minimal pass)
  - [x] Tile collision data from `MapData.isSolid(c, r)` (unchanged)

### Stage 7 — Sound
- [ ] Sounds: footsteps, sword hit, resource pickup, victory

### Stage 8 — UI / HUD

### Stage 8 — UI / HUD
- [ ] HUD: team health, resource score, timer
- [ ] Win / lose screen
- [ ] Rematch button

### Stage 9 — Bots
- [ ] BotBrain: finite state machine (idle → patrol → chase → attack / collect)
- [ ] Bot added manually via "Add Bot" button in lobby
- [ ] Basic behavior: don't fall into pits, don't get stuck on walls

### Stage 10 — Economic
- [ ] Resource spawns on the map
- [ ] Soldier picks up a resource (visual "carrying" state)
- [ ] Soldier delivers resource to base → team score +1
- [ ] **Economic victory**: N resources collected → win

### Stage 11 — Polish & Balance
- [ ] Stat balance (HP, damage, speed)

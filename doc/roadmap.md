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

### Stage 5 — Character Sprites & Animations
- [ ] Sprite sheets for King (idle, walk, jump, fall, attack)
- [ ] Sprite sheets for Soldier (idle, walk, jump, fall, attack)
- [ ] Load spritesheets in BootScene via `this.load.spritesheet()`
- [ ] Replace colored rectangles with `Sprite` game objects in GameScene
- [ ] Animation state machine: play `idle`/`walk`/`jump`/`fall`/`attack` based on velocity and input
- [ ] Flip sprites horizontally based on movement direction (`flipX`)

### Stage 6 — Map & Sound
- [ ] Map in Tiled → JSON export → load into game
- [ ] Sounds: footsteps, hit, resource pickup, victory

### Stage 7 — UI / HUD
- [ ] HUD: team health, resource score, timer
- [ ] Win / lose screen
- [ ] Rematch button

### Stage 8 — Bots
- [ ] BotBrain: finite state machine (idle → patrol → chase → attack / collect)
- [ ] Bot added manually via "Add Bot" button in lobby
- [ ] Basic behavior: don't fall into pits, don't get stuck on walls

### Stage 9 — Economic
- [ ] Resource spawns on the map
- [ ] Soldier picks up a resource (visual "carrying" state)
- [ ] Soldier delivers resource to base → team score +1
- [ ] **Economic victory**: N resources collected → win

### Stage 10 — Polish & Balance
- [ ] Stat balance (HP, damage, speed)

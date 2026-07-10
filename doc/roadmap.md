# Slayer King — Roadmap

## Concept

**Slayer King** is a browser-based 2D platformer PvP game with multiplayer.
Two teams fight on a symmetrical arena. Each team has a **King** (powerful unit)
and **Workers** (mobile units for resource gathering).

Players join a lobby, pick a role, and fight 2v2.
Bots are added manually as needed ("Add Bot" button in the lobby).

## Tech Stack

| Layer | Technology |
|---|---|
| Client | TypeScript + Phaser 4 (WebGL) |
| Server | TypeScript + Colyseus (Node.js) |
| Shared types | TypeScript (shared package) |
| Client bundler | Vite |
| Package manager | pnpm (corepack) |
| Maps | Tiled (JSON export) |

## Architecture

- **Authoritative server** — all game logic and physics run on the server.
- Clients send only **input** (keys pressed).
- Server sends **state snapshots** every 50 ms (20 Hz).
- Client-side prediction for local player (added in later stages).
- Bots live on the server, controlled by a finite state machine.

## Project Structure

```
slayer-king/
├── doc/
│   └── roadmap.md
├── packages/
│   ├── shared/              # shared types and constants
│   │   └── src/
│   │       ├── index.ts
│   │       ├── types.ts         # Player, King, Worker, GameState
│   │       └── constants.ts     # tick rate, speeds, HP values
│   ├── server/              # Colyseus + game logic
│   │   └── src/
│   │       ├── index.ts         # entry point
│   │       ├── rooms/
│   │       │   └── GameRoom.ts  # Colyseus room + game loop
│   │       ├── entities/
│   │       │   ├── Player.ts
│   │       │   ├── King.ts
│   │       │   └── Worker.ts
│   │       ├── bot/
│   │       │   └── BotBrain.ts
│   │       ├── physics/
│   │       │   └── Physics.ts   # gravity, AABB collisions
│   │       └── map/
│   │           └── MapData.ts   # map loading and storage
│   └── client/              # Phaser 4 + Vite
│       ├── index.html
│       └── src/
│           ├── main.ts         # Phaser.Game creation
│           ├── scenes/
│           │   ├── BootScene.ts
│           │   ├── MenuScene.ts  # lobby, role selection
│           │   └── GameScene.ts  # the actual game
│           ├── input/
│           │   └── InputManager.ts
│           └── render/
│               ├── PlayerSprite.ts
│               └── MapRenderer.ts
├── package.json             # root workspace config
├── pnpm-workspace.yaml      # pnpm workspace layout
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
| King | 1 | High HP, strong melee attack, slow. Primary target for the enemy. |
| Worker | 1+ | Fast, weak attack. Can pick up resources and carry them to base. |

## Roadmap

### Stage 0 — Project Setup ✅
- [x] `git init`, `.gitignore`
- [x] `package.json` + `pnpm-workspace.yaml` (pnpm via corepack)
- [x] `tsconfig.base.json` + per-package configs
- [x] `shared/src/types.ts` — base types (Team, Role, EntityState, GameState, InputPayload)
- [x] `shared/src/constants.ts` — constants (tick rate, speeds, HP, damage, map size)
- [x] Empty Colyseus server (listens on `ws://localhost:2567`)
- [x] Empty Phaser 4 client on Vite (black screen, 1200×800, `http://localhost:3000`)
- [x] `README.md`
- [x] npm replaced with pnpm, corepack enabled
- [x] All dependencies up to date, 0 vulnerabilities
- [x] Initial commit (`577b5b3`)

### Stage 1 — Basic Physics and Multiplayer ✅
- [x] Server physics: gravity, movement, AABB collisions with platforms
- [x] Colyseus GameRoom: players join, receive positions
- [x] Client: connect to server via Colyseus client
- [x] Client: render simple sprites from server snapshots
- [x] Test map: floor and a couple of platforms
- [x] **2 players move around the map in real time**
- [x] Fixed `dt` in ms → s, added map boundaries, added RU layout (ЦФЫВ)
- [x] Client MapRenderer draws platform tiles from shared map layout

### Stage 2 — Menu, Lobby, Roles and Military ✅
- [x] Main menu screen (title, "Play" button)
- [x] Lobby screen: room list, create / join, player list
- [x] Role selection in lobby (King / Worker) before game starts
- [x] Countdown before round begins
- [x] King: unique stats (HP, speed, damage)
- [x] Worker: unique stats
- [x] Melee attack, hit detection, damage dealing
- [x] Worker death and respawn
- [x] **Military victory**: enemy King killed → opposing team wins
- [x] Game over screen → back to lobby

### Stage 3 — Economic
- [ ] Resource spawns on the map
- [ ] Worker picks up a resource (visual "carrying" state)
- [ ] Worker delivers resource to base → team score +1
- [ ] **Economic victory**: N resources collected → win

### Stage 4 — Bots
- [ ] BotBrain: finite state machine (idle → patrol → chase → attack / collect)
- [ ] Bot added manually via "Add Bot" button in lobby
- [ ] Basic behavior: don't fall into pits, don't get stuck on walls

### Stage 5 — UI / HUD
- [ ] HUD: team health, resource score, timer
- [ ] Win / lose screen
- [ ] Rematch button

### Stage 6 — Graphics and Sound
- [ ] Pixel art sprites: King idle/run/jump/attack, Worker idle/run/jump/carry
- [ ] Map in Tiled → JSON export → load into game
- [ ] Animations from spritesheets
- [ ] Sounds: footsteps, hit, resource pickup, victory

### Stage 7 — Polish
- [ ] Client-side prediction (if needed)
- [ ] Stat balance (HP, damage, speed)
- [ ] Server deployment
- [ ] Client deployment to static hosting

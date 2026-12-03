# Space King — Code Architecture

How the repository is organized, how data moves between server and client, and
which rules keep the two simulations in agreement.

---

## 1. System overview

```
┌──────────────────────────── Browser ────────────────────────────┐
│  Phaser 4 client (Vite)                                         │
│  ┌───────────┐   ┌────────────────┐   ┌──────────────────────┐  │
│  │  Scenes   │──▶│  InputManager  │──▶│  Prediction / render │  │
│  └───────────┘   └────────────────┘   └──────────┬───────────┘  │
│         ▲                                        │ WS            │
└─────────┼────────────────────────────────────────┼───────────────┘
          │ Colyseus state patches (20 Hz)         │ inputs (60 Hz)
          │                                        ▼
┌─────────┴───────────────────────────────────────────────────────┐
│  Colyseus server (Node.js)                                      │
│  Express (/rooms) + GameRoom                                    │
│  fixed 60 Hz loop → shared physics → combat → resources → win   │
└─────────────────────────────┬───────────────────────────────────┘
                              │ imports
┌─────────────────────────────▼───────────────────────────────────┐
│  @space-king/shared                                             │
│  constants · ROLE_CONFIG · schema · deterministic physics · map │
└─────────────────────────────────────────────────────────────────┘
```

Two principles drive the design:

1. **The server is authoritative.** It owns player bodies, combat, scoring,
   victory, and the resource state. The client only predicts its own movement
   for responsiveness and otherwise renders what it receives.
2. **Physics lives in `shared`.** Server and client run the exact same
   `applyInput` / `stepPhysics` / `stepBody` code. Any divergence is a bug.

## 2. Repository layout

```
space-king/
├── doc/                          # this documentation
├── scripts/
│   ├── build-spritesheets.sh     # ImageMagick pipeline for character sheets
│   └── build-logo.sh             # regenerates the title wordmark
├── packages/
│   ├── shared/src/
│   │   ├── index.ts              # barrel export
│   │   ├── constants.ts          # tuning, map size, win thresholds
│   │   ├── roles.ts              # ROLE_CONFIG, RoleKey, decodeRole
│   │   ├── schema.ts             # Colyseus schemas
│   │   ├── physics.ts            # EntityBody + deterministic simulation
│   │   ├── map.ts                # level rectangles → MapData
│   │   ├── physics.test.ts
│   │   └── roles.test.ts
│   ├── server/src/
│   │   ├── index.ts              # Colyseus bootstrap + /rooms endpoint
│   │   └── rooms/GameRoom.ts     # match lifecycle and game rules
│   └── client/
│       ├── index.html
│       ├── vite.config.ts
│       ├── public/assets/        # sprites, decor, UI, font
│       └── src/
│           ├── main.ts           # Phaser.Game config + scene registry
│           ├── settings.ts       # localStorage-persisted debug settings
│           ├── anims/
│           │   ├── characterAnims.ts      # sheet definitions + anim keys
│           │   ├── animationDirector.ts   # pure animation decision
│           │   ├── animationDirector.test.ts
│           │   └── index.ts               # loading + registration
│           ├── input/InputManager.ts
│           ├── render/TilesetGenerator.ts
│           ├── scenes/           # Menu, Boot, Lobby, Game, Fps, Settings, Rules
│           └── ui/               # theme, typography, reusable components
├── Dockerfile
├── docker-compose.yml
├── nginx.conf
├── package.json                  # workspace scripts
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

## 3. Shared package — the contract

Everything the server and client must agree on lives here.

### 3.1 `constants.ts`

Single source of tuning: tick/patch rates, gravity and flight, dash timing and
hitbox reach, per-role body/frame sizes, win thresholds, respawn and countdown
timers, map dimensions, resource rules. Balance changes should almost always
start here.

### 3.2 `roles.ts`

`ROLE_CONFIG` is the per-role source of truth for both **stats** (`hp`,
`damage`, `moveSpeed`, hitbox, frame size) and **capabilities** (`canFly`,
`canJump`, `jumpVelocity`, `canAttack`, `canCarry`). Physics reads capabilities
from it; the client reads frame/hitbox sizes from it. Avoid hardcoding role
behavior anywhere else.

`PlayerSchema.role` travels as a plain string, so `decodeRole()` is the one
place that validates/falls back to `"soldier"`; callers must not reimplement a
`?? "soldier"` fallback.

### 3.3 `schema.ts`

Colyseus schemas define the synchronized room state:

- `PlayerSchema` — id, team, role, position, hp/maxHp, alive, ready, `vy`,
  `lastProcessedInputSeq`, `hitSeq`, `attackSeq`, `carrying`, `pending`.
- `ResourceSchema` — id, position, active, `carriedBy`.
- `GameRoomState` — players/resources maps, per-team kill and resource scores,
  phase, countdown, winner, winCondition.

`hitSeq` / `attackSeq` are monotonic counters used purely as client animation
events (a flash, a remote attack trigger).

### 3.4 `physics.ts`

`EntityBody` is the simulated body. `createBody(id, x, y, role)` initializes it
from `ROLE_CONFIG`.

Simulation is split for testability:

- `applyInput(body, input)` — horizontal velocity/facing, thrust flag, Worker
  jump impulse, dash trigger (capability + cooldown gated).
- `stepPhysics(body, map, dt)` — cooldowns, dash/thrust/gravity vertical
  integration, then AABB collision against the tile grid (horizontal, floor,
  ceiling), world-edge clamps, dash cancellation on landing.
- `stepBody(body, map, input | null, dt)` — the exact one-tick sequence used by
  both sides. `null` input means "keep applying existing state" (server input
  queue underrun).

### 3.5 `map.ts`

The level is a list of symmetric rectangles (`LEVEL_RECTS`) turned into a tile
grid (`LEVEL_MAP`) and then into a collision-friendly `MapData` with
`isSolid(col, row)`. Tile GIDs are assigned for rendering (grass cap, dirt
variants). `FLOOR_TOP_Y` is exported so resource/base logic can anchor to the
actual floor after map changes.

Resource spawn points are currently **not** here — they live in `GameRoom`
(see tech debt in [tasks.md](./tasks.md)).

## 4. Server package

### 4.1 `index.ts`

Creates a Colyseus `Server` with `WebSocketTransport`, registers the room type
`"game"`, and serves `GET /rooms` from the matchmaker (room id, client count,
max clients, metadata). Listens on `PORT` or 2567.

### 4.2 `GameRoom.ts`

One class owns the whole match.

**Lifecycle**

- `onCreate` — initializes state, map, max clients (8), resources; registers
  message handlers; starts the simulation interval and patch rate.
- `onJoin` — rejects joins during `gameover`; assigns the smaller team; creates
  a `PlayerSchema`; spawns a body/session immediately in `lobby`, or marks the
  player `pending` (no body, `alive = false`) when joining mid-match.
- `onLeave` — removes player, body/session, decrements team count, updates
  metadata.

**State pairing**

`state.players` (networked) and the private `sessions` map (simulation) are
parallel structures keyed by `sessionId`. A `PlayerSession` bundles the body,
input queue, last input, per-dash hit set, and dash edge-state. Pending players
have a `PlayerSchema` but no session.

**Messages**

| Message | Effect |
|---|---|
| `input` | Validates and queues one input frame (one consumed per tick). |
| `ready` | Lobby-only ready flag. |
| `selectRole` | Validates role, enforces one King per team; allowed in lobby or while pending. |
| `selectTeam` | Switches team, adjusts counts, demotes a conflicting King, moves spawn point. |
| `startGame` | Lobby-only; starts the countdown. Does **not** check ready state. |
| `confirmJoin` | Late joiner locks in team/role and gets a body/session mid-match. |

**Phases**

- `lobby` — no simulation.
- `countdown` — `countdownMs` ticks down; then `startGame()` applies the final
  team/role stats to bodies, revives everyone, resets scores/resources, and
  enters `playing`.
- `playing` — accumulator-driven fixed 60 Hz loop (250 ms catch-up clamp).
- `gameover` — waits five seconds, then `resetToLobby()`.

**Per-tick gameplay** (`updateGameplay`)

1. Skip bodies waiting to respawn; decrement their timer.
2. Dequeue one input (or reuse `lastInput` if the queue is empty); store it.
3. `stepBody(...)`.
4. On dash start: clear the dash hit set and bump `attackSeq`.
5. While dashing: `checkDashHits` against the blade zone below the feet,
   excluding self, dead players, same team, and targets already hit this dash.
   A lethal hit sets the respawn timer; a King kill increments the attacker's
   team score and calls `checkVictory`.
6. Copy body state into the networked player, including
   `lastProcessedInputSeq` for reconciliation.
7. `updateResources()` — carried resources follow their carrier, delivery is an
   AABB overlap with the base footprint, pickup is a radius check limited to
   `canCarry` roles.

**Victory / reset**

`checkVictory()` evaluates military first, then economic, flips the room to
`gameover`, and records winner/condition. `resetToLobby()` clears scores and
resources, un-readies everyone, and returns bodies to spawns.

## 5. Client package

### 5.1 Boot and scene flow

`main.ts` creates the Phaser game (1280×720, pixel art, FIT scaling) and
registers all scenes. `MenuScene` is the entry point.

```
MenuScene ──PLAY──▶ BootScene ──connected──▶ LobbyScene ──playing──▶ GameScene
   ▲                    │                        ▲                       │
   └────BACK────────────┴──gameover/lobby────────┘◀──────────────────────┘
```

`BootScene` loads every character spritesheet plus decor/UI assets, registers
animations, creates the Colyseus `Client`, and chooses the URL:

- dev: `ws://<hostname>:2567` (direct)
- production: `ws(s)://<location.host>` (nginx proxies)

### 5.2 LobbyScene

Fetches `GET /rooms`, creates/joins rooms, and renders both the room browser
and the in-room UI. After joining it waits for the first `onStateChange` before
deciding whether this is a late join (schema defaults would otherwise always
look like `lobby`). It sends `selectTeam`, `selectRole`, `ready`, `startGame`,
or `confirmJoin`; on `playing` it hands the room to `GameScene`. Roster layout
is recomputed from label heights each refresh.

### 5.3 GameScene

The largest client file; responsibilities:

- Build the procedural tileset + Phaser tilemap, sky, decor, base markers.
- Create one `PlayerDisplay` per visible player: sprite, HP bar, server ghost,
  body hitbox, attack hitbox, position snapshot buffer, animation bookkeeping.
- **Local prediction** — on a fixed 60 Hz accumulator, sample input, step the
  local body with shared physics, send the input with a sequence number, and
  trigger the attack animation when a dash actually starts.
- **Reconciliation** — on each snapshot, snap the local body to server
  position/`vy`, drop acknowledged inputs, and replay the rest.
- **Interpolation** — remote players render `INTERP_DELAY` (50 ms) in the past
  by interpolating buffered snapshots.
- **Animation** — delegate the decision to the pure `decideAnimation()` in
  `animationDirector.ts`, then apply `play`/`flipX`/hit-flash/death.
- **Resources** — draw active resources; while carried, position the gem from
  the carrier's rendered sprite so it does not lag a network tick behind.
- **HUD / game over** — team progress labels and the winner panel.

Scene re-entry leaks were fixed by `children.removeAll(true)` plus explicit
removal of listeners/tweens on `shutdown`.

### 5.4 Animation pipeline

- `characterAnims.ts` declares every spritesheet (role × team × clip) with
  frame count and frame size, including the taller attack canvas.
- `anims/index.ts` loads sheets, registers animations idempotently, and derives
  attack frame rate from `DASH_DURATION_MS` so the animation matches the
  physics window.
- `animationDirector.ts` is pure and Phaser-free: given alive/attack/hit state
  and movement data, it returns death/attack/movement, facing, hit-flash, and
  death-transition flags. This is what the unit tests cover.

### 5.5 Input and settings

`InputManager` listens on the window, tracks a key map, prevents default for
game keys, and exposes a boolean `InputState`. It supports A/D + arrows and
Russian layout equivalents, plus J/О for attack.

`settings.ts` persists `showFps`, `showServerGhost`, `showHitboxes`, and
`showAttackHitboxes` under `space-king-settings`.

### 5.6 UI kit

`ui/theme.ts` (colors, font sizes, spacing, nine-slice insets) and
`ui/typography.ts` (variant scale + font loading) feed reusable
`Button`/`Panel`/`Label`/`RoomListItem`/`ToggleRow` components. All screens are
assembled from these rather than ad-hoc text objects.

## 6. Network contract

```
client                                            server
  │ input {seq, left, right, jump, attack} ───────▶│ validate + queue
  │                                                │ one per tick → stepBody
  │◀──── state patch @20 Hz (positions, scores,   │ lastProcessedInputSeq = seq
  │      hitSeq, attackSeq, phase, …)              │
  │                                                │
  │ snap local body to server x/y/vy               │
  │ drop inputs with seq <= lastProcessedInputSeq  │
  │ replay remaining pending inputs                │
```

- Fixed timestep: 1/60 s on both sides.
- Snapshot/patch rate: 20 Hz (`SNAPSHOT_RATE = 50` ms).
- Interpolation delay: 50 ms.
- Catch-up clamp: 250 ms per frame.
- Remote attack/hit events are counters, not transient messages, so a dropped
  patch cannot permanently desync animations.

### 6.1 Colyseus 0.18 native prediction: evaluated, not adopted

Colyseus 0.18 ships a prediction stack the project does not use yet:
`defineInput()` + `setFixedTimestep()` on the server, `room.input()` +
`Predict.get()` on the client, plus `allowRewindState()` for lag compensation
and `room.clock` for RTT/clock sync.

What it would replace:

- the hand-written input queue and `lastProcessedInputSeq` acknowledgement;
- the client's 60 Hz accumulator and `sendInput` path;
- the per-player snapshot buffer and interpolation loop in `GameScene`;
- the manual replay-after-snapshot reconciliation.

Why it is a genuine improvement:

- one maintained implementation of acking, replay and interpolation instead of
  three custom loops;
- clock sync and RTT come from the input channel;
- `allowRewindState()` would enable server-side lag compensation for dash hits
  without a second position history;
- `Predict` keeps remote smoothing and local reconciliation behind one read
  idiom (`predict.value(...)`).

Why the project keeps its current netcode for now:

- the existing system already implements prediction, reconciliation,
  interpolation, catch-up clamping and attack/hit counters, and survives real
  matches;
- there are no netcode integration tests yet (`TD-5`), so a rewrite would be
  unguarded;
- `Predict` expects the render loop to call `predict.tick(now)` and read values
  through `predict.value()`, which means restructuring `GameScene`'s sprite
  bookkeeping and animation director at the same time;
- inputs would move from ad-hoc messages to a flat input schema, and the
  server loop from `setSimulationInterval` to `setFixedTimestep`, changing the
  reconciliation contract in both packages at once.

Decision: **keep the current netcode**. Revisit native prediction after
`TD-5` provides a headless room/simulation harness, and preferably when
lag-compensated dash hits or reconnection become priorities. The migration is
then mechanical: define `MoveInput` in `shared`, swap the server loop, replace
`GameScene`'s accumulator/interpolation with `Predict`, and delete the custom
ack field.

## 7. Extension rules and invariants

- **Never move gameplay authority to the client.** Prediction is cosmetic;
  server results win.
- **Change physics only in `shared`.** If the client and server disagree, it is
  almost always because one side got a local copy of the logic.
- **Add role behavior through `ROLE_CONFIG`** (stats + capability flags), not
  through scattered role string checks. Use `decodeRole()` for network values.
- **Keep `state.players` and `sessions` paired.** Anything that creates or
  removes one must do the same for the other (see `pending` handling).
- **ESM on server/shared:** relative imports need `.js` extensions.
- **Strict TypeScript.** All packages compile with `strict: true`;
  `experimentalDecorators` is required for Colyseus schema decorators.
- **Scene cleanup:** destroy game objects and remove room/scene listeners on
  shutdown; `room` outlives `GameScene`/`LobbyScene`.

## 8. Build, tooling, and deployment

- pnpm workspace: `shared` → `server` → `client`; `build:shared` must run before
  anything that imports `@space-king/shared` outside Vite.
- Client dev server: Vite on port 3000, proxies `/rooms` to 2567, listens on all
  interfaces for LAN.
- Tests: Vitest at the repo root over `packages/*/src/**/*.test.ts`.
- Production: multi-stage Dockerfile builds all packages; the server image runs
  `packages/server/dist/index.js`; the nginx image serves `packages/client/dist`
  and proxies API/WebSocket traffic to the server container.
- CI is not configured.

See [deploy.md](./deploy.md) for the full production and LAN setup.

## 9. Known architectural limitations

- `GameRoom` is a single large class handling lifecycle, networking, combat,
  resources, and scoring; it is the main candidate for extraction.
- `LobbyScene` contains a lot of manual layout math and would benefit from a
  small layout helper or component split.
- Resource spawns live in server code instead of shared map data.
- `PlayerSchema` defaults (`hp = 3`) no longer match the 1 HP design.
- No reconnect/resume, no spectator mode, no server-side bot framework.
- Rendering and gameplay are only covered indirectly; no server or browser
  integration tests.

These are tracked as actionable items in [tasks.md](./tasks.md).

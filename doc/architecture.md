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
│  Express (/rooms) + GameRoom (adapter) → MatchEngine (rules)    │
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
├── art/                          # ImageGen pose sheets for the six characters
├── packages/
│   ├── shared/src/
│   │   ├── index.ts              # barrel export
│   │   ├── constants.ts          # tuning, map size, win thresholds
│   │   ├── roles.ts              # ROLE_CONFIG, RoleKey, decodeRole
│   │   ├── schema.ts             # Colyseus schemas
│   │   ├── physics.ts            # EntityBody + deterministic simulation
│   │   ├── playerBody.ts         # body ↔ schema mirror, role/reset helpers
│   │   ├── map.ts                # dock rectangles → MapData, bases, spawns
│   │   ├── physics.test.ts
│   │   ├── playerBody.test.ts
│   │   ├── roles.test.ts
│   │   └── map.test.ts
│   ├── server/src/
│   │   ├── index.ts              # Colyseus bootstrap + /rooms endpoint
│   │   └── rooms/
│   │       ├── GameRoom.ts       # thin Colyseus adapter (messages/inputs)
│   │       └── match/            # headless match engine + rule helpers
│   │           ├── MatchEngine.ts # schedule, players, phases, rules
│   │           ├── MatchEngine.test.ts
│   │           ├── session.ts    # PlayerSession (body, dash tracking)
│   │           ├── combat.ts     # blade-zone hit detection
│   │           ├── resources.ts  # pickup range + base delivery
│   │           ├── victory.ts    # military/economic evaluation
│   │           ├── phase.ts      # countdown/gameover timer math
│   │           └── *.test.ts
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
│           │   ├── index.ts               # loading + registration
│           │   └── *.test.ts
│           ├── input/            # InputManager, TouchControls, touchInput, device
│           ├── render/arena.ts   # sky, docks, floor, bases, resources
│           ├── scenes/           # Menu, Boot, Lobby, Game, Hud, Fps, Settings, Rules
│           └── ui/
│               ├── theme.ts / typography.ts / buttonPlate.ts / menuBackdrop.ts
│               ├── RoomBrowser.ts / Roster.ts
│               ├── pixui/        # SceneMount wrapper + PixUI look-alike adapters
│               └── components/   # Button, Panel, Label, RoomListItem, ToggleRow
├── Dockerfile
├── docker-compose.yml
├── nginx.conf
├── e2e/                          # Playwright specs + helpers
├── playwright.config.ts          # auto-starts server/client for E2E
├── vitest.config.mts             # unit test root + shared source alias
├── .github/workflows/ci.yml      # type-check, unit tests, build, E2E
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

- `PlayerSchema` — id, team, role, position/velocity, hitbox, hp/maxHp,
  alive, ready, dash/attack timers, facing, spawn point, `hitSeq`, `attackSeq`,
  `carrying`, `pending`.
- `MoveInput` — flat input schema (left/right/jump/attack) for `defineInput`.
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
  both sides. `null`/missing input means "keep applying existing state"
  (used in tests and as a defensive fallback).

### 3.5 `playerBody.ts`

One module owns the `EntityBody` ↔ `PlayerSchema` contract:

- `SYNCED_FIELDS` — the single list of physics fields mirrored across the
  network; `writeBodyToPlayer(body, player)` (server) and
  `readPlayerIntoBody(player, body)` (client prediction) both iterate it, so
  adding a field updates both sides at once.
- `applyRole(body, role)` — copies stats (HP, damage, speed, hitbox) from
  `ROLE_CONFIG` onto a body.
- `resetBody(body)` — returns a body to its spawn with full HP and clears
  momentum, thrust, cooldowns, dash and respawn timers; used on match start,
  respawn and lobby reset.

### 3.6 `map.ts`

Orbital Shipyard is built from the blue `leftDocks` rectangles, mirrored into
`DOCKS.gold`, plus the floor strip. `buildLevelMap` turns those rectangles
into a tile grid (`LEVEL_MAP`) and `createMapData` into a collision-friendly
`MapData` with `isSolid(col, row)`. The client draws the same `DOCKS`
rectangles using girder sprites. `FLOOR_TOP_Y`, `TEAM_BASES`,
`getTeamBase()` and `RESOURCE_SPAWNS` keep collision, deliveries, spawns and
artwork aligned.

## 4. Server package

### 4.1 `index.ts`

Creates a Colyseus `Server` with `WebSocketTransport`, registers the room type
`"game"`, and serves `GET /rooms` from the matchmaker (room id, client count,
max clients, metadata). Listens on `PORT` or 2567.

### 4.2 `GameRoom.ts` and `MatchEngine.ts`

The server has two layers:

- **`MatchEngine`** (`rooms/match/MatchEngine.ts`) — deep, headless module that
  owns the entire match: players, sessions, team counts, phase timers,
  resources, combat, scoring, victory and reset. Its interface is
  `addPlayer(id)`, `removePlayer(id)`, `command(id, MatchCommand)`,
  `step(dtMs, nextInput)` and `snapshot()`, plus the readonly
  `state: GameRoomState`. It uses the Colyseus schema objects as plain state,
  so tests drive it directly without a room or browser.
- **`GameRoom`** — thin Colyseus adapter. It creates the engine, assigns
  `this.state = engine.state`, owns the `defineInput(MoveInput)` buffer,
  translates wire messages into engine commands, feeds buffered inputs into
  `engine.step(dtMs, id => inputs.get(id)?.next() ?? null)`, and mirrors
  `snapshot()` into room metadata.

**Lifecycle (GameRoom)**

- `onCreate` — creates `MatchEngine`, max clients (8), metadata; registers
  message handlers; defines the `MoveInput` channel via `defineInput`;
  configures `setFixedTimestep(..., 60)` and `setPatchRate(SNAPSHOT_RATE)`
  (20 Hz).
- `onJoin` — delegates to `engine.addPlayer`; the engine rejects joins during
  `gameover`, assigns the smaller team, spawns a body/session immediately in
  `lobby`, or marks the player `pending` (no body, `alive = false`) when
  joining mid-match.
- `onLeave` — delegates to `engine.removePlayer` (player, body/session, team
  count).

**State pairing**

`state.players` (networked) and the engine's private `sessions` map
(simulation) are parallel structures keyed by `sessionId`. A `PlayerSession`
bundles the body, the per-dash `dashHits` set and the `wasDashing` edge flag.
Pending players have a `PlayerSchema` but no session.

**Messages**

`GameRoom` validates wire types and forwards to `engine.command`:

| Message | Command effect |
|---|---|
| `ready` | Lobby-only; sets the player's boolean `ready` flag. Starting ignores it (see `NET-1`). |
| `selectRole` | Validates role and enforces one King per team; allowed in lobby or while pending; applies role stats to the body. |
| `selectTeam` | Switches team, adjusts counts, demotes a conflicting King, moves spawn point; allowed in lobby or while pending. |
| `startGame` | Lobby-only; starts the countdown. Does **not** check ready state. |
| `confirmJoin` | Late joiner locks in team/role and gets a body/session. |

Player movement/attack input is not a message handler: it uses the Colyseus
0.18 `defineInput(MoveInput)` input channel, consumed once per fixed tick.

**Phases (MatchEngine)**

- `lobby` — no simulation.
- `countdown` — `countdownMs` ticks down; then `beginMatch()` applies the final
  team/role stats to bodies, resets bodies/scores/resources, and enters
  `playing`.
- `playing` — `step` runs gameplay: alive bodies step, dash hits resolve,
  resources update.
- `gameover` — waits five seconds via `tickTimer`, then `resetToLobby()`.

**Per-tick gameplay** (`updateGameplay`)

1. Skip bodies waiting to respawn; decrement their timer and sync the schema
   so clients can show the death state.
2. Consume one input from the `nextInput(sessionId)` callback (the adapter's
   buffer returns idle all-false input on gaps via `defineInput({ idle: true })`).
3. `stepBody(...)`.
4. On dash start: clear the dash hit set and bump `attackSeq`.
5. While dashing: `checkDashHits` against the blade zone below the feet,
   excluding self, dead players, same team, and targets already hit this dash.
   A lethal hit sets the respawn timer; a King kill increments the attacker's
   team score and calls `checkVictory`.
6. Mirror the complete body state into the networked player through the shared
   `writeBodyToPlayer`; the client's reconciler adopts those fields via
   `readPlayerIntoBody` on each ack.
7. `updateResources()` — carried resources follow their carrier, delivery is an
   AABB overlap with the base footprint, pickup is a radius check limited to
   `canCarry` roles.

**Victory / reset**

`checkVictory()` evaluates military first, then economic, flips the phase to
`gameover`, and records winner/condition. Victory is terminal for the tick:
remaining combat/resource processing stops once the phase leaves `playing`.
`resetToLobby()` clears scores and resources, un-readies everyone, re-applies
role stats and resets bodies to spawns; pending late joiners who never
confirmed become normal lobby players with a body/session.

## 5. Client package

### 5.1 Boot and scene flow

`main.ts` creates the Phaser game (1280×720, pixel art, FIT scaling) and
registers all scenes. `MenuScene` is the entry point.

```
MenuScene ──PLAY──▶ BootScene ──loaded──▶ LobbyScene ──playing──▶ GameScene
   ▲                    │                        ▲                       │
   └────BACK────────────┴──gameover/lobby────────┘◀──────────────────────┘
```

`MenuScene` loads the arena, menu poster, logo and idle strips. `BootScene`
loads the remaining strips, registers animations, and creates the Colyseus
`Client` with a URL chosen by environment:

- dev: `ws://<hostname>:2567` (direct)
- production: `ws(s)://<location.host>` (nginx proxies)

`new Client(url)` only stores the URL; the actual WebSocket connection is
established when `LobbyScene`/`RoomBrowser` creates or joins a room. Connection
errors are shown in the lobby ("Connection failed"), not in `BootScene`.

### 5.2 LobbyScene

Uses `RoomBrowser` to fetch and paginate `GET /rooms` (six per page), manages room
connections and the in-room UI. After joining it waits for the first
`onStateChange` before deciding whether this is a late join (schema defaults
would otherwise always look like `lobby`). It sends `selectTeam`, `selectRole`,
`ready`, `startGame`, or `confirmJoin`. On `playing` it hands the room to
`GameScene`. Two fixed roster columns (`ui/Roster.ts`) flank a central team and
role picker. The countdown replaces the picker; a late joiner gets the same
picker with a `JOIN GAME` button (`confirmJoin`) and enters `GameScene`
immediately. Returning from a `gameover` room shows an intermission label until
the server resets to `lobby`.

### 5.3 GameScene

The largest client file; responsibilities:

- Render the shipyard background, mirrored docks, floor and cargo terminals.
- Create one `PlayerDisplay` per visible player: sprite, server ghost,
  body hitbox, attack hitbox, animation bookkeeping.
- **Local prediction** — `Predict.SimReconciler` over the local `EntityBody`;
  `predict.tick()` paces one `room.input()` send per 60 Hz step, and the
  reconciler replays unacked inputs after adopting each server ack.
- **Reconciliation** — handled by the reconciler: `adopt` copies the schema's
  physics fields, then the still-unacked inputs are replayed with the same
  shared `stepBody`.
- **Interpolation** — remote players render through `predict.value(player, "x" | "y")`
  with a 50 ms lerp delay.
- **Animation** — delegate the decision to the pure `decideAnimation()` in
  `animationDirector.ts`, then apply `play`/`flipX`/hit-flash/death.
- **Resources** — draw active resources; while carried, position the gem from
  the carrier's rendered sprite so it does not lag a network tick behind.
- **HUD handoff** — launches `HudScene` over the arena with the room and a
  leave callback, and stops it on shutdown or when returning to the lobby.

`HudScene` is a PixUI overlay scene rendered above `GameScene`. It subscribes to
the same persistent `room` (removing its listener on shutdown), renders both
team progress readouts, and shows the winner panel when `phase === "gameover"`.
The panel's "Back to Lobby" button stops the HUD scene and starts `LobbyScene`
with the room. `GameScene` hides touch controls on gameover so they do not
intercept the panel button.

Scene re-entry cleanup happens on `shutdown`: the input manager is destroyed,
the room state listener is removed, the `attachAll` detacher is called, `Predict`
is disposed, and `children.removeAll(true)` clears all scene objects and display
maps.

### 5.4 Animation pipeline

- `characterAnims.ts` declares every spritesheet (role × team × clip) with
  frame count and frame size, including the taller attack canvas.
- `anims/index.ts` loads sheets, registers animations idempotently, and derives
  attack frame rate from `DASH_DURATION_MS` so the animation matches the
  physics window.
- `animationDirector.ts` is pure and Phaser-free: given alive/attack/hit state
  and movement data, it returns death/attack/movement, facing, hit-flash, and
  death-transition flags. `animationDirector.test.ts` covers those decisions;
  `spriteSheets.test.ts` checks that each PNG strip's pixel grid matches the
  frame count and size declared in `characterAnims.ts`.

### 5.5 Input and settings

`InputManager` listens on the window, tracks a key map, prevents default for
game keys, and exposes a boolean `InputState`. It supports A/D + arrows and
Russian layout equivalents, plus J/О for attack. On touch devices it merges a
second source: `TouchControls` draws four on-screen buttons in the game canvas
and feeds `TouchInput`, a pure per-pointer tracker with jump/attack tap latches
so a quick tap is not lost between 60 Hz input samples. `device.ts` detects
touch devices; `main.ts` raises `input.activePointers` to 4 and adds the
`touch-device` class used by the portrait rotate overlay in `index.html`.

`settings.ts` persists `showFps`, `showServerGhost`, `showHitboxes`, and
`showAttackHitboxes` under `space-king-settings`.

### 5.6 UI kit

`ui/theme.ts` (colors, font sizes, spacing), `ui/typography.ts` (variant scale
+ font loading), `ui/buttonPlate.ts` (stepped pixel plates) and
`ui/menuBackdrop.ts` (shared menu frame/backdrop) feed reusable components:
`Button`, `Panel`, `Label`, `RoomListItem`, `ToggleRow`, plus the higher-level
`RoomBrowser` and `Roster`. Screens are assembled from these rather than
ad-hoc text objects.

The settings screen is the pilot for **Phaser PixUI** (`phaser-pixui@0.3.1`,
pinned exact, peer dependency Phaser 4). `ui/pixui/` isolates the library and
provides layout-driven adapters that keep the existing look: `Plate` wraps
`drawPlate`, `UiText` wraps the web-font `Phaser.GameObjects.Text`, and
`PlateButton`/`PlateToggleRow` combine PixUI input behaviours with those
primitives. `createUiMount` creates a `SceneMount` matching the 1280×720 logical
viewport; the mount is destroyed automatically on scene shutdown. Keep direct
`phaser-pixui` imports inside `ui/pixui/`. Avoid `ScrollArea`/NineSlice unless
WebGL-only rendering is acceptable: their masks/9-slice rely on WebGL.

## 6. Network contract

```
client                                              server
  │ input {left,right,jump,attack} ────────────────▶│ defineInput buffer
  │                                                │ one per 60 Hz step → stepBody
  │◀──── state patch @20 Hz (positions, scores,   │ ack rides the input channel
  │      hitSeq, attackSeq, phase, …)              │
  │                                                │
  │ Predict.SimReconciler: adopt server body       │
  │ fields, replay still-unacked inputs            │
  │ Predict lerp: remote players 50 ms behind      │
```

- Fixed timestep: 1/60 s on both sides (`setFixedTimestep` / `predict.tick`).
- Snapshot/patch rate: 20 Hz (`SNAPSHOT_RATE = 50` ms).
- Interpolation delay: 50 ms (`INTERP_DELAY`).
- Remote attack/hit events are counters, not transient messages, so a dropped
  patch cannot permanently desync animations.

### 6.1 Native prediction

The project uses Colyseus 0.18's built-in prediction stack rather than the
previous hand-rolled queue/ack/replay loop.

Server (`GameRoom`):

- `MoveInput` is a flat schema (`left`, `right`, `jump`, `attack`), defined in
  `shared/src/schema.ts`.
- `inputs = this.defineInput(MoveInput, { bufferMaxSize: 64, idle: true })`
  buffers one decoded frame per client. `idle: true` is deliberate: an empty
  tick applies an all-false input instead of replaying the previous one, so the
  server never simulates movement the client did not predict.
- `setFixedTimestep(..., 60)` replaces the manual accumulator. The framework
  advertises the rate to clients, so both sides integrate the same `ctx.dt`.
- The ack is owned by the input handle and travels on the input channel; there
  is no `lastProcessedInputSeq` field in the schema anymore.

Client (`GameScene`):

- `Predict.get(room, { mode: "lerp", delay: 50 })` with
  `attachAll("players", { fields: ["x", "y"] })` smooths remote players.
- `room.input({ type: MoveInput, mode: "reliable" })` stages and sends one
  frame per fixed step returned by `predict.tick(now)`.
- The local player is a `sim` reconciler over an opaque `EntityBody` world:
  `step` calls the shared `stepBody`, `adopt` copies the schema's physics
  fields on every ack, and `pose` exposes `x`/`y` for smoothing. The render
  loop draws the local sprite from the controller's predicted body and remote
  sprites through `predict.value(player, "x" | "y")`.
- `PlayerSchema` mirrors the full physics state (`vx`, `onGround`, `dashTimer`,
  `attackCooldown`, `facingRight`, `respawnTimer`, hitbox dimensions, spawn
  points), not just position. The shared `playerBody.ts` module is the single
  place defining that field list: `writeBodyToPlayer` writes it on the server
  and `readPlayerIntoBody` reads it on the client.

Not adopted yet: `allowRewindState()` and server-side lag compensation for dash
hits. The dash hitbox is generous enough that the current authoritative check
feels fair; rewind is the next step if players report "I clearly hit them".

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
- Tests: Vitest at the repo root over `packages/*/src/**/*.test.ts`
  (`vitest.config.mts` aliases `@space-king/shared` to its source);
  Playwright E2E under `e2e/`.
- Production: multi-stage Dockerfile builds all packages; the server image runs
  `packages/server/dist/index.js`; the nginx image serves `packages/client/dist`
  and proxies API/WebSocket traffic to the server container.
- GitHub Actions runs the build, type checks, Vitest and Playwright on pushes and pull requests.

See [deploy.md](./deploy.md) for the full production and LAN setup.

## 9. Known architectural limitations

- No reconnect/resume, no spectator mode, no server-side bot framework.
- Match rules are covered headlessly through `MatchEngine`; Playwright covers
  the menu, prediction, dash-attack and a two-client late join. `GameRoom`'s
  Colyseus wiring itself is exercised through the E2E flows rather than a
  dedicated room-level integration suite.

These are tracked as actionable items in [tasks.md](./tasks.md).

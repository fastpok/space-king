# Space King — Current State

A high-level description of what the game does today, system by system.
Status labels:

- **Implemented** — works end to end and is part of the current game.
- **Partial** — the core exists, but an important part of the intended feature
  is missing or unpolished.
- **Missing** — not implemented yet.

Exact tuning numbers live in
[`packages/shared/src/constants.ts`](../packages/shared/src/constants.ts) and
[`packages/shared/src/roles.ts`](../packages/shared/src/roles.ts); this
document describes behavior, not every constant.

---

## 1. Concept and core loop — Implemented

Two teams, **Blue** and **Gold**, fight on a symmetric 1280×720 arena. A match
can be won in two independent ways:

- **Military** — kill the enemy King 3 times.
- **Economic** — deliver 3 resources to your own base.

There is no shared kill score: ordinary Soldier/Worker kills do not advance
either victory condition. The match ends the moment either condition is met.

A round flows through four server phases: `lobby` → `countdown` → `playing` →
`gameover`. After `gameover` the room automatically resets to `lobby` after
five seconds. Players can return to the menu from the lobby; the game-over
panel offers a "Back to lobby" button.

## 2. Movement and physics — Implemented

Physics is shared deterministic code, run by both the server (authority) and
the client (local prediction).

- **Gravity** pulls everyone down; fall speed is capped.
- **Jetpack flight** — King and Soldier apply upward thrust while holding the
  jump key (no stamina/fuel). Releasing the key returns them to gravity.
- **Worker jump** — Worker cannot fly; it has a plain grounded jump instead.
- **Tile collision** — AABB collision against the level grid, resolved
  horizontally, then vertically (floor/ceiling), with world-edge clamps.
- **Dash-attack** — Soldier and King pin their vertical speed to a fast
  downward dash for a short window. It respects a cooldown and is cancelled on
  landing.
- **Facing** — horizontal movement updates the facing direction used for
  sprite flipping.

Orbital Shipyard has four mirrored tiers, a clear central shaft and a floor
route between the two bases. [Shared dock rectangles](../packages/shared/src/map.ts)
define both platform bounds and collision.

## 3. Roles — Implemented

One role per player, selected in the lobby (or in the late-join picker).

| Role | Per team | Can fly | Can attack | Can carry | Notes |
|---|---|---:|---:|---:|---|
| **King** | 0–1 | yes | yes | yes | Slowest, largest hitbox. The military win-condition target. |
| **Soldier** | any | yes | yes | no | Default role, balanced fighter. |
| **Worker** | any | no (plain jump) | no | yes | Fast, defenseless, dedicated gatherer. |

- Everyone dies in **one hit** (1 HP / 1 damage), so HP/damage do not
  differentiate roles. King is not "tanky"; it is simply slower and bigger.
- A team may have at most one King. The server rejects a second King and
  demotes a King who switches into a team that already has one.
- Capability flags (`canFly`, `canJump`, `canAttack`, `canCarry`) live in
  `ROLE_CONFIG` and drive both physics and rendering.

## 4. Combat — Implemented

- **Dash-attack**: pressing attack while airborne starts a downward dive. The
  hitbox is a blade-shaped zone **below the attacker's feet**, the width of the
  body and `ATTACK_HITBOX_REACH` tall — not the attacker's own body.
- **Friendly fire is off**: only opposing-team targets can be hit.
- **One hit per dash**: the server tracks which targets a given dash already
  hit, so a single dive cannot multi-hit the same player across ticks.
- **Cooldown**: attack is gated by a cooldown in shared physics, so client
  prediction and server authority agree on when a new dash may start.
- **Kill flow**: a killed player becomes not-alive, respawns at their team
  spawn after `RESPAWN_TIME` (3 s), and is excluded from combat while dead.
- **King kills** increment the attacking team's military score; killing a
  Soldier or Worker does not.
- **Drop on death**: a carried resource is dropped where the carrier died and
  can be picked up again immediately.

Feedback on the client: a white hit flash, a death animation, and optional
debug overlays (red server ghost, yellow body hitbox, magenta attack hitbox).

## 5. Resources and the economic game — Implemented

- The map starts with a **fixed pool of 4 resources** at fixed symmetric
  spawn points. There is no respawn.
- Only **King** and **Worker** can pick resources up. Soldier cannot.
- A carried resource follows the carrier visually.
- A resource is delivered only when the carrier **actually overlaps the base
  marker's footprint** (AABB in both axes), not merely by being somewhere above
  the base's x-range.
- A delivered resource is permanently removed and increments the team's
  resource score. First team to 3 deliveries wins.
- A player can carry at most one resource at a time.

Blue and gold cargo terminals mark the delivery zones at the edges of the floor.

## 6. Lobby and matchmaking — Implemented (with rough edges)

- The lobby lists rooms from `GET /rooms` (proxied by Vite in dev, nginx in
  production). Players can refresh, create a room, or join one.
- Max room size is 8 players total (humans + bots), with a per-team fill
  target of 4. On join, the server auto-assigns the smaller team. If the room
  is full of humans + bots, one bot (preferring a non-King) is evicted to make
  room for the human without awarding a King kill.
- The browser shows six rooms per page on desktop (four on touch devices).
  Inside a room, two rosters flank the team and role controls. Players can
  switch teams, pick a role (with a team-coloured portrait) and mark ready
  (the button disables once ready; un-readying is not exposed in the UI).
- Bot controls are available to any human in the lobby: per-team **Add Bot**
  (auto-picks the deficit role in King → Worker → Soldier order), targeted
  **King / Worker / Soldier** buttons, per-team **Fill** and **Clear Bots**,
  plus central **Fill Lobby** and **Clear Bots** buttons. Roster rows mark
  bots with `(BOT)` and show a bot-only `X` removal button; human players cannot be
  removed through bot controls. All bot commands are lobby-only and
  server-validated; one King per team, 4 players per team and 8 per room are
  enforced.
- **No bots are added automatically when a match starts.** Bot composition is
  one King, one Worker, and two Soldiers per auto-filled team. Bots persist
  between rounds and reset on respawn and new-round reset.
- Any player can press **Start Game**; the countdown begins immediately.
  **Ready state is currently cosmetic — starting does not require all players
  to be ready.**
- The room browser marks in-progress rooms as joinable. Room joinability is
  based on the human count, so a bot-filled lobby still shows **JOIN** and the
  server evicts a bot on entry; the player count column displays total
  players / 8.
- **Late join**: a player joining during `countdown`/`playing` gets the
  lobby-style team/role picker and must press **Join Game** before entering.
  Until they confirm, they are `pending`, have no server body, and are skipped
  by physics, combat, and rendering.
- Rooms in `gameover` reject new joins.

## 7. Networking / netcode — Implemented

- **Authoritative server**: all simulation, combat, scoring, and win checks
  run on the server.
- **Native prediction**: Colyseus 0.18 `Predict` simulates the local player
  immediately at the server-advertised 60 Hz with the shared `stepBody`.
- **Reconciliation**: on every ack the reconciler copies the server's physics
  fields into the local body, then replays the inputs the server has not
  processed yet.
- **Entity interpolation**: remote players are rendered ~50 ms in the past
  through `Predict`'s lerp mode.
- **Input channel**: `MoveInput` (left/right/jump/attack) is a flat schema
  buffered by `defineInput`; the ack rides the input channel, so there is no
  sequence field in the room state. Empty ticks synthesize an all-false input
  rather than repeating the previous one.
- **Snapshots**: Colyseus publishes state patches at 20 Hz (every 50 ms).
- **Catch-up guard**: the `Predict` accumulator caps how many fixed steps one
  render frame may emit, avoiding a spiral of death after tab stalls.
- **Animations**: remote attacks are signalled by an `attackSeq` counter, hits
  by `hitSeq`; local attacks are triggered instantly for responsiveness.

There is no reconnect/resume flow and no lag compensation beyond
prediction/reconciliation/interpolation.

## 8. UI, HUD, and settings — Partial

Screens: **Menu**, **Lobby**, **Game**, **Rules**, **Settings**, plus `HudScene`
and `FpsScene` overlays (plus `BootScene` as the loader between menu and lobby).
Most UI is built from a small design-system kit (theme tokens, typography
scale, stepped plate drawing, `Button`, `Panel`, `Label`, `RoomListItem`,
`ToggleRow`, `RoomBrowser`, `Roster`) on top of a custom font and shared
pixel-art panels. The settings screen and the in-game HUD (score readouts and
game-over panel) use the PixUI layout layer in `ui/pixui/` (`Plate`, `UiText`,
`PlateButton`, `PlateToggleRow`); the other screens still use the original
absolute-positioned components.

Implemented:

- Menu with Play / Rules / Settings, pointer controls and arrow key / Enter navigation.
- Rules pair role portraits with win conditions and controls. Escape returns to the menu.
- Settings persisted to `localStorage`: FPS counter, server ghost, body
  hitboxes, attack hitboxes.
- In-game HUD (`HudScene`): two compact team score panels in the top corners
  with YOU / ENEMY perspective, king kills and delivered crystals (`n/3` plus
  three progress pips each), and the crystal icon on the economic counter.
- Game-over panel showing winner and win condition; auto-return to lobby after
  five seconds and a manual "Back to lobby" button.
- Touch controls on phones: translucent on-screen icon buttons (left/right,
  jump, dive) support multi-touch and latch quick taps for the next 60 Hz
  input tick; a portrait
  overlay asks the player to rotate to landscape, and menus, lobby controls and
  the room list use larger touch targets on touch devices.

Missing / partial:

- No full HUD (team roster, role/team marker, respawn timer, match timer).
- No rematch flow.
- No health UI (everyone dies in one hit, so there is nothing to show).
- No gamepad controls; keyboard and touch only. Phones play in landscape only.

## 9. Art and animation — Implemented

- Both teams have a King, Soldier and Worker. The rules screen reuses
  the idle frames from the match. See the [art guide](assets.md) for all
  28 animation strips. Workers have no attack clip.
- Attack sheets use a taller canvas than the other clips so the blade can
  visually extend below the feet; the extra height is accounted for by the
  sprite offset math.
- Animation registration is idempotent (safe across scene re-entry).
- The animation decision (death/attack/movement, facing, hit flash) is a
  pure, unit-tested function in
  [`animationDirector.ts`](../packages/client/src/anims/animationDirector.ts).
- PNGs supply the sky, platforms, terminals and crystals. Buttons and panels share a stepped border.

## 10. Audio — Missing

There is no sound at all: no footsteps, hit/dash sounds, pickup/delivery
feedback, countdown, or victory music. No audio settings.

## 11. Bots — Implemented

- Bots are synthetic server-owned players inside `MatchEngine`: each has a
  normal `PlayerSchema` (`isBot = true`), a `sessions` body and goes through
  the same physics, combat, resources, victory and respawn rules as humans.
  Bots only supply `PhysicsInput`; there are no fake Colyseus clients.
- **King** bots collect and deliver resources, prefer flyer-only resources and
  evade nearby attackers. **Soldier** bots hunt enemy players (prioritising
  the King and carriers) and dive-attack. **Worker** bots navigate a
  physics-simulated platform graph to floor/dock resources and bases, leaving
  the unreachable midair resource to flyers. The Worker graph mirrors Blue and
  Gold edges exactly and supports any AABB platform overlap, matching physics.
  A team blackboard assigns resource claims and target claims plus formation
  offsets so bots spread out instead of moving in lockstep.
- The match tick is deterministic and phased: respawn timers, a shared
  pre-movement snapshot for inputs/bot worlds, all body steps, then
  simultaneous dash-hit resolution in stable id order, then deliveries/pickups
  with a stable tie-break, then one victory check. Match results do not depend
  on player or bot insertion order. Spawns are mirrored around the map center by
  role hitbox width, so Blue and Gold start at exact mirror positions; when a
  bot must be evicted for a human during a live match, King parity is preserved
  by promoting a human on that team (or rejecting the join if none exists).
- Client rendering is unchanged: bots are normal remote schema players and are
  interpolated like any other remote player. The only network contract change
  is `PlayerSchema.isBot`.
- There is one behavior preset; there are no difficulty levels.
- A repeatable headless harness (`pnpm run sim:bots`) runs 11 bot scenarios
  through `MatchEngine`, including clean 4v4 bot-only matches without an idle
  human. It reports winners, scores, resources, deaths, deliveries by role,
  stuck episodes, lockstep ticks and fill-order equality; `--check` passes the
  current suite with no timeouts, stuck bots or lockstep above the threshold.
  Observed balance: King and Worker bots deliver, Soldier bots only fight by
  design; some pure economic matches finish quickly (~30–45 s) while long
  mixed matches can run ~4 minutes, consistent with the open match-length
  tuning task.

## 12. Persistence and accounts — Missing

No accounts, profiles, stats, or match history. The only persisted data is
client settings in `localStorage`. Rooms and scores are in-memory and reset
when the process restarts.

## 13. Deployment — Implemented

- Multi-stage Docker build: shared → server → client, producing a server image
  and an nginx image.
- nginx serves the static client build and proxies `/rooms`, `/matchmake`, and
  WebSocket upgrades to the Colyseus server.
- In development the Vite client connects directly to port 2567; in production
  it uses the page origin (`wss://` when the page is HTTPS).
- LAN development is supported: Vite listens on all interfaces and the dev
  client dials the host's port 2567.

Details: [deploy.md](./deploy.md).

## 14. Testing — Implemented

- **Vitest** runs from the repo root (`pnpm test`) over
  `packages/*/src/**/*.test.ts`. `vitest.config.mts` aliases
  `@space-king/shared` to its source so unit tests do not need a prior
  `build:shared`.
- Unit suites:
  - `shared/src/physics.test.ts` — gravity, flight, Worker jump, dash
    gating/landing, ground collision, `stepBody`.
  - `shared/src/roles.test.ts` — role decoding and capability flags.
  - `shared/src/map.test.ts` — team bases, resource spawn symmetry, dock
    mirroring and Worker traversal of every dock.
  - `shared/src/playerBody.test.ts` — schema mirror round-trip, role stats,
    body reset clearing momentum/timers.
  - `server/src/rooms/match/MatchEngine.test.ts` — headless lifecycle:
    join/leave team balancing, ready/start/countdown, King limits and demotion,
    late-join `confirmJoin`, worker pickup/delivery, King kills and military
    victory, economic victory, gameover reset.
  - `server/src/rooms/match/combat.test.ts` — blade hitbox, friendly fire,
    dead/already-hit targets, reach.
  - `server/src/rooms/match/resources.test.ts` — base delivery overlap and
    pickup range.
  - `server/src/rooms/match/victory.test.ts` — military/economic thresholds
    and precedence.
  - `server/src/rooms/match/phase.test.ts` — countdown/gameover timer math.
  - `server/src/rooms/match/bots/roster.test.ts` — deficit role selection and
    one-King rules.
  - `server/src/rooms/match/bots/navigation.test.ts` — flyer A*, Worker
    platform-graph reachability, AABB support, exact blue/gold edge mirroring
    and upper-dock walk-off to base.
  - `server/src/rooms/match/bots/bots.test.ts` — bot lifecycle, limits,
    lobby/live eviction with King parity, full bot matches and reset.
  - `server/src/rooms/match/bots/simulation.test.ts` — deterministic 4v4
    simulation, fill-order equality, long mixed match without stalls/lockstep.
  - `client/src/anims/animationDirector.test.ts` — animation priority,
    facing, hit flash, death transition.
  - `client/src/anims/spriteSheets.test.ts` — PNG grid dimensions and frame
    counts match `characterAnims.ts`.
  - `client/src/input/touchInput.test.ts` — per-pointer hold/release,
    multi-touch, tap latches and cancellation reset.
- Playwright E2E (`e2e/*.spec.ts`) covers menu navigation, rules, settings
  (including FPS toggle), room creation/ready/start, predicted movement
  reconciliation, an airborne dash-attack incrementing `attackSeq`, a
  second player joining a running match through the late-join role picker,
  phone play with touch controls, multi-touch and the portrait rotate overlay,
  and `e2e/bots.spec.ts` covers lobby bot controls, joining a bot-filled room
  and a human + bot match.
- `pnpm run sim:bots` runs the headless bot scenario suite (table, `--json`,
  `--check`, `--max-seconds`); details are in [commands.md](./commands.md).
- Server rules are covered headlessly through `MatchEngine` (no Colyseus room
  or browser required); `GameRoom` itself is a thin adapter exercised by the
  Playwright match-flow specs.

## 15. Summary of known gaps

| Area | State | Short version |
|---|---|---|
| Combat balance | Needs playtest | Flight/dash feel and role balance have not had a real tuning pass. |
| Audio | Missing | No sound or music. |
| HUD | Partial | Only score readout; no roster/timer/respawn UI. |
| Mobile | Partial | Touch controls and landscape phone layout; no portrait layout, gamepad, or reconnect. |
| Rematch | Missing | Room auto-resets, but there is no rematch button. |
| Bots | Implemented | Server-side King/Soldier/Worker AI and lobby bot controls. |
| Ready gating | Missing | Start ignores ready state. |
| Reconnect | Missing | Dropping the socket loses the match. |
| Map pipeline | Partial | Hand-authored rectangles, no Tiled import. |
| Tests / CI | Implemented | Vitest covers shared/server rules (including headless `MatchEngine` lifecycle) and client animation assets; Playwright covers menus, prediction and late join. |

Concrete work items for these gaps are tracked in [tasks.md](./tasks.md).

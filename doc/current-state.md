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
five seconds. Players can leave back to the menu at any time.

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

The map is a hand-authored grid: a floor plus three mirrored platform tiers
that step inward toward the center. It is defined as rectangles in
[`packages/shared/src/map.ts`](../packages/shared/src/map.ts), not loaded from
Tiled yet.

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

- **Dash-attack**: pressing attack starts a downward dive. The hitbox is a
  blade-shaped zone **below the attacker's feet**, the width of the body and
  `ATTACK_HITBOX_REACH` tall — not the attacker's own body.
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

Feedback on the client: a white hit flash, a death animation, and an optional
green attack-hitbox debug overlay.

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

Base markers are rendered at each team's edge and tinted to the team color,
giving the economic objective a visible destination.

## 6. Lobby and matchmaking — Implemented (with rough edges)

- The lobby lists rooms from `GET /rooms` (proxied by Vite in dev, nginx in
  production). Players can refresh, create a room, or join one.
- Max room size is 8. On join, the server auto-assigns the smaller team.
- In the lobby, players can switch team, switch role, and ready up.
- Any player can press **Start Game**; the countdown begins immediately.
  **Ready state is currently cosmetic — starting does not require all players
  to be ready.**
- The room browser marks in-progress rooms as joinable.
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

Screens: **Menu**, **Lobby**, **Game**, **Rules**, **Settings**, plus an FPS
overlay scene. All UI is built from a small design-system kit (theme tokens,
typography scale, `Button`, `Panel`, `Label`, `RoomListItem`, `ToggleRow`) on
top of a custom bitmap font and PixelLab UI art.

Implemented:

- Menu with Play / Rules / Settings.
- Rules screen generated from shared win-condition constants.
- Settings persisted to `localStorage`: FPS counter, server ghost, body
  hitboxes, attack hitboxes.
- In-game HUD: team kill/resource progress as `X/Y` labels at the top center.
- Game-over panel showing winner and win condition; auto-return to lobby after
  five seconds and a manual "Back to lobby" button.

Missing / partial:

- No full HUD (team roster, role/team marker, respawn timer, match timer).
- No rematch flow.
- HP bars are drawn for every player, but at 1 HP they convey almost nothing.
- No mobile/touch controls; keyboard only.

## 9. Art and animation — Implemented

- Pixel-art characters for **King / Soldier / Worker** in two factions:
  **blue = humans** (power armour, visor, steel blade) and **gold = orcs**
  (green skin, tusks, bronze armour, cleaver).
- All character art is generated from code — see [`doc/assets.md`](assets.md)
  and `scripts/sprites/`. There are no hand-drawn source files: `pnpm run
  sprites:generate` rebuilds every sheet, and a unit test checks that each PNG
  matches its declared frame grid.
- Five animation clips per role/team: `idle`, `walk`, `air`, `attack`,
  `death` (5 frames), stored as horizontal spritesheets. All art faces east
  and is flipped for west movement.
- Attack sheets use a taller canvas than the other clips so the blade can
  visually extend below the feet; the extra height is accounted for by the
  sprite offset math.
- Animation registration is idempotent (safe across scene re-entry).
- The animation decision (death/attack/movement, facing, hit flash) is a
  pure, unit-tested function in
  [`animationDirector.ts`](../packages/client/src/anims/animationDirector.ts).
- Terrain and the resource gem are generated procedurally at runtime; trees,
  bushes, base markers, UI panels/buttons and the logo are PNG assets.

## 10. Audio — Missing

There is no sound at all: no footsteps, hit/dash sounds, pickup/delivery
feedback, countdown, or victory music. No audio settings.

## 11. Bots — Missing

No AI players. There is no "Add Bot" control and no server-side bot brain.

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

## 14. Testing — Partial

- **Vitest** runs from the repo root (`pnpm test`) over
  `packages/*/src/**/*.test.ts`.
- Three suites exist:
  - `physics.test.ts` — gravity, flight, Worker jump, dash gating/landing,
    ground collision, `stepBody`.
  - `roles.test.ts` — role decoding and capability flags.
  - `animationDirector.test.ts` — animation priority, facing, hit flash,
    death transition.
- No tests cover `GameRoom` (match flow, combat, resources, victory), the
  lobby, or rendering. No end-to-end/browser tests and no CI.

## 15. Summary of known gaps

| Area | State | Short version |
|---|---|---|
| Combat balance | Needs playtest | Flight/dash feel and role balance have not had a real tuning pass. |
| Audio | Missing | No sound or music. |
| HUD | Partial | Only score readout; no roster/timer/respawn UI. |
| Rematch | Missing | Room auto-resets, but there is no rematch button. |
| Bots | Missing | No AI or "Add Bot". |
| Ready gating | Missing | Start ignores ready state. |
| Reconnect | Missing | Dropping the socket loses the match. |
| Map pipeline | Partial | Hand-authored rectangles, no Tiled import. |
| Tests / CI | Partial | Shared/client logic only; no server or E2E tests. |

Concrete work items for these gaps are tracked in [tasks.md](./tasks.md).

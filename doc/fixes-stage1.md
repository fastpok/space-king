# Stage 1 — Code Review Fixes

Findings from a full-codebase `/code-review` pass over Stage 1 (basic physics
and multiplayer, see [roadmap.md](./roadmap.md)). Grouped by priority tier;
each item lists the file:line, the problem, and a concrete fix direction.
Fix Tier 1 before any further gameplay work — these bugs are active during
normal play, not edge cases.

## Tier 1 — Active correctness bugs

  - [x] **Player render origin mismatch** — [`packages/client/src/scenes/GameScene.ts:60`](../packages/client/src/scenes/GameScene.ts#L60)
  Server treats `x,y` as the AABB's top-left corner; Phaser's `add.rectangle`
  defaults to a center origin, so every player renders ~15px off from its
  real collision box.
  Fix: call `rect.setOrigin(0, 0)` when creating the rectangle, or offset by
  `PLAYER_SIZE / 2` when positioning — mirror how `MapRenderer.ts` already
  offsets tiles by `TILE_SIZE / 2`.

  - [x] **Unvalidated network input** — [`packages/server/src/rooms/GameRoom.ts:24`](../packages/server/src/rooms/GameRoom.ts#L24)
  The `"input"` message is stored and later dereferenced with no runtime
  shape check; a malformed or `null` payload can throw inside the 60Hz
  simulation loop and take down the room for every player.
  Fix: validate the message (`typeof message === "object"` and each field is
  a `boolean`) before storing it; drop/ignore anything that fails validation.

  - [x] **Wrong-tile collision resolution** — [`packages/server/src/physics/Physics.ts:63`](../packages/server/src/physics/Physics.ts#L63)
  `resolveCollision`'s tile loop never breaks, so it resolves against the
  last-iterated overlapping tile instead of the nearest one. On the current
  2-row-thick floor this embeds the player ~2px into the top floor tile on
  almost every landing; worse on thicker geometry.
  Fix: for each axis, compute the resolution needed per overlapping tile and
  take the one with minimum penetration (nearest edge), or scan tiles in the
  direction of travel and break on the first solid hit.

  - [x] **Case-sensitive key matching** — [`packages/client/src/input/InputManager.ts:42`](../packages/client/src/input/InputManager.ts#L42)
  Keys are matched by raw `KeyboardEvent.key`, which changes case under
  Shift/CapsLock, so a keydown/keyup pair can mismatch and leave movement
  stuck. Especially relevant given the project's RU-layout support
  (Cyrillic ЦФЫВ keys), where CapsLock toggling is common.
  Fix: normalize letter keys (e.g. `e.key.length === 1 ? e.key.toLowerCase() : e.key`),
  or switch to `e.code` for letter bindings, which is layout/case independent.

  - [x] **Unhandled connection-failure rejection** — [`packages/client/src/scenes/BootScene.ts:12`](../packages/client/src/scenes/BootScene.ts#L12)
  `await client.joinOrCreate(...)` has no try/catch; if the server is
  unreachable the rejection is unhandled and the client is stuck on a blank
  screen with no feedback.
  Fix: wrap the call in try/catch; on failure show an error/retry state
  instead of silently hanging.

## Tier 2 — Architecture / duplication cleanup

- [ ] **Duplicated map layout** — [`packages/client/src/render/MapRenderer.ts:7`](../packages/client/src/render/MapRenderer.ts#L7) vs [`packages/server/src/map/MapData.ts:16`](../packages/server/src/map/MapData.ts#L16)
  The tile layout is hand-duplicated on client and server with no shared
  source of truth, even though `roadmap.md`'s Stage 1 checklist claims a
  "shared map layout" already exists.
  Fix: move the tile layout into `packages/shared` as data (row strings or a
  solid-tile list) and have both `createTestMap` and `MapRenderer` consume it.

- [ ] **Hardcoded server URL** — [`packages/client/src/scenes/BootScene.ts:11`](../packages/client/src/scenes/BootScene.ts#L11)
  `ws://localhost:2567` is hardcoded, blocking LAN playtests and any future
  deployment where client and server run on different origins.
  Fix: read from a Vite env var (`import.meta.env.VITE_SERVER_URL`) with a
  localhost fallback for local dev.

- [ ] **Input type duplicated 4x** — [`packages/server/src/rooms/GameRoom.ts:6`](../packages/server/src/rooms/GameRoom.ts#L6)
  `StoredInput` (server), `InputPayload` (shared, unused), `InputState`
  (client `InputManager.ts`), and an inline type in `Physics.ts`'s
  `applyInput` signature all redeclare the same `{left, right, jump}` shape.
  Fix: consolidate on the existing `InputPayload` in
  `packages/shared/src/types.ts` and import it everywhere instead of
  redeclaring it.

## Tier 3 — Latent / plausible, lower urgency

- [ ] **Boundary clamp can trap body in solid geometry** — [`packages/server/src/physics/Physics.ts:53`](../packages/server/src/physics/Physics.ts#L53)
  The map-edge clamp unconditionally forces `x`/`y` to the boundary; if a
  future map (Stage 7 Tiled maps) has a solid tile at the map edge, a body
  pushed against it gets clamped inside that tile and can't escape.
  Fix: only clamp if the clamped position doesn't overlap a solid tile, or
  guarantee all maps have a 1-tile empty border.

- [ ] **Single-step integration can tunnel** — [`packages/server/src/physics/Physics.ts:41`](../packages/server/src/physics/Physics.ts#L41)
  Position is advanced by the full `velocity * dt` before any collision
  test; a large `dt` (lag spike, GC pause, throttled tab) can move a body
  past a thin platform in one step with nothing to catch it.
  Fix: cap/sub-step the physics update when `dt` exceeds a threshold (e.g.
  `1/30`), running multiple smaller steps instead of one large one.

---
name: space-king
description: "Use this skill when working on the Space King game itself: gameplay rules, netcode, roles, balance, lobby, the Colyseus GameRoom, Phaser scenes, tests, or the doc backlog. Triggers on: space king, game room, king, soldier, worker, dash attack, resources, prediction, reconciliation, Colyseus, lobby, HUD, backlog."
---

# Space King — Project Guide

Browser-based 2D platformer PvP: Phaser 4.3 client, Colyseus 0.18 server, shared
deterministic physics. Two teams (Blue/Gold), three roles (King/Soldier/Worker),
jetpack flight, downward dash-attack, and two win conditions.

Read these before large changes:

- `doc/current-state.md` — what the game does today.
- `doc/architecture.md` — packages, data flow, and invariants.
- `doc/tasks.md` — backlog, bugs, and tech debt.

## Commands

```bash
pnpm install
pnpm run build:shared     # required before dev/build that imports @space-king/shared
pnpm run dev              # server + client
pnpm test                 # Vitest
pnpm run type-check
pnpm run build
```

Do not start servers/processes in the background without user confirmation,
except the dev servers explicitly described in `AGENTS.md` for Playwright MCP
testing. Do not use `pkill`, `killall`, or SIGTERM on project processes.

## Non-negotiable invariants

1. **The server is authoritative.** Gameplay results, combat, scoring, and
   victory are decided in `MatchEngine`; client prediction is only for feel.
2. **Gameplay physics lives in `shared`.** Server and client must call the same
   `applyInput` / `stepPhysics` / `stepBody` from `packages/shared/src/physics.ts`.
   Do not use Phaser Arcade or Matter physics for game movement/collision.
3. **Roles come from `ROLE_CONFIG`.** Stats and capabilities (`canFly`,
   `canJump`, `canAttack`, `canCarry`) belong in
   `packages/shared/src/roles.ts`. Do not scatter role-name checks; use
   `decodeRole()` for values crossing the network.
4. **Keep `state.players` and the private `sessions` map paired.** Creating or
   removing one without the other breaks simulation, late join, or cleanup.
   Pending late joiners intentionally have a player row but no body/session
   until `confirmJoin` (or the next lobby reset).
5. **Physics changes require matching tests.** `physics.test.ts` and
   `roles.test.ts` are the safety net; add cases for new behavior.
6. **Clean up scenes.** Remove room listeners, input listeners, and tweens on
   `shutdown`; the Colyseus `room` outlives `GameScene`/`LobbyScene`.
7. **ESM on server/shared:** relative imports need `.js` (`./foo.js`). The
   client is bundled by Vite and is more forgiving.

## Skills

- **Phaser skills** (`.agents/skills/*`) target Phaser 4.3, which matches the
  project's installed version. Check the installed types before using optional
  or newer APIs.
- **`colyseus`** covers the 0.18 / Schema 5 APIs the server now uses (rooms,
  schema, SDK, reconnection, prediction). Load it before changing server
  messages or schema.
- **`pixel-art-sprites`** is the reference for sprite size, palette, silhouette,
  sprite-sheet layout, and animation review.

## Where to change what

| Change | Location |
|---|---|
| Balance, speeds, timers, hitbox sizes | `packages/shared/src/constants.ts` |
| Role stats/capabilities, King limit | `packages/shared/src/roles.ts` + `MatchEngine.command("selectRole")` |
| Body ↔ schema mirror/reset helpers | `packages/shared/src/playerBody.ts` |
| Movement, flight, jump, dash, collision | `packages/shared/src/physics.ts` |
| Map geometry, tiles, floor height | `packages/shared/src/map.ts` |
| Networked fields | `packages/shared/src/schema.ts` |
| Match phases, combat, resources, victory | `packages/server/src/rooms/match/MatchEngine.ts` |
| Colyseus adapter (messages, input buffer, metadata) | `packages/server/src/rooms/GameRoom.ts` |
| Client prediction / interpolation / HUD | `packages/client/src/scenes/GameScene.ts` |
| Lobby flow, team/role picker | `packages/client/src/scenes/LobbyScene.ts` |
| Animation choice / facing / hit flash | `packages/client/src/anims/animationDirector.ts` |
| Spritesheet definitions and keys | `packages/client/src/anims/characterAnims.ts` |
| Input bindings | `packages/client/src/input/InputManager.ts` |
| Settings/debug toggles | `packages/client/src/settings.ts` |
| Theme, typography, UI components | `packages/client/src/ui/` |

Resource spawn points live in `packages/shared/src/map.ts` (`RESOURCE_SPAWNS`).

## Adding a role (checklist)

1. Stats + capability flags in `constants.ts` and `ROLE_CONFIG`.
2. Role key validation/decoding in `roles.ts`.
3. Animation sheets and keys in `characterAnims.ts` (Worker has no own attack
   sheet; its attack key points at idle).
4. Lobby role button in `LobbyScene.ts`.
5. Rules text and `doc/current-state.md`.
6. Tests for capabilities and any special physics.

## Testing expectations

- Pure shared logic, `playerBody`, `animationDirector` and the headless
  `MatchEngine` are unit-tested. Add tests when changing match rules.
- `GameRoom` is a thin Colyseus adapter; keep new rules in `MatchEngine` so
  they stay testable without a room or browser.
- Manual check in the browser at `http://localhost:3000` for rendering/feel.

## Repo conventions

- pnpm only; TypeScript strict mode.
- Commit messages: lowercase, imperative, optional `area:` prefix (`client:`,
  `server:`, `shared:`, `docs:`, `tooling:`); no conventional-commit types and
  no ticket numbers.
- Keep commits focused and small.
- When finishing work, update the matching item in `doc/tasks.md` and commit
  the code and docs together in logical commits.

# Space King — Tasks

The working backlog. This replaces the old stage-based roadmap: stages are
kept only as a compressed "Done" record at the bottom.

## How to use this file

- Mark work in place: `[ ]` todo, `[~]` in progress, `[x]` done.
- Move completed items to **Done** (or just tick them and periodically prune).
- Keep one task per line, with a concrete acceptance criterion.
- Priority:
  - **P0** — blocks the next playable milestone or core fun.
  - **P1** — important, should land soon.
  - **P2** — quality-of-life, polish, infrastructure.
- IDs (`GAME-1`, `BUG-2`, …) are stable handles for commit messages and
  discussions.

---

## Now

- [ ] **GAME-1 · P0 — Combat playtest and balance pass**
  Play full matches with several people. Tune flight feel, dash duration/cooldown,
  hitbox reach, role speeds, and King/Worker risk-reward.
  _Done when:_ values in `constants.ts`/`roles.ts` are updated from observed
  play, and no role feels useless or mandatory.

- [ ] **GAME-2 · P0 — Decide the match length target**
  Current economic/military races can end very fast or stall. Pick a target
  duration (e.g. 3–6 minutes) and adjust thresholds, resource count, respawn,
  or map pressure to hit it.
  _Done when:_ stated target is documented and a normal match lands near it.

## Next

- [ ] **UI-1 · P1 — Full in-game HUD**
  Add team/role indicator, roster or alive count, respawn timer, and a clearer
  progress display for both win conditions.
  _Done when:_ a player can read their role, team, death timer, and both scores
  without opening any other screen.

- [ ] **NET-1 · P1 — Require ready to start**
  `startGame` currently starts regardless of `ready`. Gate it on all connected,
  non-pending players being ready (and show why the button is disabled).
  _Done when:_ a non-ready player blocks the countdown; feedback is visible.

- [ ] **AUDIO-1 · P1 — Core sound effects**
  Add footsteps, dash/attack, hit, death, resource pickup, delivery, countdown,
  and victory/defeat stingers.
  _Done when:_ the listed events are audible and the game is playable muted.

- [ ] **UI-2 · P1 — Rematch flow**
  The room auto-resets after five seconds. Add an explicit rematch/return
  choice for players who want to keep playing together.
  _Done when:_ a finished match can be restarted without leaving the room.

- [ ] **AUDIO-2 · P1 — Audio settings**
  Add master volume/mute to the settings screen, persisted like the other
  settings.
  _Done when:_ volume changes apply immediately and survive reload.

- [x] **TD-1 · P1 — Update the stale Testing section in `AGENTS.md`**
  It still claims there is no test framework. Document Vitest, `pnpm test`, the
  existing suites, and what is not covered.
  _Done when:_ `AGENTS.md` matches the repository.

## Later

- [ ] **NET-2 · P2 — Reconnect and resume**
  Allow a dropped client to rejoin its existing session/body within a grace
  window instead of losing the match.
  _Done when:_ a brief disconnect resumes in place with score and carry state.

- [ ] **GAME-3 · P2 — Level authoring via Tiled**
  Replace the hand-authored dock rectangles in `shared/src/map.ts` with a
  Tiled JSON import and a documented map pipeline.
  _Done when:_ a new map can be added without editing TypeScript.

- [ ] **GAME-4 · P2 — Match timer / sudden death**
  Add a visible match timer and a pressure mechanic (e.g. faster resource
  spawns or a shrinking safe area) so stalemates resolve.
  _Done when:_ every match reaches a result without manual intervention.

- [x] **UI-3 · P2 — Touch controls and phone layout**
  Translucent on-screen icon buttons (left/right, jump, dive) with multi-touch, tap latching,
  landscape-only rotate overlay, mobile viewport CSS and enlarged touch targets
  in menus, lobby and the room list.
  _Done when:_ a match can be played without a keyboard on a phone in landscape.

- [ ] **GAME-5 · P2 — Spectator / late-join polish**
  Spectator mode for eliminated or waiting players, and a clearer late-join
  experience during a running match.
  _Done when:_ a spectator sees live state without affecting the match.

- [ ] **DATA-1 · P2 — Accounts and match history**
  Persistent identity, stats, and recent-match results. Requires a datastore.
  _Done when:_ results survive a server restart and are visible to players.

## Bugs and tech debt

- [ ] **BOT-3 · P2 — Tune bot match pacing and Soldier behavior**
  Headless stats show fast pure-economic finishes (~30–45 s), long mixed
  matches up to ~4 minutes, and Soldiers never delivering (by design, to focus
  on fighting). Revisit role balance, resource contention and Soldier target
  selection once GAME-1/GAME-2 pick a target match length.
  _Done when:_ `pnpm run sim:bots -- --check` shows a healthy mix of match
  durations and no role is idle or over-dominant.

## Done

Compressed history. The previous stage-by-stage roadmap was removed in favor of
this file; full detail remains in git history.

- [x] **BOT-1 · P2 — Server-side bot brain** — synthetic server-owned players
  with King/Soldier/Worker AI, tile-grid flight A*, physics-simulated Worker
  platform graph, team resource claims, respawn and round reset; headless
  matches finish without human input.
- [x] **BOT-2 · P2 — "Add Bot" in the lobby** — per-team/lobby fill, targeted
  role add, bot-only removal and clear, deficit role order, one-King/capacity
  rules, human-join bot eviction, roster markers and metadata joinability.
- [x] **Foundation** — pnpm workspace, strict TypeScript, shared/server/client
  packages, Vite + Phaser 4 + Colyseus (now 0.18), README.
- [x] **Physics and multiplayer** — gravity, AABB tile collision, server
  authority, client snapshots, multi-layout keyboard support.
- [x] **Netcode** — shared deterministic physics, Colyseus 0.18 native input
  buffering (`defineInput`), fixed timestep, `Predict` reconciliation and
  remote lerp interpolation.
- [x] **TD-3 · Lobby layout** — paginated room browser, fixed roster columns, central role picker and countdown. Shared menu frame for rules, settings and lobby.
- [x] **Menu, lobby, match flow** — room list/create/join, team and role
  selection, ready flag, countdown, game over, auto-reset to lobby.
- [x] **Roles and combat redesign** — King/Soldier/Worker, universal jetpack
  flight, Worker ground jump, downward dash-attack with blade hitbox, one-hit
  kills, respawn, friendly fire off, one-hit-per-dash tracking.
- [x] **Win conditions** — military (3 King kills) and economic (3 deliveries),
  evaluated in parallel; winner and condition shown on the game-over screen.
- [x] **Resources** — fixed pool, Worker/King pickup, carry-follow, AABB base
  delivery, drop-on-death, no respawn.
- [x] **Late join** — pending state with team/role picker and explicit
  `confirmJoin`; pending players excluded from simulation and rendering.
- [x] **Visual cleanup** — removed superseded textures and checked that each of the 28 animation strips has a unique key and path.
- [x] **Art and animation** — six ImageGen pose sheets, 28 animation strips and frame grid checks. Retired the JS generator and legacy shell scripts.
- [x] **Orbital Shipyard** — four mirrored tiers, worker traversal tests and two team cargo terminals.
- [x] **Menu** — monochrome pixel poster, gold logo, shared controls, role cards, keyboard navigation and pointer tests.
- [x] **UI system** — bitmap font, typography scale, theme tokens, reusable
  components, restyled menu/lobby/settings/rules, FPS overlay, debug toggles.
- [x] **Deployment** — multi-stage Dockerfile, nginx static + proxy, host nginx
  TLS, docker compose, LAN access, production URL detection.
- [x] **Testing** — Vitest setup with physics, roles, animation-director, map,
  combat, resources, victory, phase-timer and sprite-sheet suites;
  Playwright E2E covers the menu and the predicted-movement match flow.
- [x] **Dependencies** — Phaser 4.3.0, Colyseus 0.18, Schema 5, Vite 8.4,
  Vitest 5, Express 5.3; build, type-check, tests, and a live room join pass.
- [x] **Bug fixes** — the rules screen no longer calls the King "tough", the
  meaningless 1 HP bar overlay was removed, and attack no longer burns its
  cooldown when pressed on the ground.
- [x] **Map data** — team spawns, base marker positions and resource spawn
  points moved into `shared/src/map.ts`; server and client read the same
  coordinates.
- [x] **GameRoom split** — input/session, combat, resources, victory and phase
  timers extracted to `rooms/match/*` with narrow interfaces.
- [x] **TD-5 · Headless MatchEngine** — all match lifecycle and rule transitions
  moved behind a headless `MatchEngine` interface with `GameRoom` as a thin
  Colyseus adapter; tests cover join/leave, ready/start, role limits, late
  join, King kills, military/economic victory, pickup/delivery and reset.
- [x] **BUG-1 · Shared player body contract** — `EntityBody` ↔ `PlayerSchema`
  sync and body resets live in `shared/src/playerBody.ts`; schema HP defaults
  derive from `ROLE_CONFIG`.
- [x] **CI** — GitHub Actions runs install, type-check, tests and the full build
  on every push/pull request, plus a Playwright E2E job.
- [x] **E2E tests** — Playwright uses pointer and keyboard input for menus,
  settings, room creation, ready, start and a two-player late join. Movement
  and attack checks compare predicted and server positions.
- [x] **Native prediction** — migrated to Colyseus 0.18 `defineInput` +
  `setFixedTimestep` on the server and `Predict` reconciler/lerp on the client;
  the custom input queue, ack field and snapshot buffers are gone.
- [x] **Documentation rewrite** — `current-state.md`, `architecture.md`, and
  this backlog replace the stale stage roadmap and sprite/physics notes.
- [x] **UI kit pilot** — pinned `phaser-pixui@0.3.1`, added `ui/pixui/`
  adapters preserving the procedural plates and web font, migrated
  `SettingsScene` to layout-driven panels, toggles, text and back button, and
  extracted the in-game HUD and game-over panel into a PixUI `HudScene`.

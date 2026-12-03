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

- [ ] **BUG-1 · P1 — Fix schema HP defaults**
  `PlayerSchema.hp`/`maxHp` default to `3`, inherited from the old HP system,
  while every current role has 1 HP. Align defaults with the actual design.
  _Done when:_ a fresh schema cannot report a value the game rules never use.

- [x] **TD-1 · P1 — Update the stale Testing section in `AGENTS.md`**
  It still claims there is no test framework. Document Vitest, `pnpm test`, the
  existing suites, and what is not covered.
  _Done when:_ `AGENTS.md` matches the repository.

## Later

- [ ] **BOT-1 · P2 — Server-side bot brain**
  Finite state machine: idle → patrol → chase → attack, plus resource
  collection for Worker bots. Must not fall into pits or get stuck on walls.
  _Done when:_ bots can finish a match without human input.

- [ ] **BOT-2 · P2 — "Add Bot" in the lobby**
  Lobby control to spawn a bot on the requesting team; bots count toward the
  team roster and can be removed.
  _Done when:_ a solo player can start a real match against bots.

- [ ] **NET-2 · P2 — Reconnect and resume**
  Allow a dropped client to rejoin its existing session/body within a grace
  window instead of losing the match.
  _Done when:_ a brief disconnect resumes in place with score and carry state.

- [ ] **GAME-3 · P2 — Level authoring via Tiled**
  Replace the hand-authored `LEVEL_RECTS` with a Tiled JSON import and a
  documented map pipeline.
  _Done when:_ a new map can be added without editing TypeScript.

- [ ] **GAME-4 · P2 — Match timer / sudden death**
  Add a visible match timer and a pressure mechanic (e.g. faster resource
  spawns or a shrinking safe area) so stalemates resolve.
  _Done when:_ every match reaches a result without manual intervention.

- [ ] **UI-3 · P2 — Touch and gamepad controls**
  Add on-screen controls for mobile and standard gamepad mapping.
  _Done when:_ a match can be played without a keyboard.

- [ ] **GAME-5 · P2 — Spectator / late-join polish**
  Spectator mode for eliminated or waiting players, and a clearer late-join
  experience during a running match.
  _Done when:_ a spectator sees live state without affecting the match.

- [ ] **DATA-1 · P2 — Accounts and match history**
  Persistent identity, stats, and recent-match results. Requires a datastore.
  _Done when:_ results survive a server restart and are visible to players.

## Bugs and tech debt

- [ ] **BUG-4 · P2 — Ground attack consumes cooldown without dashing**
  Pressing attack while standing on the floor sets `attackCooldown` but the same
  physics step clears `dashTimer` on ground contact, so no dive, no `attackSeq`,
  and no animation plays. Either allow a ground-start dive or skip the attack
  (and the cooldown) while grounded.
  _Done when:_ pressing attack on the floor has a visible, intentional result.

- [ ] **TD-3 · P2 — Refactor `LobbyScene` layout**
  The scene is ~500 lines with manual vertical layout math. Extract a roster
  column component and a small layout helper.
  _Done when:_ adding/removing a lobby control no longer requires recalculating
  every Y offset.

- [ ] **TD-5 · P2 — Server and integration tests**
  Add tests for phase transitions, ready/start, role limits, dash hits, King
  kills, resource pickup/delivery, victory, and reset. Consider a headless
  room harness.
  _Progress:_ combat, resources, victory and phase-timer rules now have unit
  tests; the remaining gap is a headless `GameRoom` harness for lifecycle,
  ready/start, pickup/delivery and reset.
  _Done when:_ `GameRoom`'s core rules are covered without a browser.

- [ ] **TD-7 · P2 — Document the asset regeneration pipeline**
  `scripts/build-spritesheets.sh` and `build-logo.sh` exist but the workflow
  (PixelLab source IDs, ImageMagick requirements, frame sizing) is not
  documented outside comments.
  _Done when:_ assets can be rebuilt from a clean checkout by following docs.

## Done

Compressed history. The previous stage-by-stage roadmap was removed in favor of
this file; full detail remains in git history.

- [x] **Foundation** — pnpm workspace, strict TypeScript, shared/server/client
  packages, Vite + Phaser 4 + Colyseus (now 0.18), README.
- [x] **Physics and multiplayer** — gravity, AABB tile collision, server
  authority, client snapshots, multi-layout keyboard support.
- [x] **Netcode** — shared deterministic physics, Colyseus 0.18 native input
  buffering (`defineInput`), fixed timestep, `Predict` reconciliation and
  remote lerp interpolation.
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
- [x] **Art and animation** — King/Soldier/Worker × both teams, five clips each,
  taller attack canvases, idempotent animation registration, pure
  `animationDirector` with tests.
- [x] **Map and rendering** — hand-authored symmetric arena, procedural
  tileset, native Phaser tilemap, decor and base markers.
- [x] **UI system** — bitmap font, typography scale, theme tokens, reusable
  components, restyled menu/lobby/settings/rules, FPS overlay, debug toggles.
- [x] **Deployment** — multi-stage Dockerfile, nginx static + proxy, host nginx
  TLS, docker compose, LAN access, production URL detection.
- [x] **Testing** — Vitest setup with physics, roles, animation-director, map,
  combat, resources, victory and phase-timer suites (60 tests).
- [x] **Dependencies** — Phaser 4.2.1, Colyseus 0.18, Schema 5, Vite 8.4,
  Vitest 5, Express 5.3; build, type-check, tests, and a live room join pass.
- [x] **Bug fixes** — the rules screen no longer calls the King "tough", and the
  meaningless 1 HP bar overlay was removed.
- [x] **Map data** — team spawns, base marker positions and resource spawn
  points moved into `shared/src/map.ts`; server and client read the same
  coordinates.
- [x] **GameRoom split** — input/session, combat, resources, victory and phase
  timers extracted to `rooms/match/*` with narrow interfaces.
- [x] **CI** — GitHub Actions runs install, type-check, tests and the full build
  on every push/pull request, plus a Playwright E2E job.
- [x] **E2E tests** — Playwright Test drives the canvas UI through the scene
  manager: menu/rules smoke test and a full room → ready → start → move →
  attack flow that asserts predicted and server positions agree.
- [x] **Native prediction** — migrated to Colyseus 0.18 `defineInput` +
  `setFixedTimestep` on the server and `Predict` reconciler/lerp on the client;
  the custom input queue, ack field and snapshot buffers are gone.
- [x] **Documentation rewrite** — `current-state.md`, `architecture.md`, and
  this backlog replace the stale stage roadmap and sprite/physics notes.

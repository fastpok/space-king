# Space King — Agent Rules

## Package Manager
- Use `pnpm` via corepack. Do not use `npm` or `yarn`.

## Running the Project
- `pnpm run build:shared` is required before dev, build, or type-check commands that import from `@space-king/shared`. Both server and client depend on it as `workspace:*` (tests import source directly and do not need it).
- All builds must pass TypeScript checks. TypeScript 7 with `strict: true`, `experimentalDecorators` required for Colyseus `@type` decorators.

## Key Commands
```bash
pnpm install              # install dependencies
pnpm run build:shared     # build shared types (first for dev/build/type-check)
pnpm run build            # build all packages (shared → server → client)
pnpm run type-check       # build shared, then type-check all packages via `-r` (recursive)
pnpm run check            # Biome lint + format check + import order
pnpm run lint             # Biome lint only
pnpm run format           # Biome format --write (fix formatting/import order)
pnpm test                 # run Vitest unit tests (no shared build needed)
pnpm run sim:bots         # headless bot-match statistics (builds shared first)
pnpm run sim:bots -- --check  # fail on timeout/stuck/lockstep/fill-order mismatch
pnpm run dev:server       # start Colyseus server with tsx watch
pnpm run dev:client       # start Vite dev server on port 3000
pnpm run dev              # start both concurrently (requires build:shared)
```

## Stack
- **Client**: TypeScript + Phaser 4.3 + Vite 8 + Colyseus SDK (`@colyseus/sdk` ^0.18.x) — entry `packages/client/index.html` → `src/main.ts`
- **Server**: TypeScript + Colyseus 0.18 (`@colyseus/core` ^0.18.x, `@colyseus/ws-transport`) + Express — entry `packages/server/src/index.ts`, run with `tsx watch`
- **Shared**: TypeScript types + Colyseus Schema (`@colyseus/schema` v5). Export barrel at `src/index.ts`.
- Workspace root has `concurrently` for running `dev:server` + `dev:client` together.
- `colyseus.js` (0.16.x) is deprecated/archived. Client uses `@colyseus/sdk`. Import: `import { Client } from "@colyseus/sdk"`.

## Build Artifacts
- All packages output to their own `dist/` directory.
- `pnpm-workspace.yaml` enables `allowBuilds` for `esbuild` and `msgpackr-extract` (native binaries needed by Vite/Colyseus).

## Testing
- Unit tests use **Vitest** (`pnpm test` from the repo root); suites live next to
  source as `*.test.ts` under `packages/*/src/`.
  - `packages/shared/src/physics.test.ts` — gravity, flight, jump, dash, collision
  - `packages/shared/src/roles.test.ts` — role decoding and capability flags
  - `packages/shared/src/map.test.ts` — team bases, spawns, resource symmetry
  - `packages/shared/src/playerBody.test.ts` — body/schema mirror, role stats, reset
  - `packages/server/src/rooms/match/MatchEngine.test.ts` — headless match lifecycle, victory, reset
  - `packages/server/src/rooms/match/*.test.ts` — combat, resources, victory, phase
  - `packages/server/src/rooms/match/bots/roster.test.ts` — deficit role selection and one-King rules
  - `packages/server/src/rooms/match/bots/navigation.test.ts` — flyer A* and Worker platform-graph reachability
  - `packages/server/src/rooms/match/bots/bots.test.ts` — bot lifecycle, limits, eviction, full matches and reset
  - `packages/server/src/rooms/match/bots/simulation.test.ts` — deterministic pure-4v4 simulation, fill-order equality, no stalls/lockstep
  - `packages/client/src/anims/animationDirector.test.ts` — animation priority/facing/hit flash
  - `packages/client/src/anims/spriteSheets.test.ts` — PNG grids match `characterAnims.ts`
  - `packages/client/src/input/touchInput.test.ts` — touch pointers, multi-touch, tap latches
- Type-check with `pnpm run type-check`; full build with `pnpm run build`.
- E2E tests use **Playwright Test** (`pnpm test:e2e`). `playwright.config.ts`
  starts the server and client automatically; suites live in `e2e/*.spec.ts`.
  - `e2e/bots.spec.ts` — lobby bot controls, human joining a bot-filled room, human + bot match
  - First run on a new machine: `pnpm exec playwright install chromium`
  - Reports: `pnpm run test:e2e:report`; artifacts in `test-results/`
  - On Alpine, set `PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium` (the config
    detects it automatically).
- Server match rules run headlessly through `MatchEngine` (`rooms/match/MatchEngine.ts`); `GameRoom` is a thin Colyseus adapter.
- Manual browser testing at `http://localhost:3000` for Phaser rendering.
- To test game logic server-side, write a throwaway Node.js script that imports `@space-king/shared` (first run `pnpm run build:shared`), or add a Vitest suite.
- **Playwright MCP** is configured locally via the gitignored `opencode.json`. Use it for browser-based testing when available:
  - Server: `pnpm run dev:server &>/tmp/server.log &`
  - Client: `pnpm run dev:client &>/tmp/client.log &`
  - Or both: `pnpm run dev &>/tmp/space-dev.log &`
- **Screenshots** from manual Playwright runs go to `screenshots/dev/`.

## Documentation
- `doc/current-state.md` — what the game does today, system by system.
- `doc/architecture.md` — packages, data flow, server/client loops, invariants.
- `doc/tasks.md` — backlog, bugs, tech debt; update it when finishing work.
- `doc/assets.md` — character artwork, frame invariants, factions.
- `doc/deploy.md`, `doc/commands.md` — deployment and command references.
- `doc/local/` — **local-only notes, gitignored** (deployment state, ports, Nginx Proxy Manager, router). See
  `doc/local/deploy-unraid.md`. Never
  commit this directory; shareable docs belong in `doc/`.

## Skills
- Skills live in `.agents/skills` (OpenCode discovers this directory natively).
  Reinstall with `npx skills add <source> --skill <name> --agent opencode --copy -y`.
- `.agents/skills/space-king` — project-specific rules and change map.
- Official Phaser 4 skills (`.agents/skills/*`) describe Phaser **4.3**, which matches the project's installed version. Check the installed types before using newer or optional APIs.
- `colyseus` — official Colyseus 0.18 / Schema 5 skill; use it before changing rooms, schema, or SDK calls.
- `pixel-art-sprites` — palette, silhouette, sprite-sheet, and animation review guidance.
- `playwright-cli` / `playwright-trace` / `playwright-component-testing` — installed with `npx playwright init-skills --loop agents`; browser automation, trace inspection, and component-test guidance.
- `improve-codebase-architecture` / `codebase-design` — Matt Pocock skills for architecture reviews and deep-module vocabulary (installed with `npx skills add mattpocock/skills`).
- `skills-lock.json` tracks installed skill sources; refresh with `npx skills update`.

## ESM Imports (Server & Shared)
- Node.js ESM requires `.js` extensions in relative imports. Always use `./foo.js` — never `./foo`.
- TypeScript understands `./foo.js` pointing to `./foo.ts` during compilation; the output matches.
- This applies to **server** (`packages/server/`) and **shared** (`packages/shared/`). Client is bundled by Vite — extensions optional there.


# Slayer King — Agent Rules

## Package Manager
- Use `pnpm` via corepack. Do not use `npm` or `yarn`.

## Running the Project
- **Do not run servers or processes in the background** without user confirmation.
- **Do not use `pkill`, `killall`, or SIGTERM** on project processes.
- `pnpm run build:shared` is required before any dev or build command that imports from `@slayer-king/shared`. Both server and client depend on it as `workspace:*`.
- All builds must pass TypeScript checks. TypeScript 7 with `strict: true`, `experimentalDecorators` required for Colyseus `@type` decorators.

## Key Commands
```bash
pnpm install              # install dependencies
pnpm run build:shared     # build shared types (must run first)
pnpm run build            # build all packages (shared → server → client)
pnpm run type-check       # type-check all packages via `-r` (recursive)
pnpm run dev:server       # start Colyseus server with tsx watch
pnpm run dev:client       # start Vite dev server on port 3000
pnpm run dev              # start both concurrently (requires build:shared)
```

## Stack
- **Client**: TypeScript + Phaser 4 + Vite 8 + Colyseus SDK (`@colyseus/sdk` ^0.17.x) — entry `packages/client/index.html` → `src/main.ts`
- **Server**: TypeScript + Colyseus 0.17 (`@colyseus/core` ^0.17.x, `@colyseus/ws-transport`) + Express — entry `packages/server/src/index.ts`, run with `tsx watch`
- **Shared**: TypeScript types + Colyseus Schema (`@colyseus/schema` v4). Export barrel at `src/index.ts`.
- Workspace root has `concurrently` for running `dev:server` + `dev:client` together.
- `colyseus.js` (0.16.x) is deprecated/archived. Client uses `@colyseus/sdk`. Import: `import { Client } from "@colyseus/sdk"`.

## Build Artifacts
- All packages output to their own `dist/` directory.
- `pnpm-workspace.yaml` enables `allowBuilds` for `esbuild` and `msgpackr-extract` (native binaries needed by Vite/Colyseus).

## Testing
- No test framework is configured yet. There are no unit, integration, or e2e tests.
- Manual browser testing at `http://localhost:3000` for Phaser rendering.
- To test game logic server-side, write a throwaway Node.js script that imports `@slayer-king/shared` (first run `pnpm run build:shared`).
- **Playwright MCP** is configured in `opencode.json`. Use it for browser-based testing:
  - Server: `pnpm run dev:server &>/tmp/server.log &`
  - Client: `pnpm run dev:client &>/tmp/client.log &`
  - Or both: `pnpm run dev &>/tmp/slayer-dev.log &`
- **Screenshots** from Playwright go to `screenshots/dev/`.

## ESM Imports (Server & Shared)
- Node.js ESM requires `.js` extensions in relative imports. Always use `./foo.js` — never `./foo`.
- TypeScript understands `./foo.js` pointing to `./foo.ts` during compilation; the output matchs.
- This applies to **server** (`packages/server/`) and **shared** (`packages/shared/`). Client is bundled by Vite — extensions optional there.

## Git
- Write commits in English.
- Keep commits focused and small.
- **Never commit or push without explicit user confirmation.** Ask the user before each commit/push.

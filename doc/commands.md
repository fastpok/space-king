# Useful Commands

## Stop servers
```bash
fuser -k 2567/tcp 2>/dev/null; fuser -k 3000/tcp 2>/dev/null
```

## Start servers
```bash
pnpm run dev:server &
pnpm run dev:client &
```

## Start both (concurrently)
```bash
pnpm run dev &
```

## Type-check all packages
```bash
pnpm run type-check
```

## Run unit tests
```bash
pnpm test
```

## Regenerate character sprites
```bash
pnpm run sprites:generate

# narrow to one role/team/animation while tuning the art
node scripts/sprites/generate.mjs --role soldier --team blue --anim idle
```
Previews land in `screenshots/dev/` (gitignored). The pipeline is documented in
[`doc/assets.md`](assets.md).

## Run E2E tests
```bash
pnpm test:e2e          # Playwright starts server + client automatically
pnpm test:e2e:ui       # interactive UI mode
pnpm test:e2e:report   # open the last HTML report

# one-time browser install on a new machine
pnpm exec playwright install chromium
```

On Alpine, the Playwright-managed Chromium does not run; install the system
package and the config will use it:
```bash
sudo apk add chromium
```

## Skills
```bash
npx skills list       # installed project skills
npx skills update     # refresh from skills-lock.json sources

# install into .agents/skills
npx skills add <owner/repo> --skill <name> --agent opencode --copy -y
```

## Build shared (required before server/client build or dev)
```bash
pnpm run build:shared
```

## Build all
```bash
pnpm run build
```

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

## Lint / format (Biome)
```bash
pnpm run check         # lint + format check + import order (CI)
pnpm run lint          # lint only
pnpm run format        # format and sort imports in place
pnpm run format:check  # check formatting only
```

## Run unit tests
```bash
pnpm test
```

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

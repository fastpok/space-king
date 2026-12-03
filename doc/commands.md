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

## Build shared (required before server/client build or dev)
```bash
pnpm run build:shared
```

## Build all
```bash
pnpm run build
```

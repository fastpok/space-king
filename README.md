# Space King

This is an attempt to build a game similar to Killer Queen with the help of an LLM.

Browser-based 2D platformer PvP game with multiplayer. Two teams fight on a symmetrical arena, each choosing between a King, Soldiers and Workers.

## Tech Stack

- **Client**: TypeScript + Phaser 4
- **Server**: TypeScript + Colyseus
- **Shared**: TypeScript types, physics, and constants used by both

## Quick Start

```bash
pnpm install
pnpm run build:shared
pnpm dev
```

## Docs

- [Current state](./doc/current-state.md) — what the game does today, system by system.
- [Architecture](./doc/architecture.md) — packages, data flow, server/client loops, and invariants.
- [Tasks](./doc/tasks.md) — backlog, bugs, and tech debt.
- [Deploy](./doc/deploy.md) — Docker, nginx, and LAN setup.
- [Commands](./doc/commands.md) — common development commands.

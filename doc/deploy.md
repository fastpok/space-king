# Slayer King — Deployment Guide

## Architecture

```
Browser → https://slayer-king.fastpok.ru
              │
        ┌─────▼──────┐
        │   nginx     │  ports 80/443 (public)
        │  container   │
        └──┬──────┬───┘
           │      │
  static   │      │  proxy: WS + /rooms
  files    │      │  → http://server:2567
           │  ┌───▼────────┐
           │  │  server    │  internal docker network only
           │  │ container  │  port 2567 not exposed
           │  └────────────┘
           │
  /usr/share/nginx/html/
  (Vite build: client/dist/)
```

- **nginx container** — serves client SPA (`client/dist/`), proxies WebSocket connections and `/rooms` endpoint to server.
- **server container** — Colyseus + Express, authoritative game logic. Internal only, no public port.

The client auto-detects the WebSocket URL from `window.location` (`BootScene.ts`). No hardcoded URLs in production.

## Dockerfile

Multi-stage build:

| Stage | Base image | Purpose |
|---|---|---|
| `builder` | `node:22-alpine` | `pnpm install` + `pnpm run build` (shared → server → client) |
| `server` | `node:22-alpine` | Production deps only + `packages/server/dist/` + `packages/shared/dist/` |
| `nginx` | `nginx:alpine` | `packages/client/dist/` → `/usr/share/nginx/html/` + `nginx.conf` |

## docker-compose.yml

```yaml
services:
  server:    # internal, no public port
  nginx:     # ports 80:80 (and 443 after certbot)
```

Both restart `unless-stopped`, nginx `depends_on` server.

## nginx.conf

- `/rooms` → proxy_pass `http://server:2567`
- `/` — if WebSocket upgrade header present → proxy to server; otherwise serve static files via `try_files`
- HTTPS setup: after certbot, add `listen 443 ssl`, cert paths, redirect 80→443 (instructions in config comments)

## BootScene — URL resolution

```ts
const isLocalhost = location.hostname === "localhost";
const url = isLocalhost
  ? "ws://localhost:2567"
  : `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}`;
```

- Dev: `ws://localhost:2567`
- Prod: `wss://slayer-king.fastpok.ru`

## Deploy

### First time

```bash
# On VPS
git clone <repo-url> /app/slayer-king
cd /app/slayer-king

# DNS: A-record slayer-king.fastpok.ru → VPS IP (done once in DNS panel)

# HTTPS (once)
certbot certonly --standalone -d slayer-king.fastpok.ru

# Add to docker-compose.yml:
#   nginx volumes: ["/etc/letsencrypt:/etc/letsencrypt:ro"]
#   nginx ports: ["80:80", "443:443"]

# Uncomment SSL section in nginx.conf (listen 443, cert paths, 80→443 redirect)

docker compose up -d --build
```

### Update

```bash
cd /app/slayer-king
git pull && docker compose up -d --build
```

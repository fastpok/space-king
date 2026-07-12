# Slayer King — Deployment Guide

## Architecture

```
Browser → https://<domain>
              │
        ┌─────▼──────────────────┐
        │  host nginx             │  SSL termination (certbot)
        │  proxy → 127.0.0.1:8080 │  WebSocket upgrade passthrough
        └──────┬──────────────────┘
               │
        ┌──────▼─────────────────┐
        │  docker nginx :8080     │  SPA static files
        │  static + WS + API     │  proxy /rooms, /matchmake, WS → server:2567
        └──────┬─────────────────┘
               │ → http://server:2567
        ┌──────▼──────┐
        │  server      │  Colyseus game server (internal)
        └─────────────┘
```

SSL terminates at host nginx. Docker nginx handles port 80 (mapped to host 8080) — no SSL inside containers, no cert volumes.

If host port 443 is already in use, use a different port (e.g. 18443) and update `BootScene.ts` accordingly.

## Docker

### Dockerfile

Multi-stage build:

| Stage     | Base image       | Purpose                           |
| --------- | ---------------- | --------------------------------- |
| `builder` | `node:22-alpine` | `pnpm install` + `pnpm run build` |
| `server`  | `node:22-alpine` | Production deps + `dist/`         |
| `nginx`   | `nginx:alpine`   | Client `dist/` + `nginx.conf`     |

### docker-compose.yml

- **server** — internal, no public ports
- **nginx** — `8080:80`, depends_on server

### nginx.conf (in container)

- `/rooms` → proxy_pass `http://server:2567` (room list API)
- `/matchmake` → proxy_pass `http://server:2567` (Colyseus SDK matchmaking)
- `/` — proxy headers at location level; `if ($http_upgrade)` triggers `proxy_pass` for WebSocket, otherwise `try_files` serves static
  - **Important**: `proxy_http_version` and `proxy_set_header` must be at `location` level, not inside `if` block (nginx rejects them there)

## Host nginx

Host nginx must:
1. Terminate SSL with a valid certificate (certbot).
2. Proxy all traffic (HTTP + WebSocket) to `127.0.0.1:8080` — Docker nginx.
3. Pass through WebSocket upgrade headers via `$http_upgrade` → `$connection_upgrade` map.

Minimal server block:

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}

server {
    server_name <your-domain>;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    listen <port> ssl;
    ssl_certificate     /etc/letsencrypt/live/<your-domain>/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/<your-domain>/privkey.pem;
}
```

## HTTPS

Get a certificate with certbot:

```bash
sudo certbot --nginx -d <your-domain>
```

Add the WebSocket proxy directives to the generated config (see Host nginx section above).

## Deploy

### First time

```bash
git clone <repo-url> ~/slayer-king
cd ~/slayer-king

# HTTPS (one-time)
sudo certbot --nginx -d <your-domain>
# Add proxy_pass + WebSocket upgrade to generated config

docker compose up -d --build
```

### Update

```bash
cd ~/slayer-king
git pull && docker compose up -d --build
```

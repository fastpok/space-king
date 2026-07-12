# Slayer King — Deployment Guide

## Architecture

```
Browser → https://slayer-king.fastpok.ru:18443
              │
        ┌─────▼──────────────────┐
        │  host nginx (VPS)       │  SSL termination, certbot
        │  listen 18443 ssl       │  (443 in use by xray)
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

## Docker

### Dockerfile

Multi-stage build:

| Stage | Base image | Purpose |
|---|---|---|
| `builder` | `node:22-alpine` | `pnpm install` + `pnpm run build` |
| `server` | `node:22-alpine` | Production deps + `dist/` |
| `nginx` | `nginx:alpine` | Client `dist/` + `nginx.conf` |

### docker-compose.yml

- **server** — internal, no public ports
- **nginx** — `8080:80`, depends_on server

### nginx.conf (in container)

- `/rooms` → proxy_pass `http://server:2567` (room list API)
- `/matchmake` → proxy_pass `http://server:2567` (Colyseus SDK matchmaking)
- `/` — proxy headers at location level; `if ($http_upgrade)` triggers `proxy_pass` for WebSocket, otherwise `try_files` serves static
  - **Important**: `proxy_http_version` and `proxy_set_header` must be at `location` level, not inside `if` block (nginx rejects them there)

## Host nginx

Config lives in `/etc/nginx/sites-available/slayer-king.fastpok.ru` (created by certbot, WebSocket proxy added manually).

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    '' close;
}

server {
    server_name slayer-king.fastpok.ru;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }

    listen 18443 ssl; # managed by Certbot (443 in use by xray)
    ssl_certificate /etc/letsencrypt/live/slayer-king.fastpok.ru/fullchain.pem; # managed by Certbot
    ssl_certificate_key /etc/letsencrypt/live/slayer-king.fastpok.ru/privkey.pem; # managed by Certbot
    include /etc/letsencrypt/options-ssl-nginx.conf; # managed by Certbot
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem; # managed by Certbot
}

server {
    if ($host = slayer-king.fastpok.ru) {
        return 301 https://$host$request_uri;
    }

    listen 80;
    server_name slayer-king.fastpok.ru;
    return 404; # managed by Certbot
}
```

## HTTPS

Certbot created a separate certificate for the subdomain:

```bash
sudo certbot --nginx -d slayer-king.fastpok.ru
```

Certificate: `/etc/letsencrypt/live/slayer-king.fastpok.ru/`

Auto-renewal via cron: `0 0,12 * * * ... certbot renew -q`

## Deploy

### First time

```bash
git clone <repo-url> /app/slayer-king
cd ~/slayer-king

# HTTPS via certbot (one-time)
sudo certbot --nginx -d slayer-king.fastpok.ru

# Add proxy_pass + WebSocket upgrade to the generated config
# (see Host nginx section above)

docker compose up -d --build
```

### Update

```bash
cd ~/slayer-king
git pull && docker compose up -d --build
```

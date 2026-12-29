# Space King — Deployment Guide

## Architecture

```
Browser                          VPS
──────                          ───
         HTTPS + WSS
        ──────────────→  host nginx
        over <port>      (SSL termination)
                              │
                        proxy to 127.0.0.1:8080
                        (HTTP + WebSocket)
                              │
                              ▼
                         docker nginx
                         (container, 8080:80)
                              │
                     ┌────────┼────────┐
                     ▼        ▼        ▼
                /            /matchmake  WebSocket
              (SPA)         (API)      upgrade
                │            │          │
              static      proxy to     proxy to
              files       server:2567  server:2567
                              │
                              ▼
                         Colyseus server
                         (container, internal)
```

## How it works

### client → server connection

`BootScene.ts` builds the WebSocket URL from `window.location`:

- **dev** → `ws://${location.hostname}:2567` (direct to Colyseus; works for localhost and LAN hosts)
- **prod** → `ws(s)://${location.host}` — same host and port as the page, uses WSS because the page is loaded over HTTPS

`Client` is constructed with that URL in `BootScene`, but the WebSocket connection is only opened when the lobby creates or joins a room; connection failures appear there as `Connection failed`. `location.host` includes the port automatically when it's non-standard (e.g. `domain:18443`), so no port is hardcoded anywhere.

Server API calls (`/rooms`, `/matchmake`) use relative URLs — same origin, no CORS needed in either dev or prod.

### host nginx

Terminates SSL. Proxies ALL traffic (HTTP + WebSocket) to Docker nginx on `127.0.0.1:8080`. Passes through WebSocket `Upgrade` and `Connection` headers.

SSL certificate managed by certbot. If port 443 is already in use on the host, pick another port — `BootScene.ts` will adapt automatically via `location.host`.

### docker compose

Two containers:

- **server** — Colyseus game server on port 2567, no public ports exposed
- **nginx** — port `8080:80`, serves static client build and proxies API/WS to server

### docker nginx (nginx.conf)

| Path | Action |
|------|--------|
| `/rooms` | proxy to `server:2567` — room list API |
| `/matchmake` | proxy to `server:2567` — Colyseus SDK matchmaking |
| `/` (WebSocket upgrade) | proxy to `server:2567` — game connection |
| `/` (normal request) | serve static files (`try_files`) |

`proxy_http_version` and `proxy_set_header` sit at `location` level, not inside `if ($http_upgrade)` block — nginx rejects them there.

### Dockerfile

Multi-stage build:
1. `builder` — `pnpm install` + `pnpm run build` (shared → server → client)
2. `server` — production deps + `dist/`
3. `nginx` — client `dist/` + `nginx.conf`

## Deploy

### First time

```bash
git clone <repo-url> ~/space-king
cd ~/space-king

# Get SSL cert
sudo certbot --nginx -d <your-domain>
# Add proxy_pass + WebSocket upgrade to the generated host nginx config

docker compose up -d --build
```

### Update

```bash
cd ~/space-king
git pull && docker compose up -d --build
```

## Local network (dev container on Unraid)

When the repo lives inside an Unraid Docker container (e.g. `linuxserver/openssh-server`), publish two ports on that container and keep the host/container numbers identical:

| Purpose | Host port | Container port | Protocol |
|---------|-----------|----------------|----------|
| Vite dev client | 3000 | 3000 | TCP |
| Colyseus game server | 2567 | 2567 | TCP |

Then run `pnpm run build:shared && pnpm run dev` and open `http://<UNRAID_IP>:3000` from another machine. The dev client dials `ws://<hostname>:2567` directly, so port 2567 must be reachable too; Vite's `/rooms` proxy is not enough for the WebSocket. Vite is configured with `host: true`, and Colyseus binds `0.0.0.0` by default.

Without touching the Unraid template, an SSH tunnel works as well:

```bash
ssh -L 3000:127.0.0.1:3000 -L 2567:127.0.0.1:2567 <user>@<UNRAID_IP>
# then open http://localhost:3000
```

For a production-like single-port setup, build the `docker-compose.yml` stack with Unraid's Compose Manager on the host and publish only `8080` (nginx serves the client and proxies WebSockets to the server).

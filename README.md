# BRUTALCHAT // Containerized Full-Stack Real-Time Chat

Full-stack Neo-Brutalist real-time chat application (React + Vite + Nginx, Node.js + Express + Socket.IO, MongoDB) packaged with Docker Compose so it can be deployed anywhere and accessed from any device.

## Architecture

- **`client` (Nginx on container port `8080`, host port `${APP_PORT:-8090}`)**: Serves the production React/Vite bundle and reverse-proxies `/api/` and `/socket.io/` (WebSockets + long-polling) to `server:5000` on the same origin. Because the frontend uses relative URLs, it works from any domain, IP address, or device without rebuilding.
- **`server` (Node.js 20 on internal port `5000`)**: Express REST API + Socket.IO real-time server. Not exposed directly on the host; reachable only through `client`.
- **`mongo` (MongoDB 7)**: Persists data in the `mongo_data` Docker volume on the internal bridge network (`neochat_internal`), not exposed to the host.
- **`tunnel` (optional `cloudflared`, profile `tunnel`)**: Exposes `client:8080` over a public HTTPS (`wss://`) URL with zero router configuration.

## Quick Start (Local, LAN, or VPS)

1. Create `.env` from `.env.example` and set a strong `JWT_SECRET`:

   ```bash
   cp .env.example .env
   ```

   Generate a secret:

   - **Linux / macOS**: `openssl rand -hex 32`
   - **PowerShell**: `-join ((1..32) | ForEach-Object { '{0:x2}' -f (Get-Random -Maximum 256) })`

2. Build and start the stack:

   ```bash
   docker compose up -d --build
   ```

3. Open the app from any device:
   - Local machine: `http://localhost:8090`
   - Same Wi-Fi / LAN (phones, tablets, other laptops): `http://<HOST_LAN_IP>:8090`
   - Cloud VPS / public server: `http://<SERVER_IP>:8090` (or `https://your-domain.com` behind your TLS proxy)

## Instant Global Access from Any Device (HTTPS Tunnel)

To share the app with anyone in the world without port forwarding or DNS setup:

```bash
docker compose --profile tunnel up -d --build
docker compose logs tunnel
```

Look for the generated `https://*.trycloudflare.com` URL in the `tunnel` logs and open it from any device worldwide.

## Security Notes

- `client` and `server` run as non-root users (`nginx` and `node`) with `no-new-privileges:true` and all Linux capabilities dropped (`cap_drop: [ALL]`).
- `.env` files are excluded from Docker build contexts via `.dockerignore` and never baked into images.
- `server` and `mongo` are isolated on `neochat_internal` and not bound to host ports.
- Reverse-proxy `trust proxy` and same-host CORS validation allow legitimate users on any domain/tunnel while blocking cross-origin requests from untrusted origins.

## Local Development & Tests

```bash
# Copy env templates first:
#   server/.env.example -> server/.env (set MONGODB_URI and JWT_SECRET)
#   client/.env.example -> client/.env
npm --prefix server run dev
npm --prefix client run dev

# Run automated test suites & production build:
npm --prefix server test
npm --prefix client test
npm --prefix client run build
```

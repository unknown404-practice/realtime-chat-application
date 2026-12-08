<p align="center">
  <img src="client/public/logo.jpg" alt="BRUTALCHAT Logo" width="160" />
</p>

<h1 align="center">BRUTALCHAT // Real-Time Chat Application</h1>

<p align="center">
  A full-stack Neo-Brutalist real-time messaging platform built with React, Vite, Node.js, Express, Socket.IO, MongoDB, Cloudinary, and Docker Compose.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/License-MIT-DFFF00?style=flat-square&labelColor=171717" alt="MIT License" />
  <img src="https://img.shields.io/badge/Node.js-20%2B-3155E7?style=flat-square&labelColor=171717" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/React-19-C8B7FF?style=flat-square&labelColor=171717" alt="React 19" />
  <img src="https://img.shields.io/badge/Docker-Compose-FF6555?style=flat-square&labelColor=171717" alt="Docker Compose" />
</p>

---

## Live Deployment

| Service | Platform | URL |
|---|---|---|
| **Frontend App** | Vercel | [https://realtime-chat-application-mu-nine.vercel.app](https://realtime-chat-application-mu-nine.vercel.app) |
| **Backend API & Socket.IO** | Render | [https://realtime-chat-application-inc2.onrender.com](https://realtime-chat-application-inc2.onrender.com) |
| **API Health Check** | Render | [https://realtime-chat-application-inc2.onrender.com/api/health](https://realtime-chat-application-inc2.onrender.com/api/health) |

---

## Table of Contents

- [Landing Page Preview](#landing-page-preview)
- [Features](#features)
- [System Architecture](#system-architecture)
- [Folder Structure](#folder-structure)
- [Tech Stack](#tech-stack)
- [Quick Start (Docker Compose)](#quick-start-docker-compose)
- [Local Development Setup](#local-development-setup)
- [Environment Variables](#environment-variables)
- [Testing & Verification](#testing--verification)
- [Documentation](#documentation)
- [License](#license)
- [Author](#author)

---

## Landing Page Preview

![BRUTALCHAT Landing Page](docs/assets/landing-page.png)

---

## Features

- **Authentication & Security:** JWT-based registration, login, and protected routes with `bcryptjs` password hashing, `helmet` security headers, rate limiting, and strict CORS validation.
- **Direct & Group Conversations:** User search, concurrency-safe 1:1 find-or-create chats (preventing duplicates), and group creation with admin-only member addition.
- **Real-Time Messaging (Socket.IO):** Authenticated WebSocket handshakes, authorized room joins (`conv:<id>`), and save-first-then-emit message delivery.
- **Presence, Typing & Unread Counts:** Multi-socket online/offline presence tracking, scoped typing indicators with timeout and disconnect cleanup, and durable MongoDB `readStates` for unread badges.
- **Image Sharing & Lightbox:** Multer memory upload with MIME + magic-byte signature validation, Cloudinary cloud storage, local preview, and a full-screen lightbox viewer on click.
- **Cross-Device Chat & Group Deletion:** Press-and-hold (500ms) on mobile/touch or trash action on desktop/tablet with confirmation modal, Cloudinary asset cleanup, and live `conversation:deleted` sync across all devices.
- **Responsive Neo-Brutalist UI:** Verified across mobile (`360x800`, `390x844`, `412x915`), tablet (`768x1024`, `1024x768`), and desktop (`1366x768`, `1440x900`, `1920x1080`) viewports, plus PWA manifest support.

---

## System Architecture

```mermaid
flowchart TB
    User["Desktop / Tablet / Mobile Browser"] -->|"HTTPS (Optional)"| Tunnel["Cloudflare Tunnel (cloudflared)"]
    User -->|"HTTP / WebSocket :8090"| Nginx["Nginx Reverse Proxy (client:8080)"]
    Tunnel -->|"http://client:8080"| Nginx

    Nginx -->|"Static SPA (/)"| React["React 19 + Vite Bundle"]
    Nginx -->|"/api/* (REST)"| Express["Express API Server (server:5000)"]
    Nginx -->|"/socket.io/* (WS Upgrade)"| SocketIO["Socket.IO Server (server:5000)"]

    Express --> Auth["JWT Auth & Rate Limiter"]
    SocketIO --> SocketAuth["Socket JWT Handshake & PresenceStore"]

    Auth --> Services["Conversation / Message / Upload Services"]
    SocketAuth --> Services

    Services -->|"Mongoose Models"| Mongo["MongoDB (mongo:27017 or Atlas)"]
    Services -->|"Multer + Magic-Byte Check"| Cloudinary["Cloudinary Image CDN"]
```

---

## Folder Structure

```text
NEO-BRUTALIST CHAT APPLICATION/
├── .github/
│   └── workflows/
│       └── ci.yml                      # GitHub Actions CI (server tests, client tests/build, Docker build)
├── client/
│   ├── public/
│   │   ├── logo.jpg                    # BRUTALCHAT app logo & PWA icon
│   │   └── manifest.webmanifest        # PWA manifest for mobile installation
│   ├── src/
│   │   ├── api/
│   │   │   ├── chatApi.js              # Typed REST endpoint wrappers
│   │   │   └── client.js               # Centralized Axios instance & JWT interceptor
│   │   ├── components/
│   │   │   ├── Avatar.jsx              # Initials avatar with online status dot
│   │   │   ├── ChatWindow.css
│   │   │   ├── ChatWindow.jsx          # Paginated history, composer, image lightbox, header actions
│   │   │   ├── ConversationList.css
│   │   │   ├── ConversationList.jsx    # Sidebar, long-press delete, unread badges, live status
│   │   │   ├── DeleteConversationModal.jsx
│   │   │   ├── GroupModal.jsx          # Group creation & admin member management
│   │   │   ├── Modal.css
│   │   │   └── UserSearchModal.jsx     # User discovery & 1:1 chat launcher
│   │   ├── context/
│   │   │   ├── AuthContext.jsx         # Session & JWT state
│   │   │   ├── ChatContext.jsx         # Conversations, messages, typing, delete & reconnect sync
│   │   │   └── SocketContext.jsx       # Single shared Socket.IO connection & presence state
│   │   ├── pages/
│   │   │   ├── AuthPage.css
│   │   │   ├── AuthPage.jsx            # Neo-Brutalist landing & login/register screens
│   │   │   ├── ChatShell.css
│   │   │   └── ChatShell.jsx           # Responsive 3-tier shell (mobile / tablet / desktop)
│   │   ├── styles/
│   │   │   ├── global.css
│   │   │   └── tokens.css              # Centralized Neo-Brutalist CSS custom properties
│   │   ├── test/
│   │   │   ├── App.test.jsx
│   │   │   ├── ChatContext.delete.test.jsx
│   │   │   ├── DeleteConversation.test.jsx
│   │   │   └── setup.js
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── index.html
│   ├── nginx.conf
│   ├── package.json
│   ├── vercel.json
│   └── vite.config.js
├── docs/
│   ├── assets/
│   │   └── landing-page.png            # Landing page screenshot
│   ├── API_CONTRACT.md
│   ├── ARCHITECTURE.md
│   ├── IMPLEMENTATION_PLAN.md
│   ├── REPOSITORY_RECONNAISSANCE.md
│   ├── REQUIREMENT_TRACEABILITY.md
│   └── SOCKET_EVENT_CONTRACT.md
├── server/
│   ├── src/
│   │   ├── config/
│   │   │   ├── cloudinary.js
│   │   │   ├── cors.js
│   │   │   ├── db.js
│   │   │   └── env.js
│   │   ├── middleware/
│   │   │   ├── auth.js
│   │   │   ├── errorHandler.js
│   │   │   └── upload.js
│   │   ├── models/
│   │   │   ├── Conversation.js
│   │   │   ├── Message.js
│   │   │   └── User.js
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── conversations.js
│   │   │   ├── health.js
│   │   │   └── users.js
│   │   ├── services/
│   │   │   ├── conversationService.js
│   │   │   ├── messageService.js
│   │   │   └── uploadService.js
│   │   ├── socket/
│   │   │   ├── index.js
│   │   │   └── presenceStore.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── cors-proxy.test.js
│   │   ├── e2e.workflow.test.js
│   │   ├── module1.auth.test.js
│   │   ├── module2.conversations.test.js
│   │   ├── module3.socket.test.js
│   │   ├── module4.presence.test.js
│   │   ├── module5.groups-upload.test.js
│   │   ├── module6.delete-conversation.test.js
│   │   └── setup.js
│   ├── .dockerignore
│   ├── .env.example
│   ├── Dockerfile
│   ├── package.json
│   └── vitest.config.js
├── .env.example
├── .gitignore
├── docker-compose.yml
├── LICENSE
├── README.md
└── render.yaml
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 6, React Router 7, Axios, Socket.IO Client, Lucide Icons, CSS Custom Properties |
| **Backend** | Node.js 20+, Express 4, Socket.IO 4, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, Express Rate Limit |
| **Database & Media** | MongoDB 7 / MongoDB Atlas, Multer, Cloudinary |
| **Infrastructure & CI** | Docker, Docker Compose, Nginx 1.27, Cloudflare Tunnel (`cloudflared`), GitHub Actions, Render, Vercel |
| **Testing** | Vitest, Supertest, MongoDB Memory Server, React Testing Library, jsdom |

---

## Quick Start (Docker Compose)

1. Copy the root environment template and set a strong `JWT_SECRET` (plus optional `CLOUDINARY_*` keys):

   ```bash
   cp .env.example .env
   ```

2. Build and start the containers (`mongo`, `server`, `client`):

   ```bash
   docker compose up -d --build
   ```

3. Open **`http://localhost:8090`** in your browser.

4. *(Optional)* Expose globally over HTTPS from any phone, tablet, or computer:

   ```bash
   docker compose --profile tunnel up -d --build
   docker compose logs tunnel
   ```

---

## Local Development Setup

```bash
# 1. Install dependencies
npm --prefix server install
npm --prefix client install

# 2. Configure environment files
cp server/.env.example server/.env   # Set MONGODB_URI and JWT_SECRET
cp client/.env.example client/.env

# 3. Start backend (port 5000) and frontend (port 5173) in separate terminals
npm --prefix server run dev
npm --prefix client run dev
```

---

## Environment Variables

| Variable | Scope | Description |
|---|---|---|
| `APP_PORT` | Docker | Host port mapped to Nginx (`8090` default) |
| `PORT` | Server | Express + Socket.IO port (`5000` default) |
| `MONGODB_URI` | Server / Docker | MongoDB connection string |
| `JWT_SECRET` | Server / Docker | Secret key for signing JWTs |
| `JWT_EXPIRES_IN` | Server / Docker | Token expiration (`7d` default) |
| `CLIENT_ORIGIN` | Server / Docker | Allowed frontend origins (comma-separated) |
| `ALLOW_SAME_ORIGIN` | Server / Docker | Allow same-host reverse-proxy requests (`true` in Docker, opt-in) |
| `TRUST_PROXY` | Server / Docker | Express `trust proxy` hop count (`1` behind Nginx/Render) |
| `REDIS_URL` | Server / Docker | Optional Redis URL for multi-instance Socket.IO adapter |
| `CLOUDINARY_CLOUD_NAME` | Server / Docker | Cloudinary cloud name for image uploads |
| `CLOUDINARY_API_KEY` | Server / Docker | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Server / Docker | Cloudinary API secret |
| `VITE_API_URL` | Client | Backend API base URL (empty string for same-origin proxy) |
| `VITE_SOCKET_URL` | Client | Socket.IO server URL (empty string for same-origin proxy) |

---

## Testing & Verification

```bash
# Backend lint, integration, Socket.IO & E2E tests (9 files, 33 tests)
npm --prefix server run lint
npm --prefix server test

# Frontend lint, component & context tests (7 files, 23 tests)
npm --prefix client run lint
npm --prefix client test

# Production bundle build
npm --prefix client run build
```

---

## Documentation

- [Architecture Overview](docs/ARCHITECTURE.md)
- [REST API Contract](docs/API_CONTRACT.md)
- [Socket.IO Event Contract](docs/SOCKET_EVENT_CONTRACT.md)
- [Requirement Traceability Matrix](docs/REQUIREMENT_TRACEABILITY.md)

---

## License

This project is licensed under the [MIT License](LICENSE).

---

## Author

**Ranadeep Saha**

- **Email:** [ranadeep2021saha@gmail.com](mailto:ranadeep2021saha@gmail.com)
- **LinkedIn:** [www.linkedin.com/in/ranadeep-saha-a03296404](https://www.linkedin.com/in/ranadeep-saha-a03296404)

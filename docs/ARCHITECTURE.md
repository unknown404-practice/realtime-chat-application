# Architecture Document

**Status:** Implemented & Verified

## 1. High-Level System Flow

### REST Path
`React/Vite Client (Axios + AuthContext)` -> `Express HTTP Server (X-Request-Id + Structured Logger)` -> `CORS & Helmet Middleware` -> `Auth Middleware (JWT + tokenVersion)` -> `Route / Controller` -> `Service Layer` -> `Mongoose Models` -> `MongoDB`

### Real-Time Socket.IO Path
`React Socket.IO Client` -> `Shared Node HTTP Server` -> `Socket.IO Auth Middleware (JWT + tokenVersion)` -> `Authorized Room (conv:<id>) & Personal Room (user:<id>)` -> `Rate-Limited Message / Presence / Typing Handlers` -> `Shared Message Service -> MongoDB` -> `Room / Co-Member Broadcast`

### Image Upload Path
`React Composer (File Picker + Preview)` -> `POST /api/conversations/:conversationId/messages/image (multipart/form-data)` -> `JWT Auth & Upload Rate Limiter` -> `Conversation Membership & Text Length Check` -> `Multer 2.x Memory Storage (MIME + Size + Full Magic-Byte Check)` -> `Cloudinary Upload Service (with rollback on DB error)` -> `Message Persistence (MongoDB)` -> `Socket.IO Broadcast`

## 2. Monorepo Structure

```text
/
├── client/                  # React 19 + Vite 6 frontend
│   ├── src/
│   │   ├── api/             # Centralized Axios instance (401 interceptor) & API modules
│   │   ├── components/      # Neo-Brutalist UI, ErrorBoundary, Modal & chat components
│   │   ├── context/         # AuthContext, ChatContext (optimistic outbox), SocketContext
│   │   ├── hooks/           # Custom hooks
│   │   ├── pages/           # AuthPage, ChatShell
│   │   ├── styles/          # Design tokens (tokens.css) & global styles
│   │   └── test/            # Vitest + React Testing Library specs
│   ├── eslint.config.js
│   ├── nginx.conf
│   ├── package.json
│   ├── vite.config.js
│   └── vercel.json          # SPA rewrite rules for Vercel
├── server/                  # Node.js + Express + Socket.IO backend
│   ├── src/
│   │   ├── config/          # env, cors, db, cloudinary
│   │   ├── middleware/      # auth, errorHandler, upload
│   │   ├── models/          # User, Conversation, Message, ReadState
│   │   ├── routes/          # auth, users, conversations, health
│   │   ├── services/        # authService, conversationService, messageService, uploadService
│   │   ├── socket/          # index.js, presenceStore.js, typingTracker.js
│   │   ├── utils/           # logger.js, errors.js
│   │   ├── app.js           # Express app factory
│   │   └── server.js        # HTTP + Socket.IO server lifecycle & idempotent shutdown
│   ├── tests/               # Vitest + Supertest + MongoDB Memory Server tests
│   ├── eslint.config.js
│   ├── .env.example
│   └── package.json
├── docs/                    # Architecture, contracts, traceability
└── render.yaml              # Render web service blueprint
```

## 3. Data Model Summary

- **User:** `name` (indexed), `email` (unique, normalized lowercase), `passwordHash` (bcrypt, `select: false`), `tokenVersion` (`Number`, default `0`), `avatarColor` / `initials`, `timestamps`.
- **Conversation:** `type` (`'direct' | 'group'`), `name` (for groups), `members` (`[ObjectId]` ref User), `directKey` (sparse unique canonical key `minId:maxId` for 1:1 deduplication), `admin` (`ObjectId` ref User, for groups), `lastMessage` (`ObjectId` ref Message), `lastActivityAt` (`Date`), `timestamps`.
- **ReadState:** `conversation` (`ObjectId` ref Conversation), `user` (`ObjectId` ref User), `lastReadAt` (`Date`), unique compound index `{ conversation: 1, user: 1 }` for atomic `$max` upserts and batched `Message.aggregate` unread counts.
- **Message:** `conversation` (`ObjectId` ref Conversation, indexed), `sender` (`ObjectId` ref User), `text` (`String`, trimmed, max 2000 chars), `image` (`{ url, publicId, width, height, format }` optional), `replyTo` (`ObjectId` ref Message, optional), `editedAt` (`Date`), `deletedAt` (`Date`), `createdAt` / `updatedAt`.

## 4. Scaling & Topology Note

Presence tracking (`userId -> Set<socketId>`) defaults to an in-memory store for single-instance deployments. When `REDIS_URL` is configured, Socket.IO attaches `@socket.io/redis-adapter` for multi-instance pub/sub fan-out.

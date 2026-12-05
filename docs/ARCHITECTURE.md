# Architecture Document (Target Design)

**Status:** Pre-Implementation Target Architecture (Greenfield Repository)

## 1. High-Level System Flow

### REST Path
`React/Vite Client (Axios + AuthContext)` -> `Express HTTP Server` -> `CORS & JSON Middleware` -> `Auth Middleware (JWT)` -> `Route / Controller` -> `Service Layer` -> `Mongoose Models` -> `MongoDB`

### Real-Time Socket.io Path
`React Socket.io Client` -> `Shared Node HTTP Server` -> `Socket.io Auth Middleware (JWT Handshake)` -> `Authorized Conversation Room (conv:<id>)` -> `Message / Presence / Typing Handlers` -> `Shared Message Service -> MongoDB` -> `Room / User Broadcast`

### Image Upload Path
`React Composer (File Picker + Preview)` -> `POST /api/messages/upload (multipart/form-data)` -> `JWT Auth Middleware` -> `Conversation Membership Check` -> `Multer Memory Storage (MIME + Size + Magic-Byte Check)` -> `Cloudinary Upload Service` -> `Message Persistence (MongoDB)` -> `Socket.io Broadcast`

## 2. Planned Monorepo Structure

```text
/
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── api/             # Centralized Axios instance & API modules
│   │   ├── components/      # Neo-Brutalist UI & chat components
│   │   ├── context/         # AuthContext, ChatContext, SocketContext
│   │   ├── hooks/           # Custom hooks (useViewport, useTyping, etc.)
│   │   ├── pages/           # Login, Register, ChatShell
│   │   └── styles/          # Design tokens (tokens.css) & global styles
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   └── vercel.json          # SPA rewrite rules for Vercel
├── server/                  # Node.js + Express + Socket.io backend
│   ├── src/
│   │   ├── config/          # env, db, cloudinary
│   │   ├── middleware/      # auth, errorHandler, upload, validate
│   │   ├── models/          # User, Conversation, Message
│   │   ├── routes/          # auth, users, conversations, messages, health
│   │   ├── services/        # authService, conversationService, messageService, uploadService
│   │   ├── socket/          # index.js, presenceStore.js, handlers
│   │   ├── app.js           # Express app factory
│   │   └── server.js        # HTTP + Socket.io server lifecycle & graceful shutdown
│   ├── tests/               # Node/Vitest/Supertest integration & socket tests
│   ├── .env.example
│   └── package.json
├── docs/                    # Architecture, contracts, traceability, plans
└── render.yaml              # Render web service blueprint
```

## 3. Data Model Summary

- **User:** `name`, `email` (unique, normalized lowercase), `passwordHash` (bcrypt, `select: false`), `avatarColor` / `initials`, `timestamps`.
- **Conversation:** `type` (`'direct' | 'group'`), `name` (for groups), `members` (`[ObjectId]` ref User), `directKey` (sparse unique canonical key `minId:maxId` for 1:1 deduplication), `admin` (`ObjectId` ref User, for groups), `lastMessage` (`ObjectId` ref Message), `lastActivityAt` (`Date`), `readStates` (`[{ userId, lastReadAt }]`), `timestamps`.
- **Message:** `conversation` (`ObjectId` ref Conversation, indexed), `sender` (`ObjectId` ref User), `text` (`String`, trimmed, max 2000 chars), `image` (`{ url, publicId, width, height, format }` optional), `createdAt` / `updatedAt`.

## 4. Scaling & Topology Note

Presence tracking (`userId -> Set<socketId>`) will use an in-memory store suitable for a single Render Node.js instance. Multi-instance horizontal scaling would require a Redis Socket.io adapter and shared presence store, which is out of scope for the single-instance deployment target.

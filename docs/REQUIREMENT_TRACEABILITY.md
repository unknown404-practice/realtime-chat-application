# Requirement Traceability Matrix

| Task ID | Module | Requirement | Target Files / Services | Status | Test / Evidence | Blocker |
|---|---|---|---|---|---|---|
| AUTH-01 | M1 | Client & server projects setup | `client/`, `server/` | VERIFIED | `server/tests/module1.auth.test.js`, `client` build | none |
| AUTH-02 | M1 | User, Conversation, Message Mongoose models | `server/src/models/*` | VERIFIED | `server/tests/module1.auth.test.js` | none |
| AUTH-03 | M1 | User registration with bcrypt & JWT | `server/src/routes/auth.js` | VERIFIED | `server/tests/module1.auth.test.js` | none |
| AUTH-04 | M1 | Login & protected `/api/auth/me` route | `server/src/middleware/auth.js` | VERIFIED | `server/tests/module1.auth.test.js` | none |
| DM-01 | M2 | User search (`GET /api/users`) | `server/src/routes/users.js` | VERIFIED | `server/tests/module2.conversations.test.js` | none |
| DM-02 | M2 | Find-or-create 1:1 conversation (no duplicates) | `server/src/routes/conversations.js` | VERIFIED | `server/tests/module2.conversations.test.js` | none |
| MSG-01 | M2 | REST message send & paginated history | `server/src/routes/conversations.js`, `messageService.js` | VERIFIED | `server/tests/module2.conversations.test.js` | none |
| RT-01 | M3 | Authenticated Socket.io handshake | `server/src/socket/index.js` | VERIFIED | `server/tests/module3.socket.test.js` | none |
| RT-02 | M3 | Authorized conversation room join/leave | `server/src/socket/index.js` | VERIFIED | `server/tests/module3.socket.test.js` | none |
| RT-03 | M3 | Save-first, then emit live messaging | `server/src/services/messageService.js`, `socket/index.js` | VERIFIED | `server/tests/module3.socket.test.js` | none |
| PRES-01 | M4 | Multi-socket online/offline presence | `server/src/socket/presenceStore.js` | VERIFIED | `server/tests/module4.presence.test.js` | none |
| TYP-01 | M4 | Scoped typing indicators with timeout | `server/src/socket/index.js`, `ChatWindow.jsx` | VERIFIED | `server/tests/module4.presence.test.js` | none |
| UNREAD-01 | M4 | Durable read state & unread counts | `ReadState` model, `POST .../read` | VERIFIED | `server/tests/module4.presence.test.js` | none |
| GROUP-01 | M5 | Create group conversation | `POST /api/conversations/group` | VERIFIED | `server/tests/module5.groups-upload.test.js` | none |
| GROUP-02 | M5 | Admin-only add/remove/rename; any member can leave/send | `PATCH .../conversations/:id`, `POST/DELETE .../members` | VERIFIED | `server/tests/module5.groups-upload.test.js` | none |
| IMG-01 | M5 | Multer + Cloudinary image upload & rendering | `server/src/middleware/upload.js`, `uploadService.js` | VERIFIED | Server validation, mocked Cloudinary tests, and live `res.cloudinary.com` upload verified | none |
| MSG-02 | P5 | Reply, edit, soft-delete messages & optimistic outbox | `messageService.js`, `ChatContext.jsx`, `ChatWindow.jsx` | VERIFIED | `server/tests/phase5.messages.test.js`, `client/src/test/Phase5Features.test.jsx` | none |
| UI-01 | UI | Neo-Brutalist design system & all screens | `client/src/styles/*`, `client/src/components/*` | VERIFIED | `client/src/test/App.test.jsx`, `client/src/test/DeleteConversation.test.jsx`, `vite build` | none |
| RWD-01 | UI | Responsive Android, tablet & desktop viewports | `client/src/pages/ChatShell.css`, `ChatWindow.css`, `ConversationList.css` | VERIFIED | Browser subagent verified all 8 viewports (`360x800` to `1920x1080`) on `http://localhost:8090` with zero overflow | none |
| DEP-01 | M5 | Vercel, Render, `.env.example` deployment config | `render.yaml`, `client/vercel.json`, `.env.example` | VERIFIED | Live Render (`realtime-chat-application-inc2.onrender.com/api/health` 200 OK, `db: connected`) + Vercel (`realtime-chat-application-mu-nine.vercel.app` 200 OK, CORS verified) | none |

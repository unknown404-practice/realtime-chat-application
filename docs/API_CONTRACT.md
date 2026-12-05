# API Contract (Target Specification)

**Status:** Target Contract (to be verified against implemented Express routes in Modules 1–5)  
**Base URL:** `/api`  
**Auth Header:** `Authorization: Bearer <jwt>`

## 1. Health
- `GET /api/health` — Public. Returns `{ status: "ok", db: "connected" | "disconnected", timestamp }`.

## 2. Authentication (Module 1)
- `POST /api/auth/register` — Public. Body: `{ name, email, password }`. Returns `201 { token, user: { _id, name, email, createdAt } }`. Errors: `400` validation, `409` duplicate email.
- `POST /api/auth/login` — Public. Body: `{ email, password }`. Returns `200 { token, user: { _id, name, email, createdAt } }`. Errors: `400` validation, `401` invalid credentials.
- `GET /api/auth/me` — Protected. Returns `200 { user: { _id, name, email, createdAt } }`. Errors: `401` missing/invalid/expired token.

## 3. User Discovery (Module 2)
- `GET /api/users?q=<search>` — Protected. Searches `name` or `email` (case-insensitive, max 50 chars, limit 20), excludes current user. Returns `200 { users: [{ _id, name, email }] }`.

## 4. Conversations & Groups (Modules 2, 4, 5)
- `GET /api/conversations` — Protected. Lists user's conversations sorted by `lastActivityAt` desc, populated with `members`, `admin`, `lastMessage`, and server-computed `unreadCount` for current user.
- `POST /api/conversations/direct` — Protected. Body: `{ targetUserId }`. Find-or-create 1:1 conversation using canonical `directKey`. Returns `200` (existing) or `201` (created) `{ conversation }`. Errors: `400` self-chat/invalid ID, `404` target not found.
- `GET /api/conversations/:conversationId` — Protected (Member only). Returns `200 { conversation }`. Errors: `403` non-member, `404` not found.
- `POST /api/conversations/group` — Protected (Module 5). Body: `{ name, memberIds: string[] }`. Creator becomes `admin` and is included in `members`. Requires >= 2 other members (3 total) or >= 2 total members (validated). Returns `201 { conversation }`.
- `POST /api/conversations/:conversationId/members` — Protected (Group Admin only, Module 5). Body: `{ memberIds: string[] }`. Adds new members to group. Returns `200 { conversation }`. Errors: `403` non-admin, `400` not a group / invalid IDs.
- `POST /api/conversations/:conversationId/read` — Protected (Member only, Module 4). Updates current user's `lastReadAt` in `readStates`. Returns `200 { conversationId, lastReadAt, unreadCount: 0 }`.

## 5. Messages & Image Upload (Modules 2, 5)
- `GET /api/conversations/:conversationId/messages?before=<cursor>&limit=30` — Protected (Member only). Returns `{ messages, hasMore, nextCursor }` ordered chronologically ascending within the page, fetching older messages before cursor `(createdAt, _id)`.
- `POST /api/conversations/:conversationId/messages` — Protected (Member only). Body: `{ text }`. Persists message, updates `lastMessage`/`lastActivityAt`, emits `message:new` to room `conv:<id>` and `conversation:updated` to member user rooms. Returns `201 { message }`.
- `POST /api/conversations/:conversationId/messages/image` — Protected (Member only, Module 5). `multipart/form-data` with `image` file field + optional `text` caption. Validates MIME + magic bytes + size (<= 5 MB), uploads to Cloudinary, persists message, broadcasts via Socket.io. Returns `201 { message }`.

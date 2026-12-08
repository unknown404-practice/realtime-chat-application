# API Contract

**Status:** Implemented & Verified  
**Base URL:** `/api`  
**Auth Header:** `Authorization: Bearer <jwt>`  
**Correlation Header:** Every response includes `X-Request-Id` (echoed from request `X-Request-Id` or generated UUID).

## 1. Health
- `GET /api/health` — Public. Returns `200 { status: "ok", db: "connected", timestamp }` when MongoDB is ready, or `503 { status: "degraded", db: "disconnected", timestamp }` when disconnected.
- `GET /api/health/live` — Public. Liveness probe returning `200 { status: "ok", timestamp }`.

## 2. Authentication
- `POST /api/auth/register` — Public. Body: `{ name, email, password }`. Returns `201 { token, user: { _id, name, email, createdAt } }`. Errors: `400` validation, `409` duplicate email.
- `POST /api/auth/login` — Public. Body: `{ email, password }`. Returns `200 { token, user: { _id, name, email, createdAt } }`. Errors: `400` validation, `401` invalid credentials.
- `GET /api/auth/me` — Protected. Validates JWT, `exp`, and `tokenVersion`. Returns `200 { user: { _id, name, email, createdAt } }`. Errors: `401` missing/invalid/expired/revoked token.

## 3. User Discovery
- `GET /api/users?q=<search>` — Protected (rate-limited). Searches `name` or `email` (case-insensitive, max 50 chars, limit 20), excludes current user. Returns `200 { users: [{ _id, name, email }] }`.

## 4. Conversations & Groups
- `GET /api/conversations` — Protected. Lists user's conversations sorted by `lastActivityAt` desc, populated with `members`, `admin`, `lastMessage`, and server-computed `unreadCount` from `ReadState`.
- `POST /api/conversations/direct` — Protected. Body: `{ targetUserId }`. Find-or-create 1:1 conversation using canonical `directKey`. Emits `conversation:created` to members when created. Returns `200` (existing) or `201` (created) `{ conversation }`. Errors: `400` self-chat/invalid ID, `404` target not found.
- `GET /api/conversations/:conversationId` — Protected (Member only). Returns `200 { conversation }`. Errors: `403` non-member, `404` not found.
- `POST /api/conversations/group` — Protected. Body: `{ name, memberIds: string[] }`. Creator becomes `admin` and is included in `members`. Requires >= 2 other members (3 total). Returns `201 { conversation }`.
- `PATCH /api/conversations/:conversationId` — Protected (Group Admin only). Body: `{ name }`. Renames group and emits `conversation:updated` to members. Returns `200 { conversation }`.
- `POST /api/conversations/:conversationId/members` — Protected (Group Admin only). Body: `{ memberIds: string[] }`. Adds new members to group, emits `conversation:created` to newly added users and `conversation:updated` (without `unreadCount`) to existing members. Returns `200 { conversation }`.
- `DELETE /api/conversations/:conversationId/members/:userId` — Protected (Group Admin removes target member, or any member leaves self). Promotes next member if admin leaves, or deletes group if no members remain. Removes target sockets from `conv:<id>` room and emits `conversation:deleted` / `conversation:updated`. Returns `200`.
- `DELETE /api/conversations/:conversationId` — Protected (DM member or Group Admin). Atomically deletes conversation, messages, `ReadState` entries, and Cloudinary assets; emits `conversation:deleted` to members. Returns `200 { conversationId, deleted: true }`.
- `POST /api/conversations/:conversationId/read` — Protected (Member only). Atomically upserts `ReadState.lastReadAt` (`$max`) and emits `conversation:read` to `user:<id>`. Returns `200 { conversationId, lastReadAt, unreadCount: 0 }`.

## 5. Messages & Image Upload
- `GET /api/conversations/:conversationId/messages?before=<cursor>&limit=30` — Protected (Member only). Returns `{ messages, hasMore, nextCursor }` ordered chronologically ascending within the page, fetching older messages before cursor `(createdAt, _id)` with `replyTo` populated.
- `POST /api/conversations/:conversationId/messages` — Protected (Member only). Body: `{ text, replyTo?, clientTempId? }`. Persists message, updates `lastMessage`/`lastActivityAt`, clears typing, emits `message:new` to `conv:<id>` and `conversation:updated` to member user rooms. Returns `201 { message }`.
- `PATCH /api/conversations/:conversationId/messages/:messageId` — Protected (Sender only). Body: `{ text }`. Edits a non-deleted message, sets `editedAt`, emits `message:updated` to `conv:<id>`. Returns `200 { message }`. Errors: `403` non-sender, `400` empty/too-long/already-deleted.
- `DELETE /api/conversations/:conversationId/messages/:messageId` — Protected (Sender or Group Admin). Soft-deletes message (`deletedAt`, clears text/image, deletes Cloudinary asset if present), emits `message:deleted` to `conv:<id>`. Returns `200 { message }`.
- `POST /api/conversations/:conversationId/messages/image` — Protected (Member only, upload rate-limited). `multipart/form-data` with `image` file field + optional `text` caption (<= 2000 chars, validated before upload). Validates MIME + magic bytes (JPEG/PNG/GIF/WebP) + size (<= `MAX_UPLOAD_BYTES`), uploads to Cloudinary (`503` if unconfigured), rolls back Cloudinary asset if DB persistence fails, broadcasts via Socket.IO. Returns `201 { message }`.

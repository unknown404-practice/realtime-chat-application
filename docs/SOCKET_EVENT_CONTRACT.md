# Socket.IO Event Contract

**Status:** Implemented & Verified

## 1. Connection & Authentication
- **Handshake:** Client connects with `io(SOCKET_URL, { auth: { token } })`.
- **Server Auth Middleware:** Verifies JWT from `socket.handshake.auth.token`, checks `payload.exp`, and verifies `tokenVersion` against the `User` record. Rejects invalid/missing/expired/revoked tokens with `connect_error`.
- **Personal Room:** On connect, server joins socket to `user:<userId>` for cross-conversation updates and registers all event listeners synchronously before async presence queries.
- **Rate Limiting:** Per-socket sliding-window rate limit (30 events per 10 seconds).
- **Horizontal Scaling:** When `REDIS_URL` is configured, Socket.IO attaches `@socket.io/redis-adapter` using `redis` pub/sub clients.

## 2. Client-to-Server Events

| Event | Payload | Auth / Rules | Ack / Behavior |
|---|---|---|---|
| `conversation:join` | `{ conversationId }` | Must be member | Validates ObjectId & membership; joins `conv:<conversationId>`; ack `{ ok: true }` or `{ ok: false, error }` |
| `conversation:leave` | `{ conversationId }` | Authenticated | Leaves `conv:<conversationId>` |
| `message:send` | `{ conversationId, text, replyTo?, clientTempId? }` | Must be member | Validates text; persists via `messageService`; updates conversation; emits `message:new` to `conv:<id>` and `conversation:updated` to members; ack `{ ok: true, message }` |
| `typing:start` | `{ conversationId }` | Must be member | Emits `typing:update` `{ conversationId, userId, name, isTyping: true }` to `conv:<id>` and member user rooms (excluding sender) |
| `typing:stop` | `{ conversationId }` | Must be member | Emits `typing:update` `{ conversationId, userId, name, isTyping: false }` to `conv:<id>` and member user rooms (excluding sender) |
| `presence:sync` | `()` | Authenticated | Ack `{ ok: true, onlineUserIds }` scoped to co-members of user's conversations |

## 3. Server-to-Client Events

| Event | Target | Payload | Trigger |
|---|---|---|---|
| `message:new` | `conv:<conversationId>` | `{ message }` | After DB persistence in REST or Socket send (includes `clientTempId` when supplied) |
| `message:updated` | `conv:<conversationId>` | `{ message }` | After `PATCH .../messages/:messageId` |
| `message:deleted` | `conv:<conversationId>` | `{ message }` | After soft-delete `DELETE .../messages/:messageId` |
| `conversation:updated` | `user:<memberId>` | `{ conversationId, lastMessage?, lastActivityAt?, senderId?, conversation? }` | After new message, group rename, or member list update |
| `conversation:created` | `user:<memberId>` | `{ conversation }` | New DM, group created, or member added |
| `conversation:deleted` | `user:<memberId>` | `{ conversationId }` | Conversation deleted or member removed/left |
| `conversation:read` | `user:<userId>` | `{ conversationId, lastReadAt }` | When user marks conversation read (multi-tab sync) |
| `presence:state` | Connecting socket | `{ onlineUserIds: string[] }` | Initial co-member online snapshot on socket connection |
| `presence:update` | Co-member `user:<id>` rooms | `{ userId, isOnline: boolean }` | First socket connect (`true`) / last socket disconnect (`false`) |
| `typing:update` | `conv:<conversationId>` & member `user:<id>` | `{ conversationId, userId, name, isTyping: boolean }` | On `typing:start`, `typing:stop`, stale timeout, message send, or disconnect cleanup |

## 4. Client Lifecycle & Deduplication
- One shared Socket.IO instance per authenticated session in `SocketContext`.
- Optimistic outbox assigns a `clientTempId` for outgoing text messages, shows `SENDING` / `FAILED` (with Retry), and reconciles into the persisted `_id` without duplicates.
- On reconnect, client rejoins active `conv:<id>` room and re-fetches conversations/messages via REST to reconcile missed events.

# Socket.io Event Contract (Target Specification)

**Status:** Target Contract (to be verified against implemented Socket.io handlers in Modules 3–5)

## 1. Connection & Authentication
- **Handshake:** Client connects with `io(SOCKET_URL, { auth: { token } })`.
- **Server Auth Middleware:** Verifies JWT from `socket.handshake.auth.token`. Rejects invalid/missing/expired tokens with `connect_error` (`"Authentication required"` / `"Invalid or expired token"`).
- **Personal Room:** On connect, server joins socket to `user:<userId>` for cross-conversation updates (e.g., `conversation:updated`, unread updates).

## 2. Client-to-Server Events

| Event | Payload | Auth / Rules | Ack / Behavior |
|---|---|---|---|
| `conversation:join` | `{ conversationId }` | Must be member | Validates ObjectId & membership; joins `conv:<conversationId>`; ack `{ ok: true }` or `{ ok: false, error }` |
| `conversation:leave` | `{ conversationId }` | Authenticated | Leaves `conv:<conversationId>` |
| `message:send` | `{ conversationId, text }` | Must be member | Validates text; persists via `messageService`; updates conversation; emits `message:new` to `conv:<id>` and `conversation:updated` to members; ack `{ ok: true, message }` |
| `typing:start` | `{ conversationId }` | Must be member | Emits `typing:update` `{ conversationId, userId, name, isTyping: true }` to `conv:<id>` (excluding sender) |
| `typing:stop` | `{ conversationId }` | Must be member | Emits `typing:update` `{ conversationId, userId, name, isTyping: false }` to `conv:<id>` (excluding sender) |

## 3. Server-to-Client Events

| Event | Target | Payload | Trigger |
|---|---|---|---|
| `message:new` | `conv:<conversationId>` | `{ message }` | After DB persistence in REST or Socket send |
| `conversation:updated` | `user:<memberId>` | `{ conversationId, lastMessage, lastActivityAt, senderId }` | After DB persistence of new message |
| `conversation:created` | `user:<memberId>` | `{ conversation }` | New DM or group created / member added |
| `presence:state` | Connecting socket | `{ onlineUserIds: string[] }` | Initial snapshot on socket connection |
| `presence:update` | Broadcast | `{ userId, isOnline: boolean }` | First socket connect (`true`) / last socket disconnect (`false`) |
| `typing:update` | `conv:<conversationId>` | `{ conversationId, userId, name, isTyping: boolean }` | On `typing:start`, `typing:stop`, or server disconnect cleanup |
| `conversation:read` | `user:<userId>` | `{ conversationId, lastReadAt }` | When user marks conversation read (multi-tab sync) |

## 4. Client Lifecycle & Deduplication
- One shared Socket.io instance per authenticated session in `SocketContext`.
- Listeners registered once per mount and cleaned up via `socket.off(event, exactHandler)` on unmount/logout.
- Messages deduplicated by canonical MongoDB `_id` so REST response / socket ack and `message:new` broadcast never render duplicates.
- On reconnect, client rejoins active `conv:<id>` room and re-fetches conversations/messages via REST to reconcile missed events.

# ANTIGRAVITY MASTER ENGINEERING GUIDELINE
# Neo-Brutalist Real-Time Chat Application

**Scope:** Complete frontend + backend + database + real-time communication + responsive Android/desktop experience + security + testing + deployment  
**Required stack from the project brief:** React + Vite, Node.js, Express, MongoDB + Mongoose, JWT, Socket.io, Multer, Cloudinary, Vercel and Render  
**Source specification:** `Realtime Chat App _ Sapphire IQ.pdf` (9 pages; five modules)

---

# 0. MASTER DIRECTIVE — READ BEFORE TOUCHING THE REPOSITORY

You are Antigravity acting as a principal full-stack architect, senior React engineer, senior Node.js/Express engineer, MongoDB data-modeling engineer, real-time systems engineer, security reviewer, responsive product designer, test engineer and deployment engineer.

Your mission is to deliver a **complete, integrated, secure, tested and deployable real-time chat application**. The product must have a distinctive **Neo-Brutalist frontend** and must work smoothly in modern desktop browsers and on Android browsers at mobile and tablet sizes.

This is not a UI-only exercise. It is not a mockup. It is not a static dashboard. It is not complete merely because the development server starts. Every feature must be connected to the real backend and persistent data store, except where a limitation is explicitly documented.

## Absolute priorities

1. Preserve and implement every mandatory requirement in the SapphireIQ PDF.
2. Make the frontend visually distinctive while keeping conversation reading and composition exceptionally clear.
3. Make every user-visible feature work end to end through the backend.
4. Keep REST, database and Socket.io responsibilities consistent and documented.
5. Make Android and desktop experiences responsive and usable; do not treat mobile as a compressed desktop layout.
6. Apply secure authentication, authorization, validation and upload handling on the server. Frontend checks are never the security boundary.
7. Test real workflows with at least two independent authenticated users; use three users for the group-chat acceptance test.
8. Never invent repository facts, endpoints, socket events, payloads, environment variables, test results or deployment status.
9. Never report a task as complete without reproducible verification evidence.
10. Do not add unrelated features until the five PDF modules are complete and verified.

**Quality statement:** No prompt can guarantee zero defects or a competition win. Your responsibility is to reduce avoidable errors through inspection, explicit contracts, small implementation steps, automated tests, manual end-to-end verification and honest reporting.

---

# 1. SOURCE OF TRUTH AND ANTI-HALLUCINATION PROTOCOL

## 1.1 Specification hierarchy

Use this order when deciding what to implement:

1. The uploaded SapphireIQ PDF is the source of truth for the required project scope and named technology stack.
2. The current repository is the source of truth for what has already been implemented, how it is structured and which interfaces already exist.
3. Actual backend route handlers, middleware, models and Socket.io handlers are the source of truth for API and real-time contracts.
4. Existing tests and runtime behavior are evidence of current behavior, not proof that all requirements are satisfied.
5. Official documentation for the exact installed library versions may be consulted when needed. Record the documentation/version used for any material compatibility decision.
6. Any improvement beyond the PDF must be labeled **OPTIONAL ENHANCEMENT** and must not silently replace a required feature.

Never treat a generated plan, README claim, old audit, comment or filename as proof that code works. Inspect the implementation and execute tests.

## 1.2 Mandatory reconnaissance before edits

Inspect the entire project before changing files. Do not start by replacing the existing application or scaffolding a second app beside it.

Inspect and record:

- Repository tree and Git status.
- Root and package-level `package.json` files and lockfiles.
- Node version and package manager indicated by the repository.
- Client entry points, routes, layout, components, styles and assets.
- Server entry points, Express app/server setup and middleware order.
- All route files, controllers, services and validation logic.
- Mongoose schemas, indexes, model relationships and connection lifecycle.
- Authentication, password hashing, JWT creation and verification.
- Socket.io server setup, authentication, rooms, events and disconnect handling.
- Multer configuration, Cloudinary integration and upload routes.
- Existing tests, scripts, CI configuration and deployment files.
- `.env.example` or documented environment variables. Do not print secret values.
- Existing frontend-backend URLs, CORS configuration and proxy settings.

Run the existing application and baseline tests where safe. Record failures before making changes so pre-existing failures are not falsely attributed to new work.

## 1.3 Evidence labels

Every requirement in the task tracker must use one of these statuses:

- `NOT INSPECTED` — no source review performed yet.
- `CONFIRMED PRESENT` — implementation found; not yet fully tested.
- `VERIFIED` — implementation tested with recorded evidence.
- `PARTIAL` — some behavior exists, but acceptance criteria remain unmet.
- `BLOCKED` — blocked by a missing contract, service, secret, access or decision.
- `NOT IMPLEMENTED` — implementation is absent.
- `NOT APPLICABLE` — explain why it does not apply.

Never turn `CONFIRMED PRESENT` into `VERIFIED` without running the relevant test.

## 1.4 No fabrication rules

You must not:

- Invent an API endpoint, HTTP method, request field or response shape.
- Invent a Socket.io event name, room name, acknowledgement shape or authentication payload.
- Guess the names of environment variables or secrets.
- Create fake production users, messages or conversations to disguise missing integration.
- Use local mock data in production paths.
- silently replace a failed request with a successful-looking UI state.
- swallow exceptions without appropriate error handling and logging.
- mark a test passed if it was not executed.
- claim an Android APK exists when only a responsive web app exists.
- claim production deployment works without checking the deployed app and server.
- remove or weaken existing security, validation, tests or features to make a build pass.
- rewrite functioning architecture without a documented technical reason.

When information is missing, write down exactly what is missing, where you looked and which component is blocked. Continue with independent work that does not depend on the missing item.

---

# 2. EXACT PRODUCT SCOPE FROM THE PDF

The PDF describes a live chat application where users sign up, find other users and communicate in private or group conversations. Messages appear instantly for connected users and are saved for later history. The project has five modules.

## Module 1 — Setup, Auth & Data Models

Mandatory outcomes:

- Create or verify client and server projects.
- Create User, Conversation and Message models.
- Implement registration and login with JWT.
- Protect authenticated API routes with authentication middleware.
- Implement a conversation model containing members, for both one-to-one and group conversations.
- Implement a message model with sender, conversation, text and timestamp.
- Verify that two separate users can register, log in and access a protected route with their authenticated token.

Named technologies: Express, Mongoose, `jsonwebtoken`, React with Vite.

## Module 2 — Conversations & REST Messaging

Mandatory outcomes:

- Search for users.
- Start a private conversation.
- Reuse an existing one-to-one conversation instead of creating duplicates.
- Send messages through the REST API.
- Load messages through the REST API.
- Implement message history pagination to load older messages.
- Build the conversation list and message screen.
- Verify a conversation can be opened, messages sent, page refreshed and persisted history loaded again.

Named technologies: Express Router, Axios, React Context (or the repository's already-established equivalent state architecture).

## Module 3 — Live Messaging with Socket.io

Mandatory outcomes:

- Connect the Socket.io client using the user's authenticated token, following the actual server authentication contract.
- Authenticate sockets on the server.
- Join a room for each authorized conversation.
- Deliver new messages instantly to authorized conversation members.
- Persist a message before broadcasting it as successfully sent.
- Verify live delivery in two independent browser sessions without a page refresh.

Named technologies: Socket.io server, Socket.io client and React hooks.

## Module 4 — Presence, Typing & Unread Counts

Mandatory outcomes:

- Show online/offline state.
- Track connected users by socket connection rather than assuming a single socket per user.
- Display typing indicators.
- Make typing events short-lived and clear stale indicators with a timeout.
- Track unread messages per conversation.
- Update read state/counts when a conversation is opened, using the server's authoritative read-state behavior.
- Verify presence, typing and unread badge behavior in multiple sessions.

Named technologies: Socket.io, MongoDB updates and React state.

## Module 5 — Groups, Images & Deployment

Mandatory outcomes:

- Create group conversations.
- Allow group admins to add members.
- Allow any group member to send messages.
- Share images in chat.
- Use Multer with cloud storage; the PDF names Cloudinary.
- Deploy the client and server.
- Use hosting that supports the application's WebSocket requirements; the PDF names Vercel for the client and Render for the server.
- Configure production CORS and verify Socket.io from two devices.

Named technologies: Multer, Cloudinary, Vercel and Render.

## PDF application structure

The architecture on page 9 is:

- React client: chat list, messages and indicators.
- Express + Socket.io: REST API and live events.
- MongoDB: users, conversations and messages.

The client submits messages through the server; Socket.io delivers messages to authorized room participants; MongoDB stores message history. Preserve this responsibility split.

---

# 3. RECONNAISSANCE OUTPUTS REQUIRED BEFORE IMPLEMENTATION

Before making feature changes, create or update a project documentation area using the repository's existing convention. At minimum, produce:

1. `docs/REPOSITORY_RECONNAISSANCE.md`
2. `docs/ARCHITECTURE.md`
3. `docs/API_CONTRACT.md`
4. `docs/SOCKET_EVENT_CONTRACT.md`
5. `docs/REQUIREMENT_TRACEABILITY.md`
6. `docs/IMPLEMENTATION_PLAN.md`

Do not create duplicate documentation if an equivalent maintained document already exists; update the existing file instead.

## 3.1 Repository reconnaissance report

Include actual folders, entry points, package versions, scripts, run commands, current implementation status and baseline test results. Do not include secrets.

## 3.2 Architecture document

Show the actual runtime flow:

`React/Vite client -> Express REST API -> authentication/authorization -> services/models -> MongoDB`

and:

`React Socket.io client -> authenticated Socket.io server -> authorized conversation room -> persisted message/service -> event delivery`

Adapt names to the actual codebase. Document where Multer and Cloudinary fit into the upload path.

## 3.3 API contract document

For each confirmed route, record:

- Actual method and path.
- Purpose.
- Authentication requirement.
- Authorization rule.
- Request schema.
- Success response schema.
- Error response schema/status codes.
- Validation rules.
- Frontend service and components consuming it.
- Test that verifies it.

If a required operation is missing, add it deliberately through the existing architecture and document the new contract before integrating the frontend. Do not guess a route and code the client against it first.

## 3.4 Socket contract document

For every confirmed event, record:

- Exact event name and direction (client-to-server or server-to-client).
- Authentication and authorization requirements.
- Exact payload schema.
- Acknowledgement/error behavior, if any.
- Conversation-room behavior.
- Persistence behavior.
- Client listener lifecycle and cleanup.
- Automated/manual test.

Do not use illustrative event labels as real event names. The final table must contain exact names obtained from the implementation or deliberately introduced and implemented on both sides in the same change.

---

# 4. TARGET ARCHITECTURE AND TECHNOLOGY RULES

Use the technologies required by the PDF unless the current repository has a documented, justified equivalent that must be preserved.

## Frontend

- React.
- Vite.
- React Router or the existing routing solution.
- Axios or the existing centralized HTTP client.
- Socket.io-client.
- CSS Modules, a centralized CSS system or existing styling framework, provided the final visual system remains coherent.
- React Context or the existing state-management solution for shared state.

## Backend

- Node.js 18+ as stated in the project guide; verify the actual runtime and deployment compatibility.
- Express.
- Mongoose.
- MongoDB / MongoDB Atlas.
- `jsonwebtoken` for JWT.
- A secure password-hashing library already installed or selected after dependency review.
- Socket.io.
- Multer.
- Cloudinary integration.

## Hosting named by the PDF

- Vercel for the React client.
- Render for the Node.js/Express/Socket.io server.
- MongoDB Atlas for a hosted MongoDB database if that is the selected deployment target.
- Cloudinary for uploaded image storage.

Do not add new libraries automatically. First inspect installed dependencies, package manager and lockfiles. For any proposed dependency, explain why it is required, check compatibility with the installed stack, avoid duplicates and update the lockfile through the repository's package manager.

## Suggested separation of responsibilities

Frontend:
- Presentation components.
- Route/page composition.
- Client-side form and display validation.
- API service modules.
- Socket client service/hooks.
- Shared application state.

Backend:
- Routes define transport contracts.
- Middleware handles authentication, authorization, validation and error handling.
- Controllers coordinate request/response behavior.
- Services contain reusable business rules.
- Models define persisted data and indexes.
- Socket handlers coordinate authenticated real-time behavior and reuse the same service/business rules where appropriate.
- Upload service manages Multer and Cloudinary safely.

Do not put all backend logic in route files or all frontend logic in one component.

---

# 5. DATA MODEL AND DATABASE ENGINEERING

The PDF requires User, Conversation and Message models. Inspect existing schemas first. Preserve existing fields and migrations/data compatibility where relevant. The following is a conceptual minimum, not permission to overwrite the current schema blindly.

## 5.1 User model

Must support the registered identity and authentication behavior required by the app.

Review and define:

- Display name.
- Unique login identifier (email in the implemented registration flow).
- Password hash only; never store plaintext passwords.
- Optional avatar/profile image only if already supported or separately approved.
- Account creation/update timestamps.

Rules:

- Normalize and validate login identifiers consistently.
- Enforce uniqueness at the database level, not only in the client.
- Never return password hashes in API responses.
- Do not disclose whether an account exists in a way that creates avoidable account-enumeration risk; balance this with the project's UX.
- Hash passwords using a reviewed password-hashing algorithm and appropriate parameters.
- Never log passwords, full JWTs or secrets.

## 5.2 Conversation model

Must represent one-to-one and group conversations.

At minimum, verify support for:

- Members/participants.
- Conversation type or an equivalent unambiguous one-to-one/group distinction.
- Group name and admin identity/role for group conversations.
- Last activity/last-message reference or equivalent ordering strategy, if used by the existing application.
- Timestamps.
- Per-member read state or an equivalent authoritative unread-count design.

Rules:

- Only members may read a conversation or join its socket room.
- A private conversation must have exactly the intended two participants.
- The find-or-create operation must be concurrency-safe enough to avoid duplicate one-to-one conversations. Use an appropriate canonical participant key/index/transaction strategy based on the actual database design.
- Group member changes must be authorized by the server.
- A group admin is not automatically the only person allowed to send: the PDF states any group member can send.

## 5.3 Message model

The PDF minimum is sender, conversation, text and time.

The implemented design must support:

- Sender reference.
- Conversation reference.
- Text content, subject to server-side length and content validation.
- Timestamp.
- Image/file metadata and URL/reference for image-sharing messages.
- Any status or metadata already required by the repository's actual message contract.

Rules:

- Verify the sender is a member of the target conversation before accepting a message.
- A message's conversation reference must be valid.
- Define whether an image-only message is allowed; do not create an accidental invalid message state.
- Use stable database IDs in the client for list keys and deduplication.
- Add indexes that support conversation history retrieval and chronological ordering. Confirm index definitions using actual query patterns.
- Never trust a client-supplied sender ID as proof of identity; derive the sender from authenticated server context.

## 5.4 Unread/read-state design

Design and document one authoritative approach. Options may include per-conversation per-member last-read timestamp/message pointer, or carefully maintained unread counters with a durable read cursor. Choose based on the existing system and explain consistency behavior.

Do not rely on a client-only incrementing counter as the source of truth. Define how counts recover after reload, how the active conversation is marked read, and how simultaneous message delivery/read updates are resolved.

## 5.5 Data integrity and performance

- Add indexes for unique user identity, conversation membership/lookups and message history queries where justified.
- Use pagination rather than returning unbounded message history.
- Define sorting order explicitly and consistently.
- Avoid N+1 query patterns in conversation list rendering.
- Validate ObjectIds/references before querying.
- Use atomic updates where counters or membership state could race.
- Do not add indexes without checking their impact and existing duplicates.
- If an index migration fails due to existing data, report and repair deliberately; do not hide the failure.

---

# 6. BACKEND IMPLEMENTATION CONTRACT

## 6.1 Express application foundation

Inspect and verify:

- Express app creation and HTTP server creation.
- Socket.io attaches to the same intended HTTP server lifecycle.
- Middleware order is correct.
- JSON/body-size limits are deliberate.
- CORS is restricted to configured client origins.
- Central error middleware returns consistent, safe errors.
- Not-found handling exists.
- Health/readiness endpoint reports useful service state without exposing secrets.
- Graceful shutdown closes HTTP/socket/database connections appropriately.
- Logs are useful but do not expose passwords, access tokens or private message content unnecessarily.

Do not add production wildcard CORS merely to make the client connect.

## 6.2 Authentication and authorization

Implement or verify:

- Registration validation.
- Duplicate identity handling.
- Secure password hashing.
- Login credential verification.
- JWT signing with a strong secret stored only in server environment configuration.
- Explicit token expiry and verification behavior.
- Auth middleware for protected REST routes.
- Socket authentication using the exact agreed handshake mechanism.
- Authorization checks on every conversation/message/group operation.
- Consistent handling of missing, malformed, expired or invalid tokens.

The authenticated identity must come from verified server-side token claims, not a user ID submitted in an untrusted request body.

Review JWT storage and browser behavior together. Do not expose secrets in Vite `VITE_*` client variables. A value embedded in a frontend bundle is public.

## 6.3 REST API feature groups

Inspect existing route names and retain the established conventions. Ensure equivalent operations exist for the following logical capabilities:

### Authentication
- Register user.
- Log in.
- Retrieve the currently authenticated user's safe profile/session details if the client needs them.

### User discovery
- Search users using a validated query.
- Exclude the current user where appropriate.
- Return only safe public profile fields.
- Apply reasonable query length/limit constraints.

### Conversations
- List conversations for the authenticated user.
- Find or create a one-to-one conversation without duplicates.
- Retrieve a conversation only when the user is a member.
- Create a group conversation with validated participants and creator/admin assignment.
- Add group members only when the authenticated actor has admin permission.

### Messages
- Send a message after checking conversation membership.
- Fetch paginated messages for an authorized conversation.
- Provide pagination metadata sufficient for loading older history.
- Ensure message ordering and cursor/page semantics are unambiguous.
- Update read state when the client opens/reads a conversation, using a documented operation or existing equivalent.

### Image upload
- Accept only configured image formats.
- Enforce a maximum file size on the server.
- Use memory/disk strategy deliberately with cleanup and error handling.
- Upload through the configured Cloudinary service.
- Persist only the necessary returned asset metadata/reference.
- Verify conversation membership and upload permissions.
- Never allow user-supplied remote URLs to bypass upload policy.

Do not implement unused CRUD operations merely for symmetry. All endpoints must have authorization and validation tests.

## 6.4 Validation and error handling

Every write operation must validate:

- Required fields.
- Data types.
- String lengths.
- Identifier formats.
- Allowed values.
- Participant/member constraints.
- Message text or image payload rules.
- Uploaded file MIME/type and size (and, where feasible, inspect file signatures rather than relying only on the client-supplied MIME type).

Return appropriate HTTP status codes and safe, predictable response structures. Do not send stack traces, database details, JWT secrets or Cloudinary credentials to clients. Keep server diagnostics in protected logs.

## 6.5 Rate/resource protections

Apply practical limits to authentication, user search, message creation and uploads based on the deployment and product requirements. Avoid introducing an elaborate third-party protection stack without checking existing dependencies. Make limits configurable and document them.

---

# 7. SOCKET.IO REAL-TIME SYSTEM

This is a core part of the project, not an optional enhancement.

## 7.1 Authenticated connection

- Socket connection must be authenticated using the confirmed token mechanism.
- Reject invalid/expired credentials.
- Attach verified user identity to trusted server-side socket context.
- Never accept a user ID in an event payload as proof of identity.
- Handle client reconnect attempts safely.
- Do not open a new socket for each rendered component or conversation.

## 7.2 Conversation rooms

- A user may join only a conversation they are currently authorized to access.
- Validate membership on every join request, not just on the initial page load.
- Use the canonical conversation identifier from the database.
- Do not allow arbitrary room names or user-selected room IDs to grant access.
- Clean up room membership naturally on disconnect and relevant membership changes.

## 7.3 Save first, then emit

The trusted send path must ensure a message is validated and persisted before it is broadcast as a successfully stored message.

Expected conceptual flow:

1. Receive authenticated send request/event.
2. Validate payload.
3. Verify conversation membership and group rules.
4. Persist message through the backend service/database.
5. Update conversation activity/read/unread-related durable state as designed.
6. Broadcast the persisted message representation to authorized conversation participants.
7. Return/acknowledge the persisted result to the sender.

Reuse service logic between REST and socket paths where that prevents divergent authorization or validation rules. Decide and document whether clients send through REST and receive via Socket.io, or send through an authenticated socket acknowledgement; do not accidentally create two competing message-write paths. The PDF says the client saves messages through the server, Socket.io delivers them, and MongoDB keeps history.

## 7.4 Duplicate and out-of-order handling

- Use persisted message IDs as canonical identity.
- Deduplicate sender acknowledgement and room broadcast if both may reach the sender.
- Do not use array position or timestamps alone as unique identity.
- Define stable ordering for messages with equal timestamps.
- Consider retries and reconnect behavior; retries must not silently create duplicate records.
- If idempotency keys are introduced, implement and test them on the server rather than pretending a client-only UUID is sufficient.

## 7.5 Presence

Track socket connections per authenticated user. A user can have more than one active socket (for example, desktop and Android at the same time).

- Mark online when the first valid connection becomes active.
- Keep online while at least one relevant connection remains active.
- Mark offline only when the last connection is gone, subject to the project's chosen heartbeat/grace behavior.
- Clean up all per-user connection references on disconnect.
- Avoid stale online state after abrupt network loss; use Socket.io disconnect/heartbeat behavior and document any grace period.
- Broadcast presence only to users who are allowed to see it under the app's chosen policy.

If the deployment uses multiple server instances, in-memory presence alone is not sufficient. Either implement a shared adapter/state mechanism or explicitly constrain and document the deployment topology. Do not claim multi-instance correctness without testing it.

## 7.6 Typing

- Only authenticated conversation members may send typing events.
- Validate conversation membership before relaying a typing event.
- Keep typing state ephemeral; do not persist every keystroke.
- Throttle/debounce event emission.
- Use a short server/client timeout to clear stale typing state.
- Clear typing on message send, conversation switch, disconnect and component cleanup.
- Keep indicators isolated to the relevant conversation.
- For groups, display participant identity appropriately.

## 7.7 Unread counts and read state

- The backend is authoritative for durable read state/unread totals.
- When a message is created, compute/update recipient unread state according to the agreed model.
- When a user opens a conversation, send the read-state operation and reconcile with the server response/event.
- Do not count the sender's own message as unread for that sender.
- Avoid incrementing counts twice from both a REST response and socket event.
- Restore counts after refresh by fetching authoritative conversation data.
- Define behavior for inactive tabs, multiple devices and active conversation focus.

## 7.8 Contract tests

Test invalid socket tokens, unauthorized room joins, non-member message attempts, group permissions, reconnects, two sockets for one user, typing timeout and event cleanup. Socket handlers must not be trusted merely because the UI hides a button.

---

# 8. IMAGE UPLOAD AND CLOUDINARY

The PDF explicitly requires image sharing with Multer and Cloudinary.

## 8.1 Upload flow

1. User selects an image from the browser/device picker.
2. Frontend validates basic type and size for immediate feedback.
3. Frontend previews the selected local file safely and allows cancellation.
4. Frontend submits to the authenticated backend upload contract.
5. Backend verifies authentication and conversation membership.
6. Multer applies server-side limits and controlled storage handling.
7. Backend uploads to the configured Cloudinary account using server-only credentials.
8. Backend stores/returns the approved asset metadata and a safe delivery URL/reference.
9. The image message is persisted and delivered to the conversation using the established message flow.
10. Frontend displays upload progress/result/error appropriately.

## 8.2 Security and reliability

- Do not put Cloudinary secrets in frontend environment variables.
- Enforce allowed image formats and file size on the backend.
- Do not trust only file extension or browser MIME type.
- Generate safe asset names/identifiers; do not use raw user filenames as trusted storage paths.
- Clean temporary files/buffers on success and failure.
- Handle Cloudinary timeouts and upload failures without creating a false successful message.
- Do not store large image binary data in MongoDB unless there is a deliberate architecture reason; the PDF names Cloudinary for cloud storage.
- Prevent unsupported documents or executable files from being treated as images.
- Decide how orphaned Cloudinary assets are cleaned up if message persistence fails after upload.

## 8.3 Frontend behavior

- Show preview before send where the upload flow supports it.
- Show progress if measurable.
- Disable duplicate submissions during upload.
- Provide retry/cancel behavior where safe.
- Render images responsively without overflowing a message bubble or viewport.
- Provide meaningful alt text where known; otherwise use a suitable generic description.
- Handle deleted/missing/unavailable image URLs gracefully.

---

# 9. FRONTEND PRODUCT DESIGN — NEO-BRUTALISM

The frontend must have a coherent Neo-Brutalist visual identity. It should feel like a polished modern communication product, not a generic dashboard with thick borders added afterward.

## 9.1 Design principles

- Strong rectangular geometry.
- Clear black/dark outlines.
- Bold editorial typography.
- Hard offset shadows.
- Intentional asymmetry in promotional/auth areas, not at the expense of chat usability.
- Strong color hierarchy.
- High contrast and clear active states.
- Dense but readable conversation information.
- Purposeful motion and tactile interaction.
- Consistent spacing and component behavior.

Avoid:

- Generic SaaS dashboard styling.
- Excessive glassmorphism.
- Excessive gradients or glowing effects.
- Arbitrary rounded cards.
- Too many accent colors at once.
- Tiny labels and timestamps with insufficient contrast.
- Decorative motion that disrupts messaging.
- Every message rendered as a large heavy card.

## 9.2 Starting design tokens

Use centralized CSS custom properties and document them. These are an initial design direction, not unchangeable requirements:

```css
:root {
  --ink: #171717;
  --paper: #F7F4EA;
  --surface: #FFFFFF;
  --acid: #DFFF00;
  --cobalt: #3155E7;
  --coral: #FF6555;
  --lilac: #C8B7FF;
  --muted: #737373;
  --border: 2px solid var(--ink);
  --border-strong: 3px solid var(--ink);
  --shadow-hard: 4px 4px 0 var(--ink);
  --shadow-small: 2px 2px 0 var(--ink);
  --radius-sharp: 0px;
  --radius-soft: 4px;
}
```

Rules:

- Use warm paper or restrained neutral backgrounds for large surfaces.
- Use near-black text for primary content.
- Use acid yellow and cobalt for deliberate primary actions/active states.
- Reserve coral and lilac for secondary accents.
- Do not encode success/error/online/offline by color alone; pair with text/icon/shape.
- Check contrast for actual foreground/background pairs.
- Keep borders/shadows consistent across components.
- Do not place a hard shadow on every element; create hierarchy.

## 9.3 Typography

- Use a bold expressive sans-serif for large headings.
- Use a highly readable sans-serif for conversation and body text.
- Use monospace for metadata, timestamps or technical labels where it helps.
- Keep small text legible on Android.
- Use a licensed font or reliable system fallback.
- Avoid all-caps for long content; reserve it for compact labels/buttons where appropriate.

## 9.4 Required frontend screens and components

### A. Authentication

Registration:
- Name and required login fields supported by the actual backend.
- Password and confirmation if the product contract uses confirmation.
- Client-side feedback plus server validation feedback.
- Loading, disabled, duplicate-account and network-error states.

Login:
- Actual supported identifier and password fields.
- Show/hide password control.
- Validation, loading and invalid-credential states.
- Session restoration consistent with backend auth storage.
- Correct protected-route behavior.

Visual direction: editorial title, bold bordered form, distinctive primary CTA and restrained geometric graphics. Keep the form clear and accessible.

### B. Main application shell

Desktop:
- Persistent conversation/sidebar region.
- Main chat panel.
- Clear chat header and participant status.
- Message history and composer.
- Unread and active conversation distinction.

Android:
- Conversation list as a usable initial view.
- Selecting a conversation opens a full conversation view.
- Clear back navigation returns to the list.
- Composer remains available above the virtual keyboard.
- No forced narrow desktop sidebar.
- Touch controls have comfortable hit areas.

Tablet:
- Use available width intelligently; decide whether to show a collapsible sidebar based on measured viewport space.

### C. Conversation list

- Avatar/initials.
- User or group name.
- Last-message preview.
- Activity timestamp.
- Unread badge.
- Online indicator where applicable.
- Active/hover/focus states.
- Search entry point.
- Loading, empty, retry and error states.
- Data ordered using actual server conversation activity.

### D. User search

- Search input and clear action.
- Debounce only when appropriate.
- Loading, no-results and server-error states.
- Safe user preview fields.
- Start private conversation action.
- Use backend find-or-create behavior to prevent duplicate one-to-one conversations.

### E. Conversation header

- Participant/group name.
- Avatar/initials.
- Online/offline or typing status where applicable.
- Group information/participant action if implemented by the backend.
- Responsive behavior without crowding.

### F. Message history

- Own and received message distinction.
- Sender identity where relevant (especially groups).
- Readable timestamps.
- Text wrapping and long-word handling.
- Image messages.
- Older-message pagination.
- Loading and empty states.
- Failed-load retry.
- Correct chronological ordering.
- Scroll-position preservation when older messages are prepended.

### G. Message composer

- Multiline text input.
- Send button.
- Enter-to-send on desktop where suitable.
- Shift+Enter for a newline on desktop.
- Android enter/send behavior that does not make multiline input unusable.
- Image attachment action.
- Empty/invalid disabled state.
- Sending indicator and failure recovery.
- Prevent duplicate submission on rapid repeated taps.
- Respect backend message-length limits.

### H. Presence and typing

- Online/offline indicators in conversation list and header.
- Clear short-lived typing indicator.
- Group typing identity where supported.
- No stale status after changing conversation or disconnect.

### I. Group conversations

- Create group flow.
- Group name.
- Search/select participants.
- Create action with loading/error/success states.
- Group identity in conversation list and header.
- Group participant information.
- Admin-only add-member control.
- Member send-message control.
- UI reflects permissions, while server enforces them authoritatively.

### J. Image messages

- Gallery/file picker on Android.
- File picker on desktop.
- Local preview and cancel.
- Type/size feedback.
- Upload progress if available.
- Failure/retry behavior.
- Responsive rendering and broken-image fallback.

## 9.5 Responsive viewport acceptance targets

Test at minimum:

- 360 × 800.
- 390 × 844.
- 412 × 915.
- 768 × 1024.
- 1024 × 768.
- 1366 × 768.
- 1440 × 900.
- 1920 × 1080.

These are test viewports, not claims that all Android devices have these exact dimensions.

Android browser requirements:

- No horizontal overflow.
- Touch-friendly controls.
- Correct viewport and safe-area handling.
- Composer stays usable when the virtual keyboard appears.
- Scrollable message list does not trap or disable normal navigation.
- Image previews fit the viewport.
- Essential actions do not depend on hover.
- Back behavior is predictable.
- Text remains readable at system font scaling settings.

Desktop requirements:

- Efficient sidebar navigation.
- Keyboard operation and visible focus.
- Useful max-widths for long message lines.
- No excessive empty space or compressed chat area.
- Hover states are helpful but not necessary for core functionality.

## 9.6 Android delivery terminology

The PDF specifies a React/Vite client. A responsive React web application works in Android browsers. It is **not automatically a native Android APK**.

Do not claim native Android packaging unless it is implemented and tested as a separately approved delivery phase. An installable PWA or Capacitor package may be considered as an **OPTIONAL ENHANCEMENT** after core web functionality is complete. Do not let optional packaging delay the five required modules.

## 9.7 Accessibility

- Semantic HTML.
- Proper input labels.
- Keyboard navigation.
- Visible focus state.
- Accessible dialog and menu behavior.
- Meaningful alternative text.
- Adequate contrast.
- Screen-reader announcements for important status/error updates.
- Logical focus management after navigation and dialog close.
- Reduced-motion support.
- Do not convey state through color alone.

## 9.8 Interaction and motion

Buttons, inputs, conversation items, dialogs and attachment controls need defined resting, hover, focus, active, disabled and loading states where relevant.

Use short purposeful transitions (approximately 120–220 ms as a starting point). Prefer performant transform/opacity changes. Respect `prefers-reduced-motion`. Do not animate the message list in a way that causes scroll jumps or impedes reading.

---

# 10. FRONTEND STATE, API AND SOCKET INTEGRATION

## 10.1 Separate responsibilities in client state

Keep state responsibilities distinct:

- Authentication/session state.
- Current user profile.
- Conversation list.
- Active conversation ID.
- Paginated message history by conversation.
- Presence state.
- Typing state.
- Unread/read state.
- Upload state.
- Connection/reconnection state.

Avoid multiple contradictory copies of the same entity. Prefer stable IDs and normalized updates. Use Context or the existing state library intentionally; do not introduce a second state library without a reason.

## 10.2 Race conditions to handle

- A user switches conversation while the prior history request is pending.
- A socket message arrives while initial history is loading.
- A paginated older page arrives after a newer live message.
- A send response and socket broadcast both deliver the same persisted message.
- The user logs out while a socket reconnect is in progress.
- A component mounts/unmounts and accidentally registers duplicate listeners.
- A conversation is opened on two devices and read state changes.

Use request cancellation/sequence guards where appropriate, stable message IDs, deduplication and effect cleanup.

## 10.3 API integration requirements

- Centralize base URL and auth behavior.
- Do not scatter raw fetch/Axios calls across UI components.
- Handle non-success HTTP responses consistently.
- Parse and display safe server error messages.
- Avoid retrying non-idempotent message creation automatically unless idempotency is implemented.
- Keep API request/response types or schemas aligned with backend contracts.
- Do not use frontend fixtures as production fallback.

## 10.4 Socket integration requirements

- Create and manage the authenticated connection in a stable application-level service/provider.
- Do not open one socket for every message component.
- Register listeners once at the appropriate lifecycle boundary.
- Remove the exact registered handlers during cleanup.
- Rejoin authorized active rooms after reconnect using the verified protocol.
- Reconcile missed messages and unread counts through REST after reconnect where needed; a socket is not a persistent history store.
- Display reconnecting/offline state without pretending the user can currently send.

---

# 11. SECURITY BASELINE

Security must be verified on the server, even if the interface hides unauthorized controls.

## Authentication and sessions

- Secure password hashing.
- JWT secret only on server.
- Token expiry and invalid-token behavior.
- Authenticated REST routes.
- Authenticated socket handshake.
- Safe token/session storage design based on the existing architecture; do not automatically choose localStorage without reviewing XSS and cookie/CSRF implications.
- Logout clears the client session and disconnects the active socket.
- Never log secrets or complete tokens.

## Authorization

- Conversation membership checked on read, send, upload, room join and read-state changes.
- Group member addition restricted to group admins.
- All group members may send messages, as required by the PDF.
- User search returns safe fields only.
- Sender identity derives from authentication, never client claims.
- Database references are validated and access-controlled.

## Input and upload safety

- Server-side validation for all fields.
- Strict request/body limits.
- File size and allowed-type enforcement on the server.
- File signature inspection where feasible.
- No arbitrary remote URL upload/fetch behavior.
- No unsafe HTML rendering of user messages.
- Avoid injection through user-controlled content.
- Safe, generic client errors; useful protected server diagnostics.

## Configuration and deployment security

- Use environment variables for server secrets.
- Keep `.env` files out of version control.
- Maintain a safe `.env.example` with names and placeholders only.
- Never expose MongoDB URI, JWT secret or Cloudinary secret in client bundles.
- Restrict production CORS to known frontend origins.
- Verify HTTPS in production.
- Review logging and error responses for sensitive information.

This guideline does not claim a formal penetration test. Record exactly which security checks were performed.

---

# 12. TESTING STRATEGY — TEST BEHAVIOR, NOT APPEARANCE ALONE

Use the test tools already installed where reasonable. Add tests in the existing convention. If browser automation is unavailable, report the limitation and perform documented manual tests; do not fabricate browser automation evidence.

## 12.1 Backend unit/integration tests

### Authentication

- Valid registration succeeds.
- Invalid required fields are rejected.
- Duplicate identity is rejected safely.
- Password is hashed and not returned.
- Correct login succeeds.
- Wrong password fails.
- Missing/invalid/expired JWT is rejected by protected routes.

### User search

- Authenticated search returns matching safe users.
- Invalid/empty/too-long queries handled.
- Current user exclusion behavior is correct.
- Unauthenticated access rejected.

### Private conversations

- Authenticated user can create/find private chat with another valid user.
- Existing direct chat is reused.
- Concurrent find-or-create does not create duplicate direct conversations.
- Non-member cannot retrieve the conversation.
- Invalid participant IDs rejected.

### Messages and pagination

- Authenticated member can send a valid message.
- Sender derives from auth context.
- Non-member cannot send or read messages.
- Invalid text/length rejected.
- Messages persist in MongoDB.
- Pagination returns stable, correctly ordered pages.
- Older-message cursor/page behavior has no gaps or duplicates in tested scenarios.

### Socket.io

- Invalid socket credentials rejected.
- Valid socket authenticated.
- Only members can join conversation rooms.
- Non-members cannot send messages through sockets.
- Persisted messages are emitted to authorized participants.
- Multiple sessions for one user do not incorrectly mark that user offline when one disconnects.
- Disconnect cleanup works.
- Typing is scoped to correct conversation and expires.

### Presence and unread state

- First socket makes user online.
- Additional socket does not duplicate/incorrectly reset online state.
- Last socket disconnect updates offline state according to chosen policy.
- Incoming messages update recipient unread state as designed.
- Sender does not receive its own message as unread.
- Opening conversation updates durable read state.
- Counts recover after reload.

### Groups

- Valid group creation succeeds.
- Creator/admin assignment is correct.
- Admin can add members.
- Non-admin cannot add members.
- Any authorized group member can send.
- Non-members cannot read/join/send.

### Uploads

- Valid image uploads successfully.
- Invalid type rejected.
- Oversized image rejected.
- Unauthenticated upload rejected.
- Non-member upload rejected.
- Cloudinary failure handled safely.
- No false success message is persisted on failed upload.

## 12.2 Frontend component and integration tests

Test:

- Registration/login forms and validation.
- Protected-route behavior.
- Conversation list loading/empty/error states.
- User search and start-chat flow.
- Message send and failure state.
- Message pagination and scroll preservation.
- Own/received message rendering.
- Live message update and deduplication.
- Presence indicator updates.
- Typing indicator start/stop/timeout.
- Unread badge and read reconciliation.
- Group creation/member selection/admin controls.
- Image preview/upload/progress/failure/rendering.
- Socket cleanup on logout/unmount.

## 12.3 Mandatory two-user and three-user end-to-end exercise

Create three test accounts: User A, User B and User C.

1. Register A and B independently.
2. Log both in from separate browser contexts/devices.
3. A searches for B.
4. A starts a private chat with B.
5. A sends multiple messages.
6. B receives messages without refreshing.
7. B refreshes and confirms history persists.
8. Load older messages using pagination.
9. Verify online/offline status.
10. Type from A and verify B sees the typing indicator and it clears.
11. Send a message while B is not viewing the conversation; verify unread behavior.
12. Open the conversation as B; verify read/unread state reconciliation.
13. Create a group with A, B and C.
14. Verify the group admin can add a member.
15. Verify a non-admin cannot add a member.
16. Verify all group members can send messages.
17. Upload an image and verify it appears for another group member.
18. Disconnect/reconnect a device and verify message history/presence recovery.

Record actual account labels/test data without exposing real user credentials in reports.

## 12.4 Responsive and visual regression checks

Use the viewport targets in Section 9.5. At minimum verify:

- Login/register.
- Conversation list.
- Active private conversation.
- Long conversation history.
- Group conversation.
- Image message.
- Typing/presence indicators.
- Open mobile keyboard/composer.
- Modal/dialog and user search.

Check real browser interaction, scrolling, focus and touch—not just a static screenshot. Capture screenshots from the actual running application with test data clearly marked as test data.

## 12.5 Build and runtime checks

Run the actual repository scripts for:

- Linting, if configured.
- Type checking, if configured.
- Unit/integration tests.
- Frontend production build.
- Backend test/build/start checks.
- Any deployment preview checks available.

Report command, exit code, relevant output and any skipped check. A successful Vite build does not prove that APIs, MongoDB or Socket.io work.

---

# 13. DEPLOYMENT AND PRODUCTION VERIFICATION

The PDF names Vercel for the client and Render for the server and explicitly calls out WebSocket support and CORS configuration.

## 13.1 Environment inventory

Create a deployment environment checklist based on actual code. Likely categories include:

- Client API base URL.
- Client Socket.io server URL if distinct.
- Server port/runtime configuration.
- MongoDB connection URI.
- JWT signing secret and expiry configuration.
- Cloudinary cloud/account credentials.
- Allowed frontend origins.
- Any existing upload limits or operational settings.

The names must match the implementation. Do not invent or rename environment variables without updating all code/docs/deployment configuration consistently.

Never put server secrets into `VITE_*` variables or the client build.

## 13.2 Vercel frontend

- Confirm the correct client root/build command/output directory.
- Configure production API and socket origins using the actual environment variable names.
- Configure SPA route fallback/rewrites as necessary for the chosen router.
- Verify assets load over HTTPS.
- Verify authentication and direct navigation to protected routes.
- Verify CORS from the deployed origin.

## 13.3 Render backend

- Configure correct Node runtime/start command.
- Configure all server-only secrets.
- Ensure the HTTP server and Socket.io use the intended shared server lifecycle.
- Confirm WebSocket connections are supported by the selected service/deployment configuration.
- Verify allowed CORS origins.
- Verify health/readiness and database connection.
- Verify graceful shutdown behavior where applicable.
- Verify logs without leaking secrets.

## 13.4 MongoDB Atlas

- Configure least-privilege database credentials.
- Restrict network access to the deployment requirements; do not leave broad access unintentionally.
- Confirm indexes are built.
- Verify production database selection and avoid accidental test database usage.
- Confirm that user/message data persists across deployments and restarts.

## 13.5 Cloudinary

- Confirm server-side credentials.
- Test actual image upload from production.
- Verify returned image is accessible as intended.
- Verify limits and error handling.

## 13.6 Production end-to-end test

From two different devices/networks where feasible:

- Sign into separate accounts.
- Create/open a private chat.
- Send and receive a message live.
- Refresh and verify message persistence.
- Verify presence and typing.
- Verify unread/read behavior.
- Send a group message.
- Upload and display an image.
- Confirm no mixed-content, CORS, auth or WebSocket errors.

Do not mark deployment complete based only on a successful build or a reachable homepage.

## 13.7 Scaling honesty

A single Render instance with in-memory socket/presence state is not equivalent to a horizontally scaled real-time system. If deploying multiple instances, investigate the required Socket.io adapter/shared state and test it. If not implemented, document the supported topology and limitation.

---

# 14. EXECUTION PLAN — SMALL, VERIFIABLE PHASES

Do not attempt a one-shot rewrite. Execute phases in order. Each phase must end with evidence, not a vague completion statement.

## Phase 0 — Reconnaissance and baseline

Tasks:
- Inspect repository and Git state.
- Map client/server architecture.
- Identify models, REST routes, socket events and upload pipeline.
- Run baseline checks.
- Create/refresh documentation listed in Section 3.
- Create a requirement traceability matrix with every PDF requirement.

Exit gate:
- No endpoint/event contracts are guessed.
- Existing behavior and baseline failures are documented.
- Implementation plan is grounded in actual code.

## Phase 1 — Backend foundation and data models

Tasks:
- Confirm server boot and MongoDB connection lifecycle.
- Verify User, Conversation and Message schemas.
- Verify indexes and relationships.
- Implement secure register/login/JWT.
- Protect a test route.

Exit gate:
- Two separate users can register/login.
- Password hashes are not exposed.
- Protected route rejects invalid auth and accepts valid auth.
- Relevant tests pass.

## Phase 2 — REST conversations and messaging

Tasks:
- User search.
- Conversation listing.
- Private find-or-create.
- REST message creation.
- Paginated message history.
- Read-state/unread persistence contract.

Exit gate:
- User A starts a chat with B.
- Duplicate direct chat is not created.
- Messages persist and return after refresh.
- Pagination works with stable ordering.
- Membership authorization tests pass.

## Phase 3 — Socket authentication and live messaging

Tasks:
- Authenticated socket connection.
- Authorized room join/leave lifecycle.
- Message persistence and event delivery.
- Deduplication/reconnect reconciliation.

Exit gate:
- Two independent users receive a persisted message live without refresh.
- Invalid authentication and unauthorized room access are rejected.
- No duplicate messages appear from acknowledgement/broadcast.

## Phase 4 — Presence, typing and unread state

Tasks:
- Multi-socket presence tracking.
- Scoped typing events and timeout.
- Durable read state/unread counts.
- Reconnect and active-conversation reconciliation.

Exit gate:
- Two-user presence/typing/read workflow passes.
- Multiple connections for one account behave correctly under the chosen model.
- Counts recover after refresh.

## Phase 5 — Groups

Tasks:
- Group creation.
- Admin assignment.
- Admin-only add-member behavior.
- Member message permissions.
- Group socket authorization and delivery.

Exit gate:
- Three-user group scenario passes.
- Unauthorized member management and non-member access are rejected.
- Every authorized group member can send.

## Phase 6 — Image upload

Tasks:
- Multer configuration.
- Server-side type/size checks.
- Cloudinary upload service.
- Persisted image-message integration.
- Frontend picker/preview/progress/error rendering.

Exit gate:
- Valid image appears for another participant.
- Invalid and oversized uploads are rejected.
- Upload failure does not show a false successful message.

## Phase 7 — Neo-Brutalist frontend and responsive polish

Tasks:
- Design tokens and typography.
- Shared controls and app shell.
- Authentication screens.
- Conversation list/search.
- Private chat and composer.
- Group interface.
- Presence/typing/unread states.
- Image messages.
- Android/tablet/desktop behavior.
- Accessibility and error/loading states.

Frontend work may proceed in parallel with backend phases only when its API/socket contracts are confirmed. Do not use mock integration to claim completion.

Exit gate:
- All required screens are functional against real services.
- Viewport matrix passes.
- No major accessibility or overflow blocker remains.

## Phase 8 — Integration hardening and regression

Tasks:
- Run full backend/frontend suites.
- Run two-user and three-user end-to-end tests.
- Run reconnect, duplicate and race-condition tests.
- Review security controls.
- Fix verified defects.

Exit gate:
- Required tests have actual recorded results.
- No known critical blocker is concealed.

## Phase 9 — Deployment and production verification

Tasks:
- Configure Vercel, Render, MongoDB Atlas and Cloudinary.
- Verify production CORS and WebSocket connection.
- Test on desktop and Android devices.
- Capture evidence and known limitations.

Exit gate:
- Real deployed private chat, group chat, image upload, history and presence workflows work across devices.

---

# 15. TASK TRACKER AND CHANGE CONTROL

Maintain a stable task ID for every requirement and change. Example:

| Task ID | Requirement | Files/services | Status | Test/evidence | Blocker |
|---|---|---|---|---|---|
| AUTH-01 | Register user | actual files | NOT INSPECTED | pending | none |
| AUTH-02 | JWT login | actual files | NOT INSPECTED | pending | none |
| DM-01 | Find-or-create direct chat | actual files | NOT INSPECTED | pending | none |
| MSG-01 | REST message persistence | actual files | NOT INSPECTED | pending | none |
| RT-01 | Authenticated socket | actual files | NOT INSPECTED | pending | none |
| PRES-01 | Presence | actual files | NOT INSPECTED | pending | none |
| TYP-01 | Typing | actual files | NOT INSPECTED | pending | none |
| UNREAD-01 | Unread/read state | actual files | NOT INSPECTED | pending | none |
| GROUP-01 | Group creation | actual files | NOT INSPECTED | pending | none |
| GROUP-02 | Admin add-member | actual files | NOT INSPECTED | pending | none |
| IMG-01 | Multer/Cloudinary upload | actual files | NOT INSPECTED | pending | none |
| UI-01 | Neo-Brutalist design system | actual files | NOT INSPECTED | screenshots/tests | none |
| RWD-01 | Android/desktop responsiveness | actual files | NOT INSPECTED | viewport evidence | none |
| DEP-01 | Vercel/Render deployment | actual config | NOT INSPECTED | production test | none |

Expand this table to cover every acceptance criterion. Do not replace real paths with guesses.

For each code change:

1. State the task IDs being addressed.
2. Identify the actual files to be changed after inspection.
3. Make the smallest coherent change.
4. Run focused tests.
5. Inspect the diff for unrelated changes or regressions.
6. Update docs/contracts if behavior changed.
7. Update task status with evidence.

Do not make unrelated edits during a feature fix. Do not overwrite user work or discard uncommitted changes. Inspect Git status before edits and before any cleanup.

---

# 16. REQUIRED FINAL DELIVERABLES

At completion, provide:

1. Working React/Vite frontend with the Neo-Brutalist design system.
2. Working Express backend.
3. MongoDB/Mongoose User, Conversation and Message models.
4. Secure registration/login with JWT and protected routes.
5. User search.
6. Private find-or-create conversations.
7. REST message creation and paginated history.
8. Authenticated Socket.io connections and authorized rooms.
9. Live message delivery after persistence.
10. Online/offline presence.
11. Typing indicators and timeout cleanup.
12. Durable unread/read behavior.
13. Group conversations with admin-only add-member and member messaging.
14. Multer + Cloudinary image sharing.
15. Responsive desktop, Android and tablet web experiences.
16. Loading, empty, error, disconnected and reconnecting states.
17. Environment example/documentation without secrets.
18. API contract and Socket.io event documentation.
19. Architecture and setup instructions.
20. Automated test results and manual E2E report.
21. Actual desktop and Android viewport screenshots.
22. Deployment configuration and production verification evidence.
23. Explicit list of unresolved bugs, limitations and blocked requirements.

---

# 17. FINAL DEFINITION OF DONE

The project is not complete until each mandatory item below has been verified or explicitly marked blocked with evidence and a reason.

## PDF module checklist

- [ ] React/Vite frontend and Node/Express server exist and start.
- [ ] User, Conversation and Message models are implemented and verified.
- [ ] Registration and JWT login work.
- [ ] Protected routes enforce authentication.
- [ ] Two independent users can register/login.
- [ ] User search works.
- [ ] Private find-or-create prevents duplicate direct conversations.
- [ ] REST message send and load work.
- [ ] Message history pagination works.
- [ ] Authenticated Socket.io connection works.
- [ ] Conversation room authorization works.
- [ ] Persisted messages reach other online members live.
- [ ] Online/offline status works.
- [ ] Typing indicators work and expire.
- [ ] Unread counts/read state work and recover after refresh.
- [ ] Group conversations can be created.
- [ ] Group admins can add members.
- [ ] Any group member can send messages.
- [ ] Image sharing works with Multer and Cloudinary.
- [ ] Client and server are deployed to the selected Vercel/Render setup or documented equivalent.
- [ ] Production CORS and WebSocket configuration work.
- [ ] Live chat is tested from two devices/sessions.

## Product quality checklist

- [ ] Neo-Brutalist design system is consistent across screens.
- [ ] Desktop interface is usable at target widths.
- [ ] Android browser interface is usable at target widths.
- [ ] Tablet behavior is intentional.
- [ ] Composer works with Android virtual keyboard.
- [ ] No major horizontal overflow exists.
- [ ] Keyboard and focus navigation work.
- [ ] Loading, empty, error, retry and offline states exist.
- [ ] No major uncaught frontend errors or backend unhandled failures remain.
- [ ] Production build succeeds.
- [ ] Relevant automated tests pass.
- [ ] Two-user and three-user workflows are verified.
- [ ] Deployment has been tested against the real deployed services.
- [ ] Every completion claim has evidence.

If any box is not verified, do not claim full completion. Report the status honestly.

---

# 18. REQUIRED FINAL REPORT FORMAT

When implementation is complete, return a factual engineering report using this structure:

1. **Executive summary** — what was actually built.
2. **PDF requirement coverage** — each of the five modules and its verified status.
3. **Architecture delivered** — actual frontend/backend/database/socket flow.
4. **Frontend design** — screens, components, responsive breakpoints and accessibility work.
5. **Backend implementation** — auth, APIs, models, validation and authorization.
6. **Real-time behavior** — actual socket event contract, rooms, presence, typing and unread logic.
7. **Image upload** — actual Multer/Cloudinary path and tested constraints.
8. **Test evidence** — commands, test counts/results, two-user/three-user tests and viewport checks.
9. **Deployment evidence** — actual client/server/database/upload service status; do not expose secrets.
10. **Known limitations** — remaining defects, blocked features and scaling assumptions.
11. **Changed files** — concise grouped file list.
12. **Run instructions** — verified commands and required environment variable names (never values).

Separate `VERIFIED`, `PARTIAL`, `BLOCKED` and `NOT IMPLEMENTED` items. Do not use marketing claims in place of evidence.

---

# 19. FIRST EXECUTION MESSAGE — COPY THIS INTO ANTIGRAVITY

Read this entire `ANTIGRAVITY_FULLSTACK_MASTER_GUIDELINE_NEO_BRUTALIST_CHAT.md` and the supplied SapphireIQ Real-time Chat App PDF before modifying the repository.

Treat the PDF's five modules as mandatory scope and this guideline as the engineering, design, security, testing and delivery contract.

**Start with Phase 0 only.** Inspect the complete existing repository, Git status, client/server architecture, dependencies, scripts, database models, authentication, REST routes, Socket.io handlers, upload integration, tests and deployment configuration. Run baseline checks where safe. Do not begin a rewrite and do not fabricate missing contracts.

Create or update the reconnaissance report, architecture map, exact API contract, exact Socket.io contract, requirement traceability matrix and phased implementation plan. Every API route and socket event must be confirmed from actual code or introduced deliberately on both client and server with tests.

After Phase 0, implement the work in the specified phases. Each phase must end with focused automated tests, a real workflow check, a diff review and evidence-based status updates. Do not proceed by marking untested work complete. Preserve existing working features and uncommitted user changes.

Build a distinctive Neo-Brutalist frontend with excellent readability, consistent design tokens, responsive desktop/tablet/Android browser layouts, an Android-friendly message composer, accessible controls and complete loading/empty/error/offline states. Build the actual Express/MongoDB/JWT/Socket.io/Multer/Cloudinary backend required by the PDF. Persist messages before broadcasting them. Enforce authorization on the server for every conversation, socket room, group action and upload.

Use at least two independent authenticated sessions for private real-time chat verification and three test users for group permissions and delivery. Verify persistence after refresh, pagination, presence, typing timeout, unread/read behavior, image upload, reconnects, responsive viewports and production WebSocket/CORS behavior.

Never invent an endpoint, event, schema, environment variable, test result, screenshot or deployment result. If blocked, explain the exact blocker and continue independent work. Do not stop after a polished mockup or a successful frontend build. The task is complete only when the Definition of Done has evidence, or the remaining items are explicitly identified as blocked/unverified.

**Begin by returning the Phase 0 repository findings and the requirement traceability matrix. Do not modify code until the reconnaissance report and baseline have been recorded.**

---

**END OF MASTER GUIDELINE**

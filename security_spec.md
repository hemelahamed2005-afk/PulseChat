# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Strict Ownership & PII Isolation**: Every user document (`/users/{userId}`) and all subcollections (`/chats`, `/cortexConversations`, `/calls`, `/statuses`) are strictly private to the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Master Gate Relational Sync**: Messages under `/chats/{chatId}/messages/{messageId}` and `/cortexConversations/{convId}/messages/{messageId}` require the parent chat/conversation document to exist (`exists(...)`), and `ownerId` + parent ID fields in the document payload must match the path variables.
3. **Immutable Fields & Temporal Integrity**: `uid`, `ownerId`, `chatId`, `conversationId`, and `createdAt` cannot be modified after creation, and `createdAt` / `updatedAt` must equal `request.time`.
4. **Strict Payload Boundaries**: Every string, array, enum, and path ID is bounded by explicit length and regex constraints (`^[a-zA-Z0-9_\\-]+$`).

## 2. The Dirty Dozen Adversarial Payloads
1. Cross-user profile read (`GET /users/victim_uid` as `attacker_uid`) -> `PERMISSION_DENIED`
2. Unverified email write (`POST /users/attacker_uid` with `email_verified: false`) -> `PERMISSION_DENIED`
3. Shadow field injection (`POST /users/attacker_uid` with `isAdmin: true` or `role: "admin"`) -> `PERMISSION_DENIED`
4. Identity spoofing in chat (`POST /users/attacker_uid/chats/c1` with `ownerId: "victim_uid"`) -> `PERMISSION_DENIED`
5. Client-forged timestamp (`POST /users/u1/chats/c1` with `createdAt: "1999-01-01T00:00:00Z"`) -> `PERMISSION_DENIED`
6. Oversized ID poisoning (`PUT /users/u1/chats/<150-char-id>`) -> `PERMISSION_DENIED`
7. Orphaned message creation (`POST /users/u1/chats/nonexistent/messages/m1`) -> `PERMISSION_DENIED`
8. Message text overflow (`POST /users/u1/chats/c1/messages/m1` with 5000 chars > 4000 limit) -> `PERMISSION_DENIED`
9. Invalid status enum (`POST /users/u1/chats/c1/messages/m1` with `status: "hacked"`) -> `PERMISSION_DENIED`
10. Unbounded Cortex sources array (`POST .../cortexConversations/c1/messages/m1` with 25 sources > 15 max) -> `PERMISSION_DENIED`
11. Immutable field mutation (`PATCH /users/u1/cortexConversations/c1` changing `ownerId` or `createdAt`) -> `PERMISSION_DENIED`
12. Blanket cross-user list query (`LIST /users` or `LIST /users/victim_uid/chats`) -> `PERMISSION_DENIED`

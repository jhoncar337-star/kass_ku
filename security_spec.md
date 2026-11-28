# Security Specification — UANG KAS SRS (Firestore)

## 1. Data Invariants
1. **Workspace Isolation (Master Gate & PII Protection)**: Every `/workspaces/{workspaceId}` document has an immutable `ownerId` matching the authenticated, email-verified user's `request.auth.uid`. All subcollections (`members`, `transactions`, `dues`, `bankAccounts`) are only accessible to that workspace's verified owner.
2. **No Unauthenticated or Unverified Access**: Every read and write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict Schema & No Shadow Fields**: Every document write passes `isValid[Entity](incoming())` with `keys().hasAll(...)` and `keys().hasOnly(...)`, type validation, and strict `.size()` caps on every string field.
4. **Temporal & Ownership Immutability**: `ownerId` and `createdAt` (`request.time`) are immutable after creation; `updatedAt` must equal `request.time`.
5. **Secure List Queries**: Every `allow list` rule enforces `resource.data.ownerId == request.auth.uid` directly without `get()` or `exists()` lookups.

## 2. Dirty Dozen Attack Payloads (Must All Return `PERMISSION_DENIED`)
1. Unauthenticated read on `/workspaces/{uid}/members/{id}` -> Denied (`request.auth == null`).
2. Unverified email (`email_verified: false`) creating `/workspaces/{uid}` -> Denied (`isVerifiedUser()` fails).
3. Cross-tenant read (`uid != ownerId`) on `/workspaces/{otherUid}/members/{id}` -> Denied (`PII Isolation`).
4. Cross-tenant `list` query without `where('ownerId', '==', uid)` -> Denied (`allow list` checks `resource.data.ownerId == request.auth.uid`).
5. Identity spoofing on create: `{ ownerId: "victim_uid", ... }` -> Denied (`data.ownerId == request.auth.uid` fails).
6. Ghost / shadow field injection: `{ ..., isAdmin: true }` -> Denied (`keys().hasOnly(...)` fails).
7. Owner takeover on update: `affectedKeys` includes `ownerId` -> Denied (`hasOnly` excludes `ownerId` and `incoming().ownerId == existing().ownerId`).
8. Backdated `createdAt` timestamp on create (`createdAt != request.time`) -> Denied.
9. Modified `createdAt` timestamp on update -> Denied (`incoming().createdAt == existing().createdAt`).
10. ID poisoning with oversized/invalid characters (`/workspaces/bad$id` or >128 chars) -> Denied (`isValidId()` fails).
11. Oversized string payload (`description` > 300 chars or `logoUrl` > 400000 chars) -> Denied (`.size()` cap).
12. Invalid enum or negative amount (`type: "hacked"` or `amount: -5000`) -> Denied (`type in ['masuk', 'keluar']`, `amount > 0`).

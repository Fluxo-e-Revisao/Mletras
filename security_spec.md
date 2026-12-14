# Security Specification — Gestão Editorial de Revisão

## 1. Data Invariants
1. **PII Isolation**: User emails and private profile metadata live exclusively under `/users/{userId}`, readable and writable only by `request.auth.uid == userId` (or `isAdmin()`). Workspace member documents (`/workspaces/{workspaceId}/members/{memberId}`) do not store emails.
2. **Master Gate & Membership**: Access to `/workspaces/{workspaceId}/records/{recordId}` and `/workspaces/{workspaceId}/providers/{providerId}` requires verified membership at `/workspaces/{workspaceId}/members/$(request.auth.uid)` (or `isAdmin()`). Revoking a member document immediately revokes access to all subcollections.
3. **Atomic Workspace Creation**: Creating `/workspaces/{workspaceId}` requires creating `/workspaces/{workspaceId}/members/$(request.auth.uid)` with `role == 'owner'` in the same atomic batch (`existsAfter`).
4. **Immutable Ownership & Provenance**: `ownerId`, `createdBy`, `workspaceId`, and `createdAt` cannot be modified after creation.
5. **Server Timestamps**: `createdAt` and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: An `EditorialRecord` with `statusMaterial == 'Cancelado'` is locked against updates by non-owner editors (only workspace owner or admin can reopen/modify it).
7. **Strict Keys & Type Bounds**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `diff(existing()).affectedKeys().hasOnly(...)` on update, numeric bounds (`quantidadePaginas >= 1 && quantidadePaginas <= 50000`, `valorPorPagina >= 0 && valorPorPagina <= 10000`), date format regex (`^\d{4}-\d{2}-\d{2}$`), and string `.size()` caps.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated List**: `list /workspaces/ws1/records` without `request.auth`.
2. **Unverified Email Write**: `create /workspaces/ws1/records/r1` with `email_verified: false`.
3. **Shadow Field Injection (Create)**: `create /workspaces/ws1/records/r1` containing extra key `isAdminApproved: true`.
4. **Shadow Field Injection (Update)**: `update /workspaces/ws1/records/r1` modifying `statusMaterial` plus ghost key `verifiedOverride: true`.
5. **Identity Spoofing**: `create /workspaces/ws1/records/r1` with `createdBy: "other_uid"` != `request.auth.uid`.
6. **Privilege Escalation (Self-Role Promotion)**: `update /workspaces/ws1/members/user1` by viewer attempting to change `role` to `'owner'`.
7. **PII Leak (Cross-User Profile Read)**: `get /users/victim_uid` by another signed-in user `attacker_uid`.
8. **ID Poisoning**: `create /workspaces/ws1/records/invalid$id#with!chars` (fails `isValidId`).
9. **Resource Exhaustion**: `create /workspaces/ws1/records/r1` with `observacoes` > 1000 chars or `retranca` > 160 chars.
10. **Client Timestamp Forgery**: `create /workspaces/ws1/records/r1` with `createdAt` set to a forged past client timestamp instead of `request.time`.
11. **Terminal State Bypass**: Editor attempting `update /workspaces/ws1/records/r_canceled` where `existing().statusMaterial == 'Cancelado'`.
12. **Orphan Workspace Creation**: `create /workspaces/ws_orphan` without atomically creating `/workspaces/ws_orphan/members/$(request.auth.uid)` in the same batch.

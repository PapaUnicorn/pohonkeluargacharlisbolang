# Security Specification — Bolang Family Tree

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified collection and path is denied for both reads and writes.
2. **Public Genealogy Read, Admin-Only Write**: `/families/{familyId}` and `/families/{familyId}/members/{memberId}` contain non-PII genealogy records meant to be shared with all family members (`get`/`list` allowed with valid IDs and parent `familyId` match). All mutations (`create`, `update`, `delete`) require a verified Admin account.
3. **Verified Identity & Anti-Spoofing**: `isAdmin()` always checks `request.auth.token.email_verified == true` for both the bootstrapped admin (`akuninidijual01@gmail.com`) and database-backed co-admins (`/admins/{uid}`).
4. **Master Gate**: Every member document must reference an existing `/families/{familyId}` parent document on `create` and match its path `familyId`.
5. **PII Isolation**: `/admins/{uid}` stores admin email addresses and is strictly restricted to self (`request.auth.uid == uid`) or verified admins. No email/phone/address fields are permitted on public `members` documents.
6. **Immutable Ownership & Temporal Integrity**: `ownerId`, `createdBy`, `familyId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
7. **Strict Key Allowlists & Boundary Limits**: Every string and array enforces strict `.size()` limits matching `firebase-blueprint.json`, rejecting shadow fields and oversized payloads.

## 2. Adversarial Test Matrix (Dirty Dozen)
1. Unauthenticated `create` on `/families/bolang/members/m1` -> `PERMISSION_DENIED`.
2. Non-admin authenticated user `update` on `/families/bolang` -> `PERMISSION_DENIED`.
3. Spoofed admin email with `email_verified: false` -> `PERMISSION_DENIED`.
4. Shadow field injection (`isAdmin: true`) during member `create` -> `PERMISSION_DENIED`.
5. Oversized `fullName` (> 150 chars) or `notes` (> 1000 chars) -> `PERMISSION_DENIED`.
6. Invalid ID format with spaces or > 128 chars in `{memberId}` -> `PERMISSION_DENIED`.
7. Cross-family poisoning (`incoming().familyId != familyId`) -> `PERMISSION_DENIED`.
8. Orphan member write when `/families/{familyId}` does not exist -> `PERMISSION_DENIED`.
9. Overwriting immutable `createdBy` or `createdAt` on `update` -> `PERMISSION_DENIED`.
10. Client-forged `updatedAt` timestamp (`!= request.time`) -> `PERMISSION_DENIED`.
11. Unbounded `parentIds` array (> 2 elements) or `spouseIds` (> 6 elements) -> `PERMISSION_DENIED`.
12. Non-admin `get` or `list` on `/admins` PII collection -> `PERMISSION_DENIED`.

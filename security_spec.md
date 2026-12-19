# Security Specification — PHCASC Hackocolypse Portal

## Data Invariants
1. Every document in `/problems/{problemId}` matches `problemId == data.id` and `^[a-zA-Z0-9_\-]+$`.
2. Submitter PII (`email`, `wantsEmailConfirmation`) is isolated in `/problems/{problemId}/private/contact` and never exposed on public problem documents.
3. Newly created problems MUST start with `status: "Pending"`, `upvoteCount: 0`, `commentCount: 0`, `authorUid == request.auth.uid`, and server timestamps (`request.time`).
4. Public visitors can only read `Approved` or `Solved` problems and their comments; `Pending` and `Rejected` items are restricted to admins or the problem's author.
5. Upvotes require an atomic `writeBatch` creating/deleting `/problems/{problemId}/upvotes/{uid}` alongside `upvoteCount` delta of ±1.
6. Admin passcode verification and optional confirmation email dispatch run exclusively on the Express backend (`server.ts`); private secrets are never prefixed with `VITE_`.

## Red Team Checklist (Dirty Dozen Cases Blocked)
1. **Self-approval on create** (`status: "Approved"`): Denied by `incoming().status == 'Pending'`.
2. **Counter inflation on create** (`upvoteCount: 999`): Denied by `incoming().upvoteCount == 0`.
3. **Identity spoofing** (`authorUid: "other-uid"`): Denied by `incoming().authorUid == request.auth.uid`.
4. **Shadow/ghost field injection** (`isVerified: true`): Denied by `keys().hasOnly(...)`.
5. **Unverified email admin spoofing** (`email: admin, email_verified: false`): Denied by `isVerifiedUser()`.
6. **Direct PII scraping** (`get /problems/{id}/private/contact` as stranger): Denied by `isAdmin() || existing().authorUid == request.auth.uid`.
7. **Unauthorized list query** (`list /problems` without status filter while anonymous): Denied by `isPublicStatus(resource.data.status)`.
8. **ID poisoning** (1KB junk doc ID): Denied by `isValidId()` regex & length check.
9. **Oversized attachment metadata** (`attachmentSize: 999999999`): Denied by `<= 10485760`.
10. **Javascript URL injection** (`attachmentUrl: "javascript:alert(1)"`): Denied by `url.matches('^https://.*')`.
11. **Duplicate upvote without ledger doc**: Denied by `existsAfter(.../upvotes/{uid})`.
12. **Client-forged timestamps** (`createdAt` != `request.time`): Denied by `incoming().createdAt == request.time`.

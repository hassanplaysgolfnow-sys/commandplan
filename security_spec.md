# CommandPlan Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` and `/workspaces/{userId}` is strictly owned by `request.auth.uid == userId` and requires `request.auth.token.email_verified == true`.
2. Collection `list` queries on `/users` and `/workspaces` are explicitly denied (`allow list: if false;`) to prevent cross-user enumeration or PII leakage.
3. Document IDs must match `^[a-zA-Z0-9_\-]+$` and stay within 128 characters.
4. All arrays (`tasks`, `schoolClasses`, `exams`, `studyPlan`, `scheduleBlocks`, `alarms`, `reminders`, `flashcards`, `soundSettings.customTracks`) have strict maximum lengths and validate map elements.
5. `ownerId`, `uid`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read on `/workspaces/userA` -> `PERMISSION_DENIED`.
2. Cross-user read on `/users/userA` signed in as `userB` -> `PERMISSION_DENIED`.
3. Unverified email write (`email_verified: false`) on `/workspaces/userA` -> `PERMISSION_DENIED`.
4. Collection list query on `/users` -> `PERMISSION_DENIED`.
5. Shadow field injection (`isAdmin: true`) on `/users/userA` create -> `PERMISSION_DENIED`.
6. Shadow field injection (`extraField: "x"`) on `/workspaces/userA` update -> `PERMISSION_DENIED`.
7. Identity spoofing (`ownerId: "userB"`) on `/workspaces/userA` create -> `PERMISSION_DENIED`.
8. Immutable field tampering (`ownerId` changed) on `/workspaces/userA` update -> `PERMISSION_DENIED`.
9. Client-spoofed `updatedAt` not matching `request.time` -> `PERMISSION_DENIED`.
10. Oversized `brainDump` (> 50,000 chars) -> `PERMISSION_DENIED`.
11. Invalid `activeMode` (`"hacker"`) -> `PERMISSION_DENIED`.
12. Path ID poisoning (`userId` > 128 chars or containing invalid characters) -> `PERMISSION_DENIED`.

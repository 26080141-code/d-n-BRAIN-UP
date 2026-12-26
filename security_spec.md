# Brain Up V2 — Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: `/profiles/{userId}` stores only public game card fields (`displayName`, `avatarHue`, `friendCode`, `brainIndex`, pillar scores, streak, 2P record). No `email`, `phone`, or private identifiers are ever persisted to Firestore.
2. **Owner-Only Profile Writes**: A signed-in, verified user can create or update only their own `/profiles/{auth.uid}` document. `uid`, `friendCode`, and `isPublic` are immutable after creation.
3. **Scoped Friendships**: `/friendRequests/{requestId}` requires `fromUid == request.auth.uid` on create, forbids self-friending, verifies target profile exists via `exists()`, allows only the recipient (`toUid`) to accept (`pending` -> `accepted`), and restricts reads/deletes to the 2 participants.
4. **Match Room Integrity & Terminal Locking**: `/matches/{matchId}` validates `code`, `gameId`, `mode`, `caroBoard` (exact 121 chars `[012]`), score bounds, immutable fields (`hostUid`, `gameId`, `code`, `seed`, `createdAt`), and forbids any updates once `status` is `finished` or `cancelled`.
5. **Server Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Creating `/profiles/victim_uid` while signed in as `attacker_uid`.
2. Creating `/profiles/{uid}` with extra shadow field `{ isAdmin: true }`.
3. Creating `/profiles/{uid}` with `brainIndex: 99999` (out of `[0, 1000]` range).
4. Updating `/profiles/{uid}` to tamper with immutable `friendCode`.
5. Creating `/friendRequests/self` with `fromUid == toUid`.
6. Creating `/friendRequests/spoof` with `fromUid != request.auth.uid`.
7. Updating `/friendRequests/{id}` as sender (`fromUid`) to force `status: 'accepted'`.
8. Reading `/friendRequests/{id}` as a third user not in `participants`.
9. Creating `/matches/{id}` with `status: 'playing'` or `winnerUid` pre-set.
10. Joining a `mode: 'friend'` match when `request.auth.uid != invitedUid`.
11. Updating a `matches/{id}` document after `status == 'finished'`.
12. Injecting invalid `caroBoard` string length or non-`[012]` characters into `/matches/{id}`.

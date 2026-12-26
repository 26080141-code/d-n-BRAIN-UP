import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CloudProfile,
  DuelGameId,
  FriendRequestRecord,
  MatchRoom,
  PlayerState,
} from './types';
import { calculateBrainIndex, getRankInfo } from './brainMath';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMPTY_CARO_BOARD = '0'.repeat(121);

export function generateFriendCode(seedStr?: string): string {
  if (seedStr) {
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    let out = '';
    for (let i = 0; i < 4; i++) {
      const idx = Math.abs((h >> (i * 5)) % ALPHABET.length);
      out += ALPHABET[idx];
    }
    return `BR-${out}`;
  }
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return `BR-${out}`;
}

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  }
  return out;
}

function sanitizeName(raw: string | null | undefined): string {
  const cleaned = (raw || 'Bạn Brain Up').trim().replace(/\s+/g, ' ').slice(0, 40);
  return cleaned.length > 0 ? cleaned : 'Bạn Brain Up';
}

function friendEdgeId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function clampInt(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

/** Sync current local player stats to public-safe `/profiles/{uid}` (no email/PII). */
export async function syncMyProfile(user: User, localState: PlayerState): Promise<CloudProfile> {
  const path = `profiles/${user.uid}`;
  const brainIndex = clampInt(calculateBrainIndex(localState.pillarScores), 0, 1000);
  const { current: rank } = getRankInfo(brainIndex);
  const avatarHue =
    typeof localState.avatarHue === 'number'
      ? clampInt(localState.avatarHue, 0, 360)
      : Math.abs(
          Array.from(user.uid).reduce((acc, ch) => acc + ch.charCodeAt(0) * 13, 0) % 360
        );

  const totalWins2P = clampInt(localState.totalWins2P ?? 0, 0, 100000);
  const totalMatches2P = Math.max(totalWins2P, clampInt(localState.totalMatches2P ?? 0, 0, 100000));

  try {
    const ref = doc(db, 'profiles', user.uid);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      const friendCode = localState.friendCode?.match(/^BR-[A-Z0-9]{4}$/)
        ? localState.friendCode
        : generateFriendCode(user.uid);
      const payload = {
        uid: user.uid,
        displayName: sanitizeName(localState.playerName !== 'Bạn mới' ? localState.playerName : user.displayName),
        avatarHue,
        friendCode,
        isPublic: true,
        brainIndex,
        logicScore: clampInt(localState.pillarScores.logic, 0, 1000),
        memoryScore: clampInt(localState.pillarScores.memory, 0, 1000),
        reflexScore: clampInt(localState.pillarScores.reflex, 0, 1000),
        rankLevel: clampInt(rank.level, 1, 7),
        streak: clampInt(localState.streak, 0, 10000),
        totalWins2P,
        totalMatches2P,
        totalSessions: clampInt(localState.totalSessions, 0, 1000000),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payload);
      return { ...payload };
    }

    const existing = snap.data() as CloudProfile;
    const mergedBrainIndex = Math.max(brainIndex, clampInt(existing.brainIndex ?? 0, 0, 1000));
    const mergedLogic = Math.max(clampInt(localState.pillarScores.logic, 0, 1000), existing.logicScore ?? 120);
    const mergedMemory = Math.max(clampInt(localState.pillarScores.memory, 0, 1000), existing.memoryScore ?? 120);
    const mergedReflex = Math.max(clampInt(localState.pillarScores.reflex, 0, 1000), existing.reflexScore ?? 120);
    const mergedRank = getRankInfo(mergedBrainIndex).current.level;
    const mergedWins = Math.max(totalWins2P, existing.totalWins2P ?? 0);
    const mergedMatches = Math.max(mergedWins, totalMatches2P, existing.totalMatches2P ?? 0);
    const mergedSessions = Math.max(clampInt(localState.totalSessions, 0, 1000000), existing.totalSessions ?? 0);
    const mergedStreak = Math.max(clampInt(localState.streak, 0, 10000), existing.streak ?? 0);
    const displayName = sanitizeName(
      localState.playerName && localState.playerName !== 'Bạn mới'
        ? localState.playerName
        : existing.displayName || user.displayName
    );

    const updatePayload = {
      displayName,
      avatarHue: existing.avatarHue ?? avatarHue,
      brainIndex: mergedBrainIndex,
      logicScore: mergedLogic,
      memoryScore: mergedMemory,
      reflexScore: mergedReflex,
      rankLevel: clampInt(mergedRank, 1, 7),
      streak: mergedStreak,
      totalWins2P: mergedWins,
      totalMatches2P: mergedMatches,
      totalSessions: mergedSessions,
      updatedAt: serverTimestamp(),
    };

    await updateDoc(ref, updatePayload);
    return {
      ...existing,
      ...updatePayload,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateDisplayName(uid: string, newName: string): Promise<void> {
  const path = `profiles/${uid}`;
  const cleaned = sanitizeName(newName);
  try {
    await updateDoc(doc(db, 'profiles', uid), {
      displayName: cleaned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchLeaderboard(maxCount = 25): Promise<CloudProfile[]> {
  const path = 'profiles';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy('brainIndex', 'desc'),
      limit(maxCount)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CloudProfile);
  } catch (error) {
    // Fallback if composite index is still building: unordered bounded read then client sort
    try {
      const qFallback = query(
        collection(db, path),
        where('isPublic', '==', true),
        limit(maxCount)
      );
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => d.data() as CloudProfile)
        .sort((a, b) => (b.brainIndex ?? 0) - (a.brainIndex ?? 0));
    } catch (innerError) {
      handleFirestoreError(innerError, OperationType.LIST, path);
    }
  }
}

export async function findProfileByFriendCode(rawCode: string): Promise<CloudProfile | null> {
  const normalized = rawCode.trim().toUpperCase().replace(/\s+/g, '');
  const formatted = normalized.startsWith('BR-')
    ? normalized
    : normalized.length === 4
    ? `BR-${normalized}`
    : normalized;

  if (!/^BR-[A-Z0-9]{4}$/.test(formatted)) {
    return null;
  }

  const path = 'profiles';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      where('friendCode', '==', formatted),
      limit(3)
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].data() as CloudProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendFriendRequest(
  me: CloudProfile,
  target: CloudProfile
): Promise<'sent' | 'already' | 'self'> {
  if (me.uid === target.uid) return 'self';
  const id = friendEdgeId(me.uid, target.uid);
  const path = `friendRequests/${id}`;
  try {
    const ref = doc(db, 'friendRequests', id);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) return 'already';

    await setDoc(ref, {
      fromUid: me.uid,
      toUid: target.uid,
      fromName: sanitizeName(me.displayName),
      toName: sanitizeName(target.displayName),
      fromBrainIndex: clampInt(me.brainIndex, 0, 1000),
      toBrainIndex: clampInt(target.brainIndex, 0, 1000),
      participants: [me.uid, target.uid],
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return 'sent';
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', requestId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendEdge(requestId: string): Promise<void> {
  const path = `friendRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeFriendEdges(
  uid: string,
  onData: (edges: FriendRequestRecord[]) => void
): Unsubscribe {
  const path = 'friendRequests';
  const q = query(
    collection(db, path),
    where('participants', 'array-contains', uid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FriendRequestRecord, 'id'>),
      }));
      onData(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMatchInvites(
  uid: string,
  onData: (rooms: MatchRoom[]) => void
): Unsubscribe {
  const path = 'matches';
  const q = query(
    collection(db, path),
    where('invitedUid', '==', uid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const waiting = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRoom, 'id'>) }))
        .filter((r) => r.status === 'waiting');
      onData(waiting);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeMatchRoom(
  matchId: string,
  onData: (room: MatchRoom | null) => void
): Unsubscribe {
  const path = `matches/${matchId}`;
  return onSnapshot(
    doc(db, 'matches', matchId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<MatchRoom, 'id'>) });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

async function createMatchRoomDoc(
  me: CloudProfile,
  gameId: DuelGameId,
  mode: 'public' | 'friend',
  invitedUid: string | null
): Promise<MatchRoom> {
  const code = generateRoomCode();
  const matchId = code; // deterministic uppercase 6-char room ID so join-by-code uses direct getDoc!
  const seed = Math.floor(10000 + Math.random() * 2000000000);
  const path = `matches/${matchId}`;
  const data = {
    code,
    gameId,
    mode,
    hostUid: me.uid,
    hostName: sanitizeName(me.displayName),
    hostBrainIndex: clampInt(me.brainIndex, 0, 1000),
    guestUid: null,
    guestName: null,
    guestBrainIndex: 0,
    invitedUid,
    participants: [me.uid],
    status: 'waiting' as const,
    seed,
    hostScore: 0,
    guestScore: 0,
    hostDone: false,
    guestDone: false,
    winnerUid: null,
    turnUid: me.uid,
    caroBoard: EMPTY_CARO_BOARD,
    lastMoveIdx: -1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'matches', matchId), data);
    return {
      id: matchId,
      ...data,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createPrivateRoom(me: CloudProfile, gameId: DuelGameId): Promise<MatchRoom> {
  return createMatchRoomDoc(me, gameId, 'public', null);
}

export async function challengeFriend(
  me: CloudProfile,
  friendUid: string,
  gameId: DuelGameId
): Promise<MatchRoom> {
  return createMatchRoomDoc(me, gameId, 'friend', friendUid);
}

/** Quick Match: join an existing waiting public room for the game, or create a new one. */
export async function quickMatch(me: CloudProfile, gameId: DuelGameId): Promise<MatchRoom> {
  const path = 'matches';
  try {
    const q = query(
      collection(db, path),
      where('mode', '==', 'public'),
      where('status', '==', 'waiting'),
      limit(12)
    );
    const snap = await getDocs(q);
    const candidate = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRoom, 'id'>) }))
      .find((r) => r.gameId === gameId && r.hostUid !== me.uid && !r.guestUid);

    if (candidate) {
      return joinMatchRoom(me, candidate);
    }
    return createMatchRoomDoc(me, gameId, 'public', null);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinRoomByCode(me: CloudProfile, rawCode: string): Promise<MatchRoom | 'not_found' | 'full' | 'self'> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) return 'not_found';
  const path = `matches/${code}`;
  try {
    const snap = await getDoc(doc(db, 'matches', code));
    if (!snap.exists()) return 'not_found';
    const room = { id: snap.id, ...(snap.data() as Omit<MatchRoom, 'id'>) };
    if (room.hostUid === me.uid) return 'self';
    if (room.status !== 'waiting' || room.guestUid) return 'full';
    return joinMatchRoom(me, room);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function joinMatchRoom(me: CloudProfile, room: MatchRoom): Promise<MatchRoom> {
  const path = `matches/${room.id}`;
  try {
    await updateDoc(doc(db, 'matches', room.id), {
      guestUid: me.uid,
      guestName: sanitizeName(me.displayName),
      guestBrainIndex: clampInt(me.brainIndex, 0, 1000),
      participants: [room.hostUid, me.uid],
      status: 'playing',
      turnUid: room.hostUid,
      updatedAt: serverTimestamp(),
    });
    return {
      ...room,
      guestUid: me.uid,
      guestName: sanitizeName(me.displayName),
      guestBrainIndex: clampInt(me.brainIndex, 0, 1000),
      participants: [room.hostUid, me.uid],
      status: 'playing',
      turnUid: room.hostUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelMatchRoom(matchId: string): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    await updateDoc(doc(db, 'matches', matchId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushCaroMove(
  matchId: string,
  nextBoard: string,
  lastMoveIdx: number,
  nextTurnUid: string,
  winnerUid: string | null
): Promise<void> {
  const path = `matches/${matchId}`;
  try {
    const payload: Record<string, unknown> = {
      caroBoard: nextBoard,
      lastMoveIdx,
      turnUid: nextTurnUid,
      updatedAt: serverTimestamp(),
    };
    if (winnerUid) {
      payload.status = 'finished';
      payload.winnerUid = winnerUid;
    }
    await updateDoc(doc(db, 'matches', matchId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushRaceScore(
  matchId: string,
  isHost: boolean,
  score: number,
  done: boolean,
  currentRoom: MatchRoom
): Promise<void> {
  const path = `matches/${matchId}`;
  const clamped = clampInt(score, 0, 5000);
  try {
    const nextHostScore = isHost ? clamped : currentRoom.hostScore;
    const nextGuestScore = isHost ? currentRoom.guestScore : clamped;
    const nextHostDone = isHost ? done : currentRoom.hostDone;
    const nextGuestDone = isHost ? currentRoom.guestDone : done;

    const payload: Record<string, unknown> = isHost
      ? { hostScore: clamped, hostDone: done, updatedAt: serverTimestamp() }
      : { guestScore: clamped, guestDone: done, updatedAt: serverTimestamp() };

    if (nextHostDone && nextGuestDone) {
      payload.status = 'finished';
      payload.winnerUid =
        nextHostScore > nextGuestScore
          ? currentRoom.hostUid
          : nextGuestScore > nextHostScore
          ? currentRoom.guestUid ?? 'draw'
          : 'draw';
    }
    await updateDoc(doc(db, 'matches', matchId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

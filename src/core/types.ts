export type PillarId = 'logic' | 'memory' | 'reflex';

export type GameId =
  | 'vua-tieng-viet'
  | 'noi-tu'
  | 'caro-ai'
  | 'co-vua'
  | 'co-tuong'
  | 'chimp-test'
  | 'memory-grid'
  | 'stroop'
  | 'speed-math'
  | 'bang-schulte';

export type DuelGameId = 'caro-ai' | 'stroop' | 'speed-math' | 'memory-grid';

export type NavTab = 'home' | 'library' | 'arena' | 'stats';

export type BrainyMood =
  | 'welcome'
  | 'happy'
  | 'wink'
  | 'celebrate'
  | 'encourage'
  | 'think';

export interface GameMeta {
  id: GameId;
  title: string;
  shortDesc: string;
  pillar: PillarId;
  instructions: [string, string];
  durationLabel: string;
  accentBg: string;
  accentDark: string;
  badgeColor: string;
  maxExpectedRawScore: number;
}

export interface UpcomingGameMeta {
  id: string;
  title: string;
  shortDesc: string;
  pillar: PillarId;
}

export interface GameResult {
  gameId: GameId;
  score: number;
  maxCombo: number;
  accuracy?: number; // 0..100
  durationSec?: number;
  won?: boolean;
  summaryLine?: string;
}

export interface PillarScores {
  logic: number;  // 0..1000
  memory: number; // 0..1000
  reflex: number; // 0..1000
}

export interface DayActivity {
  date: string; // YYYY-MM-DD
  sessions: number;
  dailyCompleted: boolean;
}

export interface PlayerState {
  playerName: string;
  streak: number;
  lastActiveDate: string | null;
  bestScores: Record<GameId, number>;
  pillarScores: PillarScores;
  totalSessions: number;
  totalWins2P: number;
  totalMatches2P: number;
  totalXP: number;
  history: Record<string, DayActivity>;
  dailyDate: string;
  dailyGameIds: GameId[];
  dailyCompletedIds: GameId[];
  recentGameIds: GameId[];
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  friendCode?: string;
  avatarHue?: number;
}

export interface HudSnapshot {
  score: number;
  hearts?: number;
  maxHearts?: number;
  combo: number;
  timeRatio?: number;
  timeLabel?: string;
  roundLabel?: string;
}

export interface GameProps {
  onComplete: (result: GameResult) => void;
  onExit: () => void;
  onHudUpdate: (hud: HudSnapshot) => void;
  onFeedback: (type: 'correct' | 'wrong' | 'combo' | 'milestone', text?: string, deltaScore?: number) => void;
  soundEnabled: boolean;
  paused: boolean;
}

export interface RankInfo {
  level: number;
  name: string;
  minIndex: number;
  maxIndex: number;
  color: string;
  accentHex: string;
  tagline: string;
}

// ---- Cloud / Multiplayer V2 Types ----
export interface CloudProfile {
  uid: string;
  displayName: string;
  avatarHue: number;
  friendCode: string;
  isPublic: boolean;
  brainIndex: number;
  logicScore: number;
  memoryScore: number;
  reflexScore: number;
  rankLevel: number;
  streak: number;
  totalWins2P: number;
  totalMatches2P: number;
  totalSessions: number;
  updatedAt?: unknown;
}

export interface FriendRequestRecord {
  id: string;
  fromUid: string;
  toUid: string;
  fromName: string;
  toName: string;
  fromBrainIndex: number;
  toBrainIndex: number;
  participants: string[];
  status: 'pending' | 'accepted';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MatchRoom {
  id: string;
  code: string;
  gameId: DuelGameId;
  mode: 'public' | 'friend';
  hostUid: string;
  hostName: string;
  hostBrainIndex: number;
  guestUid: string | null;
  guestName: string | null;
  guestBrainIndex: number;
  invitedUid: string | null;
  participants: string[];
  status: 'waiting' | 'playing' | 'finished' | 'cancelled';
  seed: number;
  hostScore: number;
  guestScore: number;
  hostDone: boolean;
  guestDone: boolean;
  winnerUid: string | null;
  turnUid: string | null;
  caroBoard: string;
  lastMoveIdx: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

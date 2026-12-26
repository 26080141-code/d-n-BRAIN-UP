import { GameId, GameResult, PlayerState } from './types';
import { computePillarGain, getTodayKey, pickDailyGames } from './brainMath';
import { getGameById } from '../data/games';

const STORAGE_KEY = 'brain_up_state_v1';

export function createInitialState(): PlayerState {
  const today = getTodayKey();
  return {
    playerName: 'Bạn mới',
    streak: 1,
    lastActiveDate: null,
    bestScores: {
      'vua-tieng-viet': 0,
      'noi-tu': 0,
      'caro-ai': 0,
      'co-vua': 0,
      'co-tuong': 0,
      'chimp-test': 0,
      'memory-grid': 0,
      stroop: 0,
      'speed-math': 0,
      'bang-schulte': 0,
    },
    pillarScores: {
      logic: 120,
      memory: 120,
      reflex: 120,
    },
    totalSessions: 0,
    totalWins2P: 0,
    totalMatches2P: 0,
    totalXP: 0,
    history: {},
    dailyDate: today,
    dailyGameIds: pickDailyGames(today),
    dailyCompletedIds: [],
    recentGameIds: [],
    theme: 'light',
    soundEnabled: true,
    avatarHue: 250,
  };
}

export function loadPlayerState(): PlayerState {
  const fallback = createInitialState();
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerState>;
    const today = getTodayKey();

    const mergedBest: Record<GameId, number> = {
      ...fallback.bestScores,
      ...(parsed.bestScores ?? {}),
    };

    const dailyChanged =
      parsed.dailyDate !== today ||
      !Array.isArray(parsed.dailyGameIds) ||
      parsed.dailyGameIds.length !== 3;

    let streak = typeof parsed.streak === 'number' ? parsed.streak : 0;
    const lastActive = parsed.lastActiveDate ?? null;
    if (lastActive) {
      const yesterday = getTodayKey(-1);
      if (lastActive !== today && lastActive !== yesterday) {
        streak = 0;
      }
    }

    return {
      playerName: parsed.playerName || fallback.playerName,
      streak,
      lastActiveDate: lastActive,
      bestScores: mergedBest,
      pillarScores: {
        logic: Math.min(1000, Math.max(0, parsed.pillarScores?.logic ?? fallback.pillarScores.logic)),
        memory: Math.min(1000, Math.max(0, parsed.pillarScores?.memory ?? fallback.pillarScores.memory)),
        reflex: Math.min(1000, Math.max(0, parsed.pillarScores?.reflex ?? fallback.pillarScores.reflex)),
      },
      totalSessions: parsed.totalSessions ?? 0,
      totalWins2P: parsed.totalWins2P ?? 0,
      totalMatches2P: Math.max(parsed.totalWins2P ?? 0, parsed.totalMatches2P ?? 0),
      totalXP: parsed.totalXP ?? 0,
      history: parsed.history ?? {},
      dailyDate: today,
      dailyGameIds: dailyChanged ? pickDailyGames(today) : (parsed.dailyGameIds as GameId[]),
      dailyCompletedIds: dailyChanged ? [] : (parsed.dailyCompletedIds ?? []),
      recentGameIds: Array.isArray(parsed.recentGameIds) ? parsed.recentGameIds : [],
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      soundEnabled: parsed.soundEnabled !== false,
      friendCode: parsed.friendCode,
      avatarHue: parsed.avatarHue ?? fallback.avatarHue,
    };
  } catch {
    return fallback;
  }
}

export function savePlayerState(state: PlayerState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage unavailable
  }
}

export interface AppliedSessionMeta {
  nextState: PlayerState;
  isNewBest: boolean;
  pillarGain: number;
  xpGain: number;
  completedDailyNow: boolean;
}

export function applyGameResult(prev: PlayerState, result: GameResult): AppliedSessionMeta {
  const today = getTodayKey();
  const yesterday = getTodayKey(-1);
  const game = getGameById(result.gameId);

  const prevBest = prev.bestScores[result.gameId] ?? 0;
  const isNewBest = result.score > prevBest && result.score > 0;

  const currentPillar = prev.pillarScores[game.pillar];
  const pillarGain =
    result.score > 0
      ? computePillarGain(result.score, game.maxExpectedRawScore, currentPillar, isNewBest)
      : 2;

  const nextPillarScore = Math.min(1000, currentPillar + pillarGain);

  let nextStreak = prev.streak;
  if (prev.lastActiveDate !== today) {
    nextStreak =
      prev.lastActiveDate === yesterday
        ? prev.streak + 1
        : Math.max(1, prev.streak === 0 ? 1 : prev.streak);
  }

  const isSameDay = prev.dailyDate === today;
  const dailyGameIds = isSameDay ? prev.dailyGameIds : pickDailyGames(today);
  const baseCompleted = isSameDay ? prev.dailyCompletedIds : [];
  const wasAllDone = baseCompleted.length >= dailyGameIds.length;
  const nextDailyCompleted =
    dailyGameIds.includes(result.gameId) && !baseCompleted.includes(result.gameId)
      ? [...baseCompleted, result.gameId]
      : baseCompleted;
  const completedDailyNow = !wasAllDone && nextDailyCompleted.length >= dailyGameIds.length;

  const prevDay = prev.history[today] ?? { date: today, sessions: 0, dailyCompleted: false };
  const nextHistory = {
    ...prev.history,
    [today]: {
      date: today,
      sessions: prevDay.sessions + 1,
      dailyCompleted:
        prevDay.dailyCompleted || completedDailyNow || nextDailyCompleted.length >= dailyGameIds.length,
    },
  };

  const nextRecent = [
    result.gameId,
    ...prev.recentGameIds.filter((id) => id !== result.gameId),
  ].slice(0, 4);

  const xpGain =
    Math.max(15, Math.round(result.score * 0.4) + (isNewBest ? 35 : 0) + (completedDailyNow ? 80 : 0));

  const nextState: PlayerState = {
    ...prev,
    streak: nextStreak,
    lastActiveDate: today,
    bestScores: {
      ...prev.bestScores,
      [result.gameId]: Math.max(prevBest, result.score),
    },
    pillarScores: {
      ...prev.pillarScores,
      [game.pillar]: nextPillarScore,
    },
    totalSessions: prev.totalSessions + 1,
    totalXP: prev.totalXP + xpGain,
    history: nextHistory,
    dailyDate: today,
    dailyGameIds,
    dailyCompletedIds: nextDailyCompleted,
    recentGameIds: nextRecent,
  };

  return {
    nextState,
    isNewBest,
    pillarGain,
    xpGain,
    completedDailyNow,
  };
}

/** Reward players after finishing a real 2P duel match! */
export function applyDuelReward(
  prev: PlayerState,
  gameId: GameId,
  outcome: 'win' | 'loss' | 'draw'
): PlayerState {
  const today = getTodayKey();
  const game = getGameById(gameId);
  const bonus = outcome === 'win' ? 28 : outcome === 'draw' ? 14 : 6;
  const xpBonus = outcome === 'win' ? 95 : outcome === 'draw' ? 50 : 25;

  const prevDay = prev.history[today] ?? { date: today, sessions: 0, dailyCompleted: false };
  return {
    ...prev,
    pillarScores: {
      ...prev.pillarScores,
      [game.pillar]: Math.min(1000, prev.pillarScores[game.pillar] + bonus),
    },
    totalSessions: prev.totalSessions + 1,
    totalMatches2P: prev.totalMatches2P + 1,
    totalWins2P: prev.totalWins2P + (outcome === 'win' ? 1 : 0),
    totalXP: prev.totalXP + xpBonus,
    lastActiveDate: today,
    streak: Math.max(1, prev.streak),
    history: {
      ...prev.history,
      [today]: {
        date: today,
        sessions: prevDay.sessions + 1,
        dailyCompleted: prevDay.dailyCompleted,
      },
    },
  };
}

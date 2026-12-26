import { ChessBotLevel, ChessBotResponse, computeBestChessMove } from './chessAI';

export type { ChessBotLevel, ChessBotResponse };

export interface ChessPuzzle {
  id: string;
  title: string;
  difficulty: 1 | 2 | 3; // 1: Mate in 1, 2: Mate in 2, 3: Tactic gain
  fen: string;
  solution: string[]; // UCI format ["d1d8"]
  hint: string;
}

const SOLVED_KEY = 'brain_up_chess_puzzles_solved_v1';

export function loadSolvedChessPuzzleIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SOLVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function markChessPuzzleSolved(puzzleId: string): string[] {
  const cur = new Set(loadSolvedChessPuzzleIds());
  cur.add(puzzleId);
  const next = Array.from(cur);
  try {
    window.localStorage.setItem(SOLVED_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/**
 * Thin Web Worker client with safe async setTimeout fallback
 * for browsers/environments without Module Worker support.
 */
export class ChessBotClient {
  private worker: Worker | null = null;
  private reqCounter = 0;
  private pending = new Map<number, (res: ChessBotResponse) => void>();
  private fallbackTimers: number[] = [];

  constructor() {
    if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./chessBot.worker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (event: MessageEvent<ChessBotResponse & { requestId?: number }>) => {
          const { requestId, bestMove, evalScore } = event.data;
          if (typeof requestId === 'number' && this.pending.has(requestId)) {
            const resolve = this.pending.get(requestId)!;
            this.pending.delete(requestId);
            resolve({ bestMove, evalScore });
          }
        };
        this.worker.onerror = () => {
          this.worker?.terminate();
          this.worker = null;
        };
      } catch {
        this.worker = null;
      }
    }
  }

  public requestMove(fen: string, level: ChessBotLevel): Promise<ChessBotResponse> {
    if (this.worker) {
      return new Promise((resolve) => {
        const requestId = ++this.reqCounter;
        this.pending.set(requestId, resolve);
        this.worker?.postMessage({ fen, level, requestId });
      });
    }

    // Safe non-blocking fallback if Worker unavailable
    return new Promise((resolve) => {
      const id = window.setTimeout(() => {
        this.fallbackTimers = this.fallbackTimers.filter((t) => t !== id);
        resolve(computeBestChessMove(fen, level));
      }, 60);
      this.fallbackTimers.push(id);
    });
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.pending.clear();
    for (const id of this.fallbackTimers) {
      window.clearTimeout(id);
    }
    this.fallbackTimers = [];
  }
}

export function computeChessPuzzleScore(
  solvedCount: number,
  difficultySum: number,
  hintsUsed: number,
  mistakes: number
): number {
  const base = solvedCount * 55 + difficultySum * 20;
  const penalty = hintsUsed * 12 + mistakes * 8;
  return Math.max(30, Math.min(380, base - penalty));
}

export function computeChessBotMatchScore(
  level: ChessBotLevel,
  outcome: 'win' | 'draw' | 'loss',
  plyCount: number
): number {
  const levelBonus: Record<ChessBotLevel, number> = {
    400: 120,
    800: 185,
    1200: 255,
    1600: 325,
  };
  if (outcome === 'win') return levelBonus[level];
  if (outcome === 'draw') return Math.round(levelBonus[level] * 0.62);
  // Encouraging practice points if player fought > 15 moves (30 plies)
  return plyCount >= 30 ? Math.round(levelBonus[level] * 0.35) : 35;
}

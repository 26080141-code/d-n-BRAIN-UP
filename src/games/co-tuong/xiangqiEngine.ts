import { XiangqiBotDifficulty, XiangqiBotResponse, computeBestXiangqiMove } from './xiangqiAI';

export type { XiangqiBotDifficulty, XiangqiBotResponse };

export type XiangqiLabelMode = 'han' | 'vi';

export interface XiangqiPuzzle {
  id: string;
  title: string;
  difficulty: 1 | 2 | 3; // 1: Sát 1 nước, 2: Sát 2 nước, 3: Cờ tàn chiến thuật
  fen: string;
  solution: Array<{ from: [number, number]; to: [number, number] }>;
  hint: string;
}

const SOLVED_KEY = 'brain_up_xiangqi_puzzles_solved_v1';
const LABEL_MODE_KEY = 'brain_up_xiangqi_label_mode_v1';

export function loadXiangqiLabelMode(): XiangqiLabelMode {
  if (typeof window === 'undefined') return 'vi';
  try {
    const val = window.localStorage.getItem(LABEL_MODE_KEY);
    return val === 'han' ? 'han' : 'vi';
  } catch {
    return 'vi';
  }
}

export function saveXiangqiLabelMode(mode: XiangqiLabelMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LABEL_MODE_KEY, mode);
  } catch {
    // ignore storage errors
  }
}

export function loadSolvedXiangqiPuzzleIds(): string[] {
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

export function markXiangqiPuzzleSolved(puzzleId: string): string[] {
  const cur = new Set(loadSolvedXiangqiPuzzleIds());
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
 * Dedicated Web Worker client for Xiangqi AI with automatic safe async fallback
 * if Module Workers are unsupported in the runtime.
 */
export class XiangqiBotClient {
  private worker: Worker | null = null;
  private reqCounter = 0;
  private pending = new Map<number, (res: XiangqiBotResponse) => void>();
  private fallbackTimers: number[] = [];

  constructor() {
    if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
      try {
        this.worker = new Worker(new URL('./xiangqiBot.worker.ts', import.meta.url), {
          type: 'module',
        });
        this.worker.onmessage = (
          event: MessageEvent<XiangqiBotResponse & { requestId?: number }>
        ) => {
          const { requestId, bestMove, score } = event.data;
          if (typeof requestId === 'number' && this.pending.has(requestId)) {
            const resolve = this.pending.get(requestId)!;
            this.pending.delete(requestId);
            resolve({ bestMove, score });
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

  public requestMove(fen: string, difficulty: XiangqiBotDifficulty): Promise<XiangqiBotResponse> {
    if (this.worker) {
      return new Promise((resolve) => {
        const requestId = ++this.reqCounter;
        this.pending.set(requestId, resolve);
        this.worker?.postMessage({ fen, difficulty, requestId });
      });
    }

    return new Promise((resolve) => {
      const id = window.setTimeout(() => {
        this.fallbackTimers = this.fallbackTimers.filter((t) => t !== id);
        resolve(computeBestXiangqiMove(fen, difficulty));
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

export function computeXiangqiPuzzleScore(
  solvedCount: number,
  difficultySum: number,
  hintsUsed: number,
  mistakes: number
): number {
  const base = solvedCount * 58 + difficultySum * 22;
  const penalty = hintsUsed * 12 + mistakes * 8;
  return Math.max(30, Math.min(390, base - penalty));
}

export function computeXiangqiBotMatchScore(
  difficulty: XiangqiBotDifficulty,
  outcome: 'win' | 'draw' | 'loss',
  plyCount: number
): number {
  const bonus: Record<XiangqiBotDifficulty, number> = {
    easy: 135,
    medium: 215,
    hard: 305,
  };
  if (outcome === 'win') return bonus[difficulty];
  if (outcome === 'draw') return Math.round(bonus[difficulty] * 0.62);
  return plyCount >= 30 ? Math.round(bonus[difficulty] * 0.35) : 35;
}

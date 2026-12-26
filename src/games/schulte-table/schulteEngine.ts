export type SchulteGridSize = 3 | 5 | 6;
export type SchulteMode = 'classic' | 'reverse' | 'dual';
export type SchulteColorGroup = 'neutral' | 'red' | 'blue';

export interface SchulteCell {
  id: string;
  value: number;
  color: SchulteColorGroup;
}

export interface SchulteTarget {
  value: number;
  color: SchulteColorGroup;
}

export interface SchulteConfig {
  gridSize: SchulteGridSize;
  mode: SchulteMode;
  showFocalDot: boolean;
  keepCellsVisible: boolean;
}

export interface SchulteRecordComparison {
  prevBest: number | null;
  isNewBest: boolean;
  /** Positive = faster than previous record, negative = slower */
  deltaSec: number | null;
}

const RECORDS_STORAGE_KEY = 'brain_up_schulte_records_v1';

/** Standard unbiased Fisher-Yates shuffle */
export function fisherYatesShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Build the exact ordered sequence of targets the player must tap:
 * - classic: 1 -> N
 * - reverse: N -> 1
 * - dual:
 *   - 3x3: 5 red (1..5) + 4 blue (1..4) => 1R, 1B, 2R, 2B, 3R, 3B, 4R, 4B, 5R
 *   - 5x5: 13 red (1..13) + 12 blue (1..12) => 1R, 1B, ..., 12B, 13R
 *   - 6x6: 18 red (1..18) + 18 blue (1..18) => 1R, 1B, ..., 18R, 18B
 */
export function buildTargetSequence(
  gridSize: SchulteGridSize,
  mode: SchulteMode
): SchulteTarget[] {
  const total = gridSize * gridSize;

  if (mode === 'classic') {
    return Array.from({ length: total }, (_, idx) => ({
      value: idx + 1,
      color: 'neutral' as SchulteColorGroup,
    }));
  }

  if (mode === 'reverse') {
    return Array.from({ length: total }, (_, idx) => ({
      value: total - idx,
      color: 'neutral' as SchulteColorGroup,
    }));
  }

  // Dual color mode (Red-Blue interleaved)
  const redCount = Math.ceil(total / 2);
  const blueCount = Math.floor(total / 2);
  const sequence: SchulteTarget[] = [];

  for (let i = 1; i <= redCount; i++) {
    sequence.push({ value: i, color: 'red' });
    if (i <= blueCount) {
      sequence.push({ value: i, color: 'blue' });
    }
  }
  return sequence;
}

/** Generate a freshly shuffled Schulte board for the given grid size & mode */
export function generateSchulteBoard(
  gridSize: SchulteGridSize,
  mode: SchulteMode
): SchulteCell[] {
  const sequence = buildTargetSequence(gridSize, mode);
  const cells: SchulteCell[] = sequence.map((t) => ({
    id: `${t.color}-${t.value}`,
    value: t.value,
    color: t.color,
  }));
  return fisherYatesShuffle(cells);
}

/** Helper to check if a tapped cell matches the active target */
export function isTargetMatch(cell: SchulteCell, target: SchulteTarget): boolean {
  return cell.value === target.value && cell.color === target.color;
}

/** Format elapsed seconds strictly as 00.00s */
export function formatSchulteTime(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const formatted = clamped.toFixed(2).padStart(5, '0');
  return `${formatted}s`;
}

/** Format Vietnamese decimal string (comma separator) */
export function formatDeltaVi(seconds: number): string {
  return Math.abs(seconds).toFixed(2).replace('.', ',');
}

function getRecordKey(gridSize: SchulteGridSize, mode: SchulteMode): string {
  return `${gridSize}x${gridSize}_${mode}`;
}

function loadAllRecords(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function getSchulteRecord(
  gridSize: SchulteGridSize,
  mode: SchulteMode
): number | null {
  const records = loadAllRecords();
  const val = records[getRecordKey(gridSize, mode)];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : null;
}

export function saveSchulteRecord(
  gridSize: SchulteGridSize,
  mode: SchulteMode,
  totalTimeSec: number
): SchulteRecordComparison {
  const records = loadAllRecords();
  const key = getRecordKey(gridSize, mode);
  const prevBest =
    typeof records[key] === 'number' && Number.isFinite(records[key]) && records[key] > 0
      ? records[key]
      : null;

  const cleanTime = Math.max(0.1, Number(totalTimeSec.toFixed(2)));
  if (prevBest === null) {
    records[key] = cleanTime;
    try {
      window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Storage unavailable
    }
    return { prevBest: null, isNewBest: true, deltaSec: null };
  }

  const deltaSec = Number((prevBest - cleanTime).toFixed(2));
  const isNewBest = cleanTime < prevBest;
  if (isNewBest) {
    records[key] = cleanTime;
    try {
      window.localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Storage unavailable
    }
  }
  return { prevBest, isNewBest, deltaSec };
}

/**
 * Convert completion speed & accuracy into Brain Index raw score (max ~360-400)
 * Rewarding larger grids (5x5, 6x6) and harder modes (reverse, dual).
 */
export function computeSchulteScore(
  gridSize: SchulteGridSize,
  mode: SchulteMode,
  totalTimeSec: number,
  mistakes: number
): number {
  const targetBenchmarks: Record<SchulteGridSize, number> = {
    3: 6.5,   // strong 3x3 time
    5: 28.0,  // strong 5x5 time
    6: 48.0,  // strong 6x6 time
  };
  const gridMultiplier: Record<SchulteGridSize, number> = {
    3: 0.72,
    5: 1.0,
    6: 1.28,
  };
  const modeMultiplier: Record<SchulteMode, number> = {
    classic: 1.0,
    reverse: 1.12,
    dual: 1.25,
  };

  const benchmark = targetBenchmarks[gridSize] * modeMultiplier[mode];
  const speedRatio = benchmark / Math.max(1.5, totalTimeSec);
  const clampedRatio = Math.max(0.32, Math.min(1.8, speedRatio));
  const accuracyBonus = mistakes === 0 ? 28 : Math.max(0, 18 - mistakes * 6);
  const rawScore = Math.round(
    (155 * clampedRatio + accuracyBonus) * gridMultiplier[gridSize] * modeMultiplier[mode]
  );

  return Math.max(35, Math.min(480, rawScore));
}

export function getModeLabel(mode: SchulteMode): string {
  switch (mode) {
    case 'classic':
      return 'Cổ điển';
    case 'reverse':
      return 'Đếm ngược';
    case 'dual':
      return 'Song màu';
  }
}

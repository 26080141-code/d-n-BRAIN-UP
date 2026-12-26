import { GameId, PillarId, PillarScores, RankInfo } from './types';

export const RANKS: RankInfo[] = [
  {
    level: 1,
    name: 'Khởi động',
    minIndex: 0,
    maxIndex: 149,
    color: 'text-slate-600 dark:text-slate-300',
    accentHex: '#64748B',
    tagline: 'Bắt đầu hành trình bật não mỗi ngày!',
  },
  {
    level: 2,
    name: 'Nhanh mắt',
    minIndex: 150,
    maxIndex: 299,
    color: 'text-orange-600 dark:text-orange-400',
    accentHex: '#F97316',
    tagline: 'Đôi mắt bắt đầu tinh anh lắm rồi đấy!',
  },
  {
    level: 3,
    name: 'Sắc bén',
    minIndex: 300,
    maxIndex: 449,
    color: 'text-emerald-600 dark:text-emerald-400',
    accentHex: '#10B981',
    tagline: 'Nhịp tư duy gọn gàng và chuẩn xác!',
  },
  {
    level: 4,
    name: 'Thông thái',
    minIndex: 450,
    maxIndex: 599,
    color: 'text-sky-600 dark:text-sky-400',
    accentHex: '#0EA5E9',
    tagline: 'Vốn từ và khả năng suy luận cực ổn định!',
  },
  {
    level: 5,
    name: 'Cao thủ',
    minIndex: 600,
    maxIndex: 749,
    color: 'text-indigo-600 dark:text-indigo-400',
    accentHex: '#6366F1',
    tagline: 'Tốc độ xử lý vượt trội đáng nể!',
  },
  {
    level: 6,
    name: 'Bậc thầy',
    minIndex: 750,
    maxIndex: 899,
    color: 'text-violet-600 dark:text-violet-400',
    accentHex: '#8B5CF6',
    tagline: 'Trí nhớ và phản xạ gần chạm đỉnh cao!',
  },
  {
    level: 7,
    name: 'Siêu trí tuệ',
    minIndex: 900,
    maxIndex: 1000,
    color: 'text-amber-500 dark:text-amber-400',
    accentHex: '#F59E0B',
    tagline: 'Bộ não huyền thoại — không gì làm khó được bạn!',
  },
];

export const PILLAR_META: Record<
  PillarId,
  {
    id: PillarId;
    label: string;
    shortLabel: string;
    hex: string;
    softBg: string;
    textClass: string;
    barClass: string;
    btn3dClass: string;
  }
> = {
  logic: {
    id: 'logic',
    label: 'Tư duy & Ngôn ngữ',
    shortLabel: 'Tư duy',
    hex: '#6366F1',
    softBg: 'bg-indigo-100 dark:bg-indigo-500/20',
    textClass: 'text-indigo-600 dark:text-indigo-300',
    barClass: 'bg-[#6366F1]',
    btn3dClass: 'bg-[#6366F1] border-b-4 border-indigo-800 hover:bg-indigo-500 text-white',
  },
  memory: {
    id: 'memory',
    label: 'Trí nhớ',
    shortLabel: 'Trí nhớ',
    hex: '#10B981',
    softBg: 'bg-emerald-100 dark:bg-emerald-500/20',
    textClass: 'text-emerald-600 dark:text-emerald-300',
    barClass: 'bg-[#10B981]',
    btn3dClass: 'bg-[#10B981] border-b-4 border-emerald-800 hover:bg-emerald-500 text-white',
  },
  reflex: {
    id: 'reflex',
    label: 'Phản xạ & Tốc độ',
    shortLabel: 'Phản xạ',
    hex: '#F97316',
    softBg: 'bg-orange-100 dark:bg-orange-500/20',
    textClass: 'text-orange-600 dark:text-orange-300',
    barClass: 'bg-[#F97316]',
    btn3dClass: 'bg-[#F97316] border-b-4 border-orange-800 hover:bg-orange-500 text-white',
  },
};

export function getTodayKey(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getLast14Days(): { key: string; dayNum: string; weekday: string; isToday: boolean }[] {
  const weekdayMap = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const result = [];
  for (let i = -13; i <= 0; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    result.push({
      key,
      dayNum: String(d.getDate()),
      weekday: weekdayMap[d.getDay()],
      isToday: i === 0,
    });
  }
  return result;
}

export function calculateBrainIndex(scores: PillarScores): number {
  const avg = (scores.logic + scores.memory + scores.reflex) / 3;
  return Math.max(0, Math.min(1000, Math.round(avg)));
}

export function getRankInfo(brainIndex: number): { current: RankInfo; next: RankInfo | null; progressPct: number } {
  const clamped = Math.max(0, Math.min(1000, brainIndex));
  let idx = 0;
  for (let i = 0; i < RANKS.length; i++) {
    if (clamped >= RANKS[i].minIndex) idx = i;
  }
  const current = RANKS[idx];
  const next = idx < RANKS.length - 1 ? RANKS[idx + 1] : null;
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = next.minIndex - current.minIndex;
  const pct = Math.max(0, Math.min(100, ((clamped - current.minIndex) / span) * 100));
  return { current, next, progressPct: Math.round(pct) };
}

/** Deterministic daily workout: 1 logic + 1 memory + 1 reflex */
export function pickDailyGames(dateKey: string): GameId[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const logicPool: GameId[] = ['vua-tieng-viet', 'noi-tu', 'caro-ai', 'co-vua', 'co-tuong'];
  const memoryPool: GameId[] = ['chimp-test', 'memory-grid'];
  const reflexPool: GameId[] = ['stroop', 'speed-math', 'bang-schulte'];

  return [
    logicPool[hash % logicPool.length],
    memoryPool[(hash >> 2) % memoryPool.length],
    reflexPool[(hash >> 4) % reflexPool.length],
  ];
}

/** Convert a game score into pillar points gained (never decreases) */
export function computePillarGain(
  rawScore: number,
  maxExpectedRawScore: number,
  currentPillarScore: number,
  isNewBest: boolean
): number {
  const normalized = Math.min(1.15, Math.max(0.08, rawScore / Math.max(1, maxExpectedRawScore)));
  // Higher scores yield diminishing growth near 1000, encouraging consistent multi-game play
  const headroomFactor = Math.max(0.28, (1000 - currentPillarScore) / 880);
  const rawGain = Math.round((8 + normalized * 24 + (isNewBest ? 10 : 0)) * headroomFactor);
  return Math.max(4, Math.min(42, rawGain));
}

export function getGreetingByHour(): { headline: string; subline: string } {
  const hour = new Date().getHours();
  if (hour < 11) {
    return {
      headline: 'CHÀO BUỔI SÁNG!',
      subline: 'Chào buổi sáng, bật não 5 phút cho tỉnh táo nhé!',
    };
  }
  if (hour < 14) {
    return {
      headline: 'CHÀO BUỔI TRƯA!',
      subline: 'Nghỉ tay chút xíu, khởi động trí nhớ siêu vui!',
    };
  }
  if (hour < 18) {
    return {
      headline: 'CHÀO BUỔI CHIỀU!',
      subline: 'Nạp năng lượng buổi chiều bằng 3 thử thách nhỏ nhé!',
    };
  }
  return {
    headline: 'CHÀO BUỔI TỐI!',
    subline: 'Thư giãn nhẹ nhàng, giữ vững chuỗi ngày luyện tập nào!',
  };
}

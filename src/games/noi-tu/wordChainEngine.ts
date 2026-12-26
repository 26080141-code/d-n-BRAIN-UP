import rawDict from '../../data/noitu_dict.json';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export interface WordValidationResult {
  valid: boolean;
  normalizedWord?: string;
  syllables?: [string, string];
  reason?: string;
}

/**
 * Unify old/new Vietnamese tone placement styles (e.g. oà ↔ òa, uỳ ↔ ùy, oè ↔ òe)
 * so players are never penalized for typing style differences.
 */
const TONE_REPLACEMENTS: [RegExp, string][] = [
  // Old -> New standard (placed on the second vowel in open/diphthong pairs where appropriate)
  [/oà/g, 'òa'], [/oá/g, 'óa'], [/oả/g, 'ỏa'], [/oã/g, 'õa'], [/oạ/g, 'ọa'],
  [/oè/g, 'òe'], [/oé/g, 'óe'], [/oẻ/g, 'ỏe'], [/oẽ/g, 'õe'], [/oẹ/g, 'ọe'],
  [/uỳ/g, 'ùy'], [/uý/g, 'úy'], [/uỷ/g, 'ủy'], [/uỹ/g, 'ũy'], [/uỵ/g, 'ụy'],
  [/uà/g, 'ùa'], [/uá/g, 'úa'], [/uả/g, 'ủa'], [/uã/g, 'ũa'], [/uạ/g, 'ụa'],
];

export function normalizeVietnamese(input: string): string {
  let s = input
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,!?;:"'()[\]{}«»“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  for (const [pattern, replacement] of TONE_REPLACEMENTS) {
    s = s.replace(pattern, replacement);
  }
  return s;
}

export interface NormalizedDictionary {
  prefixMap: Map<string, string[]>;
  prefixSetMap: Map<string, Set<string>>;
  starterKeys: string[];
  totalWords: number;
}

let cachedDict: NormalizedDictionary | null = null;

/**
 * Build O(1) prefix-indexed lookup structures once from noitu_dict.json.
 * Automatically sanitizes multi-word keys so it works seamlessly with a future 20,000-word JSON swap.
 */
export function getNormalizedDictionary(): NormalizedDictionary {
  if (cachedDict) return cachedDict;

  const prefixMap = new Map<string, string[]>();
  const prefixSetMap = new Map<string, Set<string>>();
  let totalWords = 0;

  const entries = Object.entries(rawDict as Record<string, string[]>);
  for (const [rawFirst, tails] of entries) {
    const first = normalizeVietnamese(rawFirst);
    if (!first || first.includes(' ')) continue;
    if (!Array.isArray(tails)) continue;

    let set = prefixSetMap.get(first);
    let list = prefixMap.get(first);
    if (!set || !list) {
      set = new Set<string>();
      list = [];
      prefixSetMap.set(first, set);
      prefixMap.set(first, list);
    }

    for (const rawSecond of tails) {
      const second = normalizeVietnamese(rawSecond);
      if (!second || second.includes(' ')) continue;
      if (!set.has(second)) {
        set.add(second);
        list.push(second);
        totalWords++;
      }
    }
  }

  // Only start matches with keys that have >= 3 outgoing words to guarantee no instant dead-end opening
  const starterKeys: string[] = [];
  for (const [key, list] of prefixMap.entries()) {
    if (list.length >= 3) {
      // Ensure at least 2 of those choices also have valid replies
      const healthyChoices = list.filter((tail) => (prefixMap.get(tail)?.length ?? 0) >= 2).length;
      if (healthyChoices >= 2) {
        starterKeys.push(key);
      }
    }
  }

  cachedDict = {
    prefixMap,
    prefixSetMap,
    starterKeys: starterKeys.length > 0 ? starterKeys : Array.from(prefixMap.keys()),
    totalWords,
  };
  return cachedDict;
}

/** O(1) lookup for whether a 2-syllable word exists in the dictionary */
export function isWordInDictionary(first: string, second: string): boolean {
  const dict = getNormalizedDictionary();
  const tailSet = dict.prefixSetMap.get(first);
  return tailSet ? tailSet.has(second) : false;
}

/** Count how many valid unused replies exist starting with `prefix` */
export function countAvailableReplies(prefix: string, usedWords: Set<string>): number {
  const dict = getNormalizedDictionary();
  const normPrefix = normalizeVietnamese(prefix);
  const tails = dict.prefixMap.get(normPrefix);
  if (!tails || tails.length === 0) return 0;
  let count = 0;
  for (const tail of tails) {
    const candidate = `${normPrefix} ${tail}`;
    if (!usedWords.has(candidate)) {
      count++;
    }
  }
  return count;
}

/** Return all unused valid 2-syllable candidate words starting with `prefix` */
export function getAvailableCandidates(
  prefix: string,
  usedWords: Set<string>
): { first: string; second: string; fullWord: string; replyCount: number }[] {
  const dict = getNormalizedDictionary();
  const normPrefix = normalizeVietnamese(prefix);
  const tails = dict.prefixMap.get(normPrefix);
  if (!tails || tails.length === 0) return [];

  const nextUsed = new Set(usedWords);
  const results: { first: string; second: string; fullWord: string; replyCount: number }[] = [];

  for (const tail of tails) {
    const fullWord = `${normPrefix} ${tail}`;
    if (usedWords.has(fullWord)) continue;
    nextUsed.add(fullWord);
    const replyCount = countAvailableReplies(tail, nextUsed);
    nextUsed.delete(fullWord);
    results.push({
      first: normPrefix,
      second: tail,
      fullWord,
      replyCount,
    });
  }
  return results;
}

/** Pick a lively, non-dead-end opening word to start the match */
export function pickStarterWord(): { first: string; second: string; fullWord: string } {
  const dict = getNormalizedDictionary();
  const key = dict.starterKeys[Math.floor(Math.random() * dict.starterKeys.length)];
  const tails = dict.prefixMap.get(key) ?? ['sinh'];
  const healthyTails = tails.filter((t) => (dict.prefixMap.get(t)?.length ?? 0) >= 2);
  const pool = healthyTails.length > 0 ? healthyTails : tails;
  const second = pool[Math.floor(Math.random() * pool.length)];
  return { first: key, second, fullWord: `${key} ${second}` };
}

/**
 * Smart player submission validator:
 * Accepts EITHER the 2nd syllable alone (e.g. typing "viên" when chip shows [sinh])
 * OR the full 2-syllable word (e.g. typing "sinh viên").
 */
export function validatePlayerMove(
  rawInput: string,
  requiredPrefix: string,
  usedWords: Set<string>
): WordValidationResult {
  const normPrefix = normalizeVietnamese(requiredPrefix);
  const cleaned = normalizeVietnamese(rawInput);

  if (!cleaned) {
    return { valid: false, reason: 'Bạn chưa nhập từ kìa, gõ nhanh nhé!' };
  }

  const parts = cleaned.split(' ').filter(Boolean);

  let first: string;
  let second: string;

  if (parts.length === 1) {
    first = normPrefix;
    second = parts[0];
  } else if (parts.length === 2) {
    first = parts[0];
    second = parts[1];
  } else {
    return { valid: false, reason: 'Chỉ được nhập đúng từ ghép 2 tiếng thôi nhé!' };
  }

  if (first !== normPrefix) {
    return {
      valid: false,
      reason: `Từ mới phải bắt đầu bằng tiếng «${normPrefix}» nhé!`,
    };
  }

  const fullWord = `${first} ${second}`;
  if (usedWords.has(fullWord)) {
    return {
      valid: false,
      reason: `Từ «${fullWord}» đã dùng trong ván rồi, tìm từ khác nha!`,
    };
  }

  if (!isWordInDictionary(first, second)) {
    return {
      valid: false,
      reason: `Chưa tìm thấy từ «${fullWord}» trong từ điển phổ thông.`,
    };
  }

  return {
    valid: true,
    normalizedWord: fullWord,
    syllables: [first, second],
  };
}

/** Pick the clearest, highest-openness unused word as a Hint */
export function pickBestHint(
  requiredPrefix: string,
  usedWords: Set<string>
): { first: string; second: string; fullWord: string } | null {
  const candidates = getAvailableCandidates(requiredPrefix, usedWords);
  if (candidates.length === 0) return null;

  // Strongly prefer open words (avoiding dead ends) so player keeps enjoying the rally
  const sorted = [...candidates].sort((a, b) => b.replyCount - a.replyCount);
  const topSlice = sorted.slice(0, Math.min(3, sorted.length));
  const picked = topSlice[Math.floor(Math.random() * topSlice.length)];
  return { first: picked.first, second: picked.second, fullWord: picked.fullWord };
}

export interface BotDecision {
  word: { first: string; second: string; fullWord: string } | null;
  delayMs: number;
}

/**
 * Natural 3-tier Bot AI:
 * - Easy: Never plays dead ends. Prefers max openness. From turn 8+, increasing chance to naturally get stumped.
 * - Medium: Avoids dead ends in first 6 turns; prefers medium openness (2..10 replies).
 * - Hard: Fair play (no dead ends in first 3 turns). Turn 4+ actively hunts dead ends or narrow 1-2 reply traps.
 */
export function chooseBotMove(
  requiredPrefix: string,
  usedWords: Set<string>,
  difficulty: BotDifficulty,
  turnCount: number
): BotDecision {
  const candidates = getAvailableCandidates(requiredPrefix, usedWords);

  // Think longer when fewer options remain (feels genuinely human!)
  const computeDelay = (optionCount: number) => {
    const base = optionCount <= 2 ? 1950 : optionCount <= 5 ? 1550 : 1200;
    const jitter = Math.floor(Math.random() * 520);
    return Math.min(2500, Math.max(1200, base + jitter));
  };

  if (candidates.length === 0) {
    return { word: null, delayMs: 1450 };
  }

  const nonDead = candidates.filter((c) => c.replyCount > 0);
  const deadEnds = candidates.filter((c) => c.replyCount === 0);

  if (difficulty === 'easy') {
    // Natural graceful defeat chance increasing from turn 8 onward
    if (turnCount >= 8) {
      const forfeitChance = Math.min(0.45, 0.08 + (turnCount - 8) * 0.07);
      if (Math.random() < forfeitChance) {
        return { word: null, delayMs: 2100 };
      }
    }
    if (nonDead.length === 0) {
      // Strictly forbid throwing a dead-end word on Easy — Bot concedes politely
      return { word: null, delayMs: 1900 };
    }
    const sorted = [...nonDead].sort((a, b) => b.replyCount - a.replyCount);
    const pool = sorted.slice(0, Math.min(4, sorted.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return {
      word: { first: chosen.first, second: chosen.second, fullWord: chosen.fullWord },
      delayMs: computeDelay(candidates.length),
    };
  }

  if (difficulty === 'medium') {
    const avoidDead = turnCount <= 6;
    const poolBase = avoidDead && nonDead.length > 0 ? nonDead : candidates;
    const sweetSpot = poolBase.filter((c) => c.replyCount >= 2 && c.replyCount <= 10);
    const pool =
      sweetSpot.length > 0
        ? sweetSpot
        : poolBase.sort((a, b) => a.replyCount - b.replyCount).slice(0, Math.min(4, poolBase.length));
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return {
      word: { first: chosen.first, second: chosen.second, fullWord: chosen.fullWord },
      delayMs: computeDelay(candidates.length),
    };
  }

  // HARD difficulty
  if (turnCount <= 3) {
    // Fair-play opening: no instant kills in the first 3 turns
    const pool = nonDead.length > 0 ? nonDead : candidates;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return {
      word: { first: chosen.first, second: chosen.second, fullWord: chosen.fullWord },
      delayMs: computeDelay(candidates.length),
    };
  }

  // Turn 4+: hunt dead ends immediately or squeeze into narrow 1-2 reply corners
  if (deadEnds.length > 0) {
    const killer = deadEnds[Math.floor(Math.random() * deadEnds.length)];
    return {
      word: { first: killer.first, second: killer.second, fullWord: killer.fullWord },
      delayMs: computeDelay(deadEnds.length),
    };
  }

  const narrowTraps = [...nonDead].sort((a, b) => a.replyCount - b.replyCount);
  const topTraps = narrowTraps.slice(0, Math.min(2, narrowTraps.length));
  const chosen = topTraps[Math.floor(Math.random() * topTraps.length)];
  return {
    word: { first: chosen.first, second: chosen.second, fullWord: chosen.fullWord },
    delayMs: computeDelay(candidates.length),
  };
}

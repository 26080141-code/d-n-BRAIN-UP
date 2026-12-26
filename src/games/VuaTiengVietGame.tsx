import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, RotateCcw } from 'lucide-react';
import { GameProps } from '../core/types';
import { VIETNAMESE_WORDS, VietnameseWordEntry } from '../data/vietnameseWords';
import { soundEngine } from '../core/soundEngine';

const GAME_DURATION = 60;
const MAX_HEARTS = 3;
const MAX_HINTS = 2;

interface TileItem {
  id: string;
  char: string;
  used: boolean;
}

interface SlotItem {
  char: string; // expected uppercase NFC char
  tileId: string | null;
  locked: boolean; // filled by hint
  isSpace: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildPuzzle(entry: VietnameseWordEntry): { tiles: TileItem[]; slots: SlotItem[]; targetChars: string[] } {
  const normalized = entry.word.normalize('NFC').toUpperCase();
  const rawChars = Array.from(normalized);
  const targetChars = rawChars.filter((c) => c !== ' ');

  let shuffled = shuffle(targetChars);
  // Ensure the scrambled order isn't accidentally identical to the solution
  if (shuffled.join('') === targetChars.join('') && targetChars.length > 1) {
    shuffled = [...targetChars.slice(1), targetChars[0]];
  }

  const tiles: TileItem[] = shuffled.map((ch, idx) => ({
    id: `t-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    char: ch,
    used: false,
  }));

  const slots: SlotItem[] = rawChars.map((ch) => ({
    char: ch,
    tileId: null,
    locked: false,
    isSpace: ch === ' ',
  }));

  return { tiles, slots, targetChars };
}

export const VuaTiengVietGame: React.FC<GameProps> = ({
  onComplete,
  onHudUpdate,
  onFeedback,
  paused,
}) => {
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [hintsLeft, setHintsLeft] = useState(MAX_HINTS);
  const [solvedCount, setSolvedCount] = useState(0);
  const [shake, setShake] = useState(false);
  const [flashSuccess, setFlashSuccess] = useState(false);

  const usedWordsRef = useRef<Set<string>>(new Set());
  const finishedRef = useRef(false);
  const lockCheckRef = useRef(false);

  const pickNextWord = useCallback((solved: number): VietnameseWordEntry => {
    const targetDiff: 1 | 2 | 3 = solved < 2 ? 1 : solved < 4 ? 2 : 3;
    let pool = VIETNAMESE_WORDS.filter((w) => w.difficulty === targetDiff && !usedWordsRef.current.has(w.word));
    if (pool.length === 0) {
      pool = VIETNAMESE_WORDS.filter((w) => !usedWordsRef.current.has(w.word));
    }
    if (pool.length === 0) {
      usedWordsRef.current.clear();
      pool = VIETNAMESE_WORDS;
    }
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    usedWordsRef.current.add(chosen.word);
    return chosen;
  }, []);

  const [currentWord, setCurrentWord] = useState<VietnameseWordEntry>(() => {
    const first = VIETNAMESE_WORDS.filter((w) => w.difficulty === 1)[
      Math.floor(Math.random() * 15)
    ];
    usedWordsRef.current.add(first.word);
    return first;
  });

  const [puzzle, setPuzzle] = useState(() => buildPuzzle(currentWord));

  const finishGame = useCallback(
    (finalScore: number, finalMaxCombo: number, solved: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onComplete({
        gameId: 'vua-tieng-viet',
        score: finalScore,
        maxCombo: finalMaxCombo,
        won: solved >= 2,
        summaryLine: `Đã giải ${solved} từ tiếng Việt`,
      });
    },
    [onComplete]
  );

  // Sync HUD
  useEffect(() => {
    onHudUpdate({
      score,
      hearts,
      maxHearts: MAX_HEARTS,
      combo,
      timeRatio: timeLeft / GAME_DURATION,
      timeLabel: `${Math.ceil(timeLeft)}s`,
      roundLabel: `Từ ${solvedCount + 1}`,
    });
  }, [score, hearts, combo, timeLeft, solvedCount, onHudUpdate]);

  const timeLeftRef = useRef(GAME_DURATION);
  const finishRef = useRef(finishGame);
  const scoreRef = useRef(score);
  const maxComboRef = useRef(maxCombo);
  const solvedRef = useRef(solvedCount);

  useEffect(() => {
    finishRef.current = finishGame;
    scoreRef.current = score;
    maxComboRef.current = maxCombo;
    solvedRef.current = solvedCount;
  }, [finishGame, score, maxCombo, solvedCount]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  // Countdown timer
  useEffect(() => {
    if (paused || finishedRef.current) return;
    const id = window.setInterval(() => {
      if (finishedRef.current) {
        window.clearInterval(id);
        return;
      }
      const next = Math.max(0, timeLeftRef.current - 0.1);
      timeLeftRef.current = next;
      setTimeLeft(next);
      if (next <= 0) {
        window.clearInterval(id);
        finishRef.current(scoreRef.current, maxComboRef.current, solvedRef.current);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [paused]);

  const loadNewWord = useCallback(
    (nextSolved: number) => {
      const next = pickNextWord(nextSolved);
      setCurrentWord(next);
      setPuzzle(buildPuzzle(next));
      lockCheckRef.current = false;
    },
    [pickNextWord]
  );

  const handlePickTile = (tileId: string) => {
    if (paused || lockCheckRef.current || finishedRef.current) return;
    const tile = puzzle.tiles.find((t) => t.id === tileId);
    if (!tile || tile.used) return;

    const emptyIdx = puzzle.slots.findIndex((s) => !s.isSpace && s.tileId === null);
    if (emptyIdx === -1) return;

    soundEngine.playTap();
    const nextTiles = puzzle.tiles.map((t) => (t.id === tileId ? { ...t, used: true } : t));
    const nextSlots = puzzle.slots.map((s, idx) => (idx === emptyIdx ? { ...s, tileId } : s));
    setPuzzle({ ...puzzle, tiles: nextTiles, slots: nextSlots });

    // Check if all slots are filled
    const allFilled = nextSlots.every((s) => s.isSpace || s.tileId !== null);
    if (allFilled) {
      lockCheckRef.current = true;
      const attempt = nextSlots
        .filter((s) => !s.isSpace)
        .map((s) => nextTiles.find((t) => t.id === s.tileId)?.char ?? '')
        .join('');
      const target = puzzle.targetChars.join('');

      if (attempt === target) {
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const gain = 45 + currentWord.difficulty * 15 + Math.min(nextCombo - 1, 5) * 10;
        const nextScore = score + gain;
        const nextSolved = solvedCount + 1;

        setFlashSuccess(true);
        setScore(nextScore);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setSolvedCount(nextSolved);
        setTimeLeft((t) => Math.min(GAME_DURATION, t + 5));
        soundEngine.playCorrect(nextCombo);
        onFeedback(nextCombo >= 2 ? 'combo' : 'correct', nextCombo >= 2 ? `Chuỗi ×${nextCombo}!` : 'Chuẩn xác!', gain);

        window.setTimeout(() => {
          setFlashSuccess(false);
          loadNewWord(nextSolved);
        }, 420);
      } else {
        const nextHearts = hearts - 1;
        setShake(true);
        setHearts(nextHearts);
        setCombo(0);
        soundEngine.playWrong();
        onFeedback('wrong', 'Sắp đúng rồi, thử lại nào!');

        window.setTimeout(() => {
          setShake(false);
          if (nextHearts <= 0) {
            finishGame(score, maxCombo, solvedCount);
          } else {
            // Return only unlocked tiles back to pool
            const unlockedTileIds = new Set(
              nextSlots.filter((s) => !s.isSpace && !s.locked && s.tileId).map((s) => s.tileId!)
            );
            setPuzzle({
              ...puzzle,
              tiles: nextTiles.map((t) => (unlockedTileIds.has(t.id) ? { ...t, used: false } : t)),
              slots: nextSlots.map((s) => (s.locked || s.isSpace ? s : { ...s, tileId: null })),
            });
            lockCheckRef.current = false;
          }
        }, 450);
      }
    }
  };

  const handleRemoveSlot = (slotIdx: number) => {
    if (paused || lockCheckRef.current || finishedRef.current) return;
    const slot = puzzle.slots[slotIdx];
    if (!slot || slot.isSpace || slot.locked || !slot.tileId) return;

    soundEngine.playTap();
    const removedId = slot.tileId;
    setPuzzle({
      ...puzzle,
      tiles: puzzle.tiles.map((t) => (t.id === removedId ? { ...t, used: false } : t)),
      slots: puzzle.slots.map((s, idx) => (idx === slotIdx ? { ...s, tileId: null } : s)),
    });
  };

  const handleClear = () => {
    if (paused || lockCheckRef.current || finishedRef.current) return;
    soundEngine.playTap();
    const unlockedIds = new Set(
      puzzle.slots.filter((s) => !s.isSpace && !s.locked && s.tileId).map((s) => s.tileId!)
    );
    setPuzzle({
      ...puzzle,
      tiles: puzzle.tiles.map((t) => (unlockedIds.has(t.id) ? { ...t, used: false } : t)),
      slots: puzzle.slots.map((s) => (s.locked || s.isSpace ? s : { ...s, tileId: null })),
    });
  };

  const handleHint = () => {
    if (paused || lockCheckRef.current || hintsLeft <= 0 || finishedRef.current) return;
    const nextIdx = puzzle.slots.findIndex((s) => !s.isSpace && !s.locked && (s.tileId === null || puzzle.tiles.find((t) => t.id === s.tileId)?.char !== s.char));
    if (nextIdx === -1) return;

    const neededChar = puzzle.slots[nextIdx].char;
    // Prefer an unused matching tile, else swap with another unlocked slot
    let candidate = puzzle.tiles.find((t) => !t.used && t.char === neededChar);
    const nextSlots = [...puzzle.slots];
    let nextTiles = [...puzzle.tiles];

    if (!candidate) {
      const donorSlotIdx = nextSlots.findIndex((s, i) => !s.isSpace && !s.locked && i !== nextIdx && s.tileId && nextTiles.find((t) => t.id === s.tileId)?.char === neededChar);
      if (donorSlotIdx >= 0) {
        const donorTileId = nextSlots[donorSlotIdx].tileId!;
        nextSlots[donorSlotIdx] = { ...nextSlots[donorSlotIdx], tileId: null };
        candidate = nextTiles.find((t) => t.id === donorTileId);
      }
    }
    if (!candidate) return;

    // Free whatever tile was previously in nextIdx
    const prevTileId = nextSlots[nextIdx].tileId;
    nextTiles = nextTiles.map((t) => {
      if (t.id === prevTileId) return { ...t, used: false };
      if (t.id === candidate!.id) return { ...t, used: true };
      return t;
    });

    nextSlots[nextIdx] = { ...nextSlots[nextIdx], tileId: candidate.id, locked: true };
    setHintsLeft((h) => h - 1);
    soundEngine.playLevelUp();
    setPuzzle({ ...puzzle, tiles: nextTiles, slots: nextSlots });

    // Check auto-complete if hint filled the final slot
    const allFilled = nextSlots.every((s) => s.isSpace || s.tileId !== null);
    if (allFilled) {
      const attempt = nextSlots
        .filter((s) => !s.isSpace)
        .map((s) => nextTiles.find((t) => t.id === s.tileId)?.char ?? '')
        .join('');
      if (attempt === puzzle.targetChars.join('')) {
        lockCheckRef.current = true;
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const gain = 35 + currentWord.difficulty * 12;
        const nextScore = score + gain;
        const nextSolved = solvedCount + 1;
        setFlashSuccess(true);
        setScore(nextScore);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        setSolvedCount(nextSolved);
        setTimeLeft((t) => Math.min(GAME_DURATION, t + 5));
        soundEngine.playCorrect(nextCombo);
        onFeedback('correct', 'Hoàn thành!', gain);
        window.setTimeout(() => {
          setFlashSuccess(false);
          loadNewWord(nextSolved);
        }, 420);
      }
    }
  };

  // Group slots into words for clean line wrapping without splitting syllables
  const slotGroups = useMemo(() => {
    const groups: { idx: number; slot: SlotItem }[][] = [];
    let current: { idx: number; slot: SlotItem }[] = [];
    puzzle.slots.forEach((slot, idx) => {
      if (slot.isSpace) {
        if (current.length > 0) {
          groups.push(current);
          current = [];
        }
      } else {
        current.push({ idx, slot });
      }
    });
    if (current.length > 0) groups.push(current);
    return groups;
  }, [puzzle.slots]);

  return (
    <div className="flex flex-col justify-between h-full w-full gap-4 py-1 select-none">
      {/* Hint Card */}
      <div className="bg-indigo-50 dark:bg-indigo-950/50 border-2 border-indigo-200 dark:border-indigo-800/70 rounded-2xl px-4 py-3.5 text-center">
        <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300 tracking-wide mb-1">
          Gợi ý nghĩa · Độ khó {currentWord.difficulty}/3
        </div>
        <p className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 leading-snug">
          “{currentWord.hint}”
        </p>
      </div>

      {/* Answer Slots */}
      <div
        className={`flex flex-wrap items-center justify-center gap-x-4 gap-y-2.5 min-h-[108px] px-1 transition-transform ${
          shake ? 'animate-shake' : ''
        }`}
      >
        {slotGroups.map((group, gIdx) => (
          <div key={gIdx} className="flex items-center gap-1.5 flex-wrap justify-center">
            {group.map(({ idx, slot }) => {
              const placedTile = slot.tileId ? puzzle.tiles.find((t) => t.id === slot.tileId) : null;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleRemoveSlot(idx)}
                  disabled={!placedTile || slot.locked}
                  className={`w-10 h-11 sm:w-11 sm:h-12 rounded-xl font-display font-bold text-xl flex items-center justify-center transition-all duration-150 ${
                    placedTile
                      ? slot.locked
                        ? 'bg-emerald-500 border-b-[4px] border-emerald-700 text-white shadow-sm'
                        : flashSuccess
                        ? 'bg-[#22C55E] border-b-[4px] border-emerald-700 text-white scale-105'
                        : 'bg-[#6366F1] border-b-[4px] border-indigo-800 text-white shadow-sm btn-3d cursor-pointer'
                      : 'bg-slate-100 dark:bg-slate-800/90 border-2 border-dashed border-slate-300 dark:border-slate-600 text-transparent'
                  }`}
                >
                  {placedTile?.char ?? '·'}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Scrambled Letter Pool + Controls */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-center gap-2 px-1">
          {puzzle.tiles.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => handlePickTile(tile.id)}
              disabled={tile.used}
              className={`min-w-[44px] h-12 px-2.5 rounded-xl font-display font-bold text-xl transition-all duration-150 cursor-pointer ${
                tile.used
                  ? 'opacity-20 scale-90 bg-slate-200 dark:bg-slate-800 border-b-0 pointer-events-none'
                  : 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white border-2 border-slate-200 dark:border-slate-600 border-b-[4px] border-b-slate-300 dark:border-b-slate-900 shadow-sm hover:border-indigo-400 btn-3d'
              }`}
            >
              {tile.char}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleClear}
            className="flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-b-[3px] border-slate-300 dark:border-slate-950 font-bold text-xs btn-3d whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Xếp lại</span>
          </button>

          <button
            type="button"
            onClick={handleHint}
            disabled={hintsLeft <= 0}
            className={`flex items-center justify-center gap-1.5 h-11 px-4 rounded-xl font-bold text-xs border-b-[3px] btn-3d whitespace-nowrap cursor-pointer ${
              hintsLeft > 0
                ? 'bg-[#FACC15] border-amber-600 text-slate-900'
                : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Lightbulb className="w-4 h-4" />
            <span className="tabular-nums">Gợi ý ({hintsLeft})</span>
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowDownUp,
  Eye,
  Grid3X3,
  Home,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';
import { BrainyMood, GameResult } from '../../core/types';
import { soundEngine } from '../../core/soundEngine';
import { BrainyMascot } from '../../components/BrainyMascot';
import { Confetti } from '../../components/Confetti';
import {
  SchulteCell,
  SchulteGridSize,
  SchulteMode,
  SchulteRecordComparison,
  buildTargetSequence,
  computeSchulteScore,
  formatDeltaVi,
  formatSchulteTime,
  generateSchulteBoard,
  getModeLabel,
  getSchulteRecord,
  isTargetMatch,
  saveSchulteRecord,
} from './schulteEngine';

export interface SchulteGameProps {
  onComplete: (result: GameResult) => void;
  onExit: () => void;
  onSaveResult?: (result: GameResult) => void;
}

type ScreenPhase = 'lobby' | 'playing' | 'summary';

const GRID_OPTIONS: { size: SchulteGridSize; sub: string }[] = [
  { size: 3, sub: 'Làm quen' },
  { size: 5, sub: 'Tiêu chuẩn' },
  { size: 6, sub: 'Siêu cấp' },
];

const MODE_OPTIONS: {
  id: SchulteMode;
  title: string;
  desc: string;
  icon: React.ReactNode;
}[] = [
  {
    id: 'classic',
    title: 'Cổ điển',
    desc: 'Tìm nhanh các số tăng dần từ 1 đến N',
    icon: <Grid3X3 className="w-5 h-5" />,
  },
  {
    id: 'reverse',
    title: 'Đếm ngược',
    desc: 'Quét ngược thật lẹ từ N quay về 1',
    icon: <ArrowDownUp className="w-5 h-5" />,
  },
  {
    id: 'dual',
    title: 'Song màu Đỏ–Xanh',
    desc: 'Xen kẽ: 1 Đỏ → 1 Xanh → 2 Đỏ → 2 Xanh...',
    icon: <Palette className="w-5 h-5" />,
  },
];

const SchulteGame: React.FC<SchulteGameProps> = ({ onComplete, onExit, onSaveResult }) => {
  // ---- Lobby Configuration ----
  const [phase, setPhase] = useState<ScreenPhase>('lobby');
  const [gridSize, setGridSize] = useState<SchulteGridSize>(5);
  const [mode, setMode] = useState<SchulteMode>('classic');
  const [showFocalDot, setShowFocalDot] = useState(true);
  const [keepCellsVisible, setKeepCellsVisible] = useState(true);
  const [configRecord, setConfigRecord] = useState<number | null>(() =>
    getSchulteRecord(5, 'classic')
  );

  // ---- Active Match State ----
  const [board, setBoard] = useState<SchulteCell[]>([]);
  const [targetIdx, setTargetIdx] = useState(0);
  const [clearedIds, setClearedIds] = useState<Set<string>>(new Set());
  const [flashedId, setFlashedId] = useState<string | null>(null);
  const [wrongId, setWrongId] = useState<string | null>(null);
  const [penaltyPopups, setPenaltyPopups] = useState<{ id: number }[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [paused, setPaused] = useState(false);

  // ---- Summary State ----
  const [finalTimeSec, setFinalTimeSec] = useState(0);
  const [finalScore, setFinalScore] = useState(0);
  const [recordCmp, setRecordCmp] = useState<SchulteRecordComparison>({
    prevBest: null,
    isNewBest: false,
    deltaSec: null,
  });

  // High-precision timing & cleanup refs
  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const pausedAtRef = useRef<number | null>(null);
  const totalPausedMsRef = useRef<number>(0);
  const penaltySecRef = useRef<number>(0);
  const mistakesRef = useRef<number>(0);
  const targetIdxRef = useRef<number>(0);
  const finishedRef = useRef<boolean>(false);
  const reportedRef = useRef<boolean>(false);
  const mountedRef = useRef<boolean>(true);
  const flashTimerRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);
  const popupTimersRef = useRef<number[]>([]);

  const sequence = useMemo(() => buildTargetSequence(gridSize, mode), [gridSize, mode]);
  const activeTarget = sequence[targetIdx] ?? sequence[sequence.length - 1];

  useEffect(() => {
    setConfigRecord(getSchulteRecord(gridSize, mode));
  }, [gridSize, mode, phase]);

  const stopTimer = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const clearEffectTimers = useCallback(() => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    if (wrongTimerRef.current !== null) {
      window.clearTimeout(wrongTimerRef.current);
      wrongTimerRef.current = null;
    }
    for (const id of popupTimersRef.current) {
      window.clearTimeout(id);
    }
    popupTimersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopTimer();
      clearEffectTimers();
    };
  }, [stopTimer, clearEffectTimers]);

  // Accurate requestAnimationFrame loop synced to performance.now()
  useEffect(() => {
    if (phase !== 'playing' || paused || finishedRef.current) {
      stopTimer();
      return;
    }

    const tick = (now: number) => {
      if (!mountedRef.current || finishedRef.current) return;
      const activeMs = now - startTimeRef.current - totalPausedMsRef.current;
      const totalSec = Math.max(0, activeMs / 1000 + penaltySecRef.current);
      setElapsedSec(totalSec);
      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
    return stopTimer;
  }, [phase, paused, stopTimer]);

  // Handle Escape key for Pause modal during active play
  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playTap();
        setPaused((prev) => {
          if (!prev) {
            pausedAtRef.current = performance.now();
          } else if (pausedAtRef.current !== null) {
            totalPausedMsRef.current += performance.now() - pausedAtRef.current;
            pausedAtRef.current = null;
          }
          return !prev;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  const handleSelectGridSize = (nextSize: SchulteGridSize) => {
    soundEngine.playTap();
    setGridSize(nextSize);
    // Default "Keep cells visible" ON for 5x5 & 6x6, OFF for 3x3 onboarding
    setKeepCellsVisible(nextSize >= 5);
  };

  const togglePause = (nextPaused: boolean) => {
    soundEngine.playTap();
    if (nextPaused && !paused) {
      pausedAtRef.current = performance.now();
      setPaused(true);
    } else if (!nextPaused && paused) {
      if (pausedAtRef.current !== null) {
        totalPausedMsRef.current += performance.now() - pausedAtRef.current;
        pausedAtRef.current = null;
      }
      setPaused(false);
    }
  };

  const startMatch = useCallback(() => {
    stopTimer();
    clearEffectTimers();
    finishedRef.current = false;
    reportedRef.current = false;
    pausedAtRef.current = null;
    totalPausedMsRef.current = 0;
    penaltySecRef.current = 0;
    mistakesRef.current = 0;
    targetIdxRef.current = 0;

    setBoard(generateSchulteBoard(gridSize, mode));
    setTargetIdx(0);
    setClearedIds(new Set());
    setFlashedId(null);
    setWrongId(null);
    setPenaltyPopups([]);
    setMistakes(0);
    setElapsedSec(0);
    setPaused(false);
    startTimeRef.current = performance.now();
    setPhase('playing');
    soundEngine.playTap();
  }, [gridSize, mode, stopTimer, clearEffectTimers]);

  const finishMatch = useCallback(() => {
    if (finishedRef.current || !mountedRef.current) return;
    finishedRef.current = true;
    stopTimer();
    clearEffectTimers();

    const now = performance.now();
    const activeMs = Math.max(0, now - startTimeRef.current - totalPausedMsRef.current);
    const totalSec = Number((activeMs / 1000 + penaltySecRef.current).toFixed(2));
    const totalMistakes = mistakesRef.current;

    const comparison = saveSchulteRecord(gridSize, mode, totalSec);
    const score = computeSchulteScore(gridSize, mode, totalSec, totalMistakes);

    setElapsedSec(totalSec);
    setFinalTimeSec(totalSec);
    setFinalScore(score);
    setRecordCmp(comparison);
    setConfigRecord(comparison.isNewBest ? totalSec : comparison.prevBest);
    setPhase('summary');
    soundEngine.playComplete(comparison.isNewBest);

    if (onSaveResult && !reportedRef.current) {
      reportedRef.current = true;
      onSaveResult({
        gameId: 'bang-schulte',
        score,
        maxCombo: Math.max(1, gridSize * gridSize - totalMistakes),
        accuracy: Math.max(
          0,
          Math.round(
            ((gridSize * gridSize) / Math.max(1, gridSize * gridSize + totalMistakes)) * 100
          )
        ),
        durationSec: totalSec,
        won: true,
        summaryLine: `${gridSize}×${gridSize} ${getModeLabel(mode)} · ${formatSchulteTime(totalSec)}`,
      });
    }
  }, [gridSize, mode, stopTimer, clearEffectTimers, onSaveResult]);

  // Zero-delay pointer handler for ultra-responsive peripheral scanning
  const handleCellPointerDown = (e: React.PointerEvent<HTMLButtonElement>, cell: SchulteCell) => {
    e.preventDefault();
    if (phase !== 'playing' || paused || finishedRef.current) return;

    const expected = sequence[targetIdxRef.current];
    if (!expected) return;

    if (isTargetMatch(cell, expected)) {
      const nextIdx = targetIdxRef.current + 1;
      targetIdxRef.current = nextIdx;
      soundEngine.playCorrect(Math.min(nextIdx, 12));

      if (keepCellsVisible) {
        setFlashedId(cell.id);
        if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
          if (mountedRef.current) setFlashedId((cur) => (cur === cell.id ? null : cur));
        }, 180);
      } else {
        setClearedIds((prev) => {
          const next = new Set(prev);
          next.add(cell.id);
          return next;
        });
      }

      if (nextIdx >= sequence.length) {
        finishMatch();
      } else {
        setTargetIdx(nextIdx);
      }
      return;
    }

    // Wrong tap: ignore already-cleared cells when keepCellsVisible is OFF
    if (!keepCellsVisible && clearedIds.has(cell.id)) return;

    mistakesRef.current += 1;
    penaltySecRef.current += 1.0;
    setMistakes(mistakesRef.current);
    setWrongId(cell.id);
    soundEngine.playWrong();

    if (wrongTimerRef.current !== null) window.clearTimeout(wrongTimerRef.current);
    wrongTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setWrongId((cur) => (cur === cell.id ? null : cur));
    }, 320);

    const popupId = Date.now() + Math.random();
    setPenaltyPopups((prev) => [...prev.slice(-2), { id: popupId }]);
    const timerId = window.setTimeout(() => {
      if (mountedRef.current) {
        setPenaltyPopups((prev) => prev.filter((p) => p.id !== popupId));
      }
    }, 750);
    popupTimersRef.current.push(timerId);
  };

  const handleExitFromSummary = () => {
    soundEngine.playTap();
    if (!reportedRef.current && phase === 'summary') {
      reportedRef.current = true;
      onComplete({
        gameId: 'bang-schulte',
        score: finalScore,
        maxCombo: Math.max(1, gridSize * gridSize - mistakes),
        durationSec: finalTimeSec,
        won: true,
        summaryLine: `${gridSize}×${gridSize} ${getModeLabel(mode)} · ${formatSchulteTime(finalTimeSec)}`,
      });
      return;
    }
    stopTimer();
    clearEffectTimers();
    onExit();
  };

  // ---- 1. PRE-GAME LOBBY ----
  if (phase === 'lobby') {
    return (
      <div className="flex flex-col justify-between min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 px-5 py-5 overflow-y-auto no-scrollbar">
        <div className="flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onExit();
            }}
            aria-label="Quay về"
            className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm btn-3d cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-extrabold text-orange-600 dark:text-orange-400">
            Phản xạ & Tốc độ
          </span>
        </div>

        <div className="my-auto py-3 space-y-4">
          <div className="flex flex-col items-center text-center gap-1">
            <BrainyMascot mood="welcome" size={92} />
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
              BẢNG SCHULTE
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-[290px]">
              Luyện tốc độ mắt, mở rộng tầm nhìn ngoại vi và khả năng tập trung cực đại.
            </p>
          </div>

          {/* Grid Size Pill Selector */}
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold text-slate-600 dark:text-slate-300 px-1">
              Kích thước lưới
            </div>
            <div className="flex gap-2 p-1.5 rounded-2xl bg-slate-200/80 dark:bg-slate-800/90">
              {GRID_OPTIONS.map((opt) => {
                const active = gridSize === opt.size;
                return (
                  <button
                    key={opt.size}
                    type="button"
                    onClick={() => handleSelectGridSize(opt.size)}
                    className={`flex-1 py-2 px-1 rounded-xl transition-all cursor-pointer ${
                      active
                        ? 'bg-[#F97316] text-white shadow-md border-b-2 border-orange-700'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700/50'
                    }`}
                  >
                    <div className="font-display font-bold text-base leading-tight tabular-nums">
                      {opt.size}×{opt.size}
                    </div>
                    <div className={`text-[10px] font-bold ${active ? 'text-orange-100' : 'text-slate-500 dark:text-slate-400'}`}>
                      {opt.sub}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mode Cards */}
          <div className="space-y-1.5">
            <div className="text-xs font-extrabold text-slate-600 dark:text-slate-300 px-1">
              Chế độ chơi
            </div>
            <div className="space-y-2">
              {MODE_OPTIONS.map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      setMode(opt.id);
                    }}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-800 border-[#F97316] border-b-[4px] shadow-sm'
                        : 'bg-white/75 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
                    }`}
                  >
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? opt.id === 'dual'
                            ? 'bg-gradient-to-br from-rose-500 to-blue-600 text-white'
                            : 'bg-[#F97316] text-white'
                          : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-extrabold text-sm text-slate-900 dark:text-white leading-tight">
                        {opt.title}
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {opt.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2 Pro Toggles */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2 min-w-0">
                <Eye className="w-4 h-4 text-rose-500 shrink-0" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                  Chấm đỏ định tâm
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showFocalDot}
                onClick={() => {
                  soundEngine.playTap();
                  setShowFocalDot((v) => !v);
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  showFocalDot ? 'bg-[#F97316]' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    showFocalDot ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>

            <div className="border-t border-slate-100 dark:border-slate-700" />

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div className="flex items-center gap-2 min-w-0">
                <Zap className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                  Giữ nguyên ô đã bấm
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={keepCellsVisible}
                onClick={() => {
                  soundEngine.playTap();
                  setKeepCellsVisible((v) => !v);
                }}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                  keepCellsVisible ? 'bg-[#F97316]' : 'bg-slate-300 dark:bg-slate-600'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                    keepCellsVisible ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </label>
          </div>

          {/* Current Config Record Pill */}
          <div className="flex items-center justify-between px-3.5 py-2 rounded-2xl bg-orange-50 dark:bg-orange-500/15 border border-orange-200 dark:border-orange-500/30">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-700 dark:text-orange-300">
              <Trophy className="w-3.5 h-3.5" />
              Kỷ lục {gridSize}×{gridSize} · {getModeLabel(mode)}
            </span>
            <span className="font-display font-bold text-base text-orange-600 dark:text-orange-300 tabular-nums">
              {configRecord !== null ? formatSchulteTime(configRecord) : 'Chưa có'}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={startMatch}
          className="w-full h-14 rounded-2xl bg-[#F97316] border-b-[5px] border-orange-800 hover:bg-orange-500 text-white font-display font-bold text-xl tracking-wide shadow-lg flex items-center justify-center gap-2 btn-3d btn-shimmer cursor-pointer shrink-0 mt-1"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>Bắt đầu ngay</span>
        </button>
      </div>
    );
  }

  // ---- 2. SUMMARY & GHOST COMPARISON ----
  if (phase === 'summary') {
    const totalCells = gridSize * gridSize;
    const avgPerCell = (finalTimeSec / totalCells).toFixed(2).replace('.', ',');
    const isFirstRecord = recordCmp.prevBest === null;
    const isFaster = recordCmp.isNewBest && !isFirstRecord;
    const mood: BrainyMood = recordCmp.isNewBest ? 'celebrate' : mistakes === 0 ? 'wink' : 'encourage';

    return (
      <div className="relative flex flex-col justify-between min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] px-5 py-6 overflow-hidden">
        <Confetti active={recordCmp.isNewBest} />

        <div className="flex flex-col items-center text-center my-auto gap-3 animate-pop-in">
          {/* Ghost comparison badge */}
          {isFaster && recordCmp.deltaSec !== null ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FACC15] border-2 border-slate-900 text-slate-950 font-extrabold text-xs shadow-sm">
              <Trophy className="w-3.5 h-3.5" />
              <span>Kỷ lục mới! Nhanh hơn {formatDeltaVi(recordCmp.deltaSec)} giây</span>
            </div>
          ) : isFirstRecord ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#FACC15] border-2 border-slate-900 text-slate-950 font-extrabold text-xs shadow-sm">
              <Trophy className="w-3.5 h-3.5" />
              <span>Mốc kỷ lục đầu tiên!</span>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-orange-100 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 font-extrabold text-xs">
              <Timer className="w-3.5 h-3.5" />
              <span>
                Chậm hơn kỷ lục {formatDeltaVi(recordCmp.deltaSec ?? 0)} giây — thử lại nhé!
              </span>
            </div>
          )}

          <BrainyMascot mood={mood} size={130} />

          <div className="space-y-0.5">
            <div className="text-xs font-extrabold text-orange-600 dark:text-orange-400">
              {gridSize}×{gridSize} · {getModeLabel(mode)}
            </div>
            <h2 className="font-display font-bold text-5xl text-slate-900 dark:text-white tabular-nums leading-tight">
              {formatSchulteTime(finalTimeSec)}
            </h2>
            {mistakes > 0 && (
              <p className="text-xs font-semibold text-rose-500">
                (Đã bao gồm +{mistakes}.0s phạt do chạm nhầm)
              </p>
            )}
          </div>

          <div className="w-full max-w-[330px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-4 shadow-md mt-1">
            <div className="grid grid-cols-3 gap-2 text-center divide-x divide-slate-100 dark:divide-slate-700">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Bấm nhầm
                </div>
                <div className={`font-display font-bold text-2xl tabular-nums mt-0.5 ${mistakes === 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                  {mistakes}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Trung bình
                </div>
                <div className="font-display font-bold text-2xl text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {avgPerCell}s
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Điểm
                </div>
                <div className="font-display font-bold text-2xl text-[#F97316] tabular-nums mt-0.5">
                  +{finalScore}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={startMatch}
            className="h-13 rounded-2xl bg-[#F97316] border-b-[4px] border-orange-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md btn-3d cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại</span>
          </button>

          <button
            type="button"
            onClick={handleExitFromSummary}
            className="h-13 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-900 dark:border-slate-500 border-b-[4px] text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-1.5 btn-3d cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Quay về</span>
          </button>
        </div>
      </div>
    );
  }

  // ---- 3. ULTRA-FAST ACTIVE PLAY SCREEN ----
  const gridColsClass =
    gridSize === 3 ? 'grid-cols-3 gap-2.5' : gridSize === 5 ? 'grid-cols-5 gap-2' : 'grid-cols-6 gap-1.5';
  const cellTextClass =
    gridSize === 3
      ? 'text-4xl'
      : gridSize === 5
      ? 'text-2xl sm:text-[26px]'
      : 'text-xl sm:text-2xl';

  return (
    <div className="flex flex-col h-[100dvh] md:h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 overflow-hidden select-none">
      {/* Top Bar */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
        <button
          type="button"
          onClick={() => togglePause(true)}
          aria-label="Tạm dừng"
          className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-sm shrink-0 btn-3d cursor-pointer"
        >
          <Pause className="w-4 h-4 fill-current" />
        </button>

        {/* Center High-Precision Stopwatch */}
        <div className="relative flex flex-col items-center">
          <div className="font-display font-bold text-3xl text-slate-900 dark:text-white tabular-nums leading-none">
            {formatSchulteTime(elapsedSec)}
          </div>
          {configRecord !== null && (
            <div className="text-[10px] font-bold text-slate-400 tabular-nums mt-0.5">
              Kỷ lục: {formatSchulteTime(configRecord)}
            </div>
          )}

          {/* Floating +1s Penalty Indicators */}
          {penaltyPopups.map((p) => (
            <span
              key={p.id}
              className="pointer-events-none absolute -top-2 -right-8 font-display font-bold text-base text-[#EF4444] animate-score-float"
            >
              +1s
            </span>
          ))}
        </div>

        {/* Next Target Badge */}
        {mode === 'dual' ? (
          <div
            className={`shrink-0 px-3 h-10 rounded-2xl border-2 flex items-center justify-center font-display font-bold text-sm tabular-nums shadow-sm ${
              activeTarget.color === 'red'
                ? 'bg-rose-500 border-rose-700 text-white'
                : 'bg-blue-600 border-blue-800 text-white'
            }`}
          >
            {activeTarget.color === 'red' ? 'ĐỎ' : 'XANH'} • {activeTarget.value}
          </div>
        ) : (
          <div className="shrink-0 px-3.5 h-10 rounded-2xl bg-[#F97316] border-2 border-orange-700 text-white flex items-center justify-center gap-1 font-display font-bold text-base tabular-nums shadow-sm">
            <span className="text-[11px] font-sans font-extrabold opacity-90">Tìm:</span>
            <span>{activeTarget.value}</span>
          </div>
        )}
      </header>

      {/* Progress Strip */}
      <div className="px-4 shrink-0">
        <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#F97316] transition-all duration-100"
            style={{ width: `${(targetIdx / sequence.length) * 100}%` }}
          />
        </div>
      </div>

      {/* Center Square Board */}
      <main className="flex-1 flex flex-col items-center justify-center px-3.5 py-3 min-h-0">
        <div className="relative aspect-square w-full max-w-[360px] mx-auto">
          <div className={`grid w-full h-full ${gridColsClass}`}>
            {board.map((cell) => {
              const isFlashed = flashedId === cell.id;
              const isWrong = wrongId === cell.id;
              const isCleared = !keepCellsVisible && clearedIds.has(cell.id);

              let colorClasses =
                'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100';
              if (cell.color === 'red') {
                colorClasses =
                  'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-700/80 text-[#EF4444] dark:text-rose-400';
              } else if (cell.color === 'blue') {
                colorClasses =
                  'bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-700/80 text-[#2563EB] dark:text-blue-400';
              }

              if (isFlashed) {
                colorClasses =
                  'bg-emerald-200 dark:bg-emerald-500/40 border-emerald-500 text-emerald-900 dark:text-white scale-[0.96]';
              } else if (isWrong) {
                colorClasses =
                  'bg-rose-200 dark:bg-rose-600/40 border-[#EF4444] text-rose-900 dark:text-white animate-shake';
              } else if (isCleared) {
                colorClasses =
                  'bg-slate-100/60 dark:bg-slate-900/40 border-slate-200/40 dark:border-slate-800/40 text-slate-300 dark:text-slate-700';
              }

              return (
                <button
                  key={cell.id}
                  type="button"
                  onPointerDown={(e) => handleCellPointerDown(e, cell)}
                  style={{ touchAction: 'manipulation' }}
                  className={`rounded-2xl border-2 font-display font-bold leading-none tabular-nums flex items-center justify-center shadow-sm transition-colors duration-100 cursor-pointer select-none ${cellTextClass} ${colorClasses}`}
                >
                  {cell.value}
                </button>
              );
            })}
          </div>

          {/* Geometric Center Focal Red Dot */}
          {showFocalDot && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500/60 ring-4 ring-red-500/15" />
            </div>
          )}
        </div>

        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 text-center max-w-[310px] mt-4 leading-relaxed">
          Giữ mắt nhìn vào chấm đỏ ở giữa, dùng tầm nhìn ngoại vi để quét số
        </p>
      </main>

      {/* Pause Modal */}
      {paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-5">
          <div className="w-full max-w-[320px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-6 shadow-2xl text-center animate-pop-in space-y-4">
            <BrainyMascot mood="think" size={88} />
            <div>
              <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Tạm nghỉ chút nhé!
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                Đồng hồ đã tạm dừng tại {formatSchulteTime(elapsedSec)}.
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => togglePause(false)}
                className="w-full h-12 rounded-2xl bg-[#F97316] border-b-4 border-orange-800 text-white font-bold text-sm btn-3d cursor-pointer"
              >
                Tiếp tục chơi
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  startMatch();
                }}
                className="w-full h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 border-b-4 border-slate-300 dark:border-slate-900 text-slate-800 dark:text-slate-100 font-bold text-xs btn-3d cursor-pointer"
              >
                Chơi lại bảng mới
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopTimer();
                  clearEffectTimers();
                  setPhase('lobby');
                }}
                className="w-full h-10 text-xs font-bold text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                Đổi cấu hình
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  stopTimer();
                  clearEffectTimers();
                  onExit();
                }}
                className="w-full h-9 text-xs font-bold text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                Thoát về trang chủ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SchulteGame;

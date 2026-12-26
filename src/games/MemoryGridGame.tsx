import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameProps } from '../core/types';
import { soundEngine } from '../core/soundEngine';

const MAX_HEARTS = 3;

interface LevelConfig {
  gridSize: number;
  targets: number;
}

function getLevelConfig(level: number): LevelConfig {
  if (level <= 2) return { gridSize: 3, targets: 2 + level }; // 3x3: 3, 4
  if (level <= 5) return { gridSize: 4, targets: 3 + level - 1 }; // 4x4: 5, 6, 7
  return { gridSize: 5, targets: Math.min(12, 7 + (level - 5)) }; // 5x5: 8..12
}

function pickTargets(gridSize: number, count: number): Set<number> {
  const total = gridSize * gridSize;
  const indices = Array.from({ length: total }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return new Set(indices.slice(0, count));
}

export const MemoryGridGame: React.FC<GameProps> = ({
  onComplete,
  onHudUpdate,
  onFeedback,
  paused,
}) => {
  const [level, setLevel] = useState(1);
  const [phase, setPhase] = useState<'memorize' | 'recall' | 'reveal'>('memorize');
  const [targets, setTargets] = useState<Set<number>>(() => pickTargets(3, 3));
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [wrongCell, setWrongCell] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [shake, setShake] = useState(false);

  const finishedRef = useRef(false);
  const cfg = getLevelConfig(level);

  const finishGame = useCallback(
    (finalScore: number, finalCombo: number, reachedLevel: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onComplete({
        gameId: 'memory-grid',
        score: finalScore,
        maxCombo: finalCombo,
        won: reachedLevel >= 4,
        summaryLine: `Chinh phục tới màn ${reachedLevel} (lưới ${cfg.gridSize}×${cfg.gridSize})`,
      });
    },
    [onComplete, cfg.gridSize]
  );

  useEffect(() => {
    onHudUpdate({
      score,
      hearts,
      maxHearts: MAX_HEARTS,
      combo,
      roundLabel: `Lưới ${cfg.gridSize}×${cfg.gridSize}`,
    });
  }, [score, hearts, combo, cfg.gridSize, onHudUpdate]);

  // Auto-hide lit tiles after exactly 1.5 seconds
  useEffect(() => {
    if (paused || phase !== 'memorize' || finishedRef.current) return;
    const t = window.setTimeout(() => {
      setPhase('recall');
    }, 1500);
    return () => window.clearTimeout(t);
  }, [phase, paused, level, targets]);

  const startLevel = (nextLevel: number) => {
    const nextCfg = getLevelConfig(nextLevel);
    setLevel(nextLevel);
    setTargets(pickTargets(nextCfg.gridSize, nextCfg.targets));
    setPicked(new Set());
    setWrongCell(null);
    setPhase('memorize');
  };

  const handleCellTap = (idx: number) => {
    if (paused || phase !== 'recall' || finishedRef.current) return;
    if (picked.has(idx)) return;

    if (targets.has(idx)) {
      const nextPicked = new Set(picked);
      nextPicked.add(idx);
      setPicked(nextPicked);
      soundEngine.playCorrect(Math.min(nextPicked.size, 8));

      if (nextPicked.size === targets.size) {
        setPhase('reveal');
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const gain = cfg.targets * 12 + level * 8;
        const nextScore = score + gain;

        setScore(nextScore);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        soundEngine.playLevelUp();
        onFeedback(nextCombo >= 2 ? 'combo' : 'correct', `Tuyệt vời! Màn ${level} hoàn tất`, gain);

        window.setTimeout(() => startLevel(level + 1), 620);
      }
    } else {
      setWrongCell(idx);
      setPhase('reveal');
      setShake(true);
      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      setCombo(0);
      soundEngine.playWrong();
      onFeedback('wrong', 'Lệch một ô mất rồi!');

      window.setTimeout(() => {
        setShake(false);
        if (nextHearts <= 0) {
          finishGame(score, maxCombo, level);
        } else {
          startLevel(level);
        }
      }, 850);
    }
  };

  const totalCells = cfg.gridSize * cfg.gridSize;
  const gapClass = cfg.gridSize === 5 ? 'gap-2' : 'gap-2.5';

  return (
    <div className="flex flex-col items-center justify-center gap-4 h-full w-full select-none">
      <div className="text-center">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {phase === 'memorize'
            ? 'Ghi nhớ nhanh các ô xanh ngọc!'
            : phase === 'recall'
            ? `Chạm lại ${targets.size - picked.size} ô còn lại`
            : wrongCell !== null
            ? 'Xem lại vị trí đúng nhé'
            : 'Chuẩn xác tuyệt đối!'}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
          Màn {level} · {targets.size} ô sáng
        </p>
      </div>

      <div
        className={`grid w-full max-w-[330px] aspect-square ${gapClass} ${shake ? 'animate-shake' : ''}`}
        style={{ gridTemplateColumns: `repeat(${cfg.gridSize}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: totalCells }, (_, idx) => {
          const isTarget = targets.has(idx);
          const isPicked = picked.has(idx);
          const isWrong = wrongCell === idx;
          const showLit = (phase === 'memorize' && isTarget) || isPicked || (phase === 'reveal' && isTarget);

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCellTap(idx)}
              disabled={phase !== 'recall' || isPicked}
              className={`rounded-2xl transition-all duration-150 btn-3d cursor-pointer ${
                isWrong
                  ? 'bg-[#EF4444] border-b-[4px] border-red-800 scale-95'
                  : showLit
                  ? 'bg-[#10B981] border-b-[4px] border-emerald-800 shadow-[0_6px_14px_rgba(16,185,129,0.35)] scale-[1.02]'
                  : 'bg-slate-200 dark:bg-slate-700 border-b-[4px] border-slate-300 dark:border-slate-900 hover:bg-slate-300/80 dark:hover:bg-slate-600'
              }`}
              aria-label={`Ô ${idx + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameProps } from '../core/types';
import { soundEngine } from '../core/soundEngine';

const COLS = 4;
const ROWS = 5;
const TOTAL_CELLS = COLS * ROWS;
const MAX_HEARTS = 3;

function generatePositions(count: number): Map<number, number> {
  const indices = Array.from({ length: TOTAL_CELLS }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const map = new Map<number, number>();
  for (let n = 1; n <= count; n++) {
    map.set(indices[n - 1], n);
  }
  return map;
}

export const ChimpTestGame: React.FC<GameProps> = ({
  onComplete,
  onHudUpdate,
  onFeedback,
  paused,
}) => {
  const [count, setCount] = useState(4);
  const [positions, setPositions] = useState<Map<number, number>>(() => generatePositions(4));
  const [nextExpected, setNextExpected] = useState(1);
  const [hidden, setHidden] = useState(false);
  const [cleared, setCleared] = useState<Set<number>>(new Set());
  const [wrongIdx, setWrongIdx] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [shake, setShake] = useState(false);
  const [locking, setLocking] = useState(false);
  const finishedRef = useRef(false);

  const finishGame = useCallback(
    (finalScore: number, finalCombo: number, maxLevelCount: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onComplete({
        gameId: 'chimp-test',
        score: finalScore,
        maxCombo: finalCombo,
        won: maxLevelCount >= 6,
        summaryLine: `Đạt mốc ${maxLevelCount} con số ghi nhớ`,
      });
    },
    [onComplete]
  );

  useEffect(() => {
    onHudUpdate({
      score,
      hearts,
      maxHearts: MAX_HEARTS,
      combo,
      roundLabel: `${count} số`,
    });
  }, [score, hearts, combo, count, onHudUpdate]);

  const startRound = (numCount: number) => {
    setPositions(generatePositions(numCount));
    setNextExpected(1);
    setHidden(false);
    setCleared(new Set());
    setWrongIdx(null);
    setLocking(false);
  };

  const handleTapCell = (cellIdx: number) => {
    if (paused || locking || finishedRef.current) return;
    const num = positions.get(cellIdx);
    if (!num || cleared.has(cellIdx)) return;

    if (num === nextExpected) {
      soundEngine.playCorrect(Math.min(num, 8));
      const nextCleared = new Set(cleared);
      nextCleared.add(cellIdx);
      setCleared(nextCleared);

      // Hide all remaining tiles immediately after tapping 1!
      if (num === 1 && count > 1) {
        setHidden(true);
      }

      if (num === count) {
        setLocking(true);
        const nextCombo = combo + 1;
        const nextMaxCombo = Math.max(maxCombo, nextCombo);
        const gain = count * 12 + Math.min(nextCombo, 5) * 6;
        const nextScore = score + gain;
        const nextCount = Math.min(14, count + 1);

        setScore(nextScore);
        setCombo(nextCombo);
        setMaxCombo(nextMaxCombo);
        soundEngine.playLevelUp();
        onFeedback(nextCombo >= 2 ? 'combo' : 'correct', `Đỉnh quá! Qua mốc ${count} số`, gain);

        window.setTimeout(() => {
          setCount(nextCount);
          startRound(nextCount);
        }, 580);
      } else {
        setNextExpected(num + 1);
      }
    } else {
      // Wrong tile tapped — reveal briefly and lose a heart
      setLocking(true);
      setHidden(false);
      setWrongIdx(cellIdx);
      setShake(true);
      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      setCombo(0);
      soundEngine.playWrong();
      onFeedback('wrong', 'Nhầm vị trí rồi!');

      window.setTimeout(() => {
        setShake(false);
        if (nextHearts <= 0) {
          finishGame(score, maxCombo, count);
        } else {
          startRound(count);
        }
      }, 750);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center gap-4 h-full w-full select-none">
      <div className="text-center">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {hidden
            ? `Chạm tiếp số ${nextExpected}`
            : `Ghi nhớ rồi chạm vào số 1`}
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
          Còn {count - cleared.size} ô số trên bảng
        </p>
      </div>

      <div
        className={`grid grid-cols-4 gap-2.5 w-full max-w-[336px] ${
          shake ? 'animate-shake' : ''
        }`}
      >
        {Array.from({ length: TOTAL_CELLS }, (_, idx) => {
          const num = positions.get(idx);
          const isCleared = cleared.has(idx);
          const isWrong = wrongIdx === idx;

          if (!num || isCleared) {
            return (
              <div
                key={idx}
                className="aspect-square rounded-2xl bg-slate-100/70 dark:bg-slate-800/40"
              />
            );
          }

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTapCell(idx)}
              className={`aspect-square rounded-2xl flex items-center justify-center font-display font-bold text-2xl transition-all duration-150 btn-3d cursor-pointer ${
                isWrong
                  ? 'bg-[#EF4444] border-b-[4px] border-red-800 text-white'
                  : hidden
                  ? 'bg-white dark:bg-slate-200 border-2 border-emerald-400 border-b-[4px] border-b-emerald-600 shadow-md text-transparent'
                  : 'bg-[#10B981] border-b-[4px] border-emerald-800 text-white shadow-md hover:bg-emerald-400'
              }`}
            >
              {hidden ? '•' : num}
            </button>
          );
        })}
      </div>
    </div>
  );
};

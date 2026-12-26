import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check, X } from 'lucide-react';
import { GameProps } from '../core/types';
import { soundEngine } from '../core/soundEngine';

const MATCH_DURATION = 45;
const MAX_HEARTS = 3;

interface MathQuestion {
  expression: string;
  shownAnswer: number;
  isCorrect: boolean;
}

function getQuestionLimit(combo: number): number {
  return Math.max(1.4, 3.0 - Math.min(combo, 10) * 0.16);
}

function generateQuestion(score: number): MathQuestion {
  const tier = score < 50 ? 1 : score < 130 ? 2 : 3;
  const ops = tier === 1 ? ['+', '-'] : tier === 2 ? ['+', '-', '×'] : ['+', '-', '×', '÷'];
  const op = ops[Math.floor(Math.random() * ops.length)];

  let a = 0;
  let b = 0;
  let trueAns = 0;

  if (op === '+') {
    a = 3 + Math.floor(Math.random() * (tier === 1 ? 14 : tier === 2 ? 28 : 42));
    b = 2 + Math.floor(Math.random() * (tier === 1 ? 12 : tier === 2 ? 22 : 35));
    trueAns = a + b;
  } else if (op === '-') {
    a = 10 + Math.floor(Math.random() * (tier === 1 ? 18 : 35));
    b = 2 + Math.floor(Math.random() * Math.min(a - 1, tier === 1 ? 12 : 24));
    trueAns = a - b;
  } else if (op === '×') {
    a = 2 + Math.floor(Math.random() * (tier === 2 ? 7 : 10));
    b = 2 + Math.floor(Math.random() * (tier === 2 ? 7 : 10));
    trueAns = a * b;
  } else {
    b = 2 + Math.floor(Math.random() * 8);
    trueAns = 2 + Math.floor(Math.random() * 10);
    a = b * trueAns;
  }

  const isCorrect = Math.random() < 0.5;
  let shownAnswer = trueAns;
  if (!isCorrect) {
    const offsets = [-3, -2, -1, 1, 2, 3, op === '+' || op === '-' ? 10 : 4];
    const delta = offsets[Math.floor(Math.random() * offsets.length)];
    shownAnswer = Math.max(0, trueAns + delta);
    if (shownAnswer === trueAns) shownAnswer = trueAns + 1;
  }

  return {
    expression: `${a} ${op} ${b}`,
    shownAnswer,
    isCorrect,
  };
}

export const SpeedMathGame: React.FC<GameProps> = ({
  onComplete,
  onHudUpdate,
  onFeedback,
  paused,
}) => {
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [matchTime, setMatchTime] = useState(MATCH_DURATION);
  const [qTime, setQTime] = useState(3.0);
  const [qLimit, setQLimit] = useState(3.0);
  const [question, setQuestion] = useState<MathQuestion>(() => generateQuestion(0));
  const [popKey, setPopKey] = useState(0);
  const [shake, setShake] = useState(false);
  const [solved, setSolved] = useState(0);

  const finishedRef = useRef(false);

  const finishGame = useCallback(
    (finalScore: number, finalCombo: number, totalSolved: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onComplete({
        gameId: 'speed-math',
        score: finalScore,
        maxCombo: finalCombo,
        won: totalSolved >= 8,
        summaryLine: `Tính đúng siêu tốc ${totalSolved} phép tính`,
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
      timeRatio: matchTime / MATCH_DURATION,
      timeLabel: `${Math.ceil(matchTime)}s`,
    });
  }, [score, hearts, combo, matchTime, onHudUpdate]);

  const nextRound = useCallback((nextScore: number, nextCombo: number) => {
    const limit = getQuestionLimit(nextCombo);
    setQLimit(limit);
    setQTime(limit);
    setQuestion(generateQuestion(nextScore));
    setPopKey((k) => k + 1);
  }, []);

  const handleMiss = useCallback(
    (msg: string) => {
      const nextHearts = hearts - 1;
      setHearts(nextHearts);
      setCombo(0);
      setShake(true);
      soundEngine.playWrong();
      onFeedback('wrong', msg);
      window.setTimeout(() => setShake(false), 320);

      if (nextHearts <= 0) {
        window.setTimeout(() => finishGame(score, maxCombo, solved), 260);
      } else {
        nextRound(score, 0);
      }
    },
    [hearts, score, maxCombo, solved, finishGame, nextRound, onFeedback]
  );

  const matchTimeRef = useRef(MATCH_DURATION);
  const qTimeRef = useRef(3.0);
  const qLimitRef = useRef(3.0);
  const handleMissRef = useRef(handleMiss);
  const finishRef = useRef(finishGame);
  const scoreRef = useRef(score);
  const maxComboRef = useRef(maxCombo);
  const solvedRef = useRef(solved);

  useEffect(() => {
    handleMissRef.current = handleMiss;
    finishRef.current = finishGame;
    scoreRef.current = score;
    maxComboRef.current = maxCombo;
    solvedRef.current = solved;
    qLimitRef.current = qLimit;
  }, [handleMiss, finishGame, score, maxCombo, solved, qLimit]);

  useEffect(() => {
    qTimeRef.current = qTime;
    matchTimeRef.current = matchTime;
  }, [qTime, matchTime]);

  useEffect(() => {
    if (paused || finishedRef.current) return;
    const id = window.setInterval(() => {
      if (finishedRef.current) {
        window.clearInterval(id);
        return;
      }
      const nextMatch = Math.max(0, matchTimeRef.current - 0.05);
      matchTimeRef.current = nextMatch;
      setMatchTime(nextMatch);
      if (nextMatch <= 0) {
        window.clearInterval(id);
        finishRef.current(scoreRef.current, maxComboRef.current, solvedRef.current);
        return;
      }
      const nextQ = qTimeRef.current - 0.05;
      if (nextQ <= 0) {
        qTimeRef.current = qLimitRef.current;
        setQTime(qLimitRef.current);
        handleMissRef.current('Hết giờ câu này rồi!');
      } else {
        qTimeRef.current = nextQ;
        setQTime(nextQ);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [paused]);

  const handleJudge = (pickedTrue: boolean) => {
    if (paused || finishedRef.current) return;
    if (pickedTrue === question.isCorrect) {
      const nextCombo = combo + 1;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const gain = 14 + Math.min(nextCombo, 8) * 3;
      const nextScore = score + gain;
      setScore(nextScore);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setSolved((s) => s + 1);
      soundEngine.playCorrect(nextCombo);
      onFeedback(nextCombo >= 3 ? 'combo' : 'correct', nextCombo >= 3 ? 'Tính nhẩm thần tốc!' : undefined, gain);
      nextRound(nextScore, nextCombo);
    } else {
      handleMiss('Nhẩm lại một nhịp là chuẩn ngay!');
    }
  };

  const qPct = Math.max(0, Math.min(100, (qTime / qLimit) * 100));
  const barColor = qPct > 55 ? 'bg-[#22C55E]' : qPct > 28 ? 'bg-[#F97316]' : 'bg-[#EF4444]';

  return (
    <div className="flex flex-col justify-between h-full w-full py-2 select-none">
      <div className="text-center space-y-2">
        <p className="text-xs font-bold text-orange-600 dark:text-orange-400 tracking-wide">
          Phép tính này Đúng hay Sai?
        </p>
        <div className="w-full max-w-[260px] mx-auto h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-75 ${barColor}`}
            style={{ width: `${qPct}%` }}
          />
        </div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
          Giới hạn: {qLimit.toFixed(1)} giây / câu
        </p>
      </div>

      {/* Big Equation Card */}
      <div
        className={`flex items-center justify-center flex-1 min-h-[150px] ${
          shake ? 'animate-shake' : ''
        }`}
      >
        <div
          key={popKey}
          className="px-7 py-8 rounded-3xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 shadow-lg animate-pop-in text-center w-full max-w-[290px]"
        >
          <div className="font-display font-bold text-4xl sm:text-5xl text-slate-900 dark:text-white tabular-nums tracking-tight">
            {question.expression}
          </div>
          <div className="my-2 text-2xl font-bold text-slate-400 dark:text-slate-500">=</div>
          <div className="font-display font-bold text-5xl text-[#6366F1] dark:text-indigo-400 tabular-nums">
            {question.shownAnswer}
          </div>
        </div>
      </div>

      {/* Extra-large thumb-friendly SAI / ĐÚNG buttons */}
      <div className="grid grid-cols-2 gap-3.5 pb-1">
        <button
          type="button"
          onClick={() => handleJudge(false)}
          className="flex flex-col items-center justify-center gap-1 h-22 rounded-3xl bg-[#EF4444] border-b-[6px] border-red-800 text-white shadow-lg btn-3d cursor-pointer"
        >
          <X className="w-7 h-7" strokeWidth={3} />
          <span className="font-display font-bold text-xl tracking-wide leading-none">SAI</span>
        </button>

        <button
          type="button"
          onClick={() => handleJudge(true)}
          className="flex flex-col items-center justify-center gap-1 h-22 rounded-3xl bg-[#22C55E] border-b-[6px] border-emerald-800 text-white shadow-lg btn-3d cursor-pointer"
        >
          <Check className="w-7 h-7" strokeWidth={3} />
          <span className="font-display font-bold text-xl tracking-wide leading-none">ĐÚNG</span>
        </button>
      </div>
    </div>
  );
};

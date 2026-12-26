import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameProps } from '../core/types';
import { soundEngine } from '../core/soundEngine';

const MATCH_DURATION = 45;
const MAX_HEARTS = 3;

interface ColorDef {
  id: string;
  label: string;
  inkHex: string;
  btnClass: string;
}

const COLORS: ColorDef[] = [
  { id: 'red', label: 'ĐỎ', inkHex: '#EF4444', btnClass: 'bg-[#EF4444] border-b-4 border-red-800 text-white' },
  { id: 'green', label: 'XANH LÁ', inkHex: '#22C55E', btnClass: 'bg-[#22C55E] border-b-4 border-green-800 text-white' },
  { id: 'blue', label: 'XANH DƯƠNG', inkHex: '#3B82F6', btnClass: 'bg-[#3B82F6] border-b-4 border-blue-800 text-white' },
  { id: 'yellow', label: 'VÀNG', inkHex: '#EAB308', btnClass: 'bg-[#FACC15] border-b-4 border-amber-600 text-slate-900' },
  { id: 'purple', label: 'TÍM', inkHex: '#8B5CF6', btnClass: 'bg-[#8B5CF6] border-b-4 border-purple-900 text-white' },
];

interface StroopQuestion {
  word: ColorDef;
  ink: ColorDef;
  options: ColorDef[];
}

function getQuestionLimit(combo: number): number {
  return Math.max(1.4, 3.0 - Math.min(combo, 10) * 0.16);
}

function createQuestion(): StroopQuestion {
  const word = COLORS[Math.floor(Math.random() * COLORS.length)];
  const inkPool = COLORS.filter((c) => c.id !== word.id);
  const ink = inkPool[Math.floor(Math.random() * inkPool.length)];
  const distractors = COLORS.filter((c) => c.id !== ink.id && c.id !== word.id)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  const options = [ink, word, ...distractors].sort(() => Math.random() - 0.5);
  return { word, ink, options };
}

export const StroopGame: React.FC<GameProps> = ({
  onComplete,
  onHudUpdate,
  onFeedback,
  paused,
}) => {
  const [question, setQuestion] = useState<StroopQuestion>(() => createQuestion());
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [matchTime, setMatchTime] = useState(MATCH_DURATION);
  const [qTime, setQTime] = useState(3.0);
  const [qLimit, setQLimit] = useState(3.0);
  const [shake, setShake] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);

  const finishedRef = useRef(false);

  const finishGame = useCallback(
    (finalScore: number, finalCombo: number, correct: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      onComplete({
        gameId: 'stroop',
        score: finalScore,
        maxCombo: finalCombo,
        won: correct >= 8,
        summaryLine: `Trả lời đúng ${correct} câu liên tiếp cực nhạy`,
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

  const advanceQuestion = useCallback((nextCombo: number) => {
    const limit = getQuestionLimit(nextCombo);
    setQLimit(limit);
    setQTime(limit);
    setQuestion(createQuestion());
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
        window.setTimeout(() => finishGame(score, maxCombo, correctCount), 260);
      } else {
        advanceQuestion(0);
      }
    },
    [hearts, score, maxCombo, correctCount, finishGame, advanceQuestion, onFeedback]
  );

  const matchTimeRef = useRef(MATCH_DURATION);
  const qTimeRef = useRef(3.0);
  const qLimitRef = useRef(3.0);
  const handleMissRef = useRef(handleMiss);
  const finishRef = useRef(finishGame);
  const scoreRef = useRef(score);
  const maxComboRef = useRef(maxCombo);
  const correctRef = useRef(correctCount);

  useEffect(() => {
    handleMissRef.current = handleMiss;
    finishRef.current = finishGame;
    scoreRef.current = score;
    maxComboRef.current = maxCombo;
    correctRef.current = correctCount;
    qLimitRef.current = qLimit;
  }, [handleMiss, finishGame, score, maxCombo, correctCount, qLimit]);

  useEffect(() => {
    qTimeRef.current = qTime;
    matchTimeRef.current = matchTime;
  }, [qTime, matchTime]);

  // Match clock + shrinking per-question bar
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
        finishRef.current(scoreRef.current, maxComboRef.current, correctRef.current);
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

  const handleAnswer = (colorId: string) => {
    if (paused || finishedRef.current) return;
    if (colorId === question.ink.id) {
      const nextCombo = combo + 1;
      const nextMaxCombo = Math.max(maxCombo, nextCombo);
      const gain = 14 + Math.min(nextCombo, 8) * 3;
      setScore((s) => s + gain);
      setCombo(nextCombo);
      setMaxCombo(nextMaxCombo);
      setCorrectCount((c) => c + 1);
      soundEngine.playCorrect(nextCombo);
      onFeedback(nextCombo >= 3 ? 'combo' : 'correct', nextCombo >= 3 ? 'Phản xạ siêu nhạy!' : undefined, gain);
      advanceQuestion(nextCombo);
    } else {
      handleMiss('Nhìn màu mực, đừng đọc chữ nhé!');
    }
  };

  const qPct = Math.max(0, Math.min(100, (qTime / qLimit) * 100));
  const barColor = qPct > 55 ? 'bg-[#22C55E]' : qPct > 28 ? 'bg-[#F97316]' : 'bg-[#EF4444]';

  return (
    <div className="flex flex-col justify-between h-full w-full py-2 select-none">
      <div className="text-center space-y-2">
        <p className="text-xs font-bold text-orange-600 dark:text-orange-400 tracking-wide">
          Chọn đúng MÀU MỰC của chữ
        </p>
        {/* Per-question speed bar */}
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

      {/* Big Center Color Word */}
      <div
        className={`flex items-center justify-center flex-1 min-h-[140px] ${
          shake ? 'animate-shake' : ''
        }`}
      >
        <div
          key={popKey}
          className="px-8 py-7 rounded-3xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 shadow-lg animate-pop-in text-center min-w-[240px]"
        >
          <span
            className="font-display font-bold text-4xl sm:text-5xl tracking-wide leading-none block"
            style={{ color: question.ink.inkHex }}
          >
            {question.word.label}
          </span>
        </div>
      </div>

      {/* 4 Tactile 3D Color Choice Buttons */}
      <div className="grid grid-cols-2 gap-3 pb-1">
        {question.options.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => handleAnswer(opt.id)}
            className={`h-16 rounded-2xl font-display font-bold text-xl tracking-wide shadow-md btn-3d cursor-pointer ${opt.btnClass}`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
};

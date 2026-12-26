import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Flag,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Send,
  Trophy,
  Users,
  Home,
} from 'lucide-react';
import { BrainyMood, GameResult } from '../../core/types';
import { soundEngine } from '../../core/soundEngine';
import { BrainyMascot } from '../../components/BrainyMascot';
import { Confetti } from '../../components/Confetti';
import {
  BotDifficulty,
  chooseBotMove,
  countAvailableReplies,
  pickBestHint,
  pickStarterWord,
  validatePlayerMove,
} from './wordChainEngine';

export interface NoiTuGameProps {
  onComplete: (result: GameResult) => void;
  onExit: () => void;
  onSaveResult?: (result: GameResult) => void;
  bestScore?: number;
}

type PlayMode = 'bot' | 'pvp';
type ScreenPhase = 'lobby' | 'playing' | 'summary';
type TurnOwner = 'p1' | 'p2'; // p1 = Player / Player 1; p2 = Bot Brainy / Player 2

interface ChatEntry {
  id: string;
  sender: 'system' | 'p1' | 'p2';
  first: string;
  second: string;
  isHinted?: boolean;
}

const TURN_DURATION = 15;
const MAX_HINTS = 2;

const DIFFICULTY_META: Record<
  BotDifficulty,
  { label: string; sub: string; multiplier: number; badge: string }
> = {
  easy: { label: 'Dễ', sub: 'Tân thủ', multiplier: 1.0, badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300' },
  medium: { label: 'Vừa', sub: 'Thử thách', multiplier: 1.3, badge: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300' },
  hard: { label: 'Cao thủ', sub: 'Siêu trí tuệ', multiplier: 1.7, badge: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' },
};

const NoiTuGame: React.FC<NoiTuGameProps> = ({ onComplete, onExit, onSaveResult, bestScore }) => {
  // ---- Lobby Setup ----
  const [phase, setPhase] = useState<ScreenPhase>('lobby');
  const [mode, setMode] = useState<PlayMode>('bot');
  const [difficulty, setDifficulty] = useState<BotDifficulty>('medium');
  const [p1Name, setP1Name] = useState('Người chơi 1');
  const [p2Name, setP2Name] = useState('Người chơi 2');

  // ---- Active Match State ----
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [usedWords, setUsedWords] = useState<Set<string>>(new Set());
  const [requiredPrefix, setRequiredPrefix] = useState('');
  const [turn, setTurn] = useState<TurnOwner>('p1');
  const [timeLeft, setTimeLeft] = useState(TURN_DURATION);
  const [paused, setPaused] = useState(false);
  const [botThinking, setBotThinking] = useState(false);
  const [hintsLeftP1, setHintsLeftP1] = useState(MAX_HINTS);
  const [hintsLeftP2, setHintsLeftP2] = useState(MAX_HINTS);
  const [inputValue, setInputValue] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [botMood, setBotMood] = useState<BrainyMood>('happy');

  // ---- Summary State ----
  const [winner, setWinner] = useState<TurnOwner | null>(null);
  const [endReason, setEndReason] = useState('');
  const [finalScore, setFinalScore] = useState(0);
  const [playerWordsCount, setPlayerWordsCount] = useState(0);

  // Refs for airtight timer cleanup and avoiding stale closures
  const mountedRef = useRef(true);
  const finishedRef = useRef(false);
  const reportedRef = useRef(false);
  const botTimeoutRef = useRef<number | null>(null);
  const errorTimeoutRef = useRef<number | null>(null);
  const toastTimeoutRef = useRef<number | null>(null);
  const transitionTimeoutRef = useRef<number | null>(null);
  const lastTickSecRef = useRef<number>(TURN_DURATION);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const timeLeftRef = useRef(TURN_DURATION);
  const messagesRef = useRef<ChatEntry[]>([]);
  const usedRef = useRef<Set<string>>(new Set());
  const p1CountRef = useRef(0);
  const totalChainRef = useRef(0);

  const clearPendingTimers = useCallback(() => {
    if (botTimeoutRef.current !== null) {
      window.clearTimeout(botTimeoutRef.current);
      botTimeoutRef.current = null;
    }
    if (errorTimeoutRef.current !== null) {
      window.clearTimeout(errorTimeoutRef.current);
      errorTimeoutRef.current = null;
    }
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = null;
    }
    if (transitionTimeoutRef.current !== null) {
      window.clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearPendingTimers();
    };
  }, [clearPendingTimers]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playTap();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase]);

  useEffect(() => {
    messagesRef.current = messages;
    totalChainRef.current = messages.length;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, botThinking]);

  const flashError = useCallback((msg: string) => {
    setErrorMsg(msg);
    setShake(true);
    soundEngine.playWrong();
    if (errorTimeoutRef.current !== null) window.clearTimeout(errorTimeoutRef.current);
    errorTimeoutRef.current = window.setTimeout(() => {
      if (mountedRef.current) setShake(false);
    }, 360);
    if (toastTimeoutRef.current !== null) window.clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setErrorMsg((cur) => (cur === msg ? null : cur));
      }
    }, 2000);
  }, []);

  const finishMatch = useCallback(
    (winOwner: TurnOwner, reason: string) => {
      if (finishedRef.current || !mountedRef.current) return;
      finishedRef.current = true;
      clearPendingTimers();
      setBotThinking(false);
      setPaused(false);
      setWinner(winOwner);
      setEndReason(reason);

      const totalChain = Math.max(0, totalChainRef.current - 1); // exclude opening system word
      const p1Valid = p1CountRef.current;

      let computedScore = 0;
      if (mode === 'bot') {
        const mult = DIFFICULTY_META[difficulty].multiplier;
        const winBonus = winOwner === 'p1' ? 65 : 0;
        computedScore = Math.max(15, Math.round((p1Valid * 24 + winBonus) * mult));
      } else {
        // Pass & Play awards fair practice score based on total combined valid chain
        computedScore = Math.max(20, totalChain * 18);
      }

      setFinalScore(computedScore);
      setPlayerWordsCount(mode === 'bot' ? p1Valid : totalChain);
      setPhase('summary');
      soundEngine.playComplete(mode === 'bot' ? winOwner === 'p1' : totalChain >= 6);

      if (onSaveResult && !reportedRef.current) {
        reportedRef.current = true;
        onSaveResult({
          gameId: 'noi-tu',
          score: computedScore,
          maxCombo: mode === 'bot' ? p1Valid : totalChain,
          won: mode === 'bot' ? winOwner === 'p1' : true,
          summaryLine:
            mode === 'bot'
              ? `Nối được ${p1Valid} từ (${DIFFICULTY_META[difficulty].label})`
              : `Tổng chuỗi 2 người: ${totalChain} từ`,
        });
      }
    },
    [clearPendingTimers, mode, difficulty, onSaveResult]
  );

  const startNewMatch = useCallback(() => {
    clearPendingTimers();
    finishedRef.current = false;
    reportedRef.current = false;
    p1CountRef.current = 0;

    const starter = pickStarterWord();
    const initialSet = new Set<string>([starter.fullWord]);
    const openingEntry: ChatEntry = {
      id: `start-${Date.now()}`,
      sender: 'system',
      first: starter.first,
      second: starter.second,
    };

    usedRef.current = initialSet;
    setUsedWords(initialSet);
    setMessages([openingEntry]);
    setRequiredPrefix(starter.second);
    setTurn('p1');
    setTimeLeft(TURN_DURATION);
    timeLeftRef.current = TURN_DURATION;
    lastTickSecRef.current = TURN_DURATION;
    setPaused(false);
    setBotThinking(false);
    setHintsLeftP1(MAX_HINTS);
    setHintsLeftP2(MAX_HINTS);
    setInputValue('');
    setErrorMsg(null);
    setShake(false);
    setBotMood('happy');
    setWinner(null);
    setPhase('playing');
    soundEngine.playTap();

    window.setTimeout(() => {
      if (mountedRef.current) inputRef.current?.focus();
    }, 180);
  }, [clearPendingTimers]);

  // Turn countdown timer (15s per turn, pauses during modal or summary)
  useEffect(() => {
    if (phase !== 'playing' || paused || finishedRef.current) return;
    const id = window.setInterval(() => {
      if (finishedRef.current || !mountedRef.current) {
        window.clearInterval(id);
        return;
      }
      const next = Math.max(0, timeLeftRef.current - 0.1);
      timeLeftRef.current = next;
      setTimeLeft(next);

      const ceilSec = Math.ceil(next);
      if (
        (mode === 'pvp' || turn === 'p1') &&
        ceilSec <= 3 &&
        ceilSec >= 1 &&
        ceilSec !== lastTickSecRef.current
      ) {
        lastTickSecRef.current = ceilSec;
        soundEngine.playTick(ceilSec === 1);
      }

      if (next <= 0) {
        window.clearInterval(id);
        const loserName =
          turn === 'p1'
            ? mode === 'bot'
              ? 'Bạn'
              : p1Name
            : mode === 'bot'
            ? 'Brainy'
            : p2Name;
        finishMatch(turn === 'p1' ? 'p2' : 'p1', `${loserName} đã hết 15 giây suy nghĩ!`);
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [phase, paused, turn, mode, p1Name, p2Name, finishMatch]);

  // Bot Brainy turn automation
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'bot' || turn !== 'p2' || paused || finishedRef.current) {
      return;
    }

    setBotThinking(true);
    setBotMood('think');
    const currentTurnNumber = Math.ceil(messagesRef.current.length / 2);
    const decision = chooseBotMove(requiredPrefix, usedRef.current, difficulty, currentTurnNumber);

    botTimeoutRef.current = window.setTimeout(() => {
      if (!mountedRef.current || finishedRef.current) return;
      setBotThinking(false);

      if (!decision.word) {
        setBotMood('encourage');
        finishMatch('p1', `Brainy đã bí từ nối chữ «${requiredPrefix}» rồi!`);
        return;
      }

      const nextUsed = new Set(usedRef.current);
      nextUsed.add(decision.word.fullWord);
      usedRef.current = nextUsed;
      setUsedWords(nextUsed);

      const botEntry: ChatEntry = {
        id: `bot-${Date.now()}`,
        sender: 'p2',
        first: decision.word.first,
        second: decision.word.second,
      };
      setMessages((prev) => [...prev, botEntry]);
      setRequiredPrefix(decision.word.second);
      setTimeLeft(TURN_DURATION);
      timeLeftRef.current = TURN_DURATION;
      lastTickSecRef.current = TURN_DURATION;
      setBotMood(countAvailableReplies(decision.word.second, nextUsed) <= 2 ? 'wink' : 'happy');
      soundEngine.playPlace(true);

      // Check if player has any legal reply left
      if (countAvailableReplies(decision.word.second, nextUsed) === 0) {
        botTimeoutRef.current = window.setTimeout(() => {
          if (mountedRef.current && !finishedRef.current) {
            finishMatch('p2', `Hết từ nối chữ «${decision.word!.second}» mất rồi!`);
          }
        }, 700);
        return;
      }

      setTurn('p1');
      window.setTimeout(() => {
        if (mountedRef.current) inputRef.current?.focus();
      }, 100);
    }, decision.delayMs);

    return () => {
      if (botTimeoutRef.current !== null) {
        window.clearTimeout(botTimeoutRef.current);
        botTimeoutRef.current = null;
      }
    };
  }, [phase, mode, turn, paused, requiredPrefix, difficulty, finishMatch]);

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (phase !== 'playing' || paused || finishedRef.current) return;
    if (mode === 'bot' && turn === 'p2') return;

    const check = validatePlayerMove(inputValue, requiredPrefix, usedRef.current);
    if (!check.valid || !check.syllables || !check.normalizedWord) {
      flashError(check.reason ?? 'Từ chưa hợp lệ, bạn thử lại nhé!');
      return;
    }

    const [first, second] = check.syllables;
    const nextUsed = new Set(usedRef.current);
    nextUsed.add(check.normalizedWord);
    usedRef.current = nextUsed;
    setUsedWords(nextUsed);

    const entry: ChatEntry = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      sender: turn,
      first,
      second,
    };
    setMessages((prev) => [...prev, entry]);
    setInputValue('');
    setErrorMsg(null);

    if (turn === 'p1') p1CountRef.current += 1;

    const chainLen = messagesRef.current.length;
    soundEngine.playCorrect(Math.min(chainLen, 10));

    if (chainLen >= 6 && mode === 'bot') {
      setBotMood('celebrate');
    }

    // Check if next player is out of valid dictionary replies
    const remainingReplies = countAvailableReplies(second, nextUsed);
    if (remainingReplies === 0) {
      setRequiredPrefix(second);
      const winnerLabel = turn === 'p1' ? (mode === 'bot' ? 'Bạn' : p1Name) : p2Name;
      if (transitionTimeoutRef.current !== null) window.clearTimeout(transitionTimeoutRef.current);
      transitionTimeoutRef.current = window.setTimeout(() => {
        if (mountedRef.current && !finishedRef.current) {
          finishMatch(turn, `${winnerLabel} tung từ «${first} ${second}» không còn đường nối!`);
        }
      }, 500);
      return;
    }

    setRequiredPrefix(second);
    setTimeLeft(TURN_DURATION);
    timeLeftRef.current = TURN_DURATION;
    lastTickSecRef.current = TURN_DURATION;
    setTurn(turn === 'p1' ? 'p2' : 'p1');
  };

  const currentHintsLeft = turn === 'p1' ? hintsLeftP1 : hintsLeftP2;
  const canUseHint =
    phase === 'playing' &&
    !paused &&
    !botThinking &&
    !(mode === 'bot' && turn === 'p2') &&
    currentHintsLeft > 0;

  const handleHint = () => {
    if (!canUseHint) return;
    const suggestion = pickBestHint(requiredPrefix, usedRef.current);
    if (!suggestion) {
      flashError('Hết từ gợi ý cho tiếng này rồi!');
      return;
    }
    if (turn === 'p1') setHintsLeftP1((h) => h - 1);
    else setHintsLeftP2((h) => h - 1);
    setInputValue(suggestion.second);
    setErrorMsg(null);
    soundEngine.playLevelUp();
    inputRef.current?.focus();
  };

  const handleSurrender = () => {
    soundEngine.playTap();
    const loserName =
      turn === 'p1' ? (mode === 'bot' ? 'Bạn' : p1Name) : p2Name;
    finishMatch(turn === 'p1' ? 'p2' : 'p1', `${loserName} đã xin nhường lượt.`);
  };

  const handleReportAndExit = () => {
    soundEngine.playTap();
    if (!reportedRef.current && phase === 'summary') {
      reportedRef.current = true;
      onComplete({
        gameId: 'noi-tu',
        score: finalScore,
        maxCombo: playerWordsCount,
        won: mode === 'bot' ? winner === 'p1' : true,
        summaryLine:
          mode === 'bot'
            ? `Nối được ${playerWordsCount} từ (${DIFFICULTY_META[difficulty].label})`
            : `Tổng chuỗi 2 người: ${playerWordsCount} từ`,
      });
      return;
    }
    clearPendingTimers();
    onExit();
  };

  const handleReportAndReplay = () => {
    soundEngine.playTap();
    startNewMatch();
  };

  const timePct = Math.max(0, Math.min(100, (timeLeft / TURN_DURATION) * 100));
  const timerColor =
    timeLeft > 8 ? 'bg-[#22C55E]' : timeLeft > 4 ? 'bg-[#F97316]' : 'bg-[#EF4444]';

  const activeTurnLabel = useMemo(() => {
    if (mode === 'bot') return turn === 'p1' ? 'Lượt bạn' : 'Lượt Bot';
    return turn === 'p1' ? p1Name : p2Name;
  }, [mode, turn, p1Name, p2Name]);

  const chainCount = Math.max(0, messages.length - 1);

  // ---- 1. PRE-GAME LOBBY ----
  if (phase === 'lobby') {
    return (
      <div className="flex flex-col justify-between min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 px-5 py-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              clearPendingTimers();
              onExit();
            }}
            aria-label="Quay về"
            className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm btn-3d cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-300">
            Tư duy & Ngôn ngữ
          </span>
        </div>

        <div className="my-auto py-3 space-y-4">
          <div className="flex flex-col items-center text-center gap-1">
            <BrainyMascot mood="welcome" size={102} />
            <h1 className="font-display font-bold text-4xl tracking-tight text-slate-900 dark:text-white">
              NỐI TỪ
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-[300px] leading-relaxed">
              Dùng tiếng cuối của từ trước làm tiếng đầu cho từ 2 tiếng mới. Mỗi lượt có 15 giây suy nghĩ!
            </p>
            {bestScore !== undefined && bestScore > 0 && (
              <div className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-500/20 text-[11px] font-extrabold text-[#6366F1] dark:text-indigo-300 tabular-nums">
                <Trophy className="w-3 h-3" />
                <span>Kỷ lục: {bestScore} điểm</span>
              </div>
            )}
          </div>

          {/* 2 Big 3D Mode Selection Cards */}
          <div className="grid grid-cols-1 gap-3">
            {/* Mode 1: Bot Brainy */}
            <div
              onClick={() => {
                soundEngine.playTap();
                setMode('bot');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setMode('bot');
              }}
              className={`rounded-3xl p-4 border-2 transition-all cursor-pointer ${
                mode === 'bot'
                  ? 'bg-white dark:bg-slate-800 border-[#6366F1] border-b-[5px] shadow-md'
                  : 'bg-white/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#6366F1] text-white flex items-center justify-center shrink-0 shadow">
                  <Bot className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-base text-slate-900 dark:text-white">
                    Đấu với Bot Brainy
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Chơi đơn leo hạng Brain Index (tối đa 2 gợi ý)
                  </div>
                </div>
              </div>

              {mode === 'bot' && (
                <div className="flex gap-1.5 mt-3.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/60">
                  {(['easy', 'medium', 'hard'] as BotDifficulty[]).map((d) => {
                    const active = difficulty === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          soundEngine.playTap();
                          setDifficulty(d);
                        }}
                        className={`flex-1 py-2 px-1 rounded-xl text-xs font-extrabold transition-all whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[#6366F1] text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {DIFFICULTY_META[d].label}
                        <span className="hidden sm:inline font-semibold opacity-80">
                          {' '}· {DIFFICULTY_META[d].sub}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Mode 2: Pass & Play */}
            <div
              onClick={() => {
                soundEngine.playTap();
                setMode('pvp');
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setMode('pvp');
              }}
              className={`rounded-3xl p-4 border-2 transition-all cursor-pointer ${
                mode === 'pvp'
                  ? 'bg-white dark:bg-slate-800 border-[#6366F1] border-b-[5px] shadow-md'
                  : 'bg-white/70 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0 shadow">
                  <Users className="w-6 h-6" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-base text-slate-900 dark:text-white">
                    2 người chuyền máy
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Đấu đối kháng vui nhộn trên cùng 1 điện thoại
                  </div>
                </div>
              </div>

              {mode === 'pvp' && (
                <div className="grid grid-cols-2 gap-2 mt-3" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="text"
                    maxLength={18}
                    value={p1Name}
                    onChange={(e) => setP1Name(e.target.value)}
                    placeholder="Người chơi 1"
                    className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#6366F1]"
                  />
                  <input
                    type="text"
                    maxLength={18}
                    value={p2Name}
                    onChange={(e) => setP2Name(e.target.value)}
                    placeholder="Người chơi 2"
                    className="h-10 px-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#6366F1]"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={startNewMatch}
          className="w-full h-14 rounded-2xl bg-[#6366F1] border-b-[5px] border-indigo-800 hover:bg-indigo-500 text-white font-display font-bold text-xl tracking-wide shadow-lg flex items-center justify-center gap-2 btn-3d btn-shimmer cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>Bắt đầu ngay</span>
        </button>
      </div>
    );
  }

  // ---- 2. SUMMARY SCREEN ----
  if (phase === 'summary') {
    const isP1Win = winner === 'p1';
    const winnerName =
      mode === 'bot'
        ? isP1Win
          ? 'Bạn đã chiến thắng!'
          : 'Brainy tạm dẫn trước!'
        : `${isP1Win ? p1Name : p2Name} thắng!`;
    const mood: BrainyMood =
      mode === 'bot' ? (isP1Win ? 'celebrate' : 'encourage') : 'celebrate';

    return (
      <div className="relative flex flex-col justify-between min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] px-5 py-6 overflow-hidden">
        <Confetti active={mode === 'pvp' || isP1Win} />

        <div className="flex flex-col items-center text-center my-auto gap-3 animate-pop-in">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FACC15] border-2 border-slate-900 text-slate-950 font-extrabold text-xs shadow-sm">
            <Trophy className="w-3.5 h-3.5" />
            <span>{mode === 'bot' ? `Bot ${DIFFICULTY_META[difficulty].label}` : '2 người chuyền máy'}</span>
          </div>

          <BrainyMascot mood={mood} size={136} />

          <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
            {winnerName}
          </h2>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 max-w-[290px]">
            {endReason}
          </p>

          <div className="w-full max-w-[330px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-5 shadow-md mt-2">
            <div className="grid grid-cols-2 gap-3 text-center">
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Chuỗi từ đã nối
                </div>
                <div className="font-display font-bold text-4xl text-[#6366F1] dark:text-indigo-400 tabular-nums mt-0.5">
                  {Math.max(0, messages.length - 1)}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Điểm Tư duy
                </div>
                <div className="font-display font-bold text-4xl text-emerald-500 tabular-nums mt-0.5">
                  +{finalScore}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={handleReportAndReplay}
            className="h-13 rounded-2xl bg-[#6366F1] border-b-[4px] border-indigo-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md btn-3d cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{mode === 'pvp' ? 'Đấu lại' : 'Chơi lại'}</span>
          </button>

          <button
            type="button"
            onClick={handleReportAndExit}
            className="h-13 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-900 dark:border-slate-500 border-b-[4px] text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-1.5 btn-3d cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Quay về</span>
          </button>
        </div>
      </div>
    );
  }

  // ---- 3. ACTIVE CHAT-BUBBLE PLAYING SCREEN ----
  return (
    <div className="flex flex-col h-[100dvh] md:h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Top Status Bar */}
      <header className="shrink-0 bg-white dark:bg-[#1E293B] border-b-2 border-slate-200/80 dark:border-slate-700/80 px-3.5 pt-3 pb-2.5 space-y-2 shadow-sm z-10">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setPaused(true);
            }}
            aria-label="Tạm dừng"
            className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shrink-0 btn-3d cursor-pointer"
          >
            <Pause className="w-4 h-4 fill-current" />
          </button>

          <div className="flex-1 min-w-0 text-center">
            <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
              {mode === 'bot' ? `Nối Từ · Bot ${DIFFICULTY_META[difficulty].label}` : 'Nối Từ · 2 Người'}
            </div>
            <div className="text-[11px] font-bold text-[#6366F1] dark:text-indigo-300 tabular-nums">
              Chuỗi: {chainCount} từ
            </div>
          </div>

          <div className="shrink-0 px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 text-[11px] font-extrabold text-[#6366F1] dark:text-indigo-200 max-w-[92px] truncate">
            {activeTurnLabel}
          </div>
        </div>

        {/* Smooth 15s shrinking timer bar */}
        <div className="flex items-center gap-2">
          <div className="flex-1 h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-100 ${timerColor}`}
              style={{ width: `${timePct}%` }}
            />
          </div>
          <span
            className={`text-xs font-extrabold tabular-nums w-8 text-right ${
              timeLeft <= 4 ? 'text-[#EF4444]' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {Math.ceil(timeLeft)}s
          </span>
        </div>
      </header>

      {/* Scrollable Chat Bubble Feed */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-3">
        {messages.map((msg) => {
          const isRight = msg.sender === 'p1';
          const isSystem = msg.sender === 'system';

          if (isSystem) {
            return (
              <div key={msg.id} className="flex flex-col items-center gap-1 my-1 animate-pop-in">
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500">
                  Từ mở màn
                </span>
                <div className="px-4 py-2 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 border-2 border-indigo-200 dark:border-indigo-800 text-slate-800 dark:text-slate-100 text-lg font-semibold shadow-sm">
                  <span>{msg.first} </span>
                  <span className="font-extrabold text-[#6366F1] dark:text-indigo-300 underline decoration-2 underline-offset-4">
                    {msg.second}
                  </span>
                </div>
              </div>
            );
          }

          if (isRight) {
            return (
              <div key={msg.id} className="flex justify-end animate-pop-in">
                <div className="max-w-[78%] flex flex-col items-end gap-0.5">
                  {mode === 'pvp' && (
                    <span className="text-[10px] font-bold text-slate-400 mr-1">{p1Name}</span>
                  )}
                  <div className="px-4 py-2.5 rounded-2xl rounded-br-md bg-[#6366F1] text-white shadow-md text-lg font-semibold">
                    <span>{msg.first} </span>
                    <span className="font-extrabold underline decoration-amber-300 decoration-2 underline-offset-4">
                      {msg.second}
                    </span>
                  </div>
                </div>
              </div>
            );
          }

          // Left bubble: Bot Brainy or Player 2
          return (
            <div key={msg.id} className="flex items-end gap-2 animate-pop-in">
              {mode === 'bot' ? (
                <div className="shrink-0 mb-0.5">
                  <BrainyMascot mood={botMood} size={34} animate={false} />
                </div>
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-orange-400 to-rose-500 text-white font-display font-bold text-sm flex items-center justify-center shrink-0 mb-0.5 shadow-sm">
                  {p2Name.charAt(0).toUpperCase()}
                </div>
              )}

              <div className="max-w-[78%] flex flex-col items-start gap-0.5">
                <span className="text-[10px] font-bold text-slate-400 ml-1">
                  {mode === 'bot' ? 'Brainy' : p2Name}
                </span>
                <div className="px-4 py-2.5 rounded-2xl rounded-bl-md bg-white dark:bg-[#1E293B] border-2 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 shadow-sm text-lg font-semibold">
                  <span>{msg.first} </span>
                  <span className="font-extrabold text-[#6366F1] dark:text-indigo-300 underline decoration-2 underline-offset-4">
                    {msg.second}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {/* Bot Thinking 3-Dot Animated Bubble */}
        {botThinking && (
          <div className="flex items-end gap-2 animate-pop-in">
            <div className="shrink-0">
              <BrainyMascot mood="think" size={34} animate={false} />
            </div>
            <div className="px-4 py-2.5 rounded-2xl rounded-bl-md bg-white dark:bg-[#1E293B] border-2 border-slate-200 dark:border-slate-700 shadow-sm flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Brainy đang nghĩ
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#6366F1] animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#6366F1] animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-1.5 h-1.5 rounded-full bg-[#6366F1] animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Bottom Keyboard-Safe Input Dock */}
      <div className="shrink-0 bg-white dark:bg-[#1E293B] border-t-2 border-slate-200/80 dark:border-slate-700/80 px-3 pt-2.5 pb-3 space-y-2">
        {/* Pass & Play Turn Banner */}
        {mode === 'pvp' && (
          <div className="text-center text-xs font-bold text-[#6366F1] dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/15 rounded-xl py-1.5 px-2 truncate">
            Đến lượt {turn === 'p1' ? p1Name : p2Name} — Nối tiếp chữ «{requiredPrefix}»
          </div>
        )}

        {/* Friendly Inline Error Toast */}
        {errorMsg && (
          <div className="text-center text-xs font-bold text-white bg-[#EF4444] rounded-xl py-1.5 px-3 animate-pop-in">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={`flex items-center gap-2 ${shake ? 'animate-shake' : ''}`}
        >
          {/* Prefix mandatory chip + smart text input */}
          <div className="flex-1 min-w-0 flex items-center gap-1.5 h-12 pl-2 pr-2.5 rounded-2xl bg-slate-100 dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 focus-within:border-[#6366F1]">
            <span className="px-2.5 py-1 rounded-xl bg-[#6366F1] text-white font-bold text-xs shrink-0 select-none">
              {requiredPrefix}
            </span>
            <input
              ref={inputRef}
              type="text"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={mode === 'bot' && turn === 'p2'}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Gõ tiếng tiếp theo..."
              className="flex-1 min-w-0 bg-transparent text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none disabled:opacity-50"
            />
          </div>

          {/* Hint button (2 per game) */}
          <button
            type="button"
            onClick={handleHint}
            disabled={!canUseHint}
            aria-label={`Gợi ý (còn ${currentHintsLeft})`}
            className={`relative w-11 h-12 rounded-2xl flex items-center justify-center border-b-[4px] shrink-0 btn-3d cursor-pointer ${
              canUseHint
                ? 'bg-[#FACC15] border-amber-600 text-slate-950'
                : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-400 cursor-not-allowed'
            }`}
          >
            <Lightbulb className="w-5 h-5" />
            <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-slate-900 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
              {currentHintsLeft}
            </span>
          </button>

          {/* 3D Send Button */}
          <button
            type="submit"
            disabled={mode === 'bot' && turn === 'p2'}
            aria-label="Gửi từ"
            className="w-12 h-12 rounded-2xl bg-[#6366F1] border-b-[4px] border-indigo-800 text-white flex items-center justify-center shadow shrink-0 btn-3d cursor-pointer disabled:opacity-45"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>

      {/* Pause & Surrender Modal */}
      {paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-5">
          <div className="w-full max-w-[320px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-6 shadow-2xl text-center animate-pop-in space-y-4">
            <BrainyMascot mood="think" size={88} />
            <div>
              <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Tạm nghỉ chút nhé!
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                Đồng hồ đang tạm dừng. Bạn sẵn sàng nối tiếp chưa?
              </p>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setPaused(false);
                }}
                className="w-full h-12 rounded-2xl bg-[#6366F1] border-b-4 border-indigo-800 text-white font-bold text-sm btn-3d cursor-pointer"
              >
                Tiếp tục chơi
              </button>
              <button
                type="button"
                onClick={handleSurrender}
                className="w-full h-11 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border-b-4 border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-300 font-bold text-xs flex items-center justify-center gap-1.5 btn-3d cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Đầu hàng ván này</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  clearPendingTimers();
                  onExit();
                }}
                className="w-full h-10 text-xs font-bold text-slate-500 dark:text-slate-400 cursor-pointer"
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

export default NoiTuGame;

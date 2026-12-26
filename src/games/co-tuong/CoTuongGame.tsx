import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Flag,
  Home,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Undo2,
  Users,
} from 'lucide-react';
import rawPuzzles from '../../data/xiangqi_puzzles.json';
import { BrainyMood, GameResult } from '../../core/types';
import { soundEngine } from '../../core/soundEngine';
import { BrainyMascot } from '../../components/BrainyMascot';
import { Confetti } from '../../components/Confetti';
import { XiangqiBoardSVG } from './XiangqiBoardSVG';
import {
  XQ_START_FEN,
  XqBoard,
  XqColor,
  XqMove,
  XqPos,
  applyMoveToBoard,
  evaluateGameStatus,
  findGeneral,
  getLegalMovesForPiece,
  isInCheck,
  isMoveLegal,
  parseXiangqiFen,
  toXiangqiFen,
} from './xiangqiRules';
import {
  XiangqiBotClient,
  XiangqiBotDifficulty,
  XiangqiLabelMode,
  XiangqiPuzzle,
  computeXiangqiBotMatchScore,
  computeXiangqiPuzzleScore,
  loadSolvedXiangqiPuzzleIds,
  loadXiangqiLabelMode,
  markXiangqiPuzzleSolved,
  saveXiangqiLabelMode,
} from './xiangqiEngine';

export interface CoTuongGameProps {
  onComplete: (result: GameResult) => void;
  onExit: () => void;
  onSaveResult?: (result: GameResult) => void;
}

type GameMode = 'puzzle' | 'bot' | 'pvp';
type ScreenPhase = 'lobby' | 'playing' | 'summary';
type TimeControl = 0 | 600 | 900;

const PUZZLES = rawPuzzles as XiangqiPuzzle[];

const DIFFICULTY_OPTIONS: { id: XiangqiBotDifficulty; label: string }[] = [
  { id: 'easy', label: 'Tập sự' },
  { id: 'medium', label: 'Kỳ thủ' },
  { id: 'hard', label: 'Cao thủ' },
];

interface HistoryFrame {
  board: XqBoard;
  turn: XqColor;
  lastMove: { from: [number, number]; to: [number, number] } | null;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const CoTuongGame: React.FC<CoTuongGameProps> = ({ onComplete, onExit, onSaveResult }) => {
  // ---- Lobby State ----
  const [phase, setPhase] = useState<ScreenPhase>('lobby');
  const [mode, setMode] = useState<GameMode>('puzzle');
  const [difficulty, setDifficulty] = useState<XiangqiBotDifficulty>('medium');
  const [playerSide, setPlayerSide] = useState<XqColor>('w');
  const [timeControl, setTimeControl] = useState<TimeControl>(0);
  const [labelMode, setLabelMode] = useState<XiangqiLabelMode>(() => loadXiangqiLabelMode());
  const [solvedIds, setSolvedIds] = useState<string[]>(() => loadSolvedXiangqiPuzzleIds());

  // ---- Active Board State ----
  const [board, setBoard] = useState<XqBoard>(() => parseXiangqiFen(XQ_START_FEN).board);
  const [turn, setTurn] = useState<XqColor>('w');
  const [history, setHistory] = useState<HistoryFrame[]>([]);
  const [fenCounts, setFenCounts] = useState<Map<string, number>>(new Map());
  const [selectedPos, setSelectedPos] = useState<XqPos | null>(null);
  const [legalMoves, setLegalMoves] = useState<XqMove[]>([]);
  const [lastMove, setLastMove] = useState<{ from: [number, number]; to: [number, number] } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [shake, setShake] = useState(false);
  const [paused, setPaused] = useState(false);
  const [confirmSurrender, setConfirmSurrender] = useState(false);

  // Hints
  const [botHintsLeft, setBotHintsLeft] = useState(3);
  const [hintCoords, setHintCoords] = useState<[number, number][]>([]);
  const [puzzleHintLevel, setPuzzleHintLevel] = useState<0 | 1 | 2>(0);

  // Clocks
  const [clockW, setClockW] = useState(0);
  const [clockB, setClockB] = useState(0);

  // Puzzle session state (3 puzzles per session)
  const [queue, setQueue] = useState<XiangqiPuzzle[]>([]);
  const [queueIdx, setQueueIdx] = useState(0);
  const [puzzleStep, setPuzzleStep] = useState(0);
  const [puzzleSolvedNow, setPuzzleSolvedNow] = useState(false);
  const [sessionSolved, setSessionSolved] = useState(0);
  const [sessionDiffSum, setSessionDiffSum] = useState(0);
  const [sessionHints, setSessionHints] = useState(0);
  const [sessionMistakes, setSessionMistakes] = useState(0);

  // Summary State
  const [summaryTitle, setSummaryTitle] = useState('');
  const [summarySub, setSummarySub] = useState('');
  const [summaryScore, setSummaryScore] = useState(0);
  const [summaryWon, setSummaryWon] = useState(false);

  const workerRef = useRef<XiangqiBotClient | null>(null);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const finishedRef = useRef(false);
  const reportedRef = useRef(false);
  const boardRef = useRef<XqBoard>(board);
  const turnRef = useRef<XqColor>(turn);
  const historyLenRef = useRef(0);

  useEffect(() => {
    boardRef.current = board;
    turnRef.current = turn;
    historyLenRef.current = history.length;
  }, [board, turn, history.length]);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    workerRef.current = new XiangqiBotClient();
    return () => {
      mountedRef.current = false;
      clearTimers();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [clearTimers]);

  const toggleLabelMode = () => {
    soundEngine.playTap();
    const next: XiangqiLabelMode = labelMode === 'vi' ? 'han' : 'vi';
    setLabelMode(next);
    saveXiangqiLabelMode(next);
  };

  const showToast = useCallback(
    (msg: string, ms = 1900) => {
      setToast(msg);
      schedule(() => setToast((cur) => (cur === msg ? null : cur)), ms);
    },
    [schedule]
  );

  const activePuzzle = mode === 'puzzle' ? queue[queueIdx] ?? null : null;
  const flipped = mode === 'bot' ? playerSide === 'b' : false;

  const checkedGeneralPos = useMemo(() => {
    if (isInCheck(board, turn)) return findGeneral(board, turn);
    return null;
  }, [board, turn]);

  const finalizeMatch = useCallback(
    (title: string, sub: string, score: number, won: boolean, summaryLine: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      setThinking(false);
      setPaused(false);
      setConfirmSurrender(false);
      setSummaryTitle(title);
      setSummarySub(sub);
      setSummaryScore(score);
      setSummaryWon(won);
      setPhase('summary');
      soundEngine.playComplete(won);

      if (onSaveResult && !reportedRef.current) {
        reportedRef.current = true;
        onSaveResult({
          gameId: 'co-tuong',
          score,
          maxCombo: mode === 'puzzle' ? sessionSolved : Math.max(1, Math.floor(historyLenRef.current / 2)),
          won,
          summaryLine,
        });
      }
    },
    [clearTimers, mode, onSaveResult, sessionSolved]
  );

  const loadPuzzle = useCallback((p: XiangqiPuzzle) => {
    const parsed = parseXiangqiFen(p.fen);
    setBoard(parsed.board);
    setTurn(parsed.turn);
    setHistory([]);
    setSelectedPos(null);
    setLegalMoves([]);
    setLastMove(null);
    setHintCoords([]);
    setPuzzleHintLevel(0);
    setPuzzleStep(0);
    setPuzzleSolvedNow(false);
    setThinking(false);
  }, []);

  const startSession = useCallback(
    (selectedMode: GameMode) => {
      clearTimers();
      finishedRef.current = false;
      reportedRef.current = false;
      setMode(selectedMode);
      setPaused(false);
      setConfirmSurrender(false);
      setToast(null);
      setSelectedPos(null);
      setLegalMoves([]);
      setLastMove(null);
      setHintCoords([]);
      setThinking(false);

      if (selectedMode === 'puzzle') {
        const solvedSet = new Set(loadSolvedXiangqiPuzzleIds());
        const unsolved = PUZZLES.filter((p) => !solvedSet.has(p.id));
        const pool = unsolved.length >= 3 ? unsolved : PUZZLES;
        const ordered = [...pool].sort((a, b) => a.difficulty - b.difficulty).slice(0, 3);
        setQueue(ordered);
        setQueueIdx(0);
        setSessionSolved(0);
        setSessionDiffSum(0);
        setSessionHints(0);
        setSessionMistakes(0);
        loadPuzzle(ordered[0]);
        setPhase('playing');
        soundEngine.playTap();
        return;
      }

      const start = parseXiangqiFen(XQ_START_FEN);
      setBoard(start.board);
      setTurn(start.turn);
      setHistory([]);
      setFenCounts(new Map([[XQ_START_FEN, 1]]));
      setBotHintsLeft(3);
      setClockW(timeControl);
      setClockB(timeControl);
      setPhase('playing');
      soundEngine.playTap();
    },
    [clearTimers, loadPuzzle, timeControl]
  );

  // Optional game clock
  useEffect(() => {
    if (phase !== 'playing' || paused || mode === 'puzzle' || timeControl === 0 || finishedRef.current) {
      return;
    }
    const id = window.setInterval(() => {
      if (finishedRef.current || !mountedRef.current) return;
      if (turnRef.current === 'w') {
        setClockW((prev) => {
          const next = Math.max(0, prev - 1);
          if (next === 0) {
            const won = mode === 'bot' ? playerSide === 'b' : false;
            finalizeMatch(
              'Hết giờ!',
              won ? 'Đối thủ hết thời gian — bạn thắng!' : 'Bên Đỏ đã hết thời gian!',
              computeXiangqiBotMatchScore(difficulty, won ? 'win' : 'loss', historyLenRef.current),
              won,
              `Cờ Tướng ${timeControl / 60} phút`
            );
          }
          return next;
        });
      } else {
        setClockB((prev) => {
          const next = Math.max(0, prev - 1);
          if (next === 0) {
            const won = mode === 'bot' ? playerSide === 'w' : true;
            finalizeMatch(
              'Hết giờ!',
              won ? 'Đối thủ hết thời gian — bạn thắng!' : 'Bên Đen đã hết thời gian!',
              computeXiangqiBotMatchScore(difficulty, won ? 'win' : 'loss', historyLenRef.current),
              won,
              `Cờ Tướng ${timeControl / 60} phút`
            );
          }
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, paused, mode, timeControl, playerSide, difficulty, finalizeMatch]);

  const checkOutcome = useCallback(
    (nextBoard: XqBoard, nextTurn: XqColor, nextFenCounts: Map<string, number>, plyCount: number) => {
      const status = evaluateGameStatus(nextBoard, nextTurn);
      if (status === 'win_red' || status === 'win_black') {
        const winnerColor: XqColor = status === 'win_red' ? 'w' : 'b';
        const won = mode === 'pvp' ? true : winnerColor === playerSide;
        finalizeMatch(
          mode === 'bot'
            ? won
              ? 'Sát cục tuyệt đỉnh!'
              : 'Brainy đã giành chiến thắng!'
            : winnerColor === 'w'
            ? 'Bên Đỏ chiến thắng!'
            : 'Bên Đen chiến thắng!',
          mode === 'bot'
            ? won
              ? 'Bạn đã chiếu bí (hoặc khốn bí) đối thủ hoàn hảo!'
              : 'Ván cờ rất kịch tính, làm thêm ván nữa nhé!'
            : 'Không còn nước đi hợp lệ — trận đấu kết thúc!',
          computeXiangqiBotMatchScore(difficulty, won ? 'win' : 'loss', plyCount),
          won,
          mode === 'bot' ? `Cờ Tướng (${Math.ceil(plyCount / 2)} nước)` : '2 người chung máy'
        );
        return true;
      }

      const key = toXiangqiFen({ board: nextBoard, turn: nextTurn });
      if ((nextFenCounts.get(key) ?? 0) >= 3) {
        finalizeMatch(
          'Hòa cờ!',
          'Lặp lại thế cờ 3 lần — hai bên bắt tay chia điểm!',
          computeXiangqiBotMatchScore(difficulty, 'draw', plyCount),
          false,
          `Hòa lặp thế (${Math.ceil(plyCount / 2)} nước)`
        );
        return true;
      }

      if (status === 'check') {
        soundEngine.playBoardCheck('xiangqi');
        showToast('Chiếu Tướng!', 1500);
      }
      return false;
    },
    [mode, playerSide, difficulty, finalizeMatch, showToast]
  );

  // Bot turn automation via Web Worker (min 500ms natural think time)
  useEffect(() => {
    if (
      phase !== 'playing' ||
      mode !== 'bot' ||
      paused ||
      finishedRef.current ||
      turn === playerSide
    ) {
      return;
    }

    let cancelled = false;
    setThinking(true);
    const startMs = Date.now();
    const reqFen = toXiangqiFen({ board, turn });

    workerRef.current?.requestMove(reqFen, difficulty).then((res) => {
      if (cancelled || !mountedRef.current || finishedRef.current) return;
      const elapsed = Date.now() - startMs;
      const delay = Math.max(0, 500 - elapsed);

      schedule(() => {
        if (cancelled || finishedRef.current) return;
        setThinking(false);
        if (!res.bestMove) {
          checkOutcome(boardRef.current, turnRef.current, fenCounts, historyLenRef.current);
          return;
        }
        const { from, to } = res.bestMove;
        const captured = Boolean(boardRef.current[to[0]][to[1]]);
        const nextBoard = applyMoveToBoard(boardRef.current, from, to);
        const nextTurn: XqColor = turnRef.current === 'w' ? 'b' : 'w';
        const nextFen = toXiangqiFen({ board: nextBoard, turn: nextTurn });
        const nextCounts = new Map(fenCounts);
        nextCounts.set(nextFen, (nextCounts.get(nextFen) ?? 0) + 1);

        setHistory((prev) => [...prev, { board: boardRef.current, turn: turnRef.current, lastMove }]);
        setBoard(nextBoard);
        setTurn(nextTurn);
        setFenCounts(nextCounts);
        setLastMove({ from, to });
        setHintCoords([]);

        if (captured) soundEngine.playBoardCapture('xiangqi');
        else soundEngine.playBoardMove('xiangqi');

        checkOutcome(nextBoard, nextTurn, nextCounts, historyLenRef.current + 1);
      }, delay);
    });

    return () => {
      cancelled = true;
    };
  }, [phase, mode, paused, turn, playerSide, board, difficulty, fenCounts, lastMove, schedule, checkOutcome]);

  const handleTapIntersection = (r: number, c: number) => {
    if (phase !== 'playing' || paused || thinking || puzzleSolvedNow) return;
    if (mode === 'bot' && turn !== playerSide) return;

    const tappedPiece = board[r][c];

    // Execute legal move if tapped on highlighted destination
    if (selectedPos && isMoveLegal(board, turn, [selectedPos.r, selectedPos.c], [r, c])) {
      const from: [number, number] = [selectedPos.r, selectedPos.c];
      const to: [number, number] = [r, c];
      const captured = Boolean(board[r][c]);
      setSelectedPos(null);
      setLegalMoves([]);

      // ---- Puzzle mode ----
      if (mode === 'puzzle' && activePuzzle) {
        const expected = activePuzzle.solution[puzzleStep];
        const matches =
          expected &&
          expected.from[0] === from[0] &&
          expected.from[1] === from[1] &&
          expected.to[0] === to[0] &&
          expected.to[1] === to[1];

        if (!matches) {
          setShake(true);
          soundEngine.playWrong();
          setSessionMistakes((m) => m + 1);
          showToast('Chưa phải nước sát chiêu, thử lại nhé!', 1800);
          schedule(() => setShake(false), 360);
          return;
        }

        const nextBoard = applyMoveToBoard(board, from, to);
        const nextTurn: XqColor = turn === 'w' ? 'b' : 'w';
        setBoard(nextBoard);
        setTurn(nextTurn);
        setLastMove({ from, to });
        setHintCoords([]);
        if (captured) soundEngine.playBoardCapture('xiangqi');
        else soundEngine.playBoardMove('xiangqi');

        const nextStep = puzzleStep + 1;
        if (nextStep >= activePuzzle.solution.length) {
          const updated = markXiangqiPuzzleSolved(activePuzzle.id);
          setSolvedIds(updated);
          setPuzzleSolvedNow(true);
          setSessionSolved((s) => s + 1);
          setSessionDiffSum((s) => s + activePuzzle.difficulty);
          soundEngine.playCorrect(6);
          showToast('Phá giải sát chiêu hoàn hảo!', 2200);
          return;
        }

        // Auto-reply defender move for 2-move endgame puzzle
        setPuzzleStep(nextStep);
        setThinking(true);
        const reply = activePuzzle.solution[nextStep];
        schedule(() => {
          setThinking(false);
          const rb = applyMoveToBoard(nextBoard, reply.from, reply.to);
          setBoard(rb);
          setTurn(nextTurn === 'w' ? 'b' : 'w');
          setLastMove({ from: reply.from, to: reply.to });
          soundEngine.playBoardMove('xiangqi');
          setPuzzleStep(nextStep + 1);
        }, 500);
        return;
      }

      // ---- Standard Bot / PvP mode ----
      const nextBoard = applyMoveToBoard(board, from, to);
      const nextTurn: XqColor = turn === 'w' ? 'b' : 'w';
      const nextFen = toXiangqiFen({ board: nextBoard, turn: nextTurn });
      const nextCounts = new Map(fenCounts);
      nextCounts.set(nextFen, (nextCounts.get(nextFen) ?? 0) + 1);

      setHistory((prev) => [...prev, { board, turn, lastMove }]);
      setBoard(nextBoard);
      setTurn(nextTurn);
      setFenCounts(nextCounts);
      setLastMove({ from, to });
      setHintCoords([]);

      if (captured) soundEngine.playBoardCapture('xiangqi');
      else soundEngine.playBoardMove('xiangqi');

      checkOutcome(nextBoard, nextTurn, nextCounts, history.length + 1);
      return;
    }

    // Select or switch own piece
    if (tappedPiece && tappedPiece.color === turn) {
      soundEngine.playTap();
      setSelectedPos({ r, c });
      setLegalMoves(getLegalMovesForPiece(board, r, c));
      return;
    }

    setSelectedPos(null);
    setLegalMoves([]);
  };

  const handleUndo = () => {
    if (phase !== 'playing' || mode === 'puzzle' || thinking || history.length === 0) return;
    soundEngine.playTap();
    const popCount = mode === 'bot' && turn === playerSide && history.length >= 2 ? 2 : 1;
    const targetFrame = history[history.length - popCount];
    setHistory((prev) => prev.slice(0, prev.length - popCount));
    setBoard(targetFrame.board);
    setTurn(targetFrame.turn);
    setLastMove(targetFrame.lastMove);
    setSelectedPos(null);
    setLegalMoves([]);
    setHintCoords([]);
  };

  const handleHint = () => {
    if (phase !== 'playing' || paused || thinking || puzzleSolvedNow) return;
    soundEngine.playTap();
    if (mode === 'puzzle' && activePuzzle) {
      const mv = activePuzzle.solution[puzzleStep];
      if (!mv) return;
      if (puzzleHintLevel === 0) {
        setPuzzleHintLevel(1);
        setSessionHints((h) => h + 1);
        setHintCoords([mv.from]);
        showToast(`Gợi ý: ${activePuzzle.hint}`, 3600);
      } else {
        setPuzzleHintLevel(2);
        setHintCoords([mv.from, mv.to]);
        showToast('Hãy di chuyển quân đang nhấp sáng tới vòng xanh!', 2400);
      }
      return;
    }

    if (mode === 'bot' && botHintsLeft > 0 && turn === playerSide) {
      setBotHintsLeft((h) => h - 1);
      setThinking(true);
      workerRef.current?.requestMove(toXiangqiFen({ board, turn }), 'medium').then((res) => {
        if (!mountedRef.current) return;
        setThinking(false);
        if (res.bestMove) {
          setHintCoords([res.bestMove.from, res.bestMove.to]);
          showToast('Đã tô sáng nước gợi ý tối ưu!', 2200);
        }
      });
    }
  };

  const handleNextPuzzle = () => {
    soundEngine.playTap();
    if (queueIdx + 1 < queue.length) {
      const next = queueIdx + 1;
      setQueueIdx(next);
      loadPuzzle(queue[next]);
    } else {
      finalizeMatch(
        'Hoàn thành phiên Cờ Tàn!',
        `Bạn đã phá giải ${sessionSolved}/${queue.length} thế sát chiêu kinh điển!`,
        computeXiangqiPuzzleScore(sessionSolved, sessionDiffSum, sessionHints, sessionMistakes),
        true,
        `Phá ${sessionSolved}/${queue.length} thế Cờ Tàn`
      );
    }
  };

  const handleExitFromSummary = () => {
    soundEngine.playTap();
    if (!reportedRef.current && phase === 'summary') {
      reportedRef.current = true;
      onComplete({
        gameId: 'co-tuong',
        score: summaryScore,
        maxCombo: sessionSolved,
        won: summaryWon,
      });
      return;
    }
    clearTimers();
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
          <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-300">
            Tư duy & Kỳ nghệ
          </span>
        </div>

        <div className="my-auto py-3 space-y-3">
          <div className="flex flex-col items-center text-center gap-1">
            <BrainyMascot mood="welcome" size={88} />
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
              CỜ TƯỚNG
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-[290px]">
              Hỗ trợ chuyển 1 chạm giữa chữ Hán truyền thống và chữ Việt rõ nét.
            </p>
          </div>

          {/* Card 1: Endgame Puzzles */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setMode('puzzle');
            }}
            className={`w-full text-left rounded-3xl p-4 border-2 transition-all cursor-pointer ${
              mode === 'puzzle'
                ? 'bg-gradient-to-br from-indigo-500 to-violet-600 text-white border-indigo-800 border-b-[5px] shadow-md'
                : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${mode === 'puzzle' ? 'bg-amber-300 text-slate-900' : 'bg-indigo-100 dark:bg-indigo-500/20 text-[#6366F1]'}`}>
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-extrabold text-base leading-tight">Cờ Tàn / Sát Chiêu</div>
                  <div className={`text-xs font-medium mt-0.5 ${mode === 'puzzle' ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    Đã phá giải {solvedIds.length}/{PUZZLES.length} thế cờ
                  </div>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${mode === 'puzzle' ? 'bg-amber-300 text-slate-950' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'}`}>
                Nổi bật
              </span>
            </div>
          </button>

          {/* Card 2: Play vs Bot */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              soundEngine.playTap();
              setMode('bot');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setMode('bot');
            }}
            className={`w-full rounded-3xl p-4 border-2 transition-all cursor-pointer ${
              mode === 'bot'
                ? 'bg-white dark:bg-slate-800 border-[#6366F1] border-b-[5px] shadow-md'
                : 'bg-white/75 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#6366F1] text-white flex items-center justify-center shrink-0">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-base text-slate-900 dark:text-white leading-tight">
                  Đấu với Bot Brainy
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  3 cấp độ Alpha-Beta · Cấm lộ mặt Tướng
                </div>
              </div>
            </div>

            {mode === 'bot' && (
              <div className="mt-3 space-y-2.5" onClick={(e) => e.stopPropagation()}>
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/60">
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setDifficulty(opt.id);
                      }}
                      className={`py-2 rounded-xl text-xs font-extrabold cursor-pointer ${
                        difficulty === opt.id
                          ? 'bg-[#6366F1] text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    ['w', 'Quân Đỏ (đi trước)'],
                    ['b', 'Quân Đen (xoay bàn)'],
                  ] as [XqColor, string][]).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setPlayerSide(val);
                      }}
                      className={`py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
                        playerSide === val
                          ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    [0, 'Không GH'],
                    [600, '10 phút'],
                    [900, '15 phút'],
                  ] as [TimeControl, string][]).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setTimeControl(val);
                      }}
                      className={`py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer ${
                        timeControl === val
                          ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-700 dark:text-amber-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Card 3: Pass & Play */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setMode('pvp');
            }}
            className={`w-full text-left rounded-3xl p-4 border-2 transition-all cursor-pointer ${
              mode === 'pvp'
                ? 'bg-white dark:bg-slate-800 border-[#6366F1] border-b-[5px] shadow-md'
                : 'bg-white/75 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-base text-slate-900 dark:text-white leading-tight">
                  2 người chung máy
                </div>
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Đấu trực tiếp trên cùng 1 điện thoại
                </div>
              </div>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => startSession(mode)}
          className="w-full h-14 rounded-2xl bg-[#6366F1] border-b-[5px] border-indigo-800 hover:bg-indigo-500 text-white font-display font-bold text-xl tracking-wide shadow-lg flex items-center justify-center gap-2 btn-3d btn-shimmer cursor-pointer shrink-0"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{mode === 'puzzle' ? 'Phá giải Cờ Tàn' : 'Bắt đầu ván cờ'}</span>
        </button>
      </div>
    );
  }

  // ---- 2. SUMMARY SCREEN ----
  if (phase === 'summary') {
    const mood: BrainyMood = summaryWon ? 'celebrate' : 'encourage';
    return (
      <div className="relative flex flex-col justify-between min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] px-5 py-6 overflow-hidden">
        <Confetti active={summaryWon} />

        <div className="flex flex-col items-center text-center my-auto gap-3 animate-pop-in">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FACC15] border-2 border-slate-900 text-slate-950 font-extrabold text-xs shadow-sm">
            <Trophy className="w-3.5 h-3.5" />
            <span>{mode === 'puzzle' ? 'Cờ Tàn / Sát Chiêu' : mode === 'bot' ? `Bot ${DIFFICULTY_OPTIONS.find((d) => d.id === difficulty)?.label}` : '2 người chung máy'}</span>
          </div>
          <BrainyMascot mood={mood} size={132} />
          <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
            {summaryTitle}
          </h2>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 max-w-[290px]">
            {summarySub}
          </p>

          <div className="w-full max-w-[300px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-4 shadow-md mt-1">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Điểm cộng Tư duy
            </div>
            <div className="font-display font-bold text-4xl text-[#6366F1] dark:text-indigo-400 tabular-nums mt-0.5">
              +{summaryScore}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={() => startSession(mode)}
            className="h-13 rounded-2xl bg-[#6366F1] border-b-[4px] border-indigo-800 text-white font-bold text-sm flex items-center justify-center gap-1.5 shadow-md btn-3d cursor-pointer"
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

  // ---- 3. ACTIVE 10x9 XIANGQI PLAY SCREEN ----
  return (
    <div className="flex flex-col h-[100dvh] md:h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 overflow-hidden select-none">
      {/* Top Bar with 1-tap Hán ↔ Việt Toggle */}
      <header className="shrink-0 flex items-center justify-between gap-2 px-3 pt-2.5 pb-1.5">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            setPaused(true);
          }}
          aria-label="Tạm dừng"
          className="w-9 h-9 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center shadow-sm btn-3d cursor-pointer shrink-0"
        >
          <Pause className="w-4 h-4 fill-current" />
        </button>

        <div className="text-center min-w-0 flex-1">
          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
            {mode === 'puzzle'
              ? `Thế ${queueIdx + 1}/${queue.length} · ${activePuzzle?.title ?? ''}`
              : mode === 'bot'
              ? `Đấu Bot · ${DIFFICULTY_OPTIONS.find((d) => d.id === difficulty)?.label}`
              : 'Cờ Tướng · 2 Người'}
          </div>
          <div className="text-[11px] font-bold text-[#6366F1] dark:text-indigo-300 truncate">
            {thinking
              ? 'Brainy đang suy tính...'
              : turn === 'w'
              ? 'Lượt Đỏ đi'
              : 'Lượt Đen đi'}
            {mode !== 'puzzle' && timeControl > 0
              ? ` · ${formatClock(turn === 'w' ? clockW : clockB)}`
              : ''}
          </div>
        </div>

        {/* 1-Tap Hán | Việt Toggle */}
        <button
          type="button"
          onClick={toggleLabelMode}
          aria-label="Chuyển chữ Hán và chữ Việt"
          className="shrink-0 h-9 px-2.5 rounded-xl bg-white dark:bg-slate-800 border-2 border-[#6366F1] text-[11px] font-extrabold flex items-center gap-1 shadow-sm cursor-pointer"
        >
          <span className={labelMode === 'han' ? 'text-[#6366F1]' : 'text-slate-400'}>Hán</span>
          <span className="text-slate-300">|</span>
          <span className={labelMode === 'vi' ? 'text-[#6366F1]' : 'text-slate-400'}>Việt</span>
        </button>
      </header>

      {/* Main Board Stack */}
      <main className="flex-1 flex flex-col justify-center gap-1.5 px-2.5 pb-2.5 min-h-0">
        {/* Status Toast */}
        <div className="h-6 flex items-center justify-center">
          {toast && (
            <div className="px-3 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold shadow animate-pop-in truncate max-w-[350px]">
              {toast}
            </div>
          )}
        </div>

        {/* Crisp 10x9 SVG Board */}
        <XiangqiBoardSVG
          board={board}
          flipped={flipped}
          labelMode={labelMode}
          selectedPos={selectedPos}
          legalMoves={legalMoves}
          lastMove={lastMove}
          checkedGeneralPos={checkedGeneralPos}
          hintCoords={hintCoords}
          shake={shake}
          onTapIntersection={handleTapIntersection}
        />

        {/* Bottom 3D Action Toolbar */}
        <div className="max-w-[360px] w-full mx-auto pt-1">
          {mode === 'puzzle' && puzzleSolvedNow ? (
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="w-full h-12 rounded-2xl bg-[#22C55E] border-b-[4px] border-emerald-800 text-white font-display font-bold text-base shadow-md btn-3d cursor-pointer"
            >
              {queueIdx + 1 < queue.length ? 'Thế cờ tiếp theo →' : 'Xem tổng kết →'}
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={mode === 'puzzle' || thinking || history.length === 0}
                onClick={handleUndo}
                className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 border-b-[4px] text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 btn-3d cursor-pointer disabled:opacity-40"
              >
                <Undo2 className="w-4 h-4" />
                <span>Đi lại</span>
              </button>

              <button
                type="button"
                disabled={thinking || (mode === 'bot' && botHintsLeft <= 0) || mode === 'pvp'}
                onClick={handleHint}
                className="h-11 rounded-2xl bg-[#FACC15] border-2 border-amber-500 border-b-[4px] border-b-amber-700 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 btn-3d cursor-pointer disabled:opacity-40"
              >
                <Lightbulb className="w-4 h-4" />
                <span>{mode === 'bot' ? `Gợi ý (${botHintsLeft})` : 'Gợi ý'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  if (mode === 'puzzle') startSession('puzzle');
                  else setConfirmSurrender(true);
                }}
                className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 border-b-[4px] text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 btn-3d cursor-pointer"
              >
                {mode === 'puzzle' ? <RotateCcw className="w-4 h-4" /> : <Flag className="w-4 h-4 text-rose-500" />}
                <span>{mode === 'puzzle' ? 'Chơi lại' : 'Đầu hàng'}</span>
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Pause Modal */}
      {paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-5">
          <div className="w-full max-w-[310px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-6 shadow-2xl text-center animate-pop-in space-y-3.5">
            <BrainyMascot mood="think" size={84} />
            <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
              Tạm nghỉ chút nhé!
            </h2>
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
              onClick={() => {
                soundEngine.playTap();
                clearTimers();
                setPhase('lobby');
              }}
              className="w-full h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs cursor-pointer"
            >
              Đổi chế độ
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                clearTimers();
                onExit();
              }}
              className="w-full h-9 text-xs font-bold text-slate-400 cursor-pointer"
            >
              Thoát về trang chủ
            </button>
          </div>
        </div>
      )}

      {/* Surrender Modal */}
      {confirmSurrender && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-5">
          <div className="w-full max-w-[300px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-5 shadow-2xl text-center animate-pop-in space-y-4">
            <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              Xác nhận đầu hàng?
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSurrender(false)}
                className="h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 font-bold text-xs cursor-pointer"
              >
                Đánh tiếp
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  finalizeMatch(
                    'Đã dừng ván cờ',
                    'Rèn luyện thêm để kỳ nghệ càng thêm sắc bén nhé!',
                    computeXiangqiBotMatchScore(difficulty, 'loss', history.length),
                    false,
                    'Đấu Cờ Tướng'
                  );
                }}
                className="h-11 rounded-2xl bg-rose-500 border-b-4 border-rose-800 font-bold text-xs text-white btn-3d cursor-pointer"
              >
                Đầu hàng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CoTuongGame;

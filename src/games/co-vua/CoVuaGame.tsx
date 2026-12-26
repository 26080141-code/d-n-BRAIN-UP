import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, Move, PieceSymbol, Square } from 'chess.js';
import {
  ArrowLeft,
  Bot,
  Flag,
  Home,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trophy,
  Undo2,
  Users,
} from 'lucide-react';
import rawPuzzles from '../../data/chess_puzzles.json';
import { BrainyMood, GameResult } from '../../core/types';
import { soundEngine } from '../../core/soundEngine';
import { BrainyMascot } from '../../components/BrainyMascot';
import { Confetti } from '../../components/Confetti';
import { ChessPieceSVG } from './ChessPiecesSVG';
import {
  ChessBotClient,
  ChessBotLevel,
  ChessPuzzle,
  computeChessBotMatchScore,
  computeChessPuzzleScore,
  loadSolvedChessPuzzleIds,
  markChessPuzzleSolved,
} from './chessEngine';

export interface CoVuaGameProps {
  onComplete: (result: GameResult) => void;
  onExit: () => void;
  onSaveResult?: (result: GameResult) => void;
}

type GameMode = 'puzzle' | 'bot' | 'pvp';
type ScreenPhase = 'lobby' | 'playing' | 'summary';
type SideChoice = 'w' | 'b' | 'random';
type TimeControl = 0 | 300 | 600; // seconds (0 = unlimited)

const PUZZLES = rawPuzzles as ChessPuzzle[];
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

const PIECE_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const ELO_OPTIONS: { level: ChessBotLevel; label: string; sub: string }[] = [
  { level: 400, label: '400', sub: 'Tập sự' },
  { level: 800, label: '800', sub: 'Phổ thông' },
  { level: 1200, label: '1200', sub: 'Thử thách' },
  { level: 1600, label: '1600', sub: 'Cao thủ' },
];

function computeCapturedAndMaterial(game: Chess) {
  const startCounts: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const aliveW: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const aliveB: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  for (const row of game.board()) {
    for (const sq of row) {
      if (!sq) continue;
      if (sq.color === 'w') aliveW[sq.type] += 1;
      else aliveB[sq.type] += 1;
    }
  }

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let whiteMat = 0;
  let blackMat = 0;

  for (const p of order) {
    whiteMat += aliveW[p] * PIECE_VALUE[p];
    blackMat += aliveB[p] * PIECE_VALUE[p];
    const lostB = Math.max(0, startCounts[p] - aliveB[p]);
    const lostW = Math.max(0, startCounts[p] - aliveW[p]);
    for (let i = 0; i < lostB; i++) capturedByWhite.push(p);
    for (let i = 0; i < lostW; i++) capturedByBlack.push(p);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    materialDiff: whiteMat - blackMat,
  };
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

const CoVuaGame: React.FC<CoVuaGameProps> = ({ onComplete, onExit, onSaveResult }) => {
  // ---- Lobby State ----
  const [phase, setPhase] = useState<ScreenPhase>('lobby');
  const [mode, setMode] = useState<GameMode>('puzzle');
  const [botLevel, setBotLevel] = useState<ChessBotLevel>(800);
  const [sideChoice, setSideChoice] = useState<SideChoice>('w');
  const [timeControl, setTimeControl] = useState<TimeControl>(0);
  const [pvpAutoFlip, setPvpAutoFlip] = useState(false);
  const [solvedIds, setSolvedIds] = useState<string[]>(() => loadSolvedChessPuzzleIds());

  // ---- Active Board State ----
  const chessRef = useRef<Chess>(new Chess());
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [flipped, setFlipped] = useState(false);
  const [selectedSq, setSelectedSq] = useState<Square | null>(null);
  const [legalTargets, setLegalTargets] = useState<Map<string, boolean>>(new Map());
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{ from: Square; to: Square } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [boardShake, setBoardShake] = useState(false);
  const [paused, setPaused] = useState(false);
  const [confirmSurrender, setConfirmSurrender] = useState(false);

  // Hint state
  const [botHintsLeft, setBotHintsLeft] = useState(3);
  const [hintSquares, setHintSquares] = useState<string[]>([]);
  const [puzzleHintLevel, setPuzzleHintLevel] = useState<0 | 1 | 2>(0);

  // Clocks (used when timeControl > 0 in bot/pvp)
  const [clockW, setClockW] = useState(0);
  const [clockB, setClockB] = useState(0);

  // Puzzle session state (3 puzzles per quick 5-min session)
  const [sessionQueue, setSessionQueue] = useState<ChessPuzzle[]>([]);
  const [queueIdx, setQueueIdx] = useState(0);
  const [puzzleStep, setPuzzleStep] = useState(0);
  const [puzzleSolvedNow, setPuzzleSolvedNow] = useState(false);
  const [sessionSolvedCount, setSessionSolvedCount] = useState(0);
  const [sessionDiffSum, setSessionDiffSum] = useState(0);
  const [sessionHintsUsed, setSessionHintsUsed] = useState(0);
  const [sessionMistakes, setSessionMistakes] = useState(0);

  // Summary State
  const [summaryTitle, setSummaryTitle] = useState('');
  const [summarySubtitle, setSummarySubtitle] = useState('');
  const [summaryScore, setSummaryScore] = useState(0);
  const [summaryWon, setSummaryWon] = useState(false);

  // Worker & timers cleanup
  const workerRef = useRef<ChessBotClient | null>(null);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(true);
  const finishedRef = useRef(false);
  const reportedRef = useRef(false);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    workerRef.current = new ChessBotClient();
    return () => {
      mountedRef.current = false;
      clearTimers();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [clearTimers]);

  const showToast = useCallback(
    (msg: string, duration = 1800) => {
      setStatusToast(msg);
      schedule(() => {
        setStatusToast((cur) => (cur === msg ? null : cur));
      }, duration);
    },
    [schedule]
  );

  const activePuzzle = mode === 'puzzle' ? sessionQueue[queueIdx] ?? null : null;

  const currentChess = useMemo(() => {
    const c = new Chess();
    try {
      c.load(fen);
    } catch {
      // safe fallback
    }
    return c;
  }, [fen]);

  const { capturedByWhite, capturedByBlack, materialDiff } = useMemo(
    () => computeCapturedAndMaterial(currentChess),
    [currentChess]
  );

  const checkedKingSq = useMemo(() => {
    if (!currentChess.inCheck()) return null;
    const turn = currentChess.turn();
    const board = currentChess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[c]}${8 - r}`;
        }
      }
    }
    return null;
  }, [currentChess]);

  const finalizeGame = useCallback(
    (title: string, subtitle: string, score: number, won: boolean, summaryLine: string) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      clearTimers();
      setThinking(false);
      setPaused(false);
      setConfirmSurrender(false);
      setPendingPromo(null);
      setSummaryTitle(title);
      setSummarySubtitle(subtitle);
      setSummaryScore(score);
      setSummaryWon(won);
      setPhase('summary');
      soundEngine.playComplete(won);

      if (onSaveResult && !reportedRef.current) {
        reportedRef.current = true;
        onSaveResult({
          gameId: 'co-vua',
          score,
          maxCombo: mode === 'puzzle' ? sessionSolvedCount : Math.max(1, Math.floor(chessRef.current.history().length / 2)),
          won,
          summaryLine,
        });
      }
    },
    [clearTimers, mode, onSaveResult, sessionSolvedCount]
  );

  const loadPuzzleIntoBoard = useCallback((puzzle: ChessPuzzle) => {
    const g = new Chess(puzzle.fen);
    chessRef.current = g;
    setFen(g.fen());
    setPlayerColor(g.turn());
    setFlipped(g.turn() === 'b');
    setSelectedSq(null);
    setLegalTargets(new Map());
    setLastMove(null);
    setPendingPromo(null);
    setHintSquares([]);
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
      setStatusToast(null);
      setHintSquares([]);
      setSelectedSq(null);
      setLegalTargets(new Map());
      setLastMove(null);
      setPendingPromo(null);
      setThinking(false);

      if (selectedMode === 'puzzle') {
        const solvedSet = new Set(loadSolvedChessPuzzleIds());
        const unsolved = PUZZLES.filter((p) => !solvedSet.has(p.id));
        const pool = unsolved.length >= 3 ? unsolved : PUZZLES;
        // Sort ascending by difficulty for friendly warm-up ramp
        const ordered = [...pool].sort((a, b) => a.difficulty - b.difficulty).slice(0, 3);
        setSessionQueue(ordered);
        setQueueIdx(0);
        setSessionSolvedCount(0);
        setSessionDiffSum(0);
        setSessionHintsUsed(0);
        setSessionMistakes(0);
        loadPuzzleIntoBoard(ordered[0]);
        setPhase('playing');
        soundEngine.playTap();
        return;
      }

      const g = new Chess();
      chessRef.current = g;
      setFen(g.fen());
      const pColor: Color =
        selectedMode === 'pvp'
          ? 'w'
          : sideChoice === 'random'
          ? Math.random() < 0.5
            ? 'w'
            : 'b'
          : sideChoice;
      setPlayerColor(pColor);
      setFlipped(pColor === 'b');
      setBotHintsLeft(3);
      setClockW(timeControl);
      setClockB(timeControl);
      setPhase('playing');
      soundEngine.playTap();
    },
    [clearTimers, loadPuzzleIntoBoard, sideChoice, timeControl]
  );

  // Play sound matching a chess.js Move result
  const playMoveAudio = useCallback((m: Move, isCheck: boolean, isMate: boolean) => {
    if (isMate) {
      soundEngine.playBoardCheck('chess');
      return;
    }
    if (isCheck) {
      soundEngine.playBoardCheck('chess');
    } else if (m.flags.includes('k') || m.flags.includes('q')) {
      soundEngine.playBoardCastle();
    } else if (m.captured) {
      soundEngine.playBoardCapture('chess');
    } else {
      soundEngine.playBoardMove('chess');
    }
  }, []);

  // Optional time control countdown for bot / pvp
  useEffect(() => {
    if (phase !== 'playing' || paused || mode === 'puzzle' || timeControl === 0 || finishedRef.current) {
      return;
    }
    const id = window.setInterval(() => {
      if (finishedRef.current || !mountedRef.current) return;
      const turn = chessRef.current.turn();
      if (turn === 'w') {
        setClockW((prev) => {
          const next = Math.max(0, prev - 1);
          if (next === 0) {
            const won = mode === 'bot' ? playerColor === 'b' : false;
            finalizeGame(
              'Hết giờ!',
              mode === 'bot'
                ? won
                  ? 'Máy hết thời gian — bạn chiến thắng!'
                  : 'Bạn đã hết thời gian ván đấu!'
                : 'Quân Đen giành chiến thắng vì Trắng hết giờ!',
              computeChessBotMatchScore(botLevel, won ? 'win' : 'loss', chessRef.current.history().length),
              won,
              `Cờ chớp ${timeControl / 60} phút`
            );
          }
          return next;
        });
      } else {
        setClockB((prev) => {
          const next = Math.max(0, prev - 1);
          if (next === 0) {
            const won = mode === 'bot' ? playerColor === 'w' : true;
            finalizeGame(
              'Hết giờ!',
              mode === 'bot'
                ? won
                  ? 'Máy hết thời gian — bạn chiến thắng!'
                  : 'Bạn đã hết thời gian ván đấu!'
                : 'Quân Trắng giành chiến thắng vì Đen hết giờ!',
              computeChessBotMatchScore(botLevel, won ? 'win' : 'loss', chessRef.current.history().length),
              won,
              `Cờ chớp ${timeControl / 60} phút`
            );
          }
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, paused, mode, timeControl, playerColor, botLevel, finalizeGame]);

  const checkStandardEnd = useCallback(() => {
    const g = chessRef.current;
    if (!g.isGameOver()) return false;

    const ply = g.history().length;
    if (g.isCheckmate()) {
      const winnerColor: Color = g.turn() === 'w' ? 'b' : 'w';
      const playerWon = mode === 'pvp' ? true : winnerColor === playerColor;
      const winText = winnerColor === 'w' ? 'Quân Trắng chiếu bí!' : 'Quân Đen chiếu bí!';
      finalizeGame(
        mode === 'bot' ? (playerWon ? 'Chiếu bí tuyệt đẹp!' : 'Brainy đã chiếu bí!') : winText,
        mode === 'bot'
          ? playerWon
            ? `Bạn đã đánh bại Bot ELO ${botLevel}!`
            : 'Ván đấu rất hay, thử phục thù nhé!'
          : `${winnerColor === 'w' ? 'Người chơi Trắng' : 'Người chơi Đen'} chiến thắng!`,
        computeChessBotMatchScore(botLevel, playerWon ? 'win' : 'loss', ply),
        playerWon,
        mode === 'bot' ? `Đấu Bot ${botLevel} (${Math.ceil(ply / 2)} nước)` : `2 người (${Math.ceil(ply / 2)} nước)`
      );
      return true;
    }

    if (g.isDraw()) {
      finalizeGame(
        'Ván cờ hòa!',
        g.isStalemate()
          ? 'Hết nước đi hợp lệ (Stalemate).'
          : g.isThreefoldRepetition()
          ? 'Hòa cờ do lặp lại thế cờ 3 lần.'
          : 'Thế cờ cân bằng — hai bên chia điểm!',
        computeChessBotMatchScore(botLevel, 'draw', ply),
        false,
        `Hòa cờ (${Math.ceil(ply / 2)} nước)`
      );
      return true;
    }
    return false;
  }, [mode, playerColor, botLevel, finalizeGame]);

  // Bot automated turn via Web Worker (min 450ms natural think delay)
  useEffect(() => {
    if (
      phase !== 'playing' ||
      mode !== 'bot' ||
      paused ||
      finishedRef.current ||
      pendingPromo
    ) {
      return;
    }
    const g = chessRef.current;
    if (g.isGameOver() || g.turn() === playerColor) return;

    let cancelled = false;
    setThinking(true);
    const startMs = Date.now();
    const requestFen = g.fen();

    workerRef.current?.requestMove(requestFen, botLevel).then((res) => {
      if (cancelled || !mountedRef.current || finishedRef.current) return;
      const elapsed = Date.now() - startMs;
      const remainingDelay = Math.max(0, 450 - elapsed);

      schedule(() => {
        if (cancelled || finishedRef.current || chessRef.current.fen() !== requestFen) return;
        setThinking(false);
        if (!res.bestMove) {
          checkStandardEnd();
          return;
        }
        const from = res.bestMove.slice(0, 2) as Square;
        const to = res.bestMove.slice(2, 4) as Square;
        const promotion = res.bestMove[4] as PieceSymbol | undefined;
        const move = chessRef.current.move({ from, to, promotion });
        if (move) {
          setLastMove({ from, to });
          setFen(chessRef.current.fen());
          setHintSquares([]);
          const isMate = chessRef.current.isCheckmate();
          const isCheck = chessRef.current.inCheck();
          playMoveAudio(move, isCheck, isMate);
          if (isCheck && !isMate) showToast('Chiếu tướng!', 1400);
          checkStandardEnd();
        }
      }, remainingDelay);
    });

    return () => {
      cancelled = true;
    };
  }, [phase, mode, paused, fen, playerColor, botLevel, pendingPromo, schedule, playMoveAudio, showToast, checkStandardEnd]);

  const executePlayerMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      const g = chessRef.current;
      let move: Move | null = null;
      try {
        move = g.move({ from, to, promotion });
      } catch {
        return;
      }
      if (!move) return;

      const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
      setSelectedSq(null);
      setLegalTargets(new Map());
      setPendingPromo(null);

      // ---- PUZZLE MODE VALIDATION ----
      if (mode === 'puzzle' && activePuzzle) {
        const expected = activePuzzle.solution[puzzleStep];
        if (uci !== expected) {
          g.undo();
          setFen(g.fen());
          setBoardShake(true);
          soundEngine.playWrong();
          setSessionMistakes((m) => m + 1);
          showToast('Chưa phải nước tối ưu nhất, thử lại nhé!', 1900);
          schedule(() => setBoardShake(false), 360);
          return;
        }

        setLastMove({ from, to });
        setFen(g.fen());
        setHintSquares([]);
        const isMate = g.isCheckmate();
        const isCheck = g.inCheck();
        playMoveAudio(move, isCheck, isMate);

        const nextStep = puzzleStep + 1;
        if (nextStep >= activePuzzle.solution.length) {
          const updated = markChessPuzzleSolved(activePuzzle.id);
          setSolvedIds(updated);
          setPuzzleSolvedNow(true);
          setSessionSolvedCount((c) => c + 1);
          setSessionDiffSum((s) => s + activePuzzle.difficulty);
          soundEngine.playCorrect(6);
          showToast(isMate ? 'Chiếu bí chuẩn xác!' : 'Đòn chiến thuật tuyệt vời!', 2200);
          return;
        }

        // Auto-play defender's reply for Mate in 2
        setPuzzleStep(nextStep);
        setThinking(true);
        const replyUci = activePuzzle.solution[nextStep];
        schedule(() => {
          setThinking(false);
          const rFrom = replyUci.slice(0, 2) as Square;
          const rTo = replyUci.slice(2, 4) as Square;
          const rPromo = replyUci[4] as PieceSymbol | undefined;
          const replyMove = chessRef.current.move({ from: rFrom, to: rTo, promotion: rPromo });
          if (replyMove) {
            setLastMove({ from: rFrom, to: rTo });
            setFen(chessRef.current.fen());
            playMoveAudio(replyMove, chessRef.current.inCheck(), chessRef.current.isCheckmate());
            setPuzzleStep(nextStep + 1);
          }
        }, 480);
        return;
      }

      // ---- STANDARD BOT / PVP MODE ----
      setLastMove({ from, to });
      setFen(g.fen());
      setHintSquares([]);
      const isMate = g.isCheckmate();
      const isCheck = g.inCheck();
      playMoveAudio(move, isCheck, isMate);
      if (isCheck && !isMate) showToast('Chiếu tướng!', 1400);

      if (mode === 'pvp' && pvpAutoFlip) {
        schedule(() => setFlipped(g.turn() === 'b'), 260);
      }

      checkStandardEnd();
    },
    [mode, activePuzzle, puzzleStep, pvpAutoFlip, playMoveAudio, showToast, schedule, checkStandardEnd]
  );

  const handleSquareTap = (sq: Square) => {
    if (phase !== 'playing' || paused || thinking || pendingPromo || puzzleSolvedNow) return;
    const g = chessRef.current;
    if (mode === 'bot' && g.turn() !== playerColor) return;

    const piece = g.get(sq);

    // If tapping a legal destination square
    if (selectedSq && legalTargets.has(sq)) {
      const moving = g.get(selectedSq);
      const isPromo =
        moving?.type === 'p' &&
        ((moving.color === 'w' && sq[1] === '8') || (moving.color === 'b' && sq[1] === '1'));
      if (isPromo) {
        setPendingPromo({ from: selectedSq, to: sq });
        return;
      }
      executePlayerMove(selectedSq, sq);
      return;
    }

    // Select or switch own piece
    if (piece && piece.color === g.turn()) {
      soundEngine.playTap();
      setSelectedSq(sq);
      const moves = g.moves({ square: sq, verbose: true });
      const map = new Map<string, boolean>();
      for (const m of moves) {
        map.set(m.to, Boolean(m.captured));
      }
      setLegalTargets(map);
      return;
    }

    setSelectedSq(null);
    setLegalTargets(new Map());
  };

  const handleUndo = () => {
    if (phase !== 'playing' || mode === 'puzzle' || thinking || finishedRef.current) return;
    const g = chessRef.current;
    if (g.history().length === 0) return;
    soundEngine.playTap();
    if (mode === 'bot') {
      // Undo full turn (bot move + player move)
      if (g.turn() === playerColor && g.history().length >= 2) {
        g.undo();
        g.undo();
      } else {
        g.undo();
      }
    } else {
      g.undo();
      if (pvpAutoFlip) setFlipped(g.turn() === 'b');
    }
    setFen(g.fen());
    setSelectedSq(null);
    setLegalTargets(new Map());
    setLastMove(null);
    setHintSquares([]);
  };

  const handleHint = () => {
    if (phase !== 'playing' || paused || thinking || puzzleSolvedNow) return;
    soundEngine.playTap();

    if (mode === 'puzzle' && activePuzzle) {
      const targetUci = activePuzzle.solution[puzzleStep];
      if (!targetUci) return;
      if (puzzleHintLevel === 0) {
        setPuzzleHintLevel(1);
        setSessionHintsUsed((h) => h + 1);
        setHintSquares([targetUci.slice(0, 2)]);
        showToast(`Gợi ý: ${activePuzzle.hint}`, 3600);
      } else {
        setPuzzleHintLevel(2);
        setHintSquares([targetUci.slice(0, 2), targetUci.slice(2, 4)]);
        showToast('Hãy di chuyển theo 2 ô đang nhấp sáng!', 2600);
      }
      return;
    }

    if (mode === 'bot') {
      if (botHintsLeft <= 0 || chessRef.current.turn() !== playerColor) return;
      setBotHintsLeft((h) => h - 1);
      setThinking(true);
      workerRef.current?.requestMove(chessRef.current.fen(), 1200).then((res) => {
        if (!mountedRef.current) return;
        setThinking(false);
        if (res.bestMove) {
          setHintSquares([res.bestMove.slice(0, 2), res.bestMove.slice(2, 4)]);
          showToast('Đã tô sáng nước đi gợi ý tốt nhất!', 2200);
        }
      });
    }
  };

  const handleNextPuzzle = () => {
    soundEngine.playTap();
    if (queueIdx + 1 < sessionQueue.length) {
      const next = queueIdx + 1;
      setQueueIdx(next);
      loadPuzzleIntoBoard(sessionQueue[next]);
    } else {
      const finalScore = computeChessPuzzleScore(
        sessionSolvedCount,
        sessionDiffSum,
        sessionHintsUsed,
        sessionMistakes
      );
      finalizeGame(
        'Hoàn thành phiên Cờ Thế!',
        `Bạn vừa giải xuất sắc ${sessionSolvedCount}/${sessionQueue.length} thế cờ kinh điển!`,
        finalScore,
        true,
        `Giải ${sessionSolvedCount}/${sessionQueue.length} thế cờ Vua`
      );
    }
  };

  const handleSurrender = () => {
    soundEngine.playTap();
    const ply = chessRef.current.history().length;
    finalizeGame(
      mode === 'bot' ? 'Đã dừng ván đấu' : 'Kết thúc ván cờ',
      'Không sao cả, mỗi ván cờ đều giúp tư duy sắc bén hơn!',
      computeChessBotMatchScore(botLevel, 'loss', ply),
      false,
      mode === 'bot' ? `Đấu Bot ${botLevel} (${Math.ceil(ply / 2)} nước)` : '2 người chung máy'
    );
  };

  const handleExitFromSummary = () => {
    soundEngine.playTap();
    if (!reportedRef.current && phase === 'summary') {
      reportedRef.current = true;
      onComplete({
        gameId: 'co-vua',
        score: summaryScore,
        maxCombo: sessionSolvedCount,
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
            Tư duy & Chiến thuật
          </span>
        </div>

        <div className="my-auto py-3 space-y-3">
          <div className="flex flex-col items-center text-center gap-1">
            <BrainyMascot mood="welcome" size={88} />
            <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
              CỜ VUA
            </h1>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 max-w-[290px]">
              Chuẩn luật quốc tế FIDE — rèn luyện tầm nhìn và chiều sâu chiến thuật.
            </p>
          </div>

          {/* Card 1: Featured Puzzles */}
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
                  <div className="font-extrabold text-base leading-tight">Cờ Thế 5 phút</div>
                  <div className={`text-xs font-medium mt-0.5 ${mode === 'puzzle' ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                    Đã giải {solvedIds.length}/{PUZZLES.length} thế cờ kinh điển
                  </div>
                </div>
              </div>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${mode === 'puzzle' ? 'bg-amber-300 text-slate-950' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'}`}>
                Khuyên dùng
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
                  4 cấp độ ELO · Chạy mượt offline
                </div>
              </div>
            </div>

            {mode === 'bot' && (
              <div className="mt-3 space-y-2.5" onClick={(e) => e.stopPropagation()}>
                <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900/60">
                  {ELO_OPTIONS.map((o) => (
                    <button
                      key={o.level}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setBotLevel(o.level);
                      }}
                      className={`py-1.5 rounded-xl text-center transition-all cursor-pointer ${
                        botLevel === o.level
                          ? 'bg-[#6366F1] text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div className="font-display font-bold text-xs tabular-nums">{o.label}</div>
                      <div className="text-[9px] font-bold opacity-85">{o.sub}</div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    ['w', 'Quân Trắng'],
                    ['b', 'Quân Đen'],
                    ['random', 'Ngẫu nhiên'],
                  ] as [SideChoice, string][]).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setSideChoice(val);
                      }}
                      className={`py-1.5 rounded-xl text-[11px] font-extrabold border cursor-pointer ${
                        sideChoice === val
                          ? 'bg-indigo-50 dark:bg-indigo-500/20 border-[#6366F1] text-[#6366F1] dark:text-indigo-200'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    [0, 'Thoải mái'],
                    [300, 'Chớp 5p'],
                    [600, 'Nhanh 10p'],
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
          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              soundEngine.playTap();
              setMode('pvp');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') setMode('pvp');
            }}
            className={`w-full rounded-3xl p-4 border-2 transition-all cursor-pointer ${
              mode === 'pvp'
                ? 'bg-white dark:bg-slate-800 border-[#6366F1] border-b-[5px] shadow-md'
                : 'bg-white/75 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-85'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-extrabold text-base text-slate-900 dark:text-white leading-tight">
                    2 người chung máy
                  </div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Đấu trực tiếp trên cùng 1 màn hình
                  </div>
                </div>
              </div>
            </div>

            {mode === 'pvp' && (
              <div
                className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Tự xoay bàn theo lượt
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={pvpAutoFlip}
                  onClick={() => setPvpAutoFlip((v) => !v)}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
                    pvpAutoFlip ? 'bg-[#6366F1]' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                >
                  <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${pvpAutoFlip ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => startSession(mode)}
          className="w-full h-14 rounded-2xl bg-[#6366F1] border-b-[5px] border-indigo-800 hover:bg-indigo-500 text-white font-display font-bold text-xl tracking-wide shadow-lg flex items-center justify-center gap-2 btn-3d btn-shimmer cursor-pointer shrink-0"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{mode === 'puzzle' ? 'Giải Cờ Thế ngay' : 'Bắt đầu ván đấu'}</span>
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
            <span>{mode === 'puzzle' ? 'Cờ Thế 5 phút' : mode === 'bot' ? `Bot ELO ${botLevel}` : '2 người chung máy'}</span>
          </div>
          <BrainyMascot mood={mood} size={132} />
          <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
            {summaryTitle}
          </h2>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 max-w-[290px]">
            {summarySubtitle}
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

  // ---- 3. ACTIVE 8x8 CHESS BOARD ----
  const displayRanks = flipped ? [...RANKS].reverse() : RANKS;
  const displayFiles = flipped ? [...FILES].reverse() : FILES;
  const topColor: Color = flipped ? 'w' : 'b';
  const bottomColor: Color = flipped ? 'b' : 'w';
  const topCaptured = topColor === 'w' ? capturedByWhite : capturedByBlack;
  const bottomCaptured = bottomColor === 'w' ? capturedByWhite : capturedByBlack;
  const topAdv = topColor === 'w' ? materialDiff : -materialDiff;
  const bottomAdv = -topAdv;

  return (
    <div className="flex flex-col h-[100dvh] md:h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 overflow-hidden select-none">
      {/* Compact Header */}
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
              ? `Thế ${queueIdx + 1}/${sessionQueue.length} · ${activePuzzle?.title ?? ''}`
              : mode === 'bot'
              ? `Đấu Bot ELO ${botLevel}`
              : 'Cờ Vua · 2 Người'}
          </div>
          {mode === 'puzzle' && activePuzzle && (
            <div className="text-[11px] font-bold text-[#6366F1] dark:text-indigo-300 truncate">
              {currentChess.turn() === 'w' ? 'Lượt Trắng đi' : 'Lượt Đen đi'} —{' '}
              {activePuzzle.difficulty === 1
                ? 'Chiếu bí 1 nước'
                : activePuzzle.difficulty === 2
                ? 'Chiếu bí 2 nước'
                : 'Đòn chiến thuật'}
            </div>
          )}
        </div>

        <div className="shrink-0 px-2 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 text-[11px] font-extrabold text-[#6366F1] dark:text-indigo-300 tabular-nums">
          {mode === 'puzzle' ? `${sessionSolvedCount}/${sessionQueue.length}` : timeControl > 0 ? formatClock(topColor === 'w' ? clockW : clockB) : currentChess.turn() === 'w' ? 'Trắng' : 'Đen'}
        </div>
      </header>

      {/* Main Vertical Play Stack */}
      <main className="flex-1 flex flex-col justify-center gap-2 px-2.5 pb-2 min-h-0">
        {/* Opponent Info Strip */}
        <div className="flex items-center justify-between gap-2 px-1 max-w-[380px] w-full mx-auto">
          <div className="flex items-center gap-2 min-w-0">
            <BrainyMascot mood={thinking ? 'think' : checkedKingSq ? 'wink' : 'happy'} size={34} animate={false} />
            <div className="min-w-0">
              <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100 truncate flex items-center gap-1.5">
                <span>{mode === 'bot' ? `Brainy (${botLevel})` : mode === 'pvp' ? (topColor === 'w' ? 'Người chơi Trắng' : 'Người chơi Đen') : 'Đối thủ'}</span>
                {thinking && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#6366F1]">
                    Đang tính<span className="animate-bounce">.</span><span className="animate-bounce" style={{ animationDelay: '120ms' }}>.</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-0.5 h-4">
                {topCaptured.slice(0, 8).map((p, idx) => (
                  <div key={idx} className="w-3.5 h-3.5">
                    <ChessPieceSVG type={p} color={topColor === 'w' ? 'b' : 'w'} />
                  </div>
                ))}
                {topAdv > 0 && (
                  <span className="text-[10px] font-extrabold text-slate-500 ml-0.5 tabular-nums">+{topAdv}</span>
                )}
              </div>
            </div>
          </div>
          {mode !== 'puzzle' && timeControl > 0 && (
            <div className="px-2.5 py-1 rounded-xl bg-slate-200 dark:bg-slate-800 font-display font-bold text-sm tabular-nums">
              {formatClock(topColor === 'w' ? clockW : clockB)}
            </div>
          )}
        </div>

        {/* Toast Banner */}
        <div className="h-6 flex items-center justify-center">
          {statusToast && (
            <div className="px-3 py-0.5 rounded-full bg-[#6366F1] text-white text-[11px] font-extrabold shadow animate-pop-in truncate max-w-[350px]">
              {statusToast}
            </div>
          )}
        </div>

        {/* 8x8 Indigo Board */}
        <div
          className={`relative aspect-square w-full max-w-[380px] mx-auto rounded-2xl overflow-hidden border-[3px] border-indigo-900/20 dark:border-slate-700 shadow-lg grid grid-cols-8 grid-rows-8 ${
            boardShake ? 'animate-shake' : ''
          }`}
        >
          {displayRanks.map((rank, rIdx) =>
            displayFiles.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const isLight = (FILES.indexOf(file) + Number(rank)) % 2 === 1;
              const piece = currentChess.get(sq);
              const isSelected = selectedSq === sq;
              const isLast = lastMove && (lastMove.from === sq || lastMove.to === sq);
              const isLegal = legalTargets.has(sq);
              const isCaptureTarget = isLegal && Boolean(legalTargets.get(sq));
              const isKingChecked = checkedKingSq === sq;
              const isHinted = hintSquares.includes(sq);

              let bgClass = isLight
                ? 'bg-[#EEF2FF] dark:bg-slate-300/90'
                : 'bg-[#6366F1] dark:bg-indigo-700';
              if (isLast) {
                bgClass = isLight ? 'bg-amber-200' : 'bg-amber-400/90';
              }
              if (isSelected) {
                bgClass = 'bg-amber-300';
              }

              return (
                <button
                  key={sq}
                  type="button"
                  onClick={() => handleSquareTap(sq)}
                  style={{ touchAction: 'manipulation' }}
                  className={`relative flex items-center justify-center p-0.5 cursor-pointer ${bgClass} ${
                    isKingChecked ? 'ring-inset ring-[4px] ring-rose-500 animate-pulse' : ''
                  } ${isHinted ? 'ring-inset ring-[3px] ring-emerald-400' : ''}`}
                >
                  {/* Edge coordinates */}
                  {fIdx === 0 && (
                    <span className={`absolute top-0.5 left-0.5 text-[8px] font-bold leading-none ${isLight ? 'text-indigo-700/70' : 'text-indigo-100/75'}`}>
                      {rank}
                    </span>
                  )}
                  {rIdx === 7 && (
                    <span className={`absolute bottom-0.5 right-0.5 text-[8px] font-bold leading-none ${isLight ? 'text-indigo-700/70' : 'text-indigo-100/75'}`}>
                      {file}
                    </span>
                  )}

                  {/* Piece SVG */}
                  {piece && (
                    <div className={`w-[88%] h-[88%] transition-transform duration-150 ${isSelected ? 'scale-110' : ''}`}>
                      <ChessPieceSVG type={piece.type} color={piece.color} />
                    </div>
                  )}

                  {/* Legal Move Dot or Capture Ring */}
                  {isLegal && !isCaptureTarget && (
                    <span className="pointer-events-none absolute w-3 h-3 rounded-full bg-slate-900/25" />
                  )}
                  {isCaptureTarget && (
                    <span className="pointer-events-none absolute inset-1 rounded-full border-[3.5px] border-rose-500/80" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Player Info Strip */}
        <div className="flex items-center justify-between gap-2 px-1 max-w-[380px] w-full mx-auto">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`w-7 h-7 rounded-full border-2 flex items-center justify-center font-display font-bold text-xs shrink-0 ${bottomColor === 'w' ? 'bg-white border-slate-800 text-slate-900' : 'bg-indigo-950 border-indigo-200 text-white'}`}>
              {bottomColor === 'w' ? 'T' : 'Đ'}
            </div>
            <div className="flex items-center gap-0.5 h-4">
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100 mr-1">
                {mode === 'pvp' ? (bottomColor === 'w' ? 'Trắng' : 'Đen') : 'Bạn'}
              </span>
              {bottomCaptured.slice(0, 8).map((p, idx) => (
                <div key={idx} className="w-3.5 h-3.5">
                  <ChessPieceSVG type={p} color={bottomColor === 'w' ? 'b' : 'w'} />
                </div>
              ))}
              {bottomAdv > 0 && (
                <span className="text-[10px] font-extrabold text-slate-500 ml-0.5 tabular-nums">+{bottomAdv}</span>
              )}
            </div>
          </div>
          {mode !== 'puzzle' && timeControl > 0 && (
            <div className="px-2.5 py-1 rounded-xl bg-indigo-100 dark:bg-indigo-500/20 text-[#6366F1] dark:text-indigo-200 font-display font-bold text-sm tabular-nums">
              {formatClock(bottomColor === 'w' ? clockW : clockB)}
            </div>
          )}
        </div>

        {/* Bottom Action Toolbar */}
        <div className="max-w-[380px] w-full mx-auto pt-0.5">
          {mode === 'puzzle' && puzzleSolvedNow ? (
            <button
              type="button"
              onClick={handleNextPuzzle}
              className="w-full h-12 rounded-2xl bg-[#22C55E] border-b-[4px] border-emerald-800 text-white font-display font-bold text-base shadow-md btn-3d cursor-pointer"
            >
              {queueIdx + 1 < sessionQueue.length ? 'Thế cờ tiếp theo →' : 'Xem tổng kết →'}
            </button>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={mode === 'puzzle' || thinking || currentChess.history().length === 0}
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
                  if (mode === 'puzzle') {
                    setFlipped((f) => !f);
                  } else {
                    setConfirmSurrender(true);
                  }
                }}
                className="h-11 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 border-b-[4px] text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 btn-3d cursor-pointer"
              >
                {mode === 'puzzle' ? <RotateCw className="w-4 h-4" /> : <Flag className="w-4 h-4 text-rose-500" />}
                <span>{mode === 'puzzle' ? 'Xoay bàn' : 'Đầu hàng'}</span>
              </button>
            </div>
          )}
        </div>
      </main>

      {/* Pawn Promotion Modal (SVG Pieces — zero window.prompt) */}
      {pendingPromo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-5">
          <div className="w-full max-w-[300px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-5 shadow-2xl text-center animate-pop-in space-y-4">
            <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              Chọn quân phong cấp
            </h3>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => executePlayerMove(pendingPromo.from, pendingPromo.to, p)}
                  className="aspect-square rounded-2xl bg-indigo-50 dark:bg-slate-700 border-2 border-indigo-200 dark:border-slate-600 p-1.5 hover:scale-105 transition-transform cursor-pointer"
                >
                  <ChessPieceSVG type={p} color={currentChess.turn()} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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
                setPaused(false);
                setFlipped((f) => !f);
              }}
              className="w-full h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs cursor-pointer"
            >
              Xoay bàn cờ
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                clearTimers();
                setPhase('lobby');
              }}
              className="w-full h-10 text-xs font-bold text-slate-500 dark:text-slate-400 cursor-pointer"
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

      {/* Surrender Confirmation Modal (no window.confirm) */}
      {confirmSurrender && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-5">
          <div className="w-full max-w-[300px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-5 shadow-2xl text-center animate-pop-in space-y-4">
            <h3 className="font-display font-bold text-xl text-slate-900 dark:text-white">
              Xác nhận đầu hàng?
            </h3>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Bạn có thể chơi lại ván mới bất cứ lúc nào!
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSurrender(false)}
                className="h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 font-bold text-xs text-slate-800 dark:text-slate-100 cursor-pointer"
              >
                Đánh tiếp
              </button>
              <button
                type="button"
                onClick={handleSurrender}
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

export default CoVuaGame;

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameProps } from '../core/types';
import { soundEngine } from '../core/soundEngine';

const SIZE = 11;
type Cell = 0 | 1 | 2; // 0 empty, 1 player (X), 2 AI (O)

const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function createEmptyBoard(): Cell[][] {
  return Array.from({ length: SIZE }, () => Array<Cell>(SIZE).fill(0));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < SIZE && c >= 0 && c < SIZE;
}

function findWinningLine(board: Cell[][], player: Cell): [number, number][] | null {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== player) continue;
      for (const [dr, dc] of DIRS) {
        const line: [number, number][] = [[r, c]];
        for (let k = 1; k < 5; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (!inBounds(nr, nc) || board[nr][nc] !== player) break;
          line.push([nr, nc]);
        }
        if (line.length === 5) return line;
      }
    }
  }
  return null;
}

/** Measure contiguous pattern length & open ends if `player` places at `(r, c)` */
function scoreDirection(board: Cell[][], r: number, c: number, dr: number, dc: number, player: Cell): number {
  let count = 1;
  let openEnds = 0;

  let fr = r + dr;
  let fc = c + dc;
  while (inBounds(fr, fc) && board[fr][fc] === player) {
    count++;
    fr += dr;
    fc += dc;
  }
  if (inBounds(fr, fc) && board[fr][fc] === 0) openEnds++;

  let br = r - dr;
  let bc = c - dc;
  while (inBounds(br, bc) && board[br][bc] === player) {
    count++;
    br -= dr;
    bc -= dc;
  }
  if (inBounds(br, bc) && board[br][bc] === 0) openEnds++;

  if (count >= 5) return 1000000;
  if (count === 4 && openEnds === 2) return 120000;
  if (count === 4 && openEnds === 1) return 22000;
  if (count === 3 && openEnds === 2) return 16000;
  if (count === 3 && openEnds === 1) return 2800;
  if (count === 2 && openEnds === 2) return 900;
  if (count === 2 && openEnds === 1) return 160;
  if (count === 1 && openEnds === 2) return 24;
  return 4;
}

function evaluateMove(board: Cell[][], r: number, c: number, player: Cell): number {
  let total = 0;
  let openThrees = 0;
  let fours = 0;
  for (const [dr, dc] of DIRS) {
    const s = scoreDirection(board, r, c, dr, dc, player);
    total += s;
    if (s >= 16000 && s < 22000) openThrees++;
    if (s >= 22000 && s < 1000000) fours++;
  }
  // Fork bonuses (double open 3 or 4+3 threats)
  if (fours >= 1 && openThrees >= 1) total += 85000;
  if (openThrees >= 2) total += 65000;
  return total;
}

function pickBestAiMove(board: Cell[][]): [number, number] | null {
  const candidates: [number, number][] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] !== 0) continue;
      // Only consider cells within distance 2 of an existing piece
      let near = false;
      for (let dr = -2; dr <= 2 && !near; dr++) {
        for (let dc = -2; dc <= 2 && !near; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (inBounds(nr, nc) && board[nr][nc] !== 0) near = true;
        }
      }
      if (near) candidates.push([r, c]);
    }
  }
  if (candidates.length === 0) return [5, 5];

  let bestMove = candidates[0];
  let bestScore = -1;

  for (const [r, c] of candidates) {
    const attack = evaluateMove(board, r, c, 2);
    const defend = evaluateMove(board, r, c, 1);

    // Prioritize winning immediately, then blocking player win / open-4 / open-3
    let combined = attack * 1.05 + defend * 0.98;
    if (attack >= 1000000) combined = 10_000_000;
    else if (defend >= 1000000) combined = 9_000_000;
    else if (attack >= 120000) combined = 4_000_000 + attack;
    else if (defend >= 120000) combined = 3_500_000 + defend;
    else if (defend >= 16000) combined = Math.max(combined, defend * 1.12 + attack * 0.6);

    const centerDist = Math.abs(r - 5) + Math.abs(c - 5);
    combined += (12 - centerDist) * 2 + Math.random() * 6;

    if (combined > bestScore) {
      bestScore = combined;
      bestMove = [r, c];
    }
  }
  return bestMove;
}

export const CaroAIGame: React.FC<GameProps> = ({
  onComplete,
  onHudUpdate,
  onFeedback,
  paused,
}) => {
  const [board, setBoard] = useState<Cell[][]>(() => createEmptyBoard());
  const [turn, setTurn] = useState<Cell>(1);
  const [moves, setMoves] = useState(0);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [winLine, setWinLine] = useState<[number, number][] | null>(null);
  const [winner, setWinner] = useState<'player' | 'ai' | 'draw' | null>(null);
  const finishedRef = useRef(false);
  const aiTimerRef = useRef<number | null>(null);

  const finalize = useCallback(
    (outcome: 'player' | 'ai' | 'draw', totalMoves: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const finalScore =
        outcome === 'player'
          ? 180 + Math.max(20, 110 - totalMoves * 3)
          : outcome === 'draw'
          ? 120
          : Math.min(90, 40 + totalMoves * 2);

      onComplete({
        gameId: 'caro-ai',
        score: finalScore,
        maxCombo: outcome === 'player' ? 5 : 0,
        won: outcome === 'player',
        summaryLine:
          outcome === 'player'
            ? `Chiến thắng ngoạn mục sau ${Math.ceil(totalMoves / 2)} lượt!`
            : outcome === 'draw'
            ? 'Ván đấu bất phân thắng bại!'
            : 'Brainy thắng sát nút — thử phục thù nào!',
      });
    },
    [onComplete]
  );

  useEffect(() => {
    const scorePreview = winner === 'player' ? 250 : moves * 5;
    onHudUpdate({
      score: scorePreview,
      combo: 0,
      roundLabel: `Nước ${moves}`,
    });
  }, [moves, winner, onHudUpdate]);

  useEffect(() => {
    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, []);

  // AI turn trigger
  useEffect(() => {
    if (paused || turn !== 2 || winner || finishedRef.current) return;
    aiTimerRef.current = window.setTimeout(() => {
      const move = pickBestAiMove(board);
      if (!move) {
        setWinner('draw');
        window.setTimeout(() => finalize('draw', moves), 800);
        return;
      }
      const [ar, ac] = move;
      const nextBoard = board.map((row) => [...row]);
      nextBoard[ar][ac] = 2;
      const nextMoves = moves + 1;
      setBoard(nextBoard);
      setLastMove([ar, ac]);
      setMoves(nextMoves);
      soundEngine.playPlace(true);

      const aiWin = findWinningLine(nextBoard, 2);
      if (aiWin) {
        setWinLine(aiWin);
        setWinner('ai');
        soundEngine.playWrong();
        onFeedback('wrong', 'Brainy đã nối đủ 5 ô!');
        window.setTimeout(() => finalize('ai', nextMoves), 1000);
        return;
      }
      if (nextMoves >= SIZE * SIZE) {
        setWinner('draw');
        window.setTimeout(() => finalize('draw', nextMoves), 900);
        return;
      }
      setTurn(1);
    }, 380);

    return () => {
      if (aiTimerRef.current) window.clearTimeout(aiTimerRef.current);
    };
  }, [turn, paused, board, moves, winner, finalize, onFeedback]);

  const handleCellClick = (r: number, c: number) => {
    if (paused || turn !== 1 || winner || finishedRef.current) return;
    if (board[r][c] !== 0) return;

    const nextBoard = board.map((row) => [...row]);
    nextBoard[r][c] = 1;
    const nextMoves = moves + 1;
    setBoard(nextBoard);
    setLastMove([r, c]);
    setMoves(nextMoves);
    soundEngine.playPlace(false);

    const playerWin = findWinningLine(nextBoard, 1);
    if (playerWin) {
      setWinLine(playerWin);
      setWinner('player');
      soundEngine.playCorrect(5);
      onFeedback('milestone', '5 ô liên tiếp! Quá đỉnh!', 200);
      window.setTimeout(() => finalize('player', nextMoves), 1050);
      return;
    }
    if (nextMoves >= SIZE * SIZE) {
      setWinner('draw');
      window.setTimeout(() => finalize('draw', nextMoves), 900);
      return;
    }
    setTurn(2);
  };

  const isWinCell = (r: number, c: number) =>
    winLine?.some(([wr, wc]) => wr === r && wc === c) ?? false;

  return (
    <div className="flex flex-col items-center justify-center gap-3.5 h-full w-full select-none">
      {/* Turn Indicator */}
      <div className="flex items-center justify-between w-full px-1">
        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 text-xs font-bold transition-all ${
            turn === 1 && !winner
              ? 'bg-indigo-100 dark:bg-indigo-500/20 border-[#6366F1] text-indigo-700 dark:text-indigo-200'
              : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          <span className="font-display text-base text-[#6366F1] leading-none">X</span>
          <span>Bạn</span>
        </div>

        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
          {winner === 'player'
            ? 'Bạn thắng!'
            : winner === 'ai'
            ? 'Máy thắng!'
            : winner === 'draw'
            ? 'Hòa cờ!'
            : turn === 1
            ? 'Đến lượt bạn'
            : 'Brainy đang nghĩ...'}
        </span>

        <div
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border-2 text-xs font-bold transition-all ${
            turn === 2 && !winner
              ? 'bg-orange-100 dark:bg-orange-500/20 border-[#F97316] text-orange-700 dark:text-orange-200'
              : 'bg-slate-100 dark:bg-slate-800 border-transparent text-slate-500 dark:text-slate-400'
          }`}
        >
          <span>Máy</span>
          <span className="font-display text-base text-[#F97316] leading-none">O</span>
        </div>
      </div>

      {/* 11x11 Board */}
      <div className="w-full max-w-[356px] aspect-square bg-slate-200 dark:bg-slate-700 p-1.5 rounded-2xl shadow-inner border-2 border-slate-300 dark:border-slate-600">
        <div
          className="grid w-full h-full gap-[2px]"
          style={{ gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))` }}
        >
          {board.map((row, r) =>
            row.map((cell, c) => {
              const isLast = lastMove?.[0] === r && lastMove?.[1] === c;
              const win = isWinCell(r, c);
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleCellClick(r, c)}
                  disabled={cell !== 0 || turn !== 1 || !!winner}
                  aria-label={`Ô hàng ${r + 1} cột ${c + 1}`}
                  className={`relative aspect-square rounded-[4px] flex items-center justify-center transition-colors duration-100 cursor-pointer ${
                    win
                      ? 'bg-[#FACC15] ring-2 ring-amber-600'
                      : isLast
                      ? 'bg-amber-50 dark:bg-slate-600 ring-1.5 ring-[#FACC15]'
                      : 'bg-white dark:bg-slate-800 hover:bg-indigo-50/70 dark:hover:bg-slate-700'
                  }`}
                >
                  {cell === 1 && (
                    <span className="font-display font-bold text-[16px] sm:text-[18px] leading-none text-[#6366F1] animate-pop-in">
                      X
                    </span>
                  )}
                  {cell === 2 && (
                    <span className="font-display font-bold text-[16px] sm:text-[18px] leading-none text-[#F97316] animate-pop-in">
                      O
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 text-center">
        Nối 5 quân thẳng, ngang hoặc chéo để chiến thắng!
      </p>
    </div>
  );
};

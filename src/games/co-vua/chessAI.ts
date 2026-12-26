import { Chess, Move, PieceSymbol } from 'chess.js';

export type ChessBotLevel = 400 | 800 | 1200 | 1600;

export interface ChessBotResponse {
  bestMove: string | null; // UCI e.g. "e2e4" or "e7e8q"
  evalScore: number; // Centipawns from side-to-move perspective
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-Square Tables (White's perspective, index 0 = a8 ... index 63 = h1)
const PST_PAWN = [
  0,  0,  0,  0,  0,  0,  0,  0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5,  5, 10, 27, 27, 10,  5,  5,
  0,  0,  0, 24, 24,  0,  0,  0,
  5, -5,-10,  0,  0,-10, -5,  5,
  5, 10, 10,-20,-20, 10, 10,  5,
  0,  0,  0,  0,  0,  0,  0,  0,
];

const PST_KNIGHT = [
  -50,-40,-30,-30,-30,-30,-40,-50,
  -40,-20,  0,  0,  0,  0,-20,-40,
  -30,  0, 12, 16, 16, 12,  0,-30,
  -30,  5, 16, 22, 22, 16,  5,-30,
  -30,  0, 16, 22, 22, 16,  0,-30,
  -30,  5, 12, 16, 16, 12,  5,-30,
  -40,-20,  0,  5,  5,  0,-20,-40,
  -50,-40,-30,-30,-30,-30,-40,-50,
];

const PST_BISHOP = [
  -20,-10,-10,-10,-10,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  8, 12, 12,  8,  0,-10,
  -10,  6,  6, 12, 12,  6,  6,-10,
  -10,  0, 12, 12, 12, 12,  0,-10,
  -10, 10, 10, 10, 10, 10, 10,-10,
  -10,  6,  0,  0,  0,  0,  6,-10,
  -20,-10,-10,-10,-10,-10,-10,-20,
];

const PST_ROOK = [
  0,  0,  0,  0,  0,  0,  0,  0,
  6, 12, 12, 12, 12, 12, 12,  6,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  -5,  0,  0,  0,  0,  0,  0, -5,
  0,  0,  0,  6,  6,  0,  0,  0,
];

const PST_QUEEN = [
  -20,-10,-10, -5, -5,-10,-10,-20,
  -10,  0,  0,  0,  0,  0,  0,-10,
  -10,  0,  5,  5,  5,  5,  0,-10,
  -5,  0,  5,  5,  5,  5,  0, -5,
  0,  0,  5,  5,  5,  5,  0, -5,
  -10,  5,  5,  5,  5,  5,  0,-10,
  -10,  0,  5,  0,  0,  0,  0,-10,
  -20,-10,-10, -5, -5,-10,-10,-20,
];

const PST_KING = [
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -30,-40,-40,-50,-50,-40,-40,-30,
  -20,-30,-30,-40,-40,-30,-30,-20,
  -10,-20,-20,-20,-20,-20,-20,-10,
  20, 20,  0,  0,  0,  0, 20, 20,
  20, 30, 10,  0,  0, 10, 30, 20,
];

const PST_MAP: Record<PieceSymbol, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

function evaluateBoard(game: Chess): number {
  if (game.isCheckmate()) {
    return game.turn() === 'w' ? -99999 : 99999;
  }
  if (game.isDraw()) return 0;

  let score = 0;
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const idx = piece.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const val = PIECE_VALUES[piece.type] + PST_MAP[piece.type][idx];
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

function scoreMoveOrder(m: Move): number {
  let s = 0;
  if (m.captured) {
    // MVV-LVA: prefer capturing high value piece with low value attacker
    s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion] * 2;
  }
  if (m.san.includes('+')) s += 80;
  if (m.san.includes('#')) s += 10000;
  return s;
}

function moveToUci(m: Move): string {
  return `${m.from}${m.to}${m.promotion ?? ''}`;
}

function quiescence(
  game: Chess,
  alpha: number,
  beta: number,
  depthLeft: number,
  deadline: number
): number {
  if (Date.now() > deadline) {
    return game.turn() === 'w' ? evaluateBoard(game) : -evaluateBoard(game);
  }
  const standPat = game.turn() === 'w' ? evaluateBoard(game) : -evaluateBoard(game);
  if (depthLeft <= 0) return standPat;
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;

  const tactical = game
    .moves({ verbose: true })
    .filter((m) => Boolean(m.captured || m.promotion))
    .sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  for (const m of tactical) {
    game.move(m);
    const score = -quiescence(game, -beta, -alpha, depthLeft - 1, deadline);
    game.undo();
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  game: Chess,
  depth: number,
  alpha: number,
  beta: number,
  useQuiescence: boolean,
  deadline: number
): number {
  if (game.isCheckmate()) return -90000 - depth;
  if (game.isDraw()) return 0;
  if (Date.now() > deadline || depth <= 0) {
    if (useQuiescence && Date.now() <= deadline) {
      return quiescence(game, alpha, beta, 2, deadline);
    }
    return game.turn() === 'w' ? evaluateBoard(game) : -evaluateBoard(game);
  }

  const moves = game
    .moves({ verbose: true })
    .sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));

  let best = -Infinity;
  for (const m of moves) {
    game.move(m);
    const score = -negamax(game, depth - 1, -beta, -alpha, useQuiescence, deadline);
    game.undo();
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
    if (Date.now() > deadline) break;
  }
  return best;
}

export function computeBestChessMove(fen: string, level: ChessBotLevel): ChessBotResponse {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return { bestMove: null, evalScore: evaluateBoard(game) };

  const ordered = [...moves].sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
  const deadline = Date.now() + 1800; // hard cap under 2s for snappy UX

  const depth = level === 400 ? 1 : level === 800 ? 2 : level === 1200 ? 3 : 3;
  const useQuiescence = level === 1600;
  const jitter = level === 400 ? 60 : level === 800 ? 28 : 0;

  const scored: { move: Move; score: number }[] = [];
  for (const m of ordered) {
    game.move(m);
    let score = -negamax(game, depth - 1, -Infinity, Infinity, useQuiescence, deadline);
    game.undo();
    if (jitter > 0) {
      score += Math.round((Math.random() - 0.5) * jitter);
    }
    scored.push({ move: m, score });
    if (Date.now() > deadline && scored.length >= 2) break;
  }

  scored.sort((a, b) => b.score - a.score);

  let chosen = scored[0];
  // 400 ELO: 40% chance to pick randomly among top 4 legal moves so beginners have fun
  if (level === 400 && scored.length > 1 && Math.random() < 0.4) {
    const slice = scored.slice(0, Math.min(4, scored.length));
    chosen = slice[Math.floor(Math.random() * slice.length)];
  }

  return {
    bestMove: moveToUci(chosen.move),
    evalScore: chosen.score,
  };
}

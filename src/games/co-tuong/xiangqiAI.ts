import {
  XqBoard,
  XqColor,
  XqMove,
  XqPieceType,
  applyMoveToBoard,
  getAllLegalMoves,
  isInCheck,
  parseXiangqiFen,
} from './xiangqiRules';

export type XiangqiBotDifficulty = 'easy' | 'medium' | 'hard';

export interface XiangqiBotResponse {
  bestMove: { from: [number, number]; to: [number, number] } | null;
  score: number;
}

const PIECE_VALUES: Record<XqPieceType, number> = {
  k: 10000,
  r: 900,
  c: 450,
  n: 400,
  b: 200,
  a: 200,
  p: 100,
};

// Piece-Square Tables (10x9 from Red's bottom-up perspective, mirrored vertically for Black)
const PST_PAWN_RED = [
  [ 9,  9,  9, 11, 13, 11,  9,  9,  9],
  [19, 24, 34, 42, 44, 42, 34, 24, 19],
  [19, 24, 32, 37, 37, 37, 32, 24, 19],
  [19, 23, 27, 29, 30, 29, 27, 23, 19],
  [14, 18, 20, 27, 29, 27, 20, 18, 14],
  [ 7,  0, 13,  0, 16,  0, 13,  0,  7],
  [ 7,  0,  7,  0, 15,  0,  7,  0,  7],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0],
  [ 0,  0,  0,  0,  0,  0,  0,  0,  0],
];

const PST_ROOK_RED = [
  [14, 14, 12, 18, 16, 18, 12, 14, 14],
  [16, 20, 18, 24, 26, 24, 18, 20, 16],
  [12, 12, 12, 18, 18, 18, 12, 12, 12],
  [12, 18, 16, 22, 22, 22, 16, 18, 12],
  [12, 14, 12, 18, 18, 18, 12, 14, 12],
  [12, 16, 14, 20, 20, 20, 14, 16, 12],
  [ 6, 10,  8, 14, 14, 14,  8, 10,  6],
  [ 4,  8,  6, 14, 12, 14,  6,  8,  4],
  [ 8,  4,  8, 16,  8, 16,  8,  4,  8],
  [-2, 10,  6, 14, 12, 14,  6, 10, -2],
];

const PST_CANNON_RED = [
  [ 6,  4,  0,-10,-12,-10,  0,  4,  6],
  [ 2,  2,  0, -4,-14, -4,  0,  2,  2],
  [ 2,  2,  0,-10, -8,-10,  0,  2,  2],
  [ 0,  0, -2,  4, 10,  4, -2,  0,  0],
  [ 0,  0,  0,  2,  8,  2,  0,  0,  0],
  [-2,  0,  4,  2,  6,  2,  4,  0, -2],
  [ 0,  0,  0,  2,  4,  2,  0,  0,  0],
  [ 4,  0,  8,  6, 10,  6,  8,  0,  4],
  [ 0,  2,  4,  6,  6,  6,  4,  2,  0],
  [ 0,  0,  2,  6,  6,  6,  2,  0,  0],
];

const PST_KNIGHT_RED = [
  [ 4,  8, 16, 12,  4, 12, 16,  8,  4],
  [ 4, 10, 28, 16,  8, 16, 28, 10,  4],
  [12, 14, 16, 20, 18, 20, 16, 14, 12],
  [ 8, 24, 18, 24, 20, 24, 18, 24,  8],
  [ 6, 16, 14, 18, 16, 18, 14, 16,  6],
  [ 4, 12, 16, 14, 12, 14, 16, 12,  4],
  [ 2,  6,  8,  6, 10,  6,  8,  6,  2],
  [ 4,  2,  8,  8,  4,  8,  8,  2,  4],
  [ 0, -4,  0,  0,  0,  0,  0, -4,  0],
  [ 0, -4,  0,  0,  0,  0,  0, -4,  0],
];

function piecePositionBonus(type: XqPieceType, color: XqColor, r: number, c: number): number {
  const row = color === 'w' ? r : 9 - r;
  if (type === 'p') {
    const crossedBonus = row <= 4 ? 100 : 0; // Crossed-river pawn worth 200 total!
    return crossedBonus + PST_PAWN_RED[row][c];
  }
  if (type === 'r') return PST_ROOK_RED[row][c];
  if (type === 'c') return PST_CANNON_RED[row][c];
  if (type === 'n') return PST_KNIGHT_RED[row][c];
  if (type === 'a' || type === 'b') {
    // Keep advisors & elephants connected around center palace
    return c >= 3 && c <= 5 ? 8 : 0;
  }
  return 0;
}

function evaluateBoard(board: XqBoard, turn: XqColor): number {
  let redScore = 0;
  let blackScore = 0;

  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p) continue;
      const val = PIECE_VALUES[p.type] + piecePositionBonus(p.type, p.color, r, c);
      if (p.color === 'w') redScore += val;
      else blackScore += val;
    }
  }
  const diff = redScore - blackScore;
  return turn === 'w' ? diff : -diff;
}

function scoreMoveOrder(board: XqBoard, m: XqMove): number {
  let s = 0;
  const attacker = board[m.from[0]][m.from[1]];
  const victim = m.captured ?? board[m.to[0]][m.to[1]];
  if (victim && attacker) {
    s += 10 * PIECE_VALUES[victim.type] - PIECE_VALUES[attacker.type];
  }
  // Prefer moving forward toward center
  if (attacker) {
    const centerBonus = 4 - Math.abs(4 - m.to[1]);
    s += centerBonus * 3;
  }
  return s;
}

function quiescence(
  board: XqBoard,
  turn: XqColor,
  alpha: number,
  beta: number,
  depthLeft: number,
  deadline: number
): number {
  const standPat = evaluateBoard(board, turn);
  if (depthLeft <= 0 || Date.now() > deadline) return standPat;
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;

  const opp: XqColor = turn === 'w' ? 'b' : 'w';
  const captures = getAllLegalMoves(board, turn)
    .filter((m) => Boolean(m.captured))
    .sort((a, b) => scoreMoveOrder(board, b) - scoreMoveOrder(board, a));

  for (const m of captures) {
    const next = applyMoveToBoard(board, m.from, m.to);
    const val = -quiescence(next, opp, -beta, -alpha, depthLeft - 1, deadline);
    if (val >= beta) return beta;
    if (val > alpha) alpha = val;
    if (Date.now() > deadline) break;
  }
  return alpha;
}

function negamax(
  board: XqBoard,
  turn: XqColor,
  depth: number,
  alpha: number,
  beta: number,
  useQuiescence: boolean,
  deadline: number
): number {
  const legal = getAllLegalMoves(board, turn);
  if (legal.length === 0) {
    // Checkmate or stalemate = immediate loss in Xiangqi!
    return -90000 - depth;
  }
  if (Date.now() > deadline || depth <= 0) {
    if (useQuiescence && Date.now() <= deadline) {
      return quiescence(board, turn, alpha, beta, 2, deadline);
    }
    return evaluateBoard(board, turn);
  }

  const opp: XqColor = turn === 'w' ? 'b' : 'w';
  const ordered = legal.sort((a, b) => scoreMoveOrder(board, b) - scoreMoveOrder(board, a));

  let best = -Infinity;
  for (const m of ordered) {
    const next = applyMoveToBoard(board, m.from, m.to);
    const val = -negamax(next, opp, depth - 1, -beta, -alpha, useQuiescence, deadline);
    if (val > best) best = val;
    if (val > alpha) alpha = val;
    if (alpha >= beta) break;
    if (Date.now() > deadline) break;
  }
  return best;
}

export function computeBestXiangqiMove(
  fen: string,
  difficulty: XiangqiBotDifficulty
): XiangqiBotResponse {
  const { board, turn } = parseXiangqiFen(fen);
  const legal = getAllLegalMoves(board, turn);
  if (legal.length === 0) return { bestMove: null, score: -90000 };

  const opp: XqColor = turn === 'w' ? 'b' : 'w';
  const deadline = Date.now() + 1750; // strictly under 1.8s budget
  const depth = difficulty === 'easy' ? 2 : difficulty === 'medium' ? 3 : 3;
  const useQuiescence = difficulty === 'hard';

  // Prioritise captures & checks for faster pruning
  const ordered = legal.sort((a, b) => {
    const sa = scoreMoveOrder(board, a);
    const sb = scoreMoveOrder(board, b);
    return sb - sa;
  });

  // Cap root search width lightly on mobile safety
  const candidates = ordered.slice(0, Math.min(ordered.length, difficulty === 'hard' ? 40 : 32));
  const scored: { move: XqMove; score: number }[] = [];

  for (const m of candidates) {
    const next = applyMoveToBoard(board, m.from, m.to);
    let score = -negamax(next, opp, depth - 1, -Infinity, Infinity, useQuiescence, deadline);
    if (isInCheck(next, opp)) score += 18;
    scored.push({ move: m, score });
    if (Date.now() > deadline && scored.length >= 2) break;
  }

  scored.sort((a, b) => b.score - a.score);

  let chosen = scored[0];
  if (difficulty === 'easy' && scored.length > 1 && Math.random() < 0.3) {
    const top = scored.slice(0, Math.min(3, scored.length));
    chosen = top[Math.floor(Math.random() * top.length)];
  }

  return {
    bestMove: { from: chosen.move.from, to: chosen.move.to },
    score: chosen.score,
  };
}

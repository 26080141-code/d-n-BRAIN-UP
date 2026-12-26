export type XqColor = 'w' | 'b'; // w = Đỏ (dưới, đi trước), b = Đen (trên)
export type XqPieceType = 'k' | 'a' | 'b' | 'n' | 'r' | 'c' | 'p';

export interface XqPiece {
  color: XqColor;
  type: XqPieceType;
}

export type XqBoard = (XqPiece | null)[][]; // 10 rows x 9 cols

export interface XqPos {
  r: number; // 0..9 (0 = top black back rank, 9 = bottom red back rank)
  c: number; // 0..8
}

export interface XqMove {
  from: [number, number];
  to: [number, number];
  captured?: XqPiece | null;
}

export interface XqState {
  board: XqBoard;
  turn: XqColor;
}

export const XQ_HAN_LABELS: Record<XqColor, Record<XqPieceType, string>> = {
  w: { k: '帥', a: '仕', b: '相', r: '俥', c: '砲', n: '傌', p: '兵' },
  b: { k: '將', a: '士', b: '象', r: '車', c: '炮', n: '馬', p: '卒' },
};

export const XQ_VI_LABELS: Record<XqPieceType, string> = {
  k: 'TƯỚNG',
  a: 'SĨ',
  b: 'TƯỢNG',
  r: 'XE',
  c: 'PHÁO',
  n: 'MÃ',
  p: 'TỐT',
};

export const XQ_START_FEN =
  'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';

export function cloneBoard(board: XqBoard): XqBoard {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

export function parseXiangqiFen(fen: string): XqState {
  const parts = fen.trim().split(/\s+/);
  const placement = parts[0];
  const turn: XqColor = parts[1] === 'b' ? 'b' : 'w';
  const rows = placement.split('/');
  if (rows.length !== 10) {
    throw new Error(`Invalid Xiangqi FEN rows: expected 10, got ${rows.length}`);
  }

  const board: XqBoard = [];
  for (let r = 0; r < 10; r++) {
    const rowArr: (XqPiece | null)[] = [];
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '9') {
        const count = Number(ch);
        for (let k = 0; k < count; k++) rowArr.push(null);
      } else {
        const lower = ch.toLowerCase();
        if (!['k', 'a', 'b', 'n', 'r', 'c', 'p'].includes(lower)) {
          throw new Error(`Invalid Xiangqi piece symbol: ${ch}`);
        }
        const color: XqColor = ch === ch.toUpperCase() ? 'w' : 'b';
        rowArr.push({ color, type: lower as XqPieceType });
      }
    }
    if (rowArr.length !== 9) {
      throw new Error(`Invalid Xiangqi FEN row ${r}: expected 9 cols, got ${rowArr.length}`);
    }
    board.push(rowArr);
  }
  return { board, turn };
}

export function toXiangqiFen(state: XqState): string {
  const rows: string[] = [];
  for (let r = 0; r < 10; r++) {
    let s = '';
    let empty = 0;
    for (let c = 0; c < 9; c++) {
      const p = state.board[r][c];
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          s += String(empty);
          empty = 0;
        }
        s += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) s += String(empty);
    rows.push(s);
  }
  return `${rows.join('/')} ${state.turn}`;
}

export function inBoard(r: number, c: number): boolean {
  return r >= 0 && r < 10 && c >= 0 && c < 9;
}

export function inPalace(r: number, c: number, color: XqColor): boolean {
  if (c < 3 || c > 5) return false;
  return color === 'w' ? r >= 7 && r <= 9 : r >= 0 && r <= 2;
}

export function findGeneral(board: XqBoard, color: XqColor): XqPos | null {
  const rStart = color === 'w' ? 7 : 0;
  const rEnd = color === 'w' ? 9 : 2;
  for (let r = rStart; r <= rEnd; r++) {
    for (let c = 3; c <= 5; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') {
        return { r, c };
      }
    }
  }
  return null;
}

/** Check Flying General rule: both generals on same file with ZERO pieces between them */
export function areGeneralsFacing(board: XqBoard): boolean {
  const wk = findGeneral(board, 'w');
  const bk = findGeneral(board, 'b');
  if (!wk || !bk) return false;
  if (wk.c !== bk.c) return false;
  const col = wk.c;
  for (let r = bk.r + 1; r < wk.r; r++) {
    if (board[r][col] !== null) return false;
  }
  return true;
}

/** Generate pseudo-legal moves for one piece (before filtering self-check & flying general) */
function generatePseudoMovesForPiece(board: XqBoard, r: number, c: number): XqMove[] {
  const piece = board[r][c];
  if (!piece) return [];
  const { color, type } = piece;
  const moves: XqMove[] = [];

  const pushIfValid = (tr: number, tc: number) => {
    if (!inBoard(tr, tc)) return;
    const target = board[tr][tc];
    if (target && target.color === color) return;
    moves.push({ from: [r, c], to: [tr, tc], captured: target });
  };

  if (type === 'k') {
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dr, dc] of dirs) {
      const tr = r + dr;
      const tc = c + dc;
      if (inPalace(tr, tc, color)) pushIfValid(tr, tc);
    }
    return moves;
  }

  if (type === 'a') {
    const dirs = [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ];
    for (const [dr, dc] of dirs) {
      const tr = r + dr;
      const tc = c + dc;
      if (inPalace(tr, tc, color)) pushIfValid(tr, tc);
    }
    return moves;
  }

  if (type === 'b') {
    const dirs = [
      [-2, -2],
      [-2, 2],
      [2, -2],
      [2, 2],
    ];
    for (const [dr, dc] of dirs) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBoard(tr, tc)) continue;
      // Cannot cross the river
      if (color === 'w' && tr < 5) continue;
      if (color === 'b' && tr > 4) continue;
      // Check blocked elephant eye
      if (board[r + dr / 2][c + dc / 2] !== null) continue;
      pushIfValid(tr, tc);
    }
    return moves;
  }

  if (type === 'n') {
    const jumps: [number, number, number, number][] = [
      [-2, -1, -1, 0],
      [-2, 1, -1, 0],
      [2, -1, 1, 0],
      [2, 1, 1, 0],
      [-1, -2, 0, -1],
      [1, -2, 0, -1],
      [-1, 2, 0, 1],
      [1, 2, 0, 1],
    ];
    for (const [dr, dc, legR, legC] of jumps) {
      const tr = r + dr;
      const tc = c + dc;
      if (!inBoard(tr, tc)) continue;
      // Check blocked horse leg
      if (board[r + legR][c + legC] !== null) continue;
      pushIfValid(tr, tc);
    }
    return moves;
  }

  if (type === 'r') {
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dr, dc] of dirs) {
      let tr = r + dr;
      let tc = c + dc;
      while (inBoard(tr, tc)) {
        const target = board[tr][tc];
        if (!target) {
          moves.push({ from: [r, c], to: [tr, tc], captured: null });
        } else {
          if (target.color !== color) {
            moves.push({ from: [r, c], to: [tr, tc], captured: target });
          }
          break;
        }
        tr += dr;
        tc += dc;
      }
    }
    return moves;
  }

  if (type === 'c') {
    const dirs = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ];
    for (const [dr, dc] of dirs) {
      let tr = r + dr;
      let tc = c + dc;
      let jumpedScreen = false;
      while (inBoard(tr, tc)) {
        const target = board[tr][tc];
        if (!jumpedScreen) {
          if (!target) {
            moves.push({ from: [r, c], to: [tr, tc], captured: null });
          } else {
            jumpedScreen = true; // Use this piece as cannon mount (ngòi)
          }
        } else {
          if (target) {
            if (target.color !== color) {
              moves.push({ from: [r, c], to: [tr, tc], captured: target });
            }
            break;
          }
        }
        tr += dr;
        tc += dc;
      }
    }
    return moves;
  }

  // Pawn / Soldier (Tốt)
  const forward = color === 'w' ? -1 : 1;
  pushIfValid(r + forward, c);
  const crossedRiver = color === 'w' ? r <= 4 : r >= 5;
  if (crossedRiver) {
    pushIfValid(r, c - 1);
    pushIfValid(r, c + 1);
  }
  return moves;
}

/** Determine whether `color`'s general is currently attacked by any opponent piece */
export function isInCheck(board: XqBoard, color: XqColor): boolean {
  const kingPos = findGeneral(board, color);
  if (!kingPos) return true;
  if (areGeneralsFacing(board)) return true;

  const opp: XqColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p || p.color !== opp) continue;
      const pseudo = generatePseudoMovesForPiece(board, r, c);
      for (const m of pseudo) {
        if (m.to[0] === kingPos.r && m.to[1] === kingPos.c) {
          return true;
        }
      }
    }
  }
  return false;
}

/** Return new board after applying a move without mutating original */
export function applyMoveToBoard(board: XqBoard, from: [number, number], to: [number, number]): XqBoard {
  const next = cloneBoard(board);
  next[to[0]][to[1]] = next[from[0]][from[1]];
  next[from[0]][from[1]] = null;
  return next;
}

/** All strictly legal moves for a specific piece */
export function getLegalMovesForPiece(board: XqBoard, r: number, c: number): XqMove[] {
  const piece = board[r][c];
  if (!piece) return [];
  const pseudo = generatePseudoMovesForPiece(board, r, c);
  return pseudo.filter((m) => {
    const next = applyMoveToBoard(board, m.from, m.to);
    return !areGeneralsFacing(next) && !isInCheck(next, piece.color);
  });
}

/** All strictly legal moves for `turn` */
export function getAllLegalMoves(board: XqBoard, turn: XqColor): XqMove[] {
  const result: XqMove[] = [];
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p || p.color !== turn) continue;
      const legal = getLegalMovesForPiece(board, r, c);
      for (const m of legal) result.push(m);
    }
  }
  return result;
}

/** Verify whether a specific move is legal on the current board */
export function isMoveLegal(
  board: XqBoard,
  turn: XqColor,
  from: [number, number],
  to: [number, number]
): boolean {
  const piece = board[from[0]]?.[from[1]];
  if (!piece || piece.color !== turn) return false;
  const legal = getLegalMovesForPiece(board, from[0], from[1]);
  return legal.some((m) => m.to[0] === to[0] && m.to[1] === to[1]);
}

/** Game status evaluation according to official Xiangqi rules (stalemate = loss!) */
export function evaluateGameStatus(
  board: XqBoard,
  turn: XqColor
): 'playing' | 'check' | 'win_red' | 'win_black' {
  const legal = getAllLegalMoves(board, turn);
  if (legal.length === 0) {
    // In Xiangqi, having no legal move (checkmate OR stalemate/khốn bí) is an immediate LOSS
    return turn === 'w' ? 'win_black' : 'win_red';
  }
  return isInCheck(board, turn) ? 'check' : 'playing';
}

export function isValidXiangqiSetup(board: XqBoard): boolean {
  let wkCount = 0;
  let bkCount = 0;
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 9; c++) {
      const p = board[r][c];
      if (!p || p.type !== 'k') continue;
      if (p.color === 'w') {
        if (!inPalace(r, c, 'w')) return false;
        wkCount += 1;
      } else {
        if (!inPalace(r, c, 'b')) return false;
        bkCount += 1;
      }
    }
  }
  if (wkCount !== 1 || bkCount !== 1) return false;
  if (areGeneralsFacing(board)) return false;
  return true;
}

import { computeBestChessMove, type ChessBotLevel } from './chessAI';

self.onmessage = (event: MessageEvent<{ fen: string; level: ChessBotLevel; requestId?: number }>) => {
  const { fen, level, requestId } = event.data;
  try {
    const result = computeBestChessMove(fen, level);
    self.postMessage({ ...result, requestId });
  } catch {
    self.postMessage({ bestMove: null, evalScore: 0, requestId });
  }
};

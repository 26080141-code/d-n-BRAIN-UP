import { computeBestXiangqiMove, type XiangqiBotDifficulty } from './xiangqiAI';

self.onmessage = (
  event: MessageEvent<{ fen: string; difficulty: XiangqiBotDifficulty; requestId?: number }>
) => {
  const { fen, difficulty, requestId } = event.data;
  try {
    const result = computeBestXiangqiMove(fen, difficulty);
    self.postMessage({ ...result, requestId });
  } catch {
    self.postMessage({ bestMove: null, score: 0, requestId });
  }
};

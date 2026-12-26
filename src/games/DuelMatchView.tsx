import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Crown, LogOut, Swords, X } from 'lucide-react';
import { BrainyMood, DuelGameId, MatchRoom } from '../core/types';
import { cancelMatchRoom, pushCaroMove, pushRaceScore, subscribeMatchRoom } from '../core/socialService';
import { getGameById } from '../data/games';
import { BrainyMascot } from '../components/BrainyMascot';
import { Confetti } from '../components/Confetti';
import { SparkleBurst, ComboAura } from '../components/VisualFX';
import { soundEngine } from '../core/soundEngine';

interface DuelMatchViewProps {
  initialRoom: MatchRoom;
  myUid: string;
  onExit: () => void;
  onReward: (gameId: DuelGameId, outcome: 'win' | 'loss' | 'draw') => void;
}

/** Deterministic PRNG (Mulberry32) so both players see the exact same questions & patterns */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SIZE = 11;
const DIRS: [number, number][] = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
];

function findCaroWin(board: string, playerChar: '1' | '2'): number[] | null {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r * SIZE + c] !== playerChar) continue;
      for (const [dr, dc] of DIRS) {
        const line: number[] = [r * SIZE + c];
        for (let k = 1; k < 5; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) break;
          if (board[nr * SIZE + nc] !== playerChar) break;
          line.push(nr * SIZE + nc);
        }
        if (line.length === 5) return line;
      }
    }
  }
  return null;
}

const STROOP_COLORS = [
  { id: 'red', label: 'ĐỎ', inkHex: '#EF4444', btnClass: 'bg-[#EF4444] border-b-4 border-red-800 text-white' },
  { id: 'green', label: 'XANH LÁ', inkHex: '#22C55E', btnClass: 'bg-[#22C55E] border-b-4 border-green-800 text-white' },
  { id: 'blue', label: 'XANH DƯƠNG', inkHex: '#3B82F6', btnClass: 'bg-[#3B82F6] border-b-4 border-blue-800 text-white' },
  { id: 'yellow', label: 'VÀNG', inkHex: '#EAB308', btnClass: 'bg-[#FACC15] border-b-4 border-amber-600 text-slate-900' },
  { id: 'purple', label: 'TÍM', inkHex: '#8B5CF6', btnClass: 'bg-[#8B5CF6] border-b-4 border-purple-900 text-white' },
];

export const DuelMatchView: React.FC<DuelMatchViewProps> = ({
  initialRoom,
  myUid,
  onExit,
  onReward,
}) => {
  const [room, setRoom] = useState<MatchRoom>(initialRoom);
  const [copiedCode, setCopiedCode] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [shake, setShake] = useState(false);
  const rewardedRef = useRef(false);

  const isHost = room.hostUid === myUid;
  const myChar: '1' | '2' = isHost ? '1' : '2';
  const myName = isHost ? room.hostName : room.guestName || 'Bạn';
  const oppName = isHost ? room.guestName || 'Đang chờ...' : room.hostName;
  const oppUid = isHost ? room.guestUid : room.hostUid;
  const game = getGameById(room.gameId);

  // Subscribe live to match updates via Firestore onSnapshot
  useEffect(() => {
    const unsub = subscribeMatchRoom(initialRoom.id, (next) => {
      if (next) setRoom(next);
    });
    return unsub;
  }, [initialRoom.id]);

  // Reward once when match transitions to finished
  useEffect(() => {
    if (room.status === 'finished' && !rewardedRef.current) {
      rewardedRef.current = true;
      const outcome: 'win' | 'loss' | 'draw' =
        room.winnerUid === 'draw'
          ? 'draw'
          : room.winnerUid === myUid
          ? 'win'
          : 'loss';
      onReward(room.gameId, outcome);
      soundEngine.playComplete(outcome === 'win');
      if (outcome === 'win') setBurstKey((k) => k + 1);
    }
  }, [room.status, room.winnerUid, room.gameId, myUid, onReward]);

  const handleCopyCode = async () => {
    soundEngine.playTap();
    try {
      await navigator.clipboard.writeText(room.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      const el = document.createElement('textarea');
      el.value = room.code;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleLeave = async () => {
    soundEngine.playTap();
    if (room.status === 'waiting' && isHost) {
      try {
        await cancelMatchRoom(room.id);
      } catch {
        // Ignore if already joined/cancelled
      }
    }
    onExit();
  };

  // ---- CARO PvP HANDLER ----
  const caroWinLine = useMemo(() => {
    if (room.gameId !== 'caro-ai' || room.status !== 'finished') return null;
    return findCaroWin(room.caroBoard, '1') || findCaroWin(room.caroBoard, '2');
  }, [room.gameId, room.status, room.caroBoard]);

  const handleCaroTap = async (idx: number) => {
    if (room.status !== 'playing' || room.turnUid !== myUid) return;
    if (room.caroBoard[idx] !== '0') return;
    soundEngine.playPlace(!isHost);
    const nextBoard =
      room.caroBoard.slice(0, idx) + myChar + room.caroBoard.slice(idx + 1);
    const wonLine = findCaroWin(nextBoard, myChar);
    const isFull = !nextBoard.includes('0');
    const winnerUid = wonLine ? myUid : isFull ? 'draw' : null;
    const nextTurn = oppUid || room.hostUid;
    await pushCaroMove(room.id, nextBoard, idx, nextTurn, winnerUid);
  };

  // ---- SEEDED RACE STATE (Stroop / Speed Math / Memory Grid) ----
  const raceDuration = room.gameId === 'memory-grid' ? 45 : 35;
  const [raceTime, setRaceTime] = useState(raceDuration);
  const [myRaceScore, setMyRaceScore] = useState(0);
  const [myCombo, setMyCombo] = useState(0);
  const [raceDone, setRaceDone] = useState(false);
  const [qIndex, setQIndex] = useState(0);
  const lastSyncRef = useRef(0);
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const syncRaceProgress = useCallback(
    (scoreVal: number, done: boolean) => {
      const now = Date.now();
      if (!done && now - lastSyncRef.current < 1200) return;
      lastSyncRef.current = now;
      void pushRaceScore(roomRef.current.id, isHost, scoreVal, done, roomRef.current);
    },
    [isHost]
  );

  // Race clock starts when status === 'playing'
  const raceScoreRef = useRef(0);
  useEffect(() => {
    raceScoreRef.current = myRaceScore;
  }, [myRaceScore]);

  useEffect(() => {
    if (room.status !== 'playing' || room.gameId === 'caro-ai' || raceDone) return;
    const id = window.setInterval(() => {
      setRaceTime((prev) => {
        const next = Math.max(0, prev - 0.1);
        if (next <= 0) {
          window.clearInterval(id);
          setRaceDone(true);
          syncRaceProgress(raceScoreRef.current, true);
        }
        return next;
      });
    }, 100);
    return () => window.clearInterval(id);
  }, [room.status, room.gameId, raceDone, syncRaceProgress]);

  // Pre-generated seeded Stroop questions
  const stroopStream = useMemo(() => {
    const rng = makeRng(room.seed);
    return Array.from({ length: 80 }, () => {
      const wIdx = Math.floor(rng() * STROOP_COLORS.length);
      const word = STROOP_COLORS[wIdx];
      const inkCandidates = STROOP_COLORS.filter((c) => c.id !== word.id);
      const ink = inkCandidates[Math.floor(rng() * inkCandidates.length)];
      const others = STROOP_COLORS.filter((c) => c.id !== ink.id && c.id !== word.id)
        .sort(() => rng() - 0.5)
        .slice(0, 2);
      const options = [ink, word, ...others].sort(() => rng() - 0.5);
      return { word, ink, options };
    });
  }, [room.seed]);

  // Pre-generated seeded Math questions
  const mathStream = useMemo(() => {
    const rng = makeRng(room.seed + 777);
    return Array.from({ length: 90 }, (_, i) => {
      const ops = i < 8 ? ['+', '-'] : i < 18 ? ['+', '-', '×'] : ['+', '-', '×', '÷'];
      const op = ops[Math.floor(rng() * ops.length)];
      let a = 4;
      let b = 2;
      let ans = 6;
      if (op === '+') {
        a = 4 + Math.floor(rng() * 24);
        b = 3 + Math.floor(rng() * 20);
        ans = a + b;
      } else if (op === '-') {
        a = 12 + Math.floor(rng() * 30);
        b = 2 + Math.floor(rng() * Math.min(a - 1, 18));
        ans = a - b;
      } else if (op === '×') {
        a = 2 + Math.floor(rng() * 8);
        b = 2 + Math.floor(rng() * 8);
        ans = a * b;
      } else {
        b = 2 + Math.floor(rng() * 7);
        ans = 2 + Math.floor(rng() * 9);
        a = b * ans;
      }
      const isCorrect = rng() < 0.5;
      const offsetChoices = [-3, -2, -1, 1, 2, 3, 10];
      let shown = isCorrect ? ans : Math.max(0, ans + offsetChoices[Math.floor(rng() * offsetChoices.length)]);
      if (!isCorrect && shown === ans) shown = ans + 1;
      return { expr: `${a} ${op} ${b}`, shown, isCorrect };
    });
  }, [room.seed]);

  // Memory Grid 2P local state backed by seeded target generator
  const [memLevel, setMemLevel] = useState(1);
  const [memPhase, setMemPhase] = useState<'show' | 'pick'>('show');
  const [memPicked, setMemPicked] = useState<Set<number>>(new Set());
  const memSize = memLevel <= 2 ? 3 : memLevel <= 5 ? 4 : 5;
  const memTargetCount = memLevel <= 2 ? 2 + memLevel : memLevel <= 5 ? 4 + (memLevel - 3) : Math.min(11, 7 + (memLevel - 6));

  const memTargets = useMemo(() => {
    const rng = makeRng(room.seed + memLevel * 991);
    const total = memSize * memSize;
    const arr = Array.from({ length: total }, (_, i) => i);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return new Set(arr.slice(0, memTargetCount));
  }, [room.seed, memLevel, memSize, memTargetCount]);

  useEffect(() => {
    if (room.status !== 'playing' || room.gameId !== 'memory-grid' || memPhase !== 'show' || raceDone) return;
    const t = window.setTimeout(() => setMemPhase('pick'), 1300);
    return () => window.clearTimeout(t);
  }, [room.status, room.gameId, memPhase, memLevel, raceDone]);

  const handleRaceCorrect = (pts: number) => {
    const nextCombo = myCombo + 1;
    const nextScore = myRaceScore + pts + Math.min(nextCombo, 6) * 2;
    setMyCombo(nextCombo);
    setMyRaceScore(nextScore);
    setBurstKey((k) => k + 1);
    soundEngine.playCorrect(nextCombo);
    syncRaceProgress(nextScore, false);
  };

  const handleRaceWrong = () => {
    setMyCombo(0);
    setShake(true);
    soundEngine.playWrong();
    window.setTimeout(() => setShake(false), 320);
  };

  const oppScoreLive = isHost ? room.guestScore : room.hostScore;
  const displayMyScore = room.gameId === 'caro-ai' ? (isHost ? room.hostScore : room.guestScore) : myRaceScore;

  // ---- WAITING ROOM ----
  if (room.status === 'waiting') {
    return (
      <div className="relative bg-wash-arena min-h-full flex flex-col justify-between px-5 py-6 overflow-hidden">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={handleLeave}
            className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-900/15 flex items-center justify-center text-slate-900 dark:text-white shadow-sm btn-3d cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
          <span className="text-xs font-extrabold text-slate-900 dark:text-white bg-white/80 dark:bg-slate-800/80 px-3 py-1 rounded-full">
            {game.title} · 2P
          </span>
        </div>

        <div className="flex flex-col items-center text-center my-auto gap-5">
          <div className="relative flex items-center justify-center w-44 h-44">
            <span className="absolute inset-0 rounded-full border-4 border-white/70 animate-radar-ping" />
            <span
              className="absolute inset-4 rounded-full border-4 border-amber-300/70 animate-radar-ping"
              style={{ animationDelay: '0.5s' }}
            />
            <BrainyMascot mood="think" size={126} />
          </div>

          <div className="space-y-1">
            <h2 className="font-display font-bold text-3xl text-slate-950 dark:text-white">
              ĐANG CHỜ ĐỐI THỦ...
            </h2>
            <p className="text-sm font-semibold text-slate-800/90 dark:text-slate-200 max-w-[270px]">
              {room.mode === 'friend'
                ? 'Đã gửi lời mời thách đấu đến bạn của bạn!'
                : 'Gửi mã phòng này cho bạn bè để vào so tài ngay!'}
            </p>
          </div>

          <button
            type="button"
            onClick={handleCopyCode}
            className="flex items-center gap-3 px-6 py-3.5 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-900 border-b-[5px] shadow-lg btn-3d cursor-pointer"
          >
            <span className="font-display font-bold text-3xl tracking-widest text-indigo-600 dark:text-indigo-300 tabular-nums">
              {room.code}
            </span>
            {copiedCode ? (
              <Check className="w-5 h-5 text-emerald-500" />
            ) : (
              <Copy className="w-5 h-5 text-slate-500" />
            )}
          </button>
          {copiedCode && (
            <span className="text-xs font-extrabold text-emerald-700 dark:text-emerald-300 -mt-3">
              Đã sao chép mã phòng!
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleLeave}
          className="w-full h-12 rounded-2xl bg-white/90 dark:bg-slate-800 border-2 border-slate-900/20 text-slate-800 dark:text-white font-bold text-sm btn-3d cursor-pointer"
        >
          Hủy phòng chờ
        </button>
      </div>
    );
  }

  // ---- FINISHED SUMMARY ----
  if (room.status === 'finished' || room.status === 'cancelled') {
    const isWin = room.winnerUid === myUid;
    const isDraw = room.winnerUid === 'draw';
    const mood: BrainyMood = room.status === 'cancelled' ? 'encourage' : isWin ? 'celebrate' : isDraw ? 'wink' : 'encourage';
    const headline =
      room.status === 'cancelled'
        ? 'Phòng đã đóng'
        : isWin
        ? 'CHIẾN THẮNG!'
        : isDraw
        ? 'HÒA NHAU!'
        : 'SUÝT THẮNG RỒI!';
    const bonusText = isWin ? '+28 điểm Rank · +95 XP' : isDraw ? '+14 điểm Rank · +50 XP' : '+6 điểm Rank · +25 XP';

    return (
      <div className="relative bg-wash-arena min-h-full flex flex-col justify-between px-5 py-6 overflow-hidden">
        <Confetti active={isWin} />
        <div className="flex flex-col items-center text-center my-auto gap-4 animate-pop-in">
          {isWin && (
            <div className="inline-flex items-center gap-1.5 px-4 py-1 rounded-full bg-[#FACC15] border-2 border-slate-900 text-slate-950 font-extrabold text-xs shadow">
              <Crown className="w-4 h-4" />
              <span>Nhà vô địch trận đấu</span>
            </div>
          )}

          <BrainyMascot mood={mood} size={140} />

          <h2 className="font-display font-bold text-4xl text-slate-950 dark:text-white">
            {headline}
          </h2>

          {room.status === 'finished' && (
            <div className="w-full max-w-[330px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-900/15 dark:border-slate-700 p-4 shadow-lg">
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div className="text-center">
                  <div className="text-xs font-bold text-indigo-600 dark:text-indigo-300 truncate">
                    {myName}
                  </div>
                  <div className="font-display font-bold text-3xl text-slate-900 dark:text-white tabular-nums mt-1">
                    {room.gameId === 'caro-ai' ? (isWin ? 'WIN' : isDraw ? 'DRAW' : '—') : displayMyScore}
                  </div>
                </div>
                <span className="font-display font-bold text-sm text-slate-400">VS</span>
                <div className="text-center">
                  <div className="text-xs font-bold text-orange-600 dark:text-orange-300 truncate">
                    {oppName}
                  </div>
                  <div className="font-display font-bold text-3xl text-slate-900 dark:text-white tabular-nums mt-1">
                    {room.gameId === 'caro-ai' ? (!isWin && !isDraw ? 'WIN' : isDraw ? 'DRAW' : '—') : oppScoreLive}
                  </div>
                </div>
              </div>
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700 text-xs font-extrabold text-emerald-600 dark:text-emerald-400">
                {bonusText}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={handleLeave}
          className="w-full h-14 rounded-2xl bg-[#0F172A] dark:bg-[#FACC15] border-b-[5px] border-slate-700 dark:border-amber-600 text-white dark:text-slate-950 font-display font-bold text-xl btn-3d btn-shimmer cursor-pointer"
        >
          Quay lại Đấu trường
        </button>
      </div>
    );
  }

  // ---- ACTIVE LIVE GAME ----
  const totalForBar = Math.max(1, displayMyScore + oppScoreLive);
  const myPct = Math.round((displayMyScore / totalForBar) * 100);
  const timePct = Math.max(0, Math.min(100, (raceTime / raceDuration) * 100));

  return (
    <div className="relative flex flex-col min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] px-4 pt-4 pb-5 overflow-hidden select-none">
      <ComboAura combo={myCombo} />
      <SparkleBurst burstKey={burstKey} />

      {/* Live 2P Versus Header */}
      <div className="relative z-10 bg-white dark:bg-slate-800 rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-3 shadow-sm space-y-2 mb-3">
        <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#6366F1] shrink-0" />
            <span className="truncate text-slate-900 dark:text-white">{myName}</span>
            {room.gameId !== 'caro-ai' && (
              <span className="text-indigo-600 dark:text-indigo-300 tabular-nums">{displayMyScore}</span>
            )}
          </div>

          <button
            type="button"
            onClick={handleLeave}
            aria-label="Thoát trận"
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            {room.gameId !== 'caro-ai' && (
              <span className="text-orange-600 dark:text-orange-300 tabular-nums">{oppScoreLive}</span>
            )}
            <span className="truncate text-slate-900 dark:text-white">{oppName}</span>
            <span className="w-2.5 h-2.5 rounded-full bg-[#F97316] shrink-0" />
          </div>
        </div>

        {/* Tug-of-war bar or match timer */}
        {room.gameId !== 'caro-ai' ? (
          <div className="space-y-1.5">
            <div className="flex h-2.5 w-full rounded-full overflow-hidden bg-orange-200 dark:bg-slate-700">
              <div
                className="h-full bg-gradient-to-r from-[#6366F1] to-[#8B5CF6] transition-all duration-200"
                style={{ width: `${myPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              <span>{raceDone ? 'Đợi đối thủ kết thúc...' : 'Đang đua điểm!'}</span>
              <span>{Math.ceil(raceTime)}s</span>
            </div>
          </div>
        ) : (
          <div className="text-center text-xs font-extrabold py-0.5 text-slate-700 dark:text-slate-200">
            {room.turnUid === myUid ? (
              <span className="text-indigo-600 dark:text-indigo-300">
                ⚡ Đến lượt bạn ({isHost ? 'X' : 'O'})!
              </span>
            ) : (
              <span className="text-orange-600 dark:text-orange-300">
                Đang chờ {oppName} đánh...
              </span>
            )}
          </div>
        )}
      </div>

      {/* LIVE CARO 11x11 PvP */}
      {room.gameId === 'caro-ai' && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-3">
          <div className="w-full max-w-[356px] aspect-square bg-gradient-to-br from-indigo-200 via-purple-200 to-orange-200 dark:from-slate-700 dark:to-slate-600 p-1.5 rounded-2xl shadow-md">
            <div className="grid grid-cols-11 w-full h-full gap-[2px]">
              {Array.from(room.caroBoard).map((ch, idx) => {
                const isLast = room.lastMoveIdx === idx;
                const isWin = caroWinLine?.includes(idx) ?? false;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleCaroTap(idx)}
                    disabled={ch !== '0' || room.turnUid !== myUid}
                    className={`aspect-square rounded-[4px] flex items-center justify-center cursor-pointer transition-colors ${
                      isWin
                        ? 'bg-[#FACC15]'
                        : isLast
                        ? 'bg-amber-100 dark:bg-slate-600 ring-1.5 ring-amber-400'
                        : 'bg-white dark:bg-slate-800 hover:bg-indigo-50/80 dark:hover:bg-slate-700'
                    }`}
                  >
                    {ch === '1' && (
                      <span className="font-display font-bold text-[16px] leading-none text-[#6366F1] animate-pop-in">
                        X
                      </span>
                    )}
                    {ch === '2' && (
                      <span className="font-display font-bold text-[16px] leading-none text-[#F97316] animate-pop-in">
                        O
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Nối 5 quân thẳng, ngang hoặc chéo để hạ gục đối thủ!
          </p>
        </div>
      )}

      {/* WAIT FOR OPPONENT TO FINISH RACE */}
      {room.gameId !== 'caro-ai' && raceDone && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center gap-4">
          <BrainyMascot mood="wink" size={120} />
          <h3 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
            Bạn đã hoàn tất: {myRaceScore} điểm!
          </h3>
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400 max-w-[260px]">
            Đang chờ {oppName} chốt điểm để công bố người chiến thắng...
          </p>
        </div>
      )}

      {/* LIVE STROOP 2P RACE */}
      {room.gameId === 'stroop' && !raceDone && (() => {
        const q = stroopStream[qIndex % stroopStream.length];
        return (
          <div className="relative z-10 flex-1 flex flex-col justify-between py-2">
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-100 ${timePct > 40 ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`}
                style={{ width: `${timePct}%` }}
              />
            </div>

            <div className={`flex items-center justify-center flex-1 ${shake ? 'animate-shake' : ''}`}>
              <div key={qIndex} className="px-8 py-8 rounded-3xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 shadow-lg animate-pop-in text-center">
                <div className="text-[11px] font-bold text-orange-500 mb-2">Chọn MÀU MỰC</div>
                <span
                  className="font-display font-bold text-5xl tracking-wide leading-none"
                  style={{ color: q.ink.inkHex }}
                >
                  {q.word.label}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {q.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (opt.id === q.ink.id) handleRaceCorrect(14);
                    else handleRaceWrong();
                    setQIndex((i) => i + 1);
                  }}
                  className={`h-16 rounded-2xl font-display font-bold text-xl shadow-md btn-3d cursor-pointer ${opt.btnClass}`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        );
      })()}

      {/* LIVE SPEED MATH 2P RACE */}
      {room.gameId === 'speed-math' && !raceDone && (() => {
        const q = mathStream[qIndex % mathStream.length];
        return (
          <div className="relative z-10 flex-1 flex flex-col justify-between py-2">
            <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-100 ${timePct > 40 ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`}
                style={{ width: `${timePct}%` }}
              />
            </div>

            <div className={`flex items-center justify-center flex-1 ${shake ? 'animate-shake' : ''}`}>
              <div key={qIndex} className="px-7 py-8 rounded-3xl bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 shadow-lg animate-pop-in text-center w-full max-w-[290px]">
                <div className="font-display font-bold text-4xl text-slate-900 dark:text-white tabular-nums">
                  {q.expr}
                </div>
                <div className="my-2 text-2xl font-bold text-slate-400">=</div>
                <div className="font-display font-bold text-5xl text-[#6366F1] dark:text-indigo-400 tabular-nums">
                  {q.shown}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  if (!q.isCorrect) handleRaceCorrect(14);
                  else handleRaceWrong();
                  setQIndex((i) => i + 1);
                }}
                className="flex flex-col items-center justify-center gap-1 h-22 rounded-3xl bg-[#EF4444] border-b-[6px] border-red-800 text-white shadow-lg btn-3d cursor-pointer"
              >
                <X className="w-7 h-7" strokeWidth={3} />
                <span className="font-display font-bold text-xl">SAI</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (q.isCorrect) handleRaceCorrect(14);
                  else handleRaceWrong();
                  setQIndex((i) => i + 1);
                }}
                className="flex flex-col items-center justify-center gap-1 h-22 rounded-3xl bg-[#22C55E] border-b-[6px] border-emerald-800 text-white shadow-lg btn-3d cursor-pointer"
              >
                <Check className="w-7 h-7" strokeWidth={3} />
                <span className="font-display font-bold text-xl">ĐÚNG</span>
              </button>
            </div>
          </div>
        );
      })()}

      {/* LIVE MEMORY GRID 2P RACE */}
      {room.gameId === 'memory-grid' && !raceDone && (
        <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-4">
          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-100 ${timePct > 40 ? 'bg-[#10B981]' : 'bg-[#EF4444]'}`}
              style={{ width: `${timePct}%` }}
            />
          </div>

          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {memPhase === 'show' ? 'Ghi nhớ ô xanh ngọc!' : `Chạm lại ${memTargets.size - memPicked.size} ô`} · Màn {memLevel}
          </p>

          <div
            className={`grid w-full max-w-[320px] aspect-square gap-2 ${shake ? 'animate-shake' : ''}`}
            style={{ gridTemplateColumns: `repeat(${memSize}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: memSize * memSize }, (_, idx) => {
              const isTarget = memTargets.has(idx);
              const isPicked = memPicked.has(idx);
              const lit = (memPhase === 'show' && isTarget) || isPicked;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={memPhase !== 'pick' || isPicked}
                  onClick={() => {
                    if (isTarget) {
                      const next = new Set(memPicked);
                      next.add(idx);
                      setMemPicked(next);
                      soundEngine.playCorrect(Math.min(next.size, 8));
                      if (next.size === memTargets.size) {
                        handleRaceCorrect(memTargetCount * 10);
                        setMemPicked(new Set());
                        setMemLevel((l) => l + 1);
                        setMemPhase('show');
                      }
                    } else {
                      handleRaceWrong();
                      setMemPicked(new Set());
                      setMemPhase('show');
                    }
                  }}
                  className={`rounded-2xl transition-all duration-150 btn-3d cursor-pointer ${
                    lit
                      ? 'bg-[#10B981] border-b-[4px] border-emerald-800 shadow-md'
                      : 'bg-slate-200 dark:bg-slate-700 border-b-[4px] border-slate-300 dark:border-slate-900'
                  }`}
                />
              );
            })}
          </div>
          <div className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 dark:text-slate-400">
            <Swords className="w-3.5 h-3.5" /> Cùng mẫu ô ngẫu nhiên — ai nhanh tay hơn thắng!
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useState } from 'react';
import { Heart, Pause, Play, RotateCcw, Home, Trophy, Sparkles, Flame, Volume2, VolumeX } from 'lucide-react';
import { BrainyMood, GameId, GameResult, HudSnapshot } from '../core/types';
import { getGameById } from '../data/games';
import { PILLAR_META } from '../core/brainMath';
import { BrainyMascot } from './BrainyMascot';
import { GameStickerTile } from './GameArtwork';
import { Confetti } from './Confetti';
import { SparkleBurst, ComboAura } from './VisualFX';
import { soundEngine } from '../core/soundEngine';
import { AppliedSessionMeta } from '../core/storage';

import { VuaTiengVietGame } from '../games/VuaTiengVietGame';
import { CaroAIGame } from '../games/CaroAIGame';
import { ChimpTestGame } from '../games/ChimpTestGame';
import { MemoryGridGame } from '../games/MemoryGridGame';
import { StroopGame } from '../games/StroopGame';
import { SpeedMathGame } from '../games/SpeedMathGame';

const NoiTuGame = React.lazy(() => import('../games/noi-tu'));
const SchulteGame = React.lazy(() => import('../games/schulte-table'));
const CoVuaGame = React.lazy(() => import('../games/co-vua'));
const CoTuongGame = React.lazy(() => import('../games/co-tuong'));

interface GameShellProps {
  gameId: GameId;
  bestScore: number;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onFinishSession: (result: GameResult) => AppliedSessionMeta;
  onExit: () => void;
  onPlayNextDaily?: (nextGameId: GameId) => void;
  nextDailyGameId?: GameId | null;
}

type ShellPhase = 'intro' | 'playing' | 'summary';

export const GameShell: React.FC<GameShellProps> = ({
  gameId,
  bestScore,
  soundEnabled,
  onToggleSound,
  onFinishSession,
  onExit,
  onPlayNextDaily,
  nextDailyGameId,
}) => {
  const game = getGameById(gameId);
  const pillar = PILLAR_META[game.pillar];

  const [phase, setPhase] = useState<ShellPhase>('intro');
  const [paused, setPaused] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const [hud, setHud] = useState<HudSnapshot>({ score: 0, combo: 0 });
  const [feedback, setFeedback] = useState<{
    id: number;
    type: 'correct' | 'wrong' | 'combo' | 'milestone';
    text?: string;
    delta?: number;
  } | null>(null);
  const [lastResult, setLastResult] = useState<GameResult | null>(null);
  const [rewardMeta, setRewardMeta] = useState<AppliedSessionMeta | null>(null);
  const [burstKey, setBurstKey] = useState(0);

  // Reset cleanly whenever switching game
  useEffect(() => {
    setPhase('intro');
    setPaused(false);
    setHud({ score: 0, combo: 0 });
    setLastResult(null);
    setRewardMeta(null);
    setBurstKey(0);
    setRunKey((k) => k + 1);
  }, [gameId]);

  // Keyboard shortcuts: Enter/Space to start intro, Esc to pause
  useEffect(() => {
    if (gameId === 'noi-tu' || gameId === 'bang-schulte' || gameId === 'co-vua' || gameId === 'co-tuong') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (phase === 'intro' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        soundEngine.playTap();
        setPhase('playing');
      } else if (phase === 'playing' && e.key === 'Escape') {
        e.preventDefault();
        soundEngine.playTap();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, gameId]);

  const handleHudUpdate = useCallback((snapshot: HudSnapshot) => {
    setHud(snapshot);
  }, []);

  const handleFeedback = useCallback(
    (type: 'correct' | 'wrong' | 'combo' | 'milestone', text?: string, deltaScore?: number) => {
      const id = Date.now() + Math.random();
      if (type === 'correct' || type === 'combo' || type === 'milestone') {
        setBurstKey((k) => k + 1);
      }
      setFeedback({ id, type, text, delta: deltaScore });
      window.setTimeout(() => {
        setFeedback((cur) => (cur?.id === id ? null : cur));
      }, 850);
    },
    []
  );

  const handleComplete = useCallback(
    (result: GameResult) => {
      const meta = onFinishSession(result);
      setLastResult(result);
      setRewardMeta(meta);
      setPhase('summary');
      soundEngine.playComplete(meta.isNewBest || meta.completedDailyNow);
    },
    [onFinishSession]
  );

  const handleStart = () => {
    soundEngine.playTap();
    setPaused(false);
    setHud({ score: 0, combo: 0 });
    setPhase('playing');
  };

  const handleReplay = () => {
    soundEngine.playTap();
    setPaused(false);
    setLastResult(null);
    setRewardMeta(null);
    setHud({ score: 0, combo: 0 });
    setRunKey((k) => k + 1);
    setPhase('playing');
  };

  const timePct = hud.timeRatio !== undefined ? Math.max(0, Math.min(100, hud.timeRatio * 100)) : null;
  const barColor =
    timePct === null ? '' : timePct > 55 ? 'bg-[#22C55E]' : timePct > 25 ? 'bg-[#F97316]' : 'bg-[#EF4444]';

  const summaryMood: BrainyMood = !lastResult
    ? 'happy'
    : rewardMeta?.isNewBest || rewardMeta?.completedDailyNow
    ? 'celebrate'
    : lastResult.won || lastResult.score >= game.maxExpectedRawScore * 0.45
    ? 'wink'
    : 'encourage';

  const summaryHeadline = rewardMeta?.isNewBest
    ? 'Kỷ lục mới!'
    : rewardMeta?.completedDailyNow
    ? 'Xong bài tập hôm nay!'
    : lastResult?.won
    ? 'Xuất sắc lắm!'
    : 'Suýt phá kỷ lục rồi!';

  const summarySubline = rewardMeta?.isNewBest
    ? 'Bạn vừa vượt xa chính mình — quá đỉnh luôn!'
    : rewardMeta?.completedDailyNow
    ? 'Tuyệt vời, chuỗi luyện tập hôm nay đã rực sáng!'
    : lastResult?.won
    ? 'Giữ vững phong độ này nhé, làm thêm ván nữa nào!'
    : 'Đừng ngại nhé, chơi thêm ván nữa là quen tay ngay!';

  const renderGame = () => {
    const commonProps = {
      key: `${gameId}-${runKey}`,
      onComplete: handleComplete,
      onExit,
      onHudUpdate: handleHudUpdate,
      onFeedback: handleFeedback,
      soundEnabled,
      paused,
    };

    switch (gameId) {
      case 'vua-tieng-viet':
        return <VuaTiengVietGame {...commonProps} />;
      case 'caro-ai':
        return <CaroAIGame {...commonProps} />;
      case 'chimp-test':
        return <ChimpTestGame {...commonProps} />;
      case 'memory-grid':
        return <MemoryGridGame {...commonProps} />;
      case 'stroop':
        return <StroopGame {...commonProps} />;
      case 'speed-math':
        return <SpeedMathGame {...commonProps} />;
      case 'noi-tu':
      case 'bang-schulte':
      case 'co-vua':
      case 'co-tuong':
        return null;
    }
  };

  if (gameId === 'noi-tu') {
    return (
      <React.Suspense
        fallback={
          <div className="flex flex-col items-center justify-center min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 gap-3 px-6">
            <BrainyMascot mood="think" size={88} />
            <p className="text-sm font-bold text-[#6366F1] dark:text-indigo-300">
              Đang mở phòng Nối Từ...
            </p>
          </div>
        }
      >
        <NoiTuGame
          bestScore={bestScore}
          onSaveResult={(result) => {
            onFinishSession(result);
          }}
          onComplete={(result) => {
            onFinishSession(result);
            onExit();
          }}
          onExit={onExit}
        />
      </React.Suspense>
    );
  }

  if (gameId === 'bang-schulte') {
    return (
      <React.Suspense
        fallback={
          <div className="flex flex-col items-center justify-center min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 gap-3 px-6">
            <BrainyMascot mood="think" size={88} />
            <p className="text-sm font-bold text-[#F97316] dark:text-orange-300">
              Đang bày Bảng Schulte...
            </p>
          </div>
        }
      >
        <SchulteGame
          onSaveResult={(result) => {
            onFinishSession(result);
          }}
          onComplete={(result) => {
            onFinishSession(result);
            onExit();
          }}
          onExit={onExit}
        />
      </React.Suspense>
    );
  }

  if (gameId === 'co-vua') {
    return (
      <React.Suspense
        fallback={
          <div className="flex flex-col items-center justify-center min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 gap-3 px-6">
            <BrainyMascot mood="think" size={88} />
            <p className="text-sm font-bold text-[#6366F1] dark:text-indigo-300">
              Đang xếp bàn Cờ Vua...
            </p>
          </div>
        }
      >
        <CoVuaGame
          onSaveResult={(result) => {
            onFinishSession(result);
          }}
          onComplete={(result) => {
            onFinishSession(result);
            onExit();
          }}
          onExit={onExit}
        />
      </React.Suspense>
    );
  }

  if (gameId === 'co-tuong') {
    return (
      <React.Suspense
        fallback={
          <div className="flex flex-col items-center justify-center min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-700 dark:text-slate-200 gap-3 px-6">
            <BrainyMascot mood="think" size={88} />
            <p className="text-sm font-bold text-[#6366F1] dark:text-indigo-300">
              Đang bày bàn Cờ Tướng...
            </p>
          </div>
        }
      >
        <CoTuongGame
          onSaveResult={(result) => {
            onFinishSession(result);
          }}
          onComplete={(result) => {
            onFinishSession(result);
            onExit();
          }}
          onExit={onExit}
        />
      </React.Suspense>
    );
  }

  return (
    <div className="relative flex flex-col h-full min-h-[100dvh] md:min-h-full bg-[#F8FAFC] dark:bg-[#0F172A] text-slate-900 dark:text-slate-100 overflow-hidden">
      <Confetti active={phase === 'summary' && Boolean(rewardMeta?.isNewBest || rewardMeta?.completedDailyNow)} />

      {/* 1. INTRO SCREEN (1-tap quick briefing) */}
      {phase === 'intro' && (
        <div className="flex flex-col justify-between h-full flex-1 px-5 py-6">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onExit();
              }}
              className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-sm btn-3d cursor-pointer"
              aria-label="Quay về"
            >
              <Home className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onToggleSound();
              }}
              className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-sm btn-3d cursor-pointer"
              aria-label={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            >
              {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          </div>

          <div className="flex flex-col items-center text-center gap-4 my-auto py-4 animate-pop-in">
            <div className="relative">
              <BrainyMascot mood="welcome" size={118} />
              <div className="absolute -right-5 -bottom-1">
                <GameStickerTile gameId={gameId} size="sm" tilt="right" />
              </div>
            </div>

            <div className="space-y-1.5 mt-2">
              <div className={`text-xs font-bold tracking-wide ${pillar.textClass}`}>
                {pillar.label} · {game.durationLabel}
              </div>
              <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-tight text-slate-900 dark:text-white">
                {game.title}
              </h1>
            </div>

            <div className="w-full max-w-[330px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-5 shadow-sm space-y-2.5 text-left">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 leading-relaxed">
                1. {game.instructions[0]}
              </p>
              <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 leading-relaxed">
                2. {game.instructions[1]}
              </p>
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
                <span>Kỷ lục cá nhân</span>
                <span className="text-slate-900 dark:text-white tabular-nums">{bestScore} điểm</span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStart}
            className={`w-full h-14 rounded-2xl font-display font-bold text-xl tracking-wide shadow-lg btn-3d cursor-pointer flex items-center justify-center gap-2 ${pillar.btn3dClass}`}
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Sẵn sàng!</span>
          </button>
        </div>
      )}

      {/* 2. ACTIVE PLAY SCREEN */}
      {phase === 'playing' && (
        <div className="flex flex-col h-full flex-1 px-4 pt-4 pb-5">
          {/* Top Focus HUD Bar */}
          <div className="flex items-center gap-3 pb-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                soundEngine.playTap();
                setPaused(true);
              }}
              aria-label="Tạm dừng"
              className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200 shadow-sm shrink-0 btn-3d cursor-pointer"
            >
              <Pause className="w-4 h-4 fill-current" />
            </button>

            {/* Center Timer Bar / Round Label */}
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              {timePct !== null ? (
                <>
                  <div className="w-full h-3.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden shadow-inner">
                    <div
                      className={`h-full rounded-full transition-all duration-100 ${barColor}`}
                      style={{ width: `${timePct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums px-0.5">
                    <span>{hud.roundLabel ?? game.title}</span>
                    <span>{hud.timeLabel}</span>
                  </div>
                </>
              ) : (
                <div className="text-center">
                  <div className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                    {game.title}
                  </div>
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                    {hud.roundLabel ?? pillar.shortLabel}
                  </div>
                </div>
              )}
            </div>

            {/* Right Score / Hearts / Combo */}
            <div className="flex flex-col items-end shrink-0 gap-0.5">
              <div className="flex items-center gap-1.5">
                {hud.combo >= 2 && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-extrabold text-orange-600 dark:text-orange-400 tabular-nums">
                    <Flame className="w-3.5 h-3.5 fill-current" />×{hud.combo}
                  </span>
                )}
                <span className="font-display font-bold text-xl leading-none text-slate-900 dark:text-white tabular-nums">
                  {hud.score}
                </span>
              </div>
              {hud.maxHearts !== undefined && (
                <div className="flex items-center gap-0.5" aria-label={`Còn ${hud.hearts} tim`}>
                  {Array.from({ length: hud.maxHearts }).map((_, i) => (
                    <Heart
                      key={i}
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        i < (hud.hearts ?? 0)
                          ? 'text-[#EF4444] fill-[#EF4444] scale-100'
                          : 'text-slate-300 dark:text-slate-700 scale-90'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Interactive Feedback Float Banner */}
          <div className="relative flex-1 flex flex-col min-h-0">
            <ComboAura combo={hud.combo} />
            <SparkleBurst burstKey={burstKey} />

            {feedback && (
              <div
                key={feedback.id}
                className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 animate-score-float whitespace-nowrap"
              >
                {feedback.delta !== undefined && feedback.delta > 0 && (
                  <span className="font-display font-bold text-xl text-[#22C55E] drop-shadow-sm tabular-nums">
                    +{feedback.delta}
                  </span>
                )}
                {feedback.text && (
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-extrabold shadow-md ${
                      feedback.type === 'wrong'
                        ? 'bg-[#EF4444] text-white'
                        : feedback.type === 'combo' || feedback.type === 'milestone'
                        ? 'bg-[#FACC15] text-slate-900'
                        : 'bg-[#22C55E] text-white'
                    }`}
                  >
                    {feedback.text}
                  </span>
                )}
              </div>
            )}

            {/* Game Canvas / Interactive Area */}
            <div className="flex-1 flex flex-col justify-center min-h-0">
              {renderGame()}
            </div>
          </div>
        </div>
      )}

      {/* PAUSE MODAL */}
      {paused && phase === 'playing' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-5">
          <div className="w-full max-w-[330px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-6 shadow-2xl text-center animate-pop-in space-y-4">
            <BrainyMascot mood="think" size={92} />
            <div>
              <h2 className="font-display font-bold text-2xl text-slate-900 dark:text-white">
                Tạm nghỉ chút nhé!
              </h2>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">
                Uống ngụm nước rồi quay lại chinh phục tiếp nào.
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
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
                onClick={handleReplay}
                className="w-full h-12 rounded-2xl bg-slate-100 dark:bg-slate-700 border-b-4 border-slate-300 dark:border-slate-900 text-slate-800 dark:text-slate-100 font-bold text-sm btn-3d cursor-pointer"
              >
                Chơi lại từ đầu
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onExit();
                }}
                className="w-full h-11 rounded-2xl text-slate-500 dark:text-slate-400 font-bold text-xs hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Quay về trang chủ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. POST-GAME SUMMARY POPUP */}
      {phase === 'summary' && lastResult && rewardMeta && (
        <div className="flex flex-col justify-between h-full flex-1 px-5 py-6 overflow-y-auto no-scrollbar animate-pop-in">
          <div className="flex flex-col items-center text-center gap-3 my-auto py-3">
            {rewardMeta.isNewBest && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#FACC15] text-slate-900 font-extrabold text-xs border-2 border-slate-900 shadow-sm">
                <Trophy className="w-3.5 h-3.5" />
                <span>Kỷ lục mới!</span>
              </div>
            )}

            <BrainyMascot mood={summaryMood} size={134} />

            <div className="space-y-1">
              <h2 className="font-display font-bold text-3xl text-slate-900 dark:text-white">
                {summaryHeadline}
              </h2>
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 max-w-[290px]">
                {summarySubline}
              </p>
            </div>

            {/* Score & Gain Summary Card */}
            <div className="w-full max-w-[330px] bg-white dark:bg-slate-800 rounded-3xl border-2 border-slate-200 dark:border-slate-700 p-5 shadow-md space-y-4 mt-2">
              <div className="flex items-center justify-between">
                <div className="text-left">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Điểm ván này
                  </div>
                  <div className="font-display font-bold text-4xl text-slate-900 dark:text-white tabular-nums leading-tight">
                    {lastResult.score}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Cộng {pillar.shortLabel}
                  </div>
                  <div className={`font-display font-bold text-3xl tabular-nums leading-tight ${pillar.textClass}`}>
                    +{rewardMeta.pillarGain}
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-100 dark:border-slate-700 pt-3 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
                <span>{lastResult.summaryLine ?? `Combo cao nhất: ×${lastResult.maxCombo}`}</span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 tabular-nums shrink-0 ml-2">
                  <Sparkles className="w-3.5 h-3.5" />+{rewardMeta.xpGain} XP
                </span>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-2 shrink-0">
            {nextDailyGameId && onPlayNextDaily && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onPlayNextDaily(nextDailyGameId);
                }}
                className="w-full h-13 rounded-2xl bg-[#FACC15] border-2 border-slate-900 border-b-[5px] text-slate-900 font-display font-bold text-lg tracking-wide btn-3d cursor-pointer"
              >
                Chơi bài tập tiếp theo →
              </button>
            )}

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleReplay}
                className={`h-13 rounded-2xl font-bold text-sm flex items-center justify-center gap-1.5 shadow-md btn-3d cursor-pointer ${pillar.btn3dClass}`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>Chơi lại</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onExit();
                }}
                className="h-13 rounded-2xl bg-white dark:bg-slate-800 border-2 border-slate-900 dark:border-slate-500 border-b-[4px] text-slate-900 dark:text-white font-bold text-sm flex items-center justify-center gap-1.5 btn-3d cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Quay về</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

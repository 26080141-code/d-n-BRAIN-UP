import React from 'react';
import { Check, Flame, Moon, Play, Sun, Volume2, VolumeX, ChevronRight } from 'lucide-react';
import { GameId, PlayerState } from '../core/types';
import { calculateBrainIndex, getGreetingByHour, getRankInfo, PILLAR_META } from '../core/brainMath';
import { getGameById } from '../data/games';
import { BrainyMascot } from '../components/BrainyMascot';
import { AppMiniLogo, GameStickerTile } from '../components/GameArtwork';
import { AmbientBackdrop } from '../components/VisualFX';
import { soundEngine } from '../core/soundEngine';

interface HomeScreenProps {
  state: PlayerState;
  onStartGame: (id: GameId) => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onOpenStats: () => void;
  onOpenLibrary: () => void;
  onOpenArena: () => void;
}

const NUMBER_COLORS = ['text-sky-500', 'text-emerald-500', 'text-orange-500'];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  onStartGame,
  onToggleTheme,
  onToggleSound,
  onOpenStats,
  onOpenLibrary,
  onOpenArena,
}) => {
  const greeting = getGreetingByHour();
  const brainIndex = calculateBrainIndex(state.pillarScores);
  const { current: rank } = getRankInfo(brainIndex);

  const completedCount = state.dailyCompletedIds.length;
  const totalDaily = state.dailyGameIds.length;
  const nextDailyGameId =
    state.dailyGameIds.find((id) => !state.dailyCompletedIds.includes(id)) ?? state.dailyGameIds[0];
  const allDailyDone = completedCount >= totalDaily;

  const ctaLabel =
    completedCount === 0
      ? 'Bắt đầu luyện tập'
      : allDailyDone
      ? 'Luyện thêm nào!'
      : 'Tiếp tục bài tập';

  const recentGames = state.recentGameIds.slice(0, 3).map((id) => getGameById(id));

  return (
    <div className="relative bg-wash-home min-h-full px-5 pt-4 pb-28 overflow-hidden">
      <AmbientBackdrop variant="home" />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 pb-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onOpenStats();
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer group shrink-0"
        >
          <AppMiniLogo />
          <div className="leading-tight">
            <div className="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white leading-none">
              BRAIN UP
            </div>
            <div className="text-[11px] font-bold text-slate-700/80 dark:text-slate-300 mt-0.5 whitespace-nowrap">
              Hạng {rank.name}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {/* Streak counter */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onOpenStats();
            }}
            aria-label={`Chuỗi ${state.streak} ngày`}
            className="flex items-center gap-1 h-10 px-2.5 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-900/15 dark:border-slate-700 shadow-sm text-slate-900 dark:text-white font-extrabold text-xs tabular-nums btn-3d cursor-pointer"
          >
            <Flame className="w-4 h-4 text-[#F97316] fill-[#FACC15]" />
            <span>{state.streak}</span>
          </button>

          {/* Theme toggle */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onToggleTheme();
            }}
            aria-label={state.theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-900/15 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-800 dark:text-amber-300 btn-3d cursor-pointer"
          >
            {state.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Sound toggle */}
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onToggleSound();
            }}
            aria-label={state.soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="w-10 h-10 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-900/15 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-800 dark:text-slate-200 btn-3d cursor-pointer"
          >
            {state.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Hero Headline + Bursting Sticker Mascot */}
      <section className="relative z-10 flex flex-col items-center text-center pt-1 pb-3">
        <h1 className="font-display font-bold text-[42px] sm:text-[46px] leading-[0.94] tracking-tight text-slate-950 dark:text-white select-none z-0">
          {greeting.headline}
        </h1>
        <div className="-mt-6 z-10">
          <BrainyMascot mood={allDailyDone ? 'celebrate' : 'welcome'} size={136} />
        </div>
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1 max-w-[290px] leading-snug">
          {allDailyDone
            ? 'Hoàn hảo! Bạn đã hoàn thành trọn bộ 5 phút hôm nay!'
            : greeting.subline}
        </p>
      </section>

      {/* Daily 5-Minute Workout Card */}
      <section className="relative z-10 mt-2 bg-white/95 dark:bg-slate-800/95 rounded-[28px] border-2 border-slate-900/10 dark:border-slate-700 p-4 shadow-[0_14px_30px_rgba(15,23,42,0.1)]">
        <div className="flex items-center justify-between mb-3.5 px-1">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Bài tập 5 phút hôm nay
            </h2>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              1 Tư duy · 1 Trí nhớ · 1 Phản xạ
            </p>
          </div>
          <span className="font-display font-bold text-lg text-slate-900 dark:text-white tabular-nums">
            {completedCount}/{totalDaily}
          </span>
        </div>

        {/* 3 Daily Game Steps */}
        <div className="grid grid-cols-3 gap-2 pb-4">
          {state.dailyGameIds.map((gameId, idx) => {
            const game = getGameById(gameId);
            const done = state.dailyCompletedIds.includes(gameId);
            const isNext = !done && gameId === nextDailyGameId;
            return (
              <button
                key={gameId}
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onStartGame(gameId);
                }}
                className={`relative flex flex-col items-center text-center pt-1 pb-2 px-1 rounded-2xl transition-transform duration-150 cursor-pointer hover:scale-[1.03] ${
                  isNext ? 'bg-amber-50/90 dark:bg-slate-700/60' : ''
                }`}
              >
                {/* Giant playful numeral behind tilted thumbnail */}
                <div className="relative flex items-center justify-center w-full h-18">
                  <span
                    className={`absolute -left-0.5 top-0 font-display font-bold text-[56px] leading-none select-none opacity-85 ${NUMBER_COLORS[idx]}`}
                    aria-hidden="true"
                  >
                    {idx + 1}
                  </span>
                  <div className="relative z-10 ml-3">
                    <GameStickerTile
                      gameId={gameId}
                      size="md"
                      tilt={idx === 0 ? 'left' : idx === 2 ? 'right' : 'none'}
                    />
                    {done && (
                      <span className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-[#22C55E] border-2 border-white dark:border-slate-800 flex items-center justify-center text-white shadow">
                        <Check className="w-3.5 h-3.5" strokeWidth={3.2} />
                      </span>
                    )}
                  </div>
                </div>
                <span className="text-[11px] font-extrabold text-slate-900 dark:text-white leading-tight mt-1 line-clamp-2">
                  {game.title}
                </span>
                <span className={`text-[10px] font-bold mt-0.5 ${PILLAR_META[game.pillar].textClass}`}>
                  {PILLAR_META[game.pillar].shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Big 3D Action Button */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onStartGame(nextDailyGameId);
          }}
          className="w-full h-13 rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#312E81] to-[#6366F1] dark:from-[#FDE047] dark:to-[#F97316] border-b-[5px] border-indigo-950 dark:border-amber-700 text-white dark:text-slate-950 font-display font-bold text-lg tracking-wide flex items-center justify-center gap-2 shadow-md btn-3d btn-shimmer cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{ctaLabel}</span>
        </button>
      </section>

      {/* V2 Vibrant 2-Player Arena Quick Banner */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playTap();
          onOpenArena();
        }}
        className="relative z-10 w-full mt-4 rounded-[24px] p-4 bg-gradient-to-r from-[#EC4899] via-[#A855F7] to-[#6366F1] border-b-[5px] border-purple-950/70 text-white shadow-lg flex items-center justify-between gap-3 text-left btn-3d btn-shimmer cursor-pointer"
      >
        <div className="min-w-0">
          <div className="text-[10px] font-extrabold tracking-wide text-amber-200">
            MỚI Ở V2 · CHƠI 2 NGƯỜI
          </div>
          <div className="font-display font-bold text-xl leading-tight">
            ĐẤU TRƯỜNG BẠN BÈ
          </div>
          <div className="text-xs font-medium text-white/90 mt-0.5">
            Kết bạn, ghép trận Caro 2P & đua điểm tốc độ
          </div>
        </div>
        <span className="px-3.5 py-2 rounded-xl bg-white text-purple-700 font-extrabold text-xs shrink-0 shadow">
          Thách đấu →
        </span>
      </button>

      {/* Quick Overview: 3 Pillar Progress Bars */}
      <section className="relative z-10 mt-4 bg-white dark:bg-slate-800/95 rounded-[24px] border-2 border-slate-900/10 dark:border-slate-700 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Tổng quan nhanh
          </h3>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onOpenStats();
            }}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 flex items-center gap-0.5 cursor-pointer"
          >
            <span>Chi tiết</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {(['logic', 'memory', 'reflex'] as const).map((pKey) => {
          const meta = PILLAR_META[pKey];
          const val = state.pillarScores[pKey];
          const pct = Math.round((val / 1000) * 100);
          return (
            <div key={pKey} className="space-y-1">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-700 dark:text-slate-200">{meta.label}</span>
                <span className={`tabular-nums ${meta.textClass}`}>{val}/1000</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${meta.barClass}`}
                  style={{ width: `${Math.max(4, pct)}%` }}
                />
              </div>
            </div>
          );
        })}
      </section>

      {/* Recently Played Quick Launch */}
      <section className="mt-4 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Chơi nhanh gần đây
          </h3>
          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onOpenLibrary();
            }}
            className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>

        {recentGames.length === 0 ? (
          <div className="bg-white/80 dark:bg-slate-800/80 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 px-4 py-4 text-center">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Chưa có ván nào hôm nay — nhấn “Bắt đầu luyện tập” để mở hàng nhé!
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2">
            {recentGames.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onStartGame(g.id);
                }}
                className="flex items-center gap-3 bg-white dark:bg-slate-800 rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-2.5 shadow-sm btn-3d text-left cursor-pointer"
              >
                <GameStickerTile gameId={g.id} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
                    {g.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {PILLAR_META[g.pillar].shortLabel} · Kỷ lục{' '}
                    <span className="font-bold tabular-nums text-slate-700 dark:text-slate-200">
                      {state.bestScores[g.id] ?? 0}
                    </span>
                  </div>
                </div>
                <span className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold text-slate-800 dark:text-white shrink-0">
                  Chơi
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

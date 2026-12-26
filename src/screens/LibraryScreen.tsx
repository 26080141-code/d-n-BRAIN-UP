import React, { useState } from 'react';
import { Trophy, Clock } from 'lucide-react';
import { GameId, PillarId, PlayerState } from '../core/types';
import { GAMES, UPCOMING_GAMES } from '../data/games';
import { PILLAR_META } from '../core/brainMath';
import { BrainyMascot } from '../components/BrainyMascot';
import { GameStickerTile, UpcomingIcon } from '../components/GameArtwork';
import { AmbientBackdrop } from '../components/VisualFX';
import { soundEngine } from '../core/soundEngine';

interface LibraryScreenProps {
  state: PlayerState;
  onStartGame: (id: GameId) => void;
}

type FilterKey = 'all' | PillarId;

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'logic', label: 'Tư duy' },
  { key: 'memory', label: 'Trí nhớ' },
  { key: 'reflex', label: 'Phản xạ' },
];

export const LibraryScreen: React.FC<LibraryScreenProps> = ({ state, onStartGame }) => {
  const [filter, setFilter] = useState<FilterKey>('all');

  const visibleGames = filter === 'all' ? GAMES : GAMES.filter((g) => g.pillar === filter);
  const visibleUpcoming =
    filter === 'all' ? UPCOMING_GAMES : UPCOMING_GAMES.filter((g) => g.pillar === filter);

  return (
    <div className="relative bg-wash-library min-h-full px-5 pt-5 pb-28 overflow-hidden">
      <AmbientBackdrop variant="library" />

      {/* Bold Lime Header inspired by right Expedition Reference Phone */}
      <header className="relative z-10 flex flex-col items-center text-center pb-4">
        <h1 className="font-display font-bold text-[44px] leading-[0.94] tracking-tight text-slate-950 dark:text-white select-none">
          KHO GAME
        </h1>
        <div className="-mt-5 z-10 flex items-end justify-center gap-1">
          <div className="-mr-4 mb-2">
            <GameStickerTile gameId="vua-tieng-viet" size="sm" tilt="left" />
          </div>
          <BrainyMascot mood="wink" size={114} />
          <div className="-ml-4 mb-2">
            <GameStickerTile gameId="stroop" size="sm" tilt="right" />
          </div>
        </div>
        <p className="text-sm font-bold text-slate-800 dark:text-slate-200 mt-1">
          Chọn thử thách yêu thích để bật não ngay!
        </p>
      </header>

      {/* Filter Pill Tabs */}
      <div
        role="tablist"
        aria-label="Lọc theo trụ cột não bộ"
        className="flex items-center gap-1.5 p-1.5 bg-white/90 dark:bg-slate-800/90 rounded-2xl border-2 border-slate-900/10 dark:border-slate-700 shadow-sm mb-4"
      >
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                soundEngine.playTap();
                setFilter(f.key);
              }}
              className={`flex-1 py-2 px-2 rounded-xl text-xs font-extrabold transition-all duration-150 whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#0F172A] dark:bg-emerald-400 text-white dark:text-slate-950 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* 2-Column Playable Game Grid */}
      <section className="grid grid-cols-2 gap-3">
        {visibleGames.map((game) => {
          const pillar = PILLAR_META[game.pillar];
          const best = state.bestScores[game.id] ?? 0;
          return (
            <button
              key={game.id}
              type="button"
              onClick={() => {
                soundEngine.playTap();
                onStartGame(game.id);
              }}
              className="flex flex-col items-start text-left bg-white dark:bg-slate-800 rounded-[24px] border-2 border-slate-200 dark:border-slate-700 border-b-[5px] p-3.5 shadow-sm hover:-translate-y-0.5 btn-3d cursor-pointer"
            >
              <div className="flex items-start justify-between w-full mb-2.5">
                <GameStickerTile gameId={game.id} size="md" />
                <span className={`text-[10px] font-extrabold mt-1 ${pillar.textClass}`}>
                  {pillar.shortLabel}
                </span>
              </div>

              <h2 className="font-extrabold text-[15px] text-slate-900 dark:text-white leading-tight">
                {game.title}
              </h2>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug mt-1 line-clamp-2 flex-1">
                {game.shortDesc}
              </p>

              <div className="w-full pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  Kỷ lục
                </span>
                <span className="font-extrabold text-slate-900 dark:text-white tabular-nums">
                  {best}
                </span>
              </div>
            </button>
          );
        })}
      </section>

      {/* Upcoming V2 Section */}
      {visibleUpcoming.length > 0 && (
        <section className="mt-6 space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-200">
              Sắp ra mắt (V2)
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5" />
              Đang phát triển
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {visibleUpcoming.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-1.5 bg-white/60 dark:bg-slate-800/50 rounded-2xl border-2 border-dashed border-slate-300/90 dark:border-slate-700 p-3 opacity-80"
              >
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <div className="w-9 h-9 rounded-xl bg-slate-200/80 dark:bg-slate-700 flex items-center justify-center">
                    <UpcomingIcon id={item.id} />
                  </div>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Sắp có
                  </span>
                </div>
                <div className="font-extrabold text-sm text-slate-700 dark:text-slate-200 leading-tight">
                  {item.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {item.shortDesc}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

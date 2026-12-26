import React from 'react';
import { GameId, PillarId } from '../core/types';
import {
  Brain,
  Grid3X3,
  Hash,
  Lightbulb,
  MessageSquare,
  Search,
  Sparkles,
  Type,
  Calculator,
  Palette,
  Crown,
  Lock,
} from 'lucide-react';

/**
 * Playful rounded-square game artwork tiles inspired by the reference cards
 * (white thick sticker frame, slight tilt option, vibrant custom graphics).
 */
export const GameStickerTile: React.FC<{
  gameId: GameId;
  size?: 'sm' | 'md' | 'lg';
  tilt?: 'left' | 'right' | 'none';
}> = ({ gameId, size = 'md', tilt = 'none' }) => {
  const sizeClass =
    size === 'sm' ? 'w-14 h-14 rounded-2xl' : size === 'lg' ? 'w-20 h-20 rounded-[22px]' : 'w-16 h-16 rounded-[20px]';
  const tiltClass = tilt === 'left' ? '-rotate-6' : tilt === 'right' ? 'rotate-6' : '';

  const themes: Record<GameId, { bg: string; icon: React.ReactNode }> = {
    'vua-tieng-viet': {
      bg: 'from-indigo-400 via-indigo-500 to-violet-600',
      icon: (
        <div className="relative flex items-center justify-center w-full h-full">
          <div className="absolute top-2 left-2 w-6 h-6 rounded-md bg-white/95 text-indigo-700 font-display font-bold text-sm flex items-center justify-center shadow-sm -rotate-12">
            A
          </div>
          <div className="absolute bottom-2 right-2 w-7 h-7 rounded-md bg-amber-300 text-slate-900 font-display font-bold text-base flex items-center justify-center shadow-sm rotate-6">
            Ă
          </div>
          <Type className="w-6 h-6 text-white/30" />
        </div>
      ),
    },
    'noi-tu': {
      bg: 'from-indigo-500 via-violet-500 to-fuchsia-500',
      icon: (
        <div className="relative flex items-center justify-center w-full h-full">
          <div className="absolute top-2 left-2 px-1.5 h-5 rounded-lg rounded-bl-sm bg-white/95 text-indigo-700 font-display font-bold text-[10px] flex items-center justify-center shadow-sm -rotate-6">
            học
          </div>
          <div className="absolute bottom-2 right-2 px-1.5 h-5 rounded-lg rounded-br-sm bg-amber-300 text-slate-900 font-display font-bold text-[10px] flex items-center justify-center shadow-sm rotate-6">
            sinh
          </div>
          <MessageSquare className="w-5 h-5 text-white/30" />
        </div>
      ),
    },
    'caro-ai': {
      bg: 'from-violet-500 via-purple-600 to-indigo-700',
      icon: (
        <div className="grid grid-cols-2 gap-1.5 p-2 bg-white/15 rounded-xl">
          <span className="text-white font-display font-bold text-base leading-none flex items-center justify-center">X</span>
          <span className="w-4 h-4 rounded-full border-[3px] border-amber-300" />
          <span className="w-4 h-4 rounded-full border-[3px] border-amber-300" />
          <span className="text-white font-display font-bold text-base leading-none flex items-center justify-center">X</span>
        </div>
      ),
    },
    'co-vua': {
      bg: 'from-indigo-500 via-indigo-600 to-slate-800',
      icon: (
        <div className="relative flex items-center justify-center w-full h-full">
          <div className="grid grid-cols-2 w-10 h-10 rounded-lg overflow-hidden opacity-35">
            <span className="bg-white" />
            <span className="bg-indigo-950" />
            <span className="bg-indigo-950" />
            <span className="bg-white" />
          </div>
          <Crown className="absolute w-7 h-7 text-amber-300 drop-shadow" />
        </div>
      ),
    },
    'co-tuong': {
      bg: 'from-indigo-600 via-violet-600 to-rose-600',
      icon: (
        <div className="relative flex items-center justify-center w-full h-full">
          <div className="w-10 h-10 rounded-full bg-[#FFF8EB] border-[3px] border-rose-600 shadow flex items-center justify-center">
            <span className="text-rose-600 font-extrabold text-lg leading-none">帥</span>
          </div>
        </div>
      ),
    },
    'chimp-test': {
      bg: 'from-emerald-400 via-emerald-500 to-teal-600',
      icon: (
        <div className="grid grid-cols-2 gap-1">
          <span className="w-5 h-5 rounded-md bg-white text-emerald-700 font-display font-bold text-xs flex items-center justify-center shadow-sm">
            1
          </span>
          <span className="w-5 h-5 rounded-md bg-white/30 border border-white/60" />
          <span className="w-5 h-5 rounded-md bg-white/30 border border-white/60" />
          <span className="w-5 h-5 rounded-md bg-amber-300 text-slate-900 font-display font-bold text-xs flex items-center justify-center shadow-sm">
            2
          </span>
        </div>
      ),
    },
    'memory-grid': {
      bg: 'from-teal-400 via-cyan-500 to-emerald-600',
      icon: (
        <div className="grid grid-cols-3 gap-1 p-1">
          {[1, 0, 1, 0, 1, 0, 1, 0, 0].map((lit, i) => (
            <span
              key={i}
              className={`w-3.5 h-3.5 rounded-[4px] ${lit ? 'bg-amber-300 shadow-sm' : 'bg-white/25'}`}
            />
          ))}
        </div>
      ),
    },
    stroop: {
      bg: 'from-orange-400 via-orange-500 to-rose-500',
      icon: (
        <div className="relative flex items-center justify-center w-full h-full">
          <span className="absolute w-7 h-7 rounded-full bg-sky-300 -translate-x-2 -translate-y-1.5 shadow-sm border-2 border-white/70" />
          <span className="absolute w-7 h-7 rounded-full bg-lime-300 translate-x-2.5 translate-y-2 shadow-sm border-2 border-white/70" />
          <Palette className="relative w-6 h-6 text-white drop-shadow" />
        </div>
      ),
    },
    'speed-math': {
      bg: 'from-amber-400 via-orange-500 to-red-500',
      icon: (
        <div className="relative flex items-center justify-center w-full h-full">
          <span className="text-white font-display font-bold text-2xl tracking-tight drop-shadow">
            +−
          </span>
          <span className="absolute -bottom-0.5 right-1 w-4 h-4 rounded-full bg-emerald-400 border-2 border-white flex items-center justify-center text-[9px] text-white font-bold">
            ✓
          </span>
        </div>
      ),
    },
    'bang-schulte': {
      bg: 'from-orange-400 via-orange-500 to-rose-500',
      icon: (
        <div className="relative grid grid-cols-2 gap-1 p-1">
          <span className="w-5 h-5 rounded-md bg-white/95 text-orange-600 font-display font-bold text-xs flex items-center justify-center shadow-sm">
            1
          </span>
          <span className="w-5 h-5 rounded-md bg-rose-500 text-white font-display font-bold text-xs flex items-center justify-center shadow-sm">
            2
          </span>
          <span className="w-5 h-5 rounded-md bg-blue-600 text-white font-display font-bold text-xs flex items-center justify-center shadow-sm">
            3
          </span>
          <span className="w-5 h-5 rounded-md bg-white/95 text-slate-900 font-display font-bold text-xs flex items-center justify-center shadow-sm">
            4
          </span>
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-white shadow" />
          </span>
        </div>
      ),
    },
  };

  const t = themes[gameId];
  return (
    <div
      className={`${sizeClass} ${tiltClass} bg-gradient-to-br ${t.bg} border-[3px] border-white dark:border-slate-800 shadow-[0_8px_18px_rgba(15,23,42,0.16)] flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-150`}
    >
      {t.icon}
    </div>
  );
};

export const UpcomingIcon: React.FC<{ id: string }> = ({ id }) => {
  switch (id) {
    case 'nha-thong-thai':
      return <Lightbulb className="w-5 h-5" />;
    case 'noi-tu':
      return <MessageSquare className="w-5 h-5" />;
    case 'ai-la-gian-diep':
      return <Search className="w-5 h-5" />;
    case 'bang-schulte':
      return <Hash className="w-5 h-5" />;
    case 'co-vua':
      return <Crown className="w-5 h-5" />;
    default:
      return <Lock className="w-5 h-5" />;
  }
};

/**
 * Sculpted shield achievement badges modeled after the 3 bottom shields on
 * the reference middle Overview phone!
 */
export const PillarShieldBadge: React.FC<{
  pillar: PillarId;
  score: number;
  label: string;
}> = ({ pillar, score, label }) => {
  const configs: Record<PillarId, { gradFrom: string; gradTo: string; stroke: string; banner: string; icon: React.ReactNode }> = {
    logic: {
      gradFrom: '#818CF8',
      gradTo: '#4338CA',
      stroke: '#312E81',
      banner: '#6366F1',
      icon: <Brain className="w-7 h-7 text-white drop-shadow" />,
    },
    memory: {
      gradFrom: '#34D399',
      gradTo: '#047857',
      stroke: '#064E3B',
      banner: '#10B981',
      icon: <Grid3X3 className="w-7 h-7 text-white drop-shadow" />,
    },
    reflex: {
      gradFrom: '#FBBF24',
      gradTo: '#EA580C',
      stroke: '#9A3412',
      banner: '#F97316',
      icon: <Calculator className="w-7 h-7 text-white drop-shadow" />,
    },
  };
  const c = configs[pillar];

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative w-[84px] h-[92px] flex items-center justify-center sticker-shadow">
        <svg viewBox="0 0 100 108" className="w-full h-full">
          <defs>
            <linearGradient id={`shield-${pillar}`} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor={c.gradFrom} />
              <stop offset="100%" stopColor={c.gradTo} />
            </linearGradient>
          </defs>
          {/* White outer die-cut border */}
          <path
            d="M50 6 L88 22 L88 58 C88 80 68 95 50 102 C32 95 12 80 12 58 L12 22 Z"
            fill="#FFFFFF"
            stroke="#FFFFFF"
            strokeWidth="8"
            strokeLinejoin="round"
          />
          {/* Colored shield body */}
          <path
            d="M50 10 L84 25 L84 58 C84 77 66 91 50 98 C34 91 16 77 16 58 L16 25 Z"
            fill={`url(#shield-${pillar})`}
            stroke={c.stroke}
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Gloss highlight */}
          <path
            d="M50 14 L80 27 L80 42 C62 46 38 46 20 42 L20 27 Z"
            fill="#FFFFFF"
            opacity="0.22"
          />
        </svg>
        <div className="absolute top-[20px] flex items-center justify-center">{c.icon}</div>
        <div
          className="absolute bottom-[10px] px-2.5 py-0.5 rounded-full border-2 border-white text-white font-display font-bold text-sm leading-tight tabular-nums shadow-sm"
          style={{ backgroundColor: c.banner }}
        >
          {score}
        </div>
      </div>
      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
        {label}
      </span>
    </div>
  );
};

export const AppMiniLogo: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 border-[3px] border-white dark:border-slate-800 shadow-md flex items-center justify-center shrink-0 ${className}`}
  >
    <Sparkles className="w-5 h-5 text-amber-200" />
  </div>
);

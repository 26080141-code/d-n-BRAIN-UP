import React from 'react';
import { Home, LayoutGrid, Swords, BarChart3 } from 'lucide-react';
import { NavTab } from '../core/types';
import { soundEngine } from '../core/soundEngine';

interface BottomNavProps {
  active: NavTab;
  onChange: (tab: NavTab) => void;
  arenaBadge?: number;
}

/**
 * Floating tactile bottom navigation modeled after the reference image:
 * crisp black-outlined capsules flanking a raised solid-black circular center button.
 * 4 destinations: Hôm nay | Kho Game | Đấu 2P | Chỉ số
 */
export const BottomNav: React.FC<BottomNavProps> = ({ active, onChange, arenaBadge = 0 }) => {
  const handleSelect = (tab: NavTab) => {
    soundEngine.playTap();
    onChange(tab);
  };

  return (
    <nav
      aria-label="Điều hướng chính"
      className="fixed md:absolute bottom-0 left-0 right-0 z-30 flex justify-center pointer-events-none px-2.5 pb-3 pt-2 bg-gradient-to-t from-white/90 via-white/55 to-transparent dark:from-[#0F172A]/95 dark:via-[#0F172A]/60 dark:to-transparent"
    >
      <div className="pointer-events-auto flex items-center justify-between gap-1.5 w-full max-w-[392px]">
        {/* Hôm nay */}
        <button
          type="button"
          onClick={() => handleSelect('home')}
          aria-current={active === 'home' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center flex-1 h-[54px] rounded-full border-2 transition-all duration-150 btn-3d whitespace-nowrap shadow-[0_6px_14px_rgba(15,23,42,0.14)] cursor-pointer ${
            active === 'home'
              ? 'bg-gradient-to-b from-[#FDE047] to-[#FACC15] border-slate-900 text-slate-950 font-extrabold border-b-[4px]'
              : 'bg-white dark:bg-slate-800 border-slate-900/85 dark:border-slate-300 text-slate-700 dark:text-slate-200 font-bold'
          }`}
        >
          <Home className="w-[18px] h-[18px]" strokeWidth={2.4} />
          <span className="text-[10px] leading-tight mt-0.5">Hôm nay</span>
        </button>

        {/* Kho Game (hero raised center circle) */}
        <button
          type="button"
          onClick={() => handleSelect('library')}
          aria-label="Kho Game"
          aria-current={active === 'library' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center w-[62px] h-[62px] -mt-2.5 rounded-full border-2 transition-all duration-150 btn-3d shrink-0 shadow-[0_10px_22px_rgba(15,23,42,0.3)] cursor-pointer ${
            active === 'library'
              ? 'bg-gradient-to-br from-[#0F172A] to-[#1E293B] dark:from-[#A3E635] dark:to-[#10B981] text-[#A3E635] dark:text-slate-950 border-slate-900 dark:border-white scale-105'
              : 'bg-[#0F172A] dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-white'
          }`}
        >
          <LayoutGrid className="w-5 h-5" strokeWidth={2.4} />
          <span className="text-[9px] font-extrabold leading-none mt-1 whitespace-nowrap">Game</span>
        </button>

        {/* Đấu 2P (Friends + Live Arena) */}
        <button
          type="button"
          onClick={() => handleSelect('arena')}
          aria-current={active === 'arena' ? 'page' : undefined}
          className={`relative flex flex-col items-center justify-center flex-1 h-[54px] rounded-full border-2 transition-all duration-150 btn-3d whitespace-nowrap shadow-[0_6px_14px_rgba(15,23,42,0.14)] cursor-pointer ${
            active === 'arena'
              ? 'bg-gradient-to-b from-[#F472B6] to-[#A855F7] border-slate-900 text-white font-extrabold border-b-[4px]'
              : 'bg-white dark:bg-slate-800 border-slate-900/85 dark:border-slate-300 text-slate-700 dark:text-slate-200 font-bold'
          }`}
        >
          {arenaBadge > 0 && (
            <span className="absolute -top-1.5 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] border-2 border-white text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums">
              {arenaBadge}
            </span>
          )}
          <Swords className="w-[18px] h-[18px]" strokeWidth={2.4} />
          <span className="text-[10px] leading-tight mt-0.5">Đấu 2P</span>
        </button>

        {/* Chỉ số & Rank */}
        <button
          type="button"
          onClick={() => handleSelect('stats')}
          aria-current={active === 'stats' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center flex-1 h-[54px] rounded-full border-2 transition-all duration-150 btn-3d whitespace-nowrap shadow-[0_6px_14px_rgba(15,23,42,0.14)] cursor-pointer ${
            active === 'stats'
              ? 'bg-gradient-to-b from-[#38BDF8] to-[#6366F1] border-slate-900 text-white font-extrabold border-b-[4px]'
              : 'bg-white dark:bg-slate-800 border-slate-900/85 dark:border-slate-300 text-slate-700 dark:text-slate-200 font-bold'
          }`}
        >
          <BarChart3 className="w-[18px] h-[18px]" strokeWidth={2.4} />
          <span className="text-[10px] leading-tight mt-0.5">Chỉ số</span>
        </button>
      </div>
    </nav>
  );
};

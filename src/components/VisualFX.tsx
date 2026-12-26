import React, { useMemo } from 'react';

/**
 * Playful floating colorful orbs & twinkles behind screen headers.
 * Uses strictly compositor-only transforms and opacity.
 */
export const AmbientBackdrop: React.FC<{ variant: 'home' | 'library' | 'arena' | 'stats' }> = ({
  variant,
}) => {
  const palette: Record<typeof variant, { blob1: string; blob2: string; dot1: string; dot2: string; star: string }> = {
    home: {
      blob1: 'bg-orange-400/35 dark:bg-amber-500/20',
      blob2: 'bg-pink-400/30 dark:bg-indigo-500/25',
      dot1: 'bg-sky-400',
      dot2: 'bg-emerald-400',
      star: 'text-amber-500 dark:text-amber-300',
    },
    library: {
      blob1: 'bg-cyan-400/35 dark:bg-teal-500/20',
      blob2: 'bg-lime-400/35 dark:bg-emerald-500/20',
      dot1: 'bg-yellow-400',
      dot2: 'bg-indigo-400',
      star: 'text-emerald-600 dark:text-emerald-300',
    },
    arena: {
      blob1: 'bg-fuchsia-400/35 dark:bg-fuchsia-500/25',
      blob2: 'bg-orange-400/30 dark:bg-indigo-500/25',
      dot1: 'bg-amber-300',
      dot2: 'bg-cyan-300',
      star: 'text-white dark:text-fuchsia-300',
    },
    stats: {
      blob1: 'bg-indigo-400/30 dark:bg-sky-500/20',
      blob2: 'bg-emerald-300/35 dark:bg-indigo-500/20',
      dot1: 'bg-pink-400',
      dot2: 'bg-amber-300',
      star: 'text-sky-600 dark:text-sky-300',
    },
  };

  const p = palette[variant];

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[320px] overflow-hidden z-0" aria-hidden="true">
      <div className={`absolute -top-10 -left-10 w-44 h-44 rounded-full blur-2xl animate-blob-a ${p.blob1}`} />
      <div className={`absolute top-6 -right-12 w-48 h-48 rounded-full blur-2xl animate-blob-b ${p.blob2}`} />

      {/* Crisp playful floating shapes */}
      <span className={`absolute top-16 left-5 w-3.5 h-3.5 rounded-full opacity-75 animate-blob-b ${p.dot1}`} />
      <span className={`absolute top-28 right-7 w-4 h-4 rounded-md rotate-12 opacity-70 animate-blob-a ${p.dot2}`} />

      <svg
        viewBox="0 0 24 24"
        className={`absolute top-14 right-12 w-5 h-5 animate-twinkle ${p.star}`}
        fill="currentColor"
      >
        <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className={`absolute top-40 left-9 w-4 h-4 animate-twinkle ${p.star}`}
        style={{ animationDelay: '0.8s' }}
        fill="currentColor"
      >
        <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
      </svg>
    </div>
  );
};

const BURST_COLORS = ['#FACC15', '#EC4899', '#38BDF8', '#22C55E', '#F97316', '#8B5CF6'];

/**
 * Radial sparkle burst triggered on correct answers, wins, or combos.
 */
export const SparkleBurst: React.FC<{ burstKey: number; count?: number }> = ({
  burstKey,
  count = 10,
}) => {
  const particles = useMemo(() => {
    if (burstKey <= 0) return [];
    return Array.from({ length: count }, (_, i) => {
      const angle = (Math.PI * 2 * i) / count + (i % 2 === 0 ? 0.12 : -0.12);
      const dist = 54 + (i % 3) * 20;
      return {
        id: `${burstKey}-${i}`,
        tx: `${Math.round(Math.cos(angle) * dist)}px`,
        ty: `${Math.round(Math.sin(angle) * dist)}px`,
        color: BURST_COLORS[i % BURST_COLORS.length],
        size: i % 2 === 0 ? 10 : 7,
      };
    });
  }, [burstKey, count]);

  if (burstKey <= 0) return null;

  return (
    <div
      key={burstKey}
      className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30"
      aria-hidden="true"
    >
      {/* Expanding shockwave ring */}
      <span className="absolute -inset-8 rounded-full border-4 border-[#FACC15]/80 animate-shockwave" />
      {particles.map((pt) => (
        <span
          key={pt.id}
          className="absolute rounded-sm animate-burst-particle"
          style={
            {
              width: pt.size,
              height: pt.size,
              backgroundColor: pt.color,
              '--tx': pt.tx,
              '--ty': pt.ty,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

/**
 * Vibrant glowing aura around the playfield when player hits high combos!
 */
export const ComboAura: React.FC<{ combo: number }> = ({ combo }) => {
  if (combo < 3) return null;
  const intensity =
    combo >= 6
      ? 'from-fuchsia-500/25 via-amber-400/25 to-cyan-400/25'
      : 'from-amber-400/20 via-orange-400/15 to-pink-400/20';

  return (
    <div
      className={`pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-br ${intensity} blur-xl animate-combo-glow z-0`}
      aria-hidden="true"
    />
  );
};

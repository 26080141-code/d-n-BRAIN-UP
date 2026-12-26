import React, { useMemo } from 'react';

const COLORS = ['#FACC15', '#6366F1', '#10B981', '#F97316', '#EC4899', '#38BDF8', '#A3E635', '#F43F5E'];

export const Confetti: React.FC<{ active: boolean }> = ({ active }) => {
  const pieces = useMemo(() => {
    if (!active) return [];
    return Array.from({ length: 48 }, (_, i) => ({
      id: i,
      left: `${2 + ((i * 2.13) % 96)}%`,
      color: COLORS[i % COLORS.length],
      delay: `${(i % 9) * 0.06}s`,
      duration: `${1.9 + (i % 5) * 0.28}s`,
      size: i % 3 === 0 ? 11 : i % 3 === 1 ? 8 : 6,
      shape: i % 3,
    }));
  }, [active]);

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="absolute top-0 animate-confetti"
          style={
            {
              left: p.left,
              width: p.size,
              height: p.shape === 0 ? p.size * 1.8 : p.size,
              backgroundColor: p.color,
              borderRadius: p.shape === 1 ? '9999px' : '2px',
              '--fall-delay': p.delay,
              '--fall-duration': p.duration,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};

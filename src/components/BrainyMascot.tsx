import React from 'react';
import { BrainyMood } from '../core/types';

interface BrainyMascotProps {
  mood?: BrainyMood;
  size?: number;
  className?: string;
  animate?: boolean;
}

/**
 * Brainy — playful die-cut white sticker brain mascot matching the reference
 * character style (thick white sticker outline, rounded 3D-feel shading, bold expressions).
 */
export const BrainyMascot: React.FC<BrainyMascotProps> = ({
  mood = 'welcome',
  size = 128,
  className = '',
  animate = true,
}) => {
  const animClass = animate
    ? mood === 'celebrate'
      ? 'animate-brainy-bounce'
      : 'animate-brainy-float'
    : '';

  // Warm lively color gradient shifting softly with mood
  const palettes: Record<BrainyMood, { top: string; bottom: string; rim: string; blush: string }> = {
    welcome: { top: '#FF8FB8', bottom: '#EE5D91', rim: '#FFB6D1', blush: '#FF477E' },
    happy: { top: '#FF97BE', bottom: '#F06292', rim: '#FFC1D8', blush: '#FF477E' },
    wink: { top: '#A78BFA', bottom: '#6366F1', rim: '#DDD6FE', blush: '#FB7185' },
    celebrate: { top: '#FDE047', bottom: '#F97316', rim: '#FEF08A', blush: '#FB7185' },
    encourage: { top: '#6EE7B7', bottom: '#10B981', rim: '#A7F3D0', blush: '#FB7185' },
    think: { top: '#93C5FD', bottom: '#6366F1', rim: '#DBEAFE', blush: '#FB7185' },
  };

  const p = palettes[mood];
  const gradId = `brainy-grad-${mood}`;
  const shadeId = `brainy-shade-${mood}`;

  return (
    <div
      className={`inline-flex items-center justify-center select-none sticker-shadow ${animClass} ${className}`}
      style={{ width: size, height: size }}
      aria-label={`Linh vật Brainy biểu cảm ${mood}`}
    >
      <svg viewBox="0 0 160 156" className="w-full h-full overflow-visible" role="img">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={p.top} />
            <stop offset="100%" stopColor={p.bottom} />
          </linearGradient>
          <radialGradient id={shadeId} cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.45" />
            <stop offset="60%" stopColor="#FFFFFF" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0.18" />
          </radialGradient>
        </defs>

        {/* Celebration sparkles & mini crown behind sticker outline */}
        {mood === 'celebrate' && (
          <g>
            <path
              d="M28 32 L32 42 L42 46 L32 50 L28 60 L24 50 L14 46 L24 42 Z"
              fill="#FACC15"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M132 24 L135 32 L143 35 L135 38 L132 46 L129 38 L121 35 L129 32 Z"
              fill="#38BDF8"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          </g>
        )}

        {/* Outer white die-cut sticker silhouette */}
        <g
          stroke="#FFFFFF"
          strokeWidth="12"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="#FFFFFF"
        >
          {/* Little arms */}
          {mood === 'celebrate' ? (
            <>
              <path d="M36 90 Q16 74 22 54" />
              <path d="M124 90 Q144 74 138 54" />
            </>
          ) : mood === 'welcome' ? (
            <>
              <path d="M34 94 Q16 88 22 68" />
              <path d="M126 94 Q142 102 138 114" />
            </>
          ) : (
            <>
              <path d="M34 96 Q18 102 22 114" />
              <path d="M126 96 Q142 102 138 114" />
            </>
          )}
          {/* Little feet */}
          <path d="M62 126 Q58 138 50 138" />
          <path d="M98 126 Q102 138 110 138" />
          {/* Brain silhouette */}
          <path d="M80 34 C66 20 42 26 38 46 C22 50 18 70 28 84 C20 100 32 122 52 122 C60 130 74 130 80 124 C86 130 100 130 108 122 C128 122 140 100 132 84 C142 70 138 50 122 46 C118 26 94 20 80 34 Z" />
          {/* Crown outline when celebrating */}
          {mood === 'celebrate' && (
            <path d="M60 32 L56 12 L72 22 L80 6 L88 22 L104 12 L100 32 Z" />
          )}
        </g>

        {/* Little dark ink limbs with crisp rounded caps */}
        <g
          fill="none"
          stroke="#1E293B"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {mood === 'celebrate' ? (
            <>
              <path d="M36 90 Q16 74 22 54" />
              <path d="M124 90 Q144 74 138 54" />
            </>
          ) : mood === 'welcome' ? (
            <>
              <path d="M34 94 Q16 88 22 68" />
              <path d="M126 94 Q142 102 138 114" />
            </>
          ) : (
            <>
              <path d="M34 96 Q18 102 22 114" />
              <path d="M126 96 Q142 102 138 114" />
            </>
          )}
          <path d="M62 124 Q58 136 50 136" />
          <path d="M98 124 Q102 136 110 136" />
        </g>

        {/* Cute sneakers matching playful toy aesthetic */}
        <ellipse cx="48" cy="137" rx="8.5" ry="5.5" fill="#0F172A" />
        <ellipse cx="112" cy="137" rx="8.5" ry="5.5" fill="#0F172A" />
        <rect x="44" y="135" width="7" height="2.2" rx="1" fill="#FFFFFF" opacity="0.85" />
        <rect x="108" y="135" width="7" height="2.2" rx="1" fill="#FFFFFF" opacity="0.85" />

        {/* Main plump brain body */}
        <path
          d="M80 34 C66 20 42 26 38 46 C22 50 18 70 28 84 C20 100 32 122 52 122 C60 130 74 130 80 124 C86 130 100 130 108 122 C128 122 140 100 132 84 C142 70 138 50 122 46 C118 26 94 20 80 34 Z"
          fill={`url(#${gradId})`}
          stroke="#1E293B"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Soft 3D shading overlay */}
        <path
          d="M80 34 C66 20 42 26 38 46 C22 50 18 70 28 84 C20 100 32 122 52 122 C60 130 74 130 80 124 C86 130 100 130 108 122 C128 122 140 100 132 84 C142 70 138 50 122 46 C118 26 94 20 80 34 Z"
          fill={`url(#${shadeId})`}
        />

        {/* Minimal playful brain folds */}
        <path
          d="M80 35 L80 54"
          stroke="#1E293B"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.28"
        />
        <path
          d="M46 58 Q56 50 64 58"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.5"
          strokeLinecap="round"
          opacity="0.55"
        />
        <path
          d="M114 58 Q104 50 96 58"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.38"
        />
        <path
          d="M36 86 Q45 84 48 92"
          fill="none"
          stroke="#1E293B"
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity="0.2"
        />
        <path
          d="M124 86 Q115 84 112 92"
          fill="none"
          stroke="#1E293B"
          strokeWidth="2.8"
          strokeLinecap="round"
          opacity="0.2"
        />

        {/* Golden crown when celebrating */}
        {mood === 'celebrate' && (
          <path
            d="M60 32 L56 12 L72 22 L80 6 L88 22 L104 12 L100 32 Z"
            fill="#FACC15"
            stroke="#1E293B"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        )}

        {/* Rosy cheeks */}
        <ellipse cx="48" cy="95" rx="9" ry="5.5" fill={p.blush} opacity="0.45" />
        <ellipse cx="112" cy="95" rx="9" ry="5.5" fill={p.blush} opacity="0.45" />

        {/* Expressive eyes */}
        {mood === 'wink' && (
          <g>
            {/* Left eye: cheerful wink arc */}
            <path
              d="M52 80 Q61 71 70 80"
              fill="none"
              stroke="#0F172A"
              strokeWidth="4.8"
              strokeLinecap="round"
            />
            {/* Right eye: glossy open */}
            <ellipse cx="99" cy="79" rx="7.5" ry="9" fill="#0F172A" />
            <circle cx="96.5" cy="75.5" r="3" fill="#FFFFFF" />
            <circle cx="101.5" cy="81.5" r="1.4" fill="#FFFFFF" opacity="0.8" />
          </g>
        )}

        {mood === 'celebrate' && (
          <g>
            <path
              d="M51 82 Q60 69 69 82"
              fill="none"
              stroke="#0F172A"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M91 82 Q100 69 109 82"
              fill="none"
              stroke="#0F172A"
              strokeWidth="5"
              strokeLinecap="round"
            />
          </g>
        )}

        {mood === 'encourage' && (
          <g>
            {/* Warm slightly tilted eyebrows */}
            <path d="M51 66 Q58 63 65 67" fill="none" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M95 67 Q102 63 109 66" fill="none" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
            <ellipse cx="60" cy="80" rx="6.8" ry="8" fill="#0F172A" />
            <ellipse cx="100" cy="80" rx="6.8" ry="8" fill="#0F172A" />
            <circle cx="57.8" cy="76.8" r="2.7" fill="#FFFFFF" />
            <circle cx="97.8" cy="76.8" r="2.7" fill="#FFFFFF" />
          </g>
        )}

        {mood === 'think' && (
          <g>
            <path d="M51 64 Q59 60 67 64" fill="none" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M94 67 Q102 61 110 62" fill="none" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
            <ellipse cx="62" cy="79" rx="6.8" ry="8" fill="#0F172A" />
            <ellipse cx="102" cy="79" rx="6.8" ry="8" fill="#0F172A" />
            <circle cx="64" cy="75.5" r="2.6" fill="#FFFFFF" />
            <circle cx="104" cy="75.5" r="2.6" fill="#FFFFFF" />
          </g>
        )}

        {(mood === 'welcome' || mood === 'happy') && (
          <g>
            <ellipse cx="60" cy="79" rx="7.2" ry="8.8" fill="#0F172A" />
            <ellipse cx="100" cy="79" rx="7.2" ry="8.8" fill="#0F172A" />
            <circle cx="57.5" cy="75.5" r="3" fill="#FFFFFF" />
            <circle cx="97.5" cy="75.5" r="3" fill="#FFFFFF" />
            <circle cx="62.5" cy="81.5" r="1.4" fill="#FFFFFF" opacity="0.75" />
            <circle cx="102.5" cy="81.5" r="1.4" fill="#FFFFFF" opacity="0.75" />
          </g>
        )}

        {/* Expressive mouth */}
        {mood === 'celebrate' && (
          <g>
            <path
              d="M66 94 Q80 116 94 94 Z"
              fill="#0F172A"
              stroke="#0F172A"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <path d="M72 103 Q80 111 88 103 Q80 99 72 103 Z" fill="#FB7185" />
          </g>
        )}
        {(mood === 'welcome' || mood === 'happy') && (
          <path
            d="M68 95 Q80 109 92 95"
            fill="none"
            stroke="#0F172A"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        )}
        {mood === 'wink' && (
          <path
            d="M70 96 Q82 107 93 93"
            fill="none"
            stroke="#0F172A"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
        )}
        {mood === 'encourage' && (
          <path
            d="M72 99 Q80 105 88 99"
            fill="none"
            stroke="#0F172A"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        )}
        {mood === 'think' && (
          <ellipse cx="83" cy="99" rx="5" ry="3.8" fill="#0F172A" />
        )}
      </svg>
    </div>
  );
};

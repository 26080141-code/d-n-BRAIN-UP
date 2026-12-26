import React from 'react';
import { PillarScores } from '../core/types';

interface RadarChartProps {
  scores: PillarScores;
  baseline?: PillarScores;
}

/**
 * Crisp 3-vertex SVG Radar Chart for Tư duy, Trí nhớ, and Phản xạ.
 * Includes a subtle dashed baseline triangle so progress is instantly clear.
 */
export const RadarChart: React.FC<RadarChartProps> = ({
  scores,
  baseline = { logic: 120, memory: 120, reflex: 120 },
}) => {
  const cx = 140;
  const cy = 132;
  const radius = 84;

  // 3 angles: Top (Logic), Bottom-Right (Memory), Bottom-Left (Reflex)
  const angles = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];

  const pointAt = (value: number, angleIdx: number) => {
    const r = (Math.max(0, Math.min(1000, value)) / 1000) * radius;
    return {
      x: cx + r * Math.cos(angles[angleIdx]),
      y: cy + r * Math.sin(angles[angleIdx]),
    };
  };

  const ringPoints = (level: number) =>
    angles
      .map((a) => {
        const r = level * radius;
        return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
      })
      .join(' ');

  const basePts = [
    pointAt(baseline.logic, 0),
    pointAt(baseline.memory, 1),
    pointAt(baseline.reflex, 2),
  ];

  const valuePts = [
    pointAt(scores.logic, 0),
    pointAt(scores.memory, 1),
    pointAt(scores.reflex, 2),
  ];

  const outerPts = [pointAt(1000, 0), pointAt(1000, 1), pointAt(1000, 2)];

  return (
    <div className="w-full flex flex-col items-center">
      <svg viewBox="0 0 280 245" className="w-full max-w-[280px] h-auto overflow-visible" role="img" aria-label="Biểu đồ Radar 3 trụ cột não bộ">
        {/* Background concentric rings */}
        {[0.25, 0.5, 0.75, 1].map((lvl) => (
          <polygon
            key={lvl}
            points={ringPoints(lvl)}
            fill={lvl === 1 ? 'rgba(99,102,241,0.05)' : 'none'}
            stroke="currentColor"
            strokeOpacity={lvl === 1 ? 0.22 : 0.12}
            strokeWidth="1.4"
            className="text-slate-500 dark:text-slate-400"
          />
        ))}

        {/* Axis lines */}
        {outerPts.map((pt, i) => (
          <line
            key={i}
            x1={cx}
            y1={cy}
            x2={pt.x}
            y2={pt.y}
            stroke="currentColor"
            strokeOpacity={0.14}
            strokeWidth="1.2"
            className="text-slate-500 dark:text-slate-400"
          />
        ))}

        {/* Starting baseline dashed outline */}
        <polygon
          points={basePts.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="rgba(148,163,184,0.12)"
          stroke="#94A3B8"
          strokeWidth="1.6"
          strokeDasharray="4 4"
        />

        {/* Active player score polygon */}
        <polygon
          points={valuePts.map((p) => `${p.x},${p.y}`).join(' ')}
          fill="rgba(99,102,241,0.24)"
          stroke="#6366F1"
          strokeWidth="3"
          strokeLinejoin="round"
          className="transition-all duration-300"
        />

        {/* Vertex dots */}
        <circle cx={valuePts[0].x} cy={valuePts[0].y} r="6" fill="#6366F1" stroke="#FFFFFF" strokeWidth="2.5" />
        <circle cx={valuePts[1].x} cy={valuePts[1].y} r="6" fill="#10B981" stroke="#FFFFFF" strokeWidth="2.5" />
        <circle cx={valuePts[2].x} cy={valuePts[2].y} r="6" fill="#F97316" stroke="#FFFFFF" strokeWidth="2.5" />

        {/* Labels */}
        <g textAnchor="middle">
          <text x={cx} y={24} className="fill-indigo-600 dark:fill-indigo-300 text-[12px] font-bold">
            Tư duy
          </text>
          <text x={cx} y={40} className="fill-slate-800 dark:fill-slate-100 text-[13px] font-extrabold tabular-nums">
            {scores.logic}
          </text>

          <text x={232} y={196} className="fill-emerald-600 dark:fill-emerald-300 text-[12px] font-bold">
            Trí nhớ
          </text>
          <text x={232} y={213} className="fill-slate-800 dark:fill-slate-100 text-[13px] font-extrabold tabular-nums">
            {scores.memory}
          </text>

          <text x={48} y={196} className="fill-orange-600 dark:fill-orange-300 text-[12px] font-bold">
            Phản xạ
          </text>
          <text x={48} y={213} className="fill-slate-800 dark:fill-slate-100 text-[13px] font-extrabold tabular-nums">
            {scores.reflex}
          </text>
        </g>
      </svg>
      <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-1">
        Nét đứt xám: Mốc khởi đầu (120) · Vùng tím: Phong độ hiện tại
      </p>
    </div>
  );
};

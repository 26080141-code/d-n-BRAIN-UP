import React from 'react';
import {
  XQ_HAN_LABELS,
  XQ_VI_LABELS,
  XqBoard,
  XqMove,
  XqPos,
} from './xiangqiRules';
import type { XiangqiLabelMode } from './xiangqiEngine';

export interface XiangqiBoardSVGProps {
  board: XqBoard;
  flipped: boolean;
  labelMode: XiangqiLabelMode;
  selectedPos: XqPos | null;
  legalMoves: XqMove[];
  lastMove: { from: [number, number]; to: [number, number] } | null;
  checkedGeneralPos: XqPos | null;
  hintCoords: [number, number][];
  shake?: boolean;
  onTapIntersection: (r: number, c: number) => void;
}

const COLS = 9;
const ROWS = 10;
const CELL = 40;
const PAD_X = 24;
const PAD_Y = 24;
const BOARD_W = PAD_X * 2 + (COLS - 1) * CELL; // 368
const BOARD_H = PAD_Y * 2 + (ROWS - 1) * CELL; // 408

const MARKER_POSITIONS: [number, number][] = [
  [2, 1], [2, 7],
  [3, 0], [3, 2], [3, 4], [3, 6], [3, 8],
  [6, 0], [6, 2], [6, 4], [6, 6], [6, 8],
  [7, 1], [7, 7],
];

/** Draw classic Xiangqi cross-tick markers around cannon and pawn start points */
function renderCornerTicks(x: number, y: number, col: number, color: string) {
  const gap = 4;
  const len = 7;
  const parts: React.ReactNode[] = [];
  const leftOk = col > 0;
  const rightOk = col < 8;

  if (leftOk) {
    parts.push(
      <path
        key="tl"
        d={`M${x - gap - len},${y - gap} H${x - gap} V${y - gap - len}`}
        fill="none"
        stroke={color}
        strokeWidth={1.3}
      />,
      <path
        key="bl"
        d={`M${x - gap - len},${y + gap} H${x - gap} V${y + gap + len}`}
        fill="none"
        stroke={color}
        strokeWidth={1.3}
      />
    );
  }
  if (rightOk) {
    parts.push(
      <path
        key="tr"
        d={`M${x + gap + len},${y - gap} H${x + gap} V${y - gap - len}`}
        fill="none"
        stroke={color}
        strokeWidth={1.3}
      />,
      <path
        key="br"
        d={`M${x + gap + len},${y + gap} H${x + gap} V${y + gap + len}`}
        fill="none"
        stroke={color}
        strokeWidth={1.3}
      />
    );
  }
  return parts;
}

export const XiangqiBoardSVG: React.FC<XiangqiBoardSVGProps> = ({
  board,
  flipped,
  labelMode,
  selectedPos,
  legalMoves,
  lastMove,
  checkedGeneralPos,
  hintCoords,
  shake = false,
  onTapIntersection,
}) => {
  const toScreen = (r: number, c: number) => {
    const dr = flipped ? 9 - r : r;
    const dc = flipped ? 8 - c : c;
    return { x: PAD_X + dc * CELL, y: PAD_Y + dr * CELL };
  };

  return (
    <div
      className={`relative w-full max-w-[360px] mx-auto rounded-2xl overflow-hidden border-[3px] border-[#B48A5A]/70 dark:border-[#78634B] shadow-lg bg-[#FDF3E1] dark:bg-[#26201A] select-none ${
        shake ? 'animate-shake' : ''
      }`}
    >
      <svg
        viewBox={`0 0 ${BOARD_W} ${BOARD_H}`}
        className="block w-full h-auto"
        style={{ touchAction: 'manipulation' }}
      >
        {/* Outer Decorative Border */}
        <rect
          x={PAD_X - 6}
          y={PAD_Y - 6}
          width={(COLS - 1) * CELL + 12}
          height={(ROWS - 1) * CELL + 12}
          fill="none"
          className="stroke-[#B48A5A] dark:stroke-[#78634B]"
          strokeWidth={2.2}
        />

        {/* 10 Horizontal Lines */}
        {Array.from({ length: ROWS }).map((_, r) => (
          <line
            key={`h-${r}`}
            x1={PAD_X}
            y1={PAD_Y + r * CELL}
            x2={PAD_X + (COLS - 1) * CELL}
            y2={PAD_Y + r * CELL}
            className="stroke-[#B48A5A] dark:stroke-[#78634B]"
            strokeWidth={1.3}
          />
        ))}

        {/* 9 Vertical Lines (middle 7 split cleanly by the River) */}
        {Array.from({ length: COLS }).map((_, c) => {
          const x = PAD_X + c * CELL;
          if (c === 0 || c === 8) {
            return (
              <line
                key={`v-${c}`}
                x1={x}
                y1={PAD_Y}
                x2={x}
                y2={PAD_Y + 9 * CELL}
                className="stroke-[#B48A5A] dark:stroke-[#78634B]"
                strokeWidth={1.3}
              />
            );
          }
          return (
            <g key={`v-${c}`}>
              <line
                x1={x}
                y1={PAD_Y}
                x2={x}
                y2={PAD_Y + 4 * CELL}
                className="stroke-[#B48A5A] dark:stroke-[#78634B]"
                strokeWidth={1.3}
              />
              <line
                x1={x}
                y1={PAD_Y + 5 * CELL}
                x2={x}
                y2={PAD_Y + 9 * CELL}
                className="stroke-[#B48A5A] dark:stroke-[#78634B]"
                strokeWidth={1.3}
              />
            </g>
          );
        })}

        {/* Palace X Diagonals */}
        <g className="stroke-[#B48A5A] dark:stroke-[#78634B]" strokeWidth={1.3}>
          <line x1={PAD_X + 3 * CELL} y1={PAD_Y} x2={PAD_X + 5 * CELL} y2={PAD_Y + 2 * CELL} />
          <line x1={PAD_X + 5 * CELL} y1={PAD_Y} x2={PAD_X + 3 * CELL} y2={PAD_Y + 2 * CELL} />
          <line x1={PAD_X + 3 * CELL} y1={PAD_Y + 7 * CELL} x2={PAD_X + 5 * CELL} y2={PAD_Y + 9 * CELL} />
          <line x1={PAD_X + 5 * CELL} y1={PAD_Y + 7 * CELL} x2={PAD_X + 3 * CELL} y2={PAD_Y + 9 * CELL} />
        </g>

        {/* Cannon & Pawn Crosshair Markers */}
        <g className="opacity-75">
          {MARKER_POSITIONS.map(([r, c]) => (
            <g key={`mk-${r}-${c}`}>
              {renderCornerTicks(PAD_X + c * CELL, PAD_Y + r * CELL, c, '#B48A5A')}
            </g>
          ))}
        </g>

        {/* River Label: Sở Hà — Hán Giới */}
        <text
          x={PAD_X + 2 * CELL}
          y={PAD_Y + 4.5 * CELL + 5}
          textAnchor="middle"
          className="fill-[#9C7041] dark:fill-[#A89175] font-bold text-[13px] select-none"
        >
          Sở Hà
        </text>
        <text
          x={PAD_X + 6 * CELL}
          y={PAD_Y + 4.5 * CELL + 5}
          textAnchor="middle"
          className="fill-[#9C7041] dark:fill-[#A89175] font-bold text-[13px] select-none"
        >
          Hán Giới
        </text>

        {/* Last Move Corner Brackets */}
        {lastMove &&
          [lastMove.from, lastMove.to].map(([mr, mc], idx) => {
            const { x, y } = toScreen(mr, mc);
            const s = 17;
            const l = 5;
            return (
              <g key={`lm-${idx}`} stroke="#F59E0B" strokeWidth={2.4} fill="none">
                <path d={`M${x - s},${y - s + l} V${y - s} H${x - s + l}`} />
                <path d={`M${x + s - l},${y - s} H${x + s} V${y - s + l}`} />
                <path d={`M${x - s},${y + s - l} V${y + s} H${x - s + l}`} />
                <path d={`M${x + s - l},${y + s} H${x + s} V${y + s - l}`} />
              </g>
            );
          })}

        {/* Hint Highlight Rings */}
        {hintCoords.map(([hr, hc], idx) => {
          const { x, y } = toScreen(hr, hc);
          return (
            <circle
              key={`hint-${idx}`}
              cx={x}
              cy={y}
              r={19}
              fill="none"
              stroke="#10B981"
              strokeWidth={3}
              strokeDasharray="4 2"
              className="animate-pulse"
            />
          );
        })}

        {/* Pieces Layer positioned EXACTLY at grid intersections */}
        {Array.from({ length: ROWS }).map((_, r) =>
          Array.from({ length: COLS }).map((__, c) => {
            const piece = board[r][c];
            if (!piece) return null;
            const { x, y } = toScreen(r, c);
            const isSelected = selectedPos?.r === r && selectedPos?.c === c;
            const isChecked =
              checkedGeneralPos?.r === r && checkedGeneralPos?.c === c;
            const isRed = piece.color === 'w';
            const label =
              labelMode === 'han'
                ? XQ_HAN_LABELS[piece.color][piece.type]
                : XQ_VI_LABELS[piece.type];
            const isLongVi = labelMode === 'vi' && label.length >= 5;

            return (
              <g
                key={`pc-${r}-${c}`}
                transform={`translate(${x}, ${y}) scale(${isSelected ? 1.12 : 1})`}
                className="transition-transform duration-100 pointer-events-none"
              >
                {/* Drop Shadow */}
                <circle cx={0} cy={2.4} r={16.5} fill="rgba(15,23,42,0.28)" />
                {/* 3D Wooden Disc Rim */}
                <circle
                  cx={0}
                  cy={0}
                  r={16.5}
                  className={
                    isChecked
                      ? 'fill-rose-200 stroke-rose-600'
                      : isSelected
                      ? 'fill-amber-100 stroke-[#6366F1]'
                      : 'fill-[#FFF8EB] dark:fill-[#F1E5D1] stroke-[#9C7041] dark:stroke-[#A89175]'
                  }
                  strokeWidth={isSelected || isChecked ? 2.6 : 1.8}
                />
                {/* Inner Engraved Ring */}
                <circle
                  cx={0}
                  cy={0}
                  r={13.5}
                  fill="none"
                  stroke={isRed ? '#DC2626' : '#0F766E'}
                  strokeWidth={1.1}
                  opacity={0.75}
                />
                {/* Han or Crisp Vietnamese Typography */}
                <text
                  x={0}
                  y={labelMode === 'han' ? 6 : 3.5}
                  textAnchor="middle"
                  fill={isRed ? '#DC2626' : '#1E293B'}
                  style={{
                    fontFamily: '"Be Vietnam Pro", sans-serif',
                    fontWeight: 800,
                    fontSize: labelMode === 'han' ? 17 : isLongVi ? 6.8 : 8.5,
                    letterSpacing: labelMode === 'vi' ? '-0.2px' : '0px',
                  }}
                >
                  {label}
                </text>
              </g>
            );
          })
        )}

        {/* Legal Move Indicators (Empty dot / Capture Ring) */}
        {legalMoves.map((m, i) => {
          const { x, y } = toScreen(m.to[0], m.to[1]);
          const isCapture = Boolean(board[m.to[0]][m.to[1]]);
          if (isCapture) {
            return (
              <circle
                key={`mv-${i}`}
                cx={x}
                cy={y}
                r={18}
                fill="none"
                stroke="#EF4444"
                strokeWidth={3}
                className="pointer-events-none"
              />
            );
          }
          return (
            <circle
              key={`mv-${i}`}
              cx={x}
              cy={y}
              r={5.5}
              fill="#6366F1"
              opacity={0.82}
              className="pointer-events-none"
            />
          );
        })}

        {/* Invisible Generous Hit Targets at every 10x9 intersection */}
        {Array.from({ length: ROWS }).map((_, r) =>
          Array.from({ length: COLS }).map((__, c) => {
            const { x, y } = toScreen(r, c);
            return (
              <rect
                key={`hit-${r}-${c}`}
                x={x - CELL / 2}
                y={y - CELL / 2}
                width={CELL}
                height={CELL}
                fill="transparent"
                className="cursor-pointer"
                onClick={() => onTapIntersection(r, c)}
              />
            );
          })
        )}
      </svg>
    </div>
  );
};

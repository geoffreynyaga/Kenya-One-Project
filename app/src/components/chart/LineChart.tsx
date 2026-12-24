import type { ReactNode } from "react";

import tokens from "../../design-tokens";
import { niceStep } from "./niceStep";

const { colors } = tokens;
const VIEW = { width: 1000, height: 590 };
const PLOT = { left: 80, right: 860, top: 50, bottom: 520 };
const LABEL_GAP = 20;

export type Point = readonly [x: number, y: number];

export interface Series {
  label: string;
  points: readonly Point[];
  /** The design's own line, drawn heavier and in ink. */
  main?: boolean;
  dash?: string;
  color?: string;
}

export interface Scale {
  x: (value: number) => number;
  y: (value: number) => number;
}

function ticks([low, high]: Point, count: number): number[] {
  const step = niceStep((high - low) / count);
  const first = Math.ceil(low / step - 1e-9);
  const last = Math.floor(high / step + 1e-9);
  // Multiplying whole steps avoids the drift of repeated addition.
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) =>
    Number(((first + i) * step).toPrecision(12))
  );
}

/** Rounds a range outward to whole ticks. */
export function niceDomain(low: number, high: number, count = 6): Point {
  const step = niceStep((high - low || Math.abs(high) || 1) / count);
  return [
    Number((Math.floor(low / step) * step).toPrecision(12)),
    Number((Math.ceil(high / step) * step).toPrecision(12)),
  ];
}

const figure = (value: number) =>
  value.toLocaleString("en-US", { maximumFractionDigits: 4 }).replace("-", "−");

/** Moves labels that would overlap apart, keeping their order. */
function spread(positions: number[]): number[] {
  const order = positions
    .map((y, index) => ({ y, index }))
    .sort((a, b) => a.y - b.y);
  order.forEach((item, i) => {
    if (i) item.y = Math.max(item.y, order[i - 1].y + LABEL_GAP);
  });
  const placed = [...positions];
  order.forEach(({ y, index }) => (placed[index] = y));
  return placed;
}

/** A line chart whose lines are named at their ends instead of in a legend. */
export function LineChart({
  label,
  x,
  y,
  xLabel,
  yLabel,
  series,
  limit,
  point,
  ground = colors.studio.canvas,
  behind,
  children,
}: {
  /** What the chart shows, as a sentence that states the result. */
  label: string;
  x: Point;
  y: Point;
  xLabel: string;
  yLabel: string;
  series: readonly Series[];
  /** A value the design may not pass, with the far side of it shaded. */
  limit?: { x: number; label: string; note?: string; below?: boolean };
  point?: { at: Point; label: string; below?: boolean };
  /** The colour behind the chart, for the ring round the design point. */
  ground?: string;
  behind?: (scale: Scale) => ReactNode;
  children?: (scale: Scale) => ReactNode;
}) {
  const scale: Scale = {
    x: (value) =>
      PLOT.left +
      ((value - x[0]) / (x[1] - x[0])) * (PLOT.right - PLOT.left),
    y: (value) =>
      PLOT.bottom -
      ((value - y[0]) / (y[1] - y[0])) * (PLOT.bottom - PLOT.top),
  };
  const lines = series
    .map((line) => ({
      ...line,
      points: line.points.filter((at) => at.every(Number.isFinite)),
    }))
    .filter((line) => line.points.length > 1);
  const ends = spread(
    lines.map(({ points }) => {
      const inside = points.filter(([at]) => at <= x[1]);
      const last = inside[inside.length - 1] ?? points[0];
      return Math.min(PLOT.bottom, Math.max(PLOT.top, scale.y(last[1])));
    })
  );
  const limitX = limit ? scale.x(limit.x) : 0;
  const limitShown = limit && limit.x > x[0] && limit.x < x[1];
  const limitLeft = limitX > PLOT.right - 220;
  const pointLeft = point ? scale.x(point.at[0]) > 320 : false;

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
        role="img"
        aria-label={label}
        className="block w-full min-w-[640px] fill-ink-muted text-[15px]"
      >
        {limitShown ? (
          <rect
            x={limit.below ? PLOT.left : limitX}
            y={PLOT.top}
            width={limit.below ? limitX - PLOT.left : PLOT.right - limitX}
            height={PLOT.bottom - PLOT.top}
            fill={colors.accent.wash}
          />
        ) : null}
        {ticks(y, 5).map((value) => (
          <g key={value}>
            <path
              d={`M${PLOT.left} ${scale.y(value)}H${PLOT.right}`}
              stroke={colors.studio.rule}
            />
            <text x={PLOT.left - 12} y={scale.y(value) + 5} textAnchor="end">
              {figure(value)}
            </text>
          </g>
        ))}
        <path
          d={`M${PLOT.left} ${PLOT.bottom}H${PLOT.right}`}
          stroke={colors.ink.faint}
        />
        {ticks(x, 6).map((value) => (
          <text
            key={value}
            x={scale.x(value)}
            y={PLOT.bottom + 24}
            textAnchor="middle"
          >
            {figure(value)}
          </text>
        ))}
        <text x={PLOT.left} y={28}>
          {yLabel}
        </text>
        <text
          x={(PLOT.left + PLOT.right) / 2}
          y={PLOT.bottom + 54}
          textAnchor="middle"
        >
          {xLabel}
        </text>
        {behind?.(scale)}
        {/* A nested svg clips its content to the plot. */}
        <svg
          x={PLOT.left}
          y={PLOT.top}
          width={PLOT.right - PLOT.left}
          height={PLOT.bottom - PLOT.top}
          viewBox={`${PLOT.left} ${PLOT.top} ${PLOT.right - PLOT.left} ${PLOT.bottom - PLOT.top}`}
        >
          {[...lines]
            .sort((a, b) => Number(a.main ?? false) - Number(b.main ?? false))
            .map(({ label: name, points, main, dash, color }) => (
              <polyline
                key={name}
                points={points
                  .map(([px, py]) => `${scale.x(px)},${scale.y(py)}`)
                  .join(" ")}
                fill="none"
                stroke={color ?? (main ? colors.ink.DEFAULT : colors.ink.muted)}
                strokeWidth={main ? 3 : 2}
                strokeDasharray={dash}
              />
            ))}
        </svg>
        {lines.map(({ label: name, main, color }, i) => (
          <text
            key={name}
            x={PLOT.right + 12}
            y={ends[i] + 5}
            fill={color ?? (main ? colors.ink.DEFAULT : colors.ink.muted)}
            fontWeight={600}
          >
            {name}
          </text>
        ))}
        {limitShown ? (
          <g
            fill={colors.accent.dark}
            textAnchor={limitLeft ? "end" : "start"}
          >
            <path
              d={`M${limitX} ${PLOT.top}V${PLOT.bottom}`}
              stroke={colors.accent.DEFAULT}
              strokeWidth={2}
              strokeDasharray="7 5"
            />
            <text
              x={limitX + (limitLeft ? -12 : 12)}
              y={PLOT.top + 24}
              fontWeight={600}
            >
              {limit.label}
            </text>
            {limit.note ? (
              <text x={limitX + (limitLeft ? -12 : 12)} y={PLOT.top + 44}>
                {limit.note}
              </text>
            ) : null}
          </g>
        ) : null}
        {children?.(scale)}
        {point ? (
          <g fill={colors.ink.DEFAULT}>
            <circle
              cx={scale.x(point.at[0])}
              cy={scale.y(point.at[1])}
              r={8}
              stroke={ground}
              strokeWidth={3}
            />
            <text
              x={scale.x(point.at[0]) + (pointLeft ? -16 : 16)}
              y={scale.y(point.at[1]) + (point.below ? 30 : -14)}
              textAnchor={pointLeft ? "end" : "start"}
              fontWeight={600}
            >
              {point.label}
            </text>
          </g>
        ) : null}
      </svg>
    </div>
  );
}

import type { MouseEvent, ReactNode } from "react";
import type { Data, Layout } from "plotly.js";
import Plotly from "plotly.js-basic-dist";
import createPlotlyComponent from "react-plotly.js/factory";

import tokens from "../../design-tokens";

type Annotation = Partial<NonNullable<Layout["annotations"]>[number]>;

const { colors } = tokens;
const FONT = tokens.fontFamily.sans.join(", ");
const LABEL_GAP = 18;
const TOP = 34;
const BOTTOM = 48;

export const Plot = createPlotlyComponent(Plotly);

export const PLOT_CONFIG = { displayModeBar: false, responsive: true };

/** The look every Plotly figure shares. The figure adds its own scales. */
export const PLOT_BASE = {
  autosize: true,
  showlegend: false,
  paper_bgcolor: "transparent",
  plot_bgcolor: "transparent",
  font: { family: FONT, size: 13, color: colors.ink.muted },
  hoverlabel: {
    font: { family: FONT, size: 13, color: "#ffffff" },
    bgcolor: colors.ink.DEFAULT,
    bordercolor: colors.ink.DEFAULT,
  },
} satisfies Partial<Layout>;

export const PLOT_AXIS = {
  gridcolor: colors.studio.rule,
  zerolinecolor: colors.ink.faint,
  linecolor: colors.ink.faint,
  ticks: "" as const,
  tickmode: "auto" as const,
  separatethousands: true,
  exponentformat: "none" as const,
  fixedrange: true,
};

export interface ChartLine {
  name: string;
  x: number[];
  y: number[];
  /** The design's own line, drawn heavier and in ink. */
  main?: boolean;
  /** A value the design may not pass. */
  limit?: boolean;
  dash?: "dash" | "dot" | "dashdot";
  /** Marks a value across the chart rather than a curve. */
  marker?: boolean;
  /** Reads against the scale on the right. */
  right?: boolean;
}

export interface ChartPoint {
  name: string;
  x: number;
  y: number;
  /** The design's own point, filled in. */
  main?: boolean;
  /** Past a limit. */
  over?: boolean;
  /** Names the point below and to its right, clear of a line on its left. */
  nameRight?: boolean;
  /** Names the point on its right, clear of a falling curve. */
  after?: boolean;
}

const lineColor = ({ main, limit }: ChartLine) => {
  if (limit) return colors.accent.DEFAULT;
  return main ? colors.ink.DEFAULT : colors.ink.muted;
};

const pointColor = ({ over }: ChartPoint) =>
  over ? colors.accent.DEFAULT : colors.ink.DEFAULT;

const extent = (values: number[]): [number, number] => {
  const real = values.filter(Number.isFinite);
  const low = Math.min(...real);
  const high = Math.max(...real);
  const room = (high - low || Math.abs(high) || 1) * 0.06;
  // A scale that starts at zero stays there.
  return [low === 0 ? 0 : low - room, high + room];
};

/** Moves labels that would overlap apart, in order and above the axis. */
const spaced = (labels: { line: ChartLine; at: number }[], bottom: number) => {
  const placed = labels
    .map(({ line, at }) => ({ line, at, placed: at }))
    .sort((a, b) => a.at - b.at);
  for (let i = 1; i < placed.length; i += 1)
    placed[i].placed = Math.max(placed[i].at, placed[i - 1].placed + LABEL_GAP);
  for (let i = placed.length - 1, room = bottom; i >= 0; i -= 1) {
    placed[i].placed = Math.min(placed[i].placed, room);
    room = placed[i].placed - LABEL_GAP;
  }
  return placed;
};

/** Lines named at their ends, on scales that fit them. */
export function SheetChart({
  label,
  x,
  y,
  right,
  lines,
  points = [],
  area,
  onPick,
  height = 320,
}: {
  /** What the chart shows, as a sentence. */
  label: string;
  /** Axis titles, with their units. */
  x: string;
  y: string;
  right?: string;
  lines: ChartLine[];
  points?: ChartPoint[];
  /** The outline of everything the lines allow. */
  area?: { x: number; y: number }[];
  /** Called with the values under the pointer. */
  onPick?: (x: number, y: number) => void;
  height?: number;
}) {
  const drawn = lines.filter(({ x: at }) => at.length > 1);
  const left = extent([
    ...drawn.filter((l) => !l.right).flatMap((l) => l.y),
    ...points.map((point) => point.y),
  ]);
  const other = extent(drawn.filter((l) => l.right).flatMap((l) => l.y));
  const across = extent([
    ...drawn.flatMap((line) => line.x),
    ...points.map((point) => point.x),
  ]);
  const plotHeight = height - TOP - BOTTOM;
  const isUpright = (line: ChartLine) =>
    line.x[0] === line.x[line.x.length - 1];
  // Room above the curves for the names of the upright lines.
  const uprightCount = drawn.filter(isUpright).length;
  const shelf = (uprightCount + (right && uprightCount ? 1 : 0)) * LABEL_GAP;
  for (const range of [left, other])
    range[1] += ((range[1] - range[0]) * shelf) / (plotHeight - shelf);
  // With a scale on each side, the name of a falling line goes under its end.
  if (right)
    for (const range of [left, other])
      if (range[0] !== 0) range[0] -= (range[1] - range[0]) * 0.08;
  const pixels = (line: ChartLine) => {
    const [low, high] = line.right ? other : left;
    return plotHeight * (1 - (line.y[line.y.length - 1] - low) / (high - low));
  };

  const ends = spaced(
    drawn
      .filter((line) => !isUpright(line))
      .map((line) => ({ line, at: pixels(line) })),
    plotHeight - LABEL_GAP / 2
  );
  const names: Annotation[] = ends.map(({ line, at, placed }) => {
    const before = line.y[Math.floor(line.y.length * 0.8)];
    const falls = line.y[line.y.length - 1] < before;
    return {
      text: line.name,
      x: line.x[line.x.length - 1],
      y: line.y[line.y.length - 1],
      // The library types this as the pattern it must match.
      yref: (line.right ? "y2" : "y") as Annotation["yref"],
      xanchor: right ? "right" : "left",
      xshift: right ? -4 : 8,
      yshift: right ? (falls ? -12 : 12) : at - placed,
      showarrow: false,
      bgcolor: right ? undefined : colors.studio.canvas,
      font: { color: line.limit ? colors.accent.dark : lineColor(line) },
    };
  });
  const edge = across[0] + 0.8 * (across[1] - across[0]);
  const uprights: Annotation[] = drawn
    .filter(isUpright)
    .map((line, i) => ({
      text: line.name,
      x: line.x[0],
      y: 1,
      yref: "paper",
      xanchor: line.x[0] > edge ? "right" : "left",
      yanchor: "top",
      xshift: line.x[0] > edge ? -6 : 6,
      yshift: -i * LABEL_GAP,
      showarrow: false,
      bgcolor: colors.studio.canvas,
      font: { color: line.limit ? colors.accent.dark : colors.ink.muted },
    }));
  const longest = Math.max(0, ...ends.map(({ line }) => line.name.length));
  const margin = { l: 64, r: right ? 64 : 16 + longest * 7.2, t: TOP, b: BOTTOM };

  const pick = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const at = (event.clientX - box.left - margin.l) / (box.width - margin.l - margin.r);
    const up = 1 - (event.clientY - box.top - margin.t) / plotHeight;
    if (at < 0 || at > 1 || up < 0 || up > 1) return;
    onPick?.(
      across[0] + at * (across[1] - across[0]),
      left[0] + up * (left[1] - left[0])
    );
  };

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- the entries take the same values
    <div
      role="img"
      aria-label={label}
      className={onPick ? "[&_.nsewdrag]:!cursor-pointer" : undefined}
      onClick={onPick && pick}
    >
      <Plot
        config={PLOT_CONFIG}
        data={[
          ...(area?.length
            ? [
                {
                  x: area.map((corner) => corner.x),
                  y: area.map((corner) => corner.y),
                  mode: "lines",
                  fill: "toself",
                  fillcolor: colors.studio.panel,
                  line: { width: 0 },
                  hoverinfo: "skip",
                } satisfies Data,
              ]
            : []),
          ...drawn.map(
            (line): Data => ({
              x: line.x,
              y: line.y,
              name: line.name,
              mode: "lines",
              yaxis: line.right ? "y2" : "y",
              line: {
                color: line.marker ? colors.ink.faint : lineColor(line),
                width: line.main ? 2.5 : line.marker ? 1 : 2,
                dash: line.limit ? "dash" : (line.dash ?? "solid"),
              },
            })
          ),
          ...points.map(
            (point): Data => ({
              x: [point.x],
              y: [point.y],
              name: point.name,
              mode: "markers",
              marker: {
                size: 11,
                color: point.main ? pointColor(point) : colors.studio.panel,
                line: { color: pointColor(point), width: 2 },
              },
            })
          ),
        ]}
        layout={{
          ...PLOT_BASE,
          height,
          margin,
          xaxis: { ...PLOT_AXIS, title: { text: x, font: { size: 13 } }, range: across, showgrid: false },
          yaxis: { ...PLOT_AXIS, range: left },
          ...(right
            ? {
                yaxis2: {
                  ...PLOT_AXIS,
                  range: other,
                  overlaying: "y" as const,
                  side: "right" as const,
                  showgrid: false,
                },
              }
            : {}),
          annotations: [
            axisName(y, "left"),
            ...(right ? [axisName(right, "right")] : []),
            ...names,
            ...uprights,
            ...points.map(
              (point): Annotation => ({
                text: point.name,
                x: point.x,
                y: point.y,
                xanchor: point.nameRight || point.after ? "left" : "right",
                xshift: point.nameRight || point.after ? 10 : -10,
                bgcolor: point.after ? colors.studio.canvas : undefined,
                yshift: point.main && !point.nameRight ? 12 : -12,
                showarrow: false,
                font: { color: point.over ? colors.accent.dark : colors.ink.DEFAULT },
              })
            ),
          ],
        }}
        style={{ width: "100%", height }}
        useResizeHandler
      />
    </div>
  );
}

/** An upright axis title set flat above its axis. */
export const axisName = (
  text: string,
  side: "left" | "right"
): Annotation => ({
  text,
  xref: "paper",
  yref: "paper",
  x: side === "left" ? 0 : 1,
  y: 1,
  xanchor: side,
  yanchor: "bottom",
  xshift: side === "left" ? -44 : 44,
  yshift: 10,
  showarrow: false,
});

/** The text alternative of a figure drawn by hand on `Plot`. */
export function PlotImage({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div role="img" aria-label={label}>
      {children}
    </div>
  );
}

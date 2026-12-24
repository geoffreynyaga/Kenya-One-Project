/*
 * An aircraft from the side, in meters, nose to the left. The wing's quarter
 * chord is at x = 0 and the fuselage centerline there is at y = 0.
 */
import { LINE } from "../../components/chart/Drawing";

export interface SurfaceShape {
  /** Mean chord, m. */
  chord: number;
  /** Tip chord over root chord. */
  taper: number;
  /** Sweep of the quarter chord line, degrees. */
  sweepDeg: number;
}

/** Leading and trailing edge at a station, with the quarter mean chord at `quarter`. */
export function surfaceEdges(
  { chord, taper, sweepDeg }: SurfaceShape,
  reach: number,
  quarter: number
) {
  const root = (2 * chord) / (1 + taper);
  const meanStation = (reach * (1 + 2 * taper)) / (3 * (1 + taper));
  const slope = Math.tan((sweepDeg * Math.PI) / 180);
  return (station: number): [leading: number, trailing: number] => {
    const local = root * (1 - ((1 - taper) * station) / reach);
    const leading = quarter + (station - meanStation) * slope - local / 4;
    return [leading, leading + local];
  };
}

/** A surface seen edge on. */
export const sectionPath = (leading: number, chord: number, thickness: number) =>
  `M ${leading},0 c 0,${-0.75 * thickness} ${chord * 0.45},${-0.65 * thickness} ${chord},0 c ${-chord * 0.55},${0.65 * thickness} ${-chord},${0.75 * thickness} ${-chord},0 Z`;

/** The nose takes up at most this many radii. The rest ahead of the wing is a cylinder. */
export const noseLength = (nose: number, radius: number) =>
  Math.min(nose, 5 * radius);

/** A bend from level to the slope of the tail cone, in place of a corner at the wing. */
export function coneBend(
  front: number,
  arm: number,
  from: number,
  to: number
) {
  const run = Math.min(front * 0.15, arm * 0.25);
  const onCone = from + ((to - from) * run) / arm;
  return {
    aft: `L ${-run},${from} Q 0,${from} ${run},${onCone}`,
    forward: `L ${run},${onCone} Q 0,${from} ${-run},${from}`,
  };
}

/** Heights the outline puts its parts at, m. Up is negative. */
export function sideHeights(rootRadius: number, tipRadius: number) {
  const tail = -Math.max(rootRadius - tipRadius, 0) / 2;
  return { wing: rootRadius * 0.55, tail, finRoot: tail - tipRadius };
}

export interface AircraftSideProps {
  /** Nose to the wing's quarter chord, m. */
  nose: number;
  /** Wing's quarter chord to the tail's, m. */
  arm: number;
  /** Wing's quarter chord to the end of the fuselage, m. */
  end: number;
  /** Half the fuselage depth at the wing and at the tail, m. */
  rootRadius: number;
  tipRadius: number;
  wingChord: number;
  wingThicknessRatio: number;
  tailplaneChord: number;
  fin: SurfaceShape & { span: number };
}

export function AircraftSide({
  nose,
  arm,
  end,
  rootRadius: r,
  tipRadius,
  wingChord,
  wingThicknessRatio,
  tailplaneChord,
  fin,
}: AircraftSideProps) {
  const heights = sideHeights(r, tipRadius);
  const front = noseLength(nose, r);
  const at = (share: number) => -nose + front * share;
  const belly = heights.tail + tipRadius;

  const [rootLeading, rootTrailing] = surfaceEdges(fin, fin.span, arm)(0);
  const [tipLeading, tipTrailing] = surfaceEdges(fin, fin.span, arm)(fin.span);
  const finTip = heights.finRoot - fin.span;

  const fuselage = [
    `M ${at(0)},${r * 0.2}`,
    `C ${at(0)},${-r * 0.2} ${at(0.15)},${-r * 0.4} ${at(0.42)},${-r * 0.48}`,
    `C ${at(0.55)},${-r * 0.85} ${at(0.65)},${-r} ${at(0.85)},${-r}`,
    `${coneBend(front, arm, -r, heights.finRoot).aft} L ${arm},${heights.finRoot} L ${end},${heights.finRoot}`,
    `Q ${end},${belly} ${arm},${belly} ${coneBend(front, arm, r, belly).forward} L ${at(0.75)},${r}`,
    `C ${at(0.3)},${r} ${at(0)},${r * 0.8} ${at(0)},${r * 0.2} Z`,
  ].join(" ");

  const pane = r * 1.1;
  const pitch = r * 1.4;
  const windows = Array.from(
    { length: 1 + Math.floor((nose - front) / pitch) },
    (_, index) => r * 0.2 - index * pitch
  );

  return (
    <>
      <path
        {...LINE}
        className="fill-studio-panel text-ink"
        d={`M ${rootLeading},${heights.finRoot} L ${tipLeading},${finTip} H ${tipTrailing} L ${rootTrailing},${heights.finRoot} Z`}
        strokeLinejoin="round"
        strokeWidth="2.25"
      />
      <path
        {...LINE}
        className="fill-studio-canvas text-ink-muted"
        d={fuselage}
        strokeLinejoin="round"
        strokeWidth="1.25"
      />
      <path
        className="fill-studio-rule"
        d={`M ${at(0.5)},${-r * 0.5} C ${at(0.58)},${-r * 0.78} ${at(0.66)},${-r * 0.84} ${at(0.8)},${-r * 0.84} H ${at(0.93)} V ${-r * 0.35} H ${at(0.6)} Z`}
      />
      {windows.map((x) => (
        <rect
          key={x}
          className="fill-studio-rule"
          height={r * 0.49}
          rx={r * 0.12}
          width={pane}
          x={x}
          y={-r * 0.84}
        />
      ))}
      <path
        {...LINE}
        className="fill-studio-canvas text-ink-muted"
        d={sectionPath(-wingChord / 4, wingChord, wingChord * wingThicknessRatio)}
        strokeWidth="1.25"
        transform={`translate(0 ${heights.wing})`}
      />
      <path
        {...LINE}
        className="fill-studio-panel text-ink"
        d={sectionPath(arm - tailplaneChord / 4, tailplaneChord, tailplaneChord * 0.1)}
        strokeWidth="2.25"
        transform={`translate(0 ${heights.tail})`}
      />
    </>
  );
}

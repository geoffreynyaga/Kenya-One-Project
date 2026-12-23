/**
 * Geometry of straight-edged lifting surfaces and a body.
 *
 * Axes: x runs aft from the wing root leading edge, y runs out along the
 * right half-span, and z runs up. Lengths are metres and areas square metres.
 * Span is measured flat, so dihedral tilts a panel without shortening its
 * plan view.
 */

/** A chord along the flight direction, `x` being its leading edge. */
export interface Station {
  y: number;
  x: number;
  chord: number;
}

const DEGREES = Math.PI / 180;

/** Leading-edge stations from root to tip, for panels swept in degrees. */
export function stationsOf(
  root: { x: number; chord: number },
  panels: { y: number; chord: number; sweepDeg: number }[]
): Station[] {
  const stations: Station[] = [{ y: 0, ...root }];
  panels.forEach(({ y, chord, sweepDeg }) => {
    const inner = stations[stations.length - 1];
    stations.push({
      y,
      chord,
      x: inner.x + (y - inner.y) * Math.tan(sweepDeg * DEGREES),
    });
  });
  return stations;
}

/** Sums `part` over the panels lying outboard of `fromY`. */
function overPanels(
  stations: Station[],
  fromY: number,
  part: (inner: Station, outer: Station, width: number) => number
): number {
  let total = 0;
  for (let index = 1; index < stations.length; index += 1) {
    const inner = stations[index - 1];
    const outer = stations[index];
    if (outer.y > fromY) {
      const share = Math.max(0, (fromY - inner.y) / (outer.y - inner.y));
      const cut = {
        y: Math.max(inner.y, fromY),
        x: inner.x + share * (outer.x - inner.x),
        chord: inner.chord + share * (outer.chord - inner.chord),
      };
      total += part(cut, outer, outer.y - cut.y);
    }
  }
  return total;
}

/** Plan area of one side, outboard of `fromY`. Exact for straight edges. */
export const sideArea = (stations: Station[], fromY = 0): number =>
  overPanels(
    stations,
    fromY,
    (inner, outer, width) => ((inner.chord + outer.chord) / 2) * width
  );

/**
 * Mean aerodynamic chord and its leading edge, from the exact integrals of
 * c² and c·x over each straight panel divided by the area.
 */
export function meanChord(stations: Station[]): { chord: number; x: number } {
  const area = sideArea(stations);
  const chordSquared = overPanels(
    stations,
    0,
    (a, b, width) =>
      (width / 3) * (a.chord ** 2 + a.chord * b.chord + b.chord ** 2)
  );
  const moment = overPanels(
    stations,
    0,
    (a, b, width) =>
      (width / 6) *
      (2 * a.chord * a.x + a.chord * b.x + b.chord * a.x + 2 * b.chord * b.x)
  );
  return { chord: chordSquared / area, x: moment / area };
}

/**
 * Wetted over exposed area. Raymer, 6th ed., Eqs. 7.11 and 7.12: a thin
 * section wets little more than its two sides, a thicker one adds curvature.
 */
export const wettedFactor = (thickness: number): number =>
  thickness < 0.05 ? 2.003 : 1.977 + 0.52 * thickness;

/** The panel's own area is its plan view divided by the dihedral cosine. */
export const trueArea = (planArea: number, dihedralDeg: number): number =>
  planArea / Math.cos(dihedralDeg * DEGREES);

/** One cross-section of a body: a rectangle with rounded corners. */
export interface BodySection {
  /** Distance from the front, as a share of the body length. */
  at: number;
  /** Share of the widest point. */
  width: number;
  /** Share of the tallest point. */
  height: number;
  /** Corner radius over half the shorter side. 0 is square, 1 is round. */
  corner: number;
  /** Middle of the section above the wing root, over the tallest height. */
  rise: number;
}

/** Lengths in metres, with `noseX` where the front is. */
export interface BodyLine {
  noseX: number;
  length: number;
  width: number;
  height: number;
  /** From front to back. Left out for a body that is one ellipsoid. */
  sections?: BodySection[];
}

/** The body cut across at one place, in metres. */
export interface BodyCut {
  width: number;
  height: number;
  /** Null for an ellipse. */
  radius: number | null;
  /** Height of its middle above the wing root. */
  centre: number;
}

/**
 * A smooth curve through points that never overshoots them, so equal
 * neighbours stay level. Fritsch and Butland, 1984, with one-sided ends.
 */
function curveAt(points: [number, number][], x: number): number {
  const last = points.length - 1;
  const steps = points
    .slice(1)
    .map(([to, value], i) => (value - points[i][1]) / (to - points[i][0]));
  const wide = (i: number) => points[i + 1][0] - points[i][0];
  const slope = (i: number) => {
    if (i === 0) return steps[0];
    if (i === last) return steps[last - 1];
    const [before, after] = [steps[i - 1], steps[i]];
    if (before * after <= 0) return 0;
    const share = (1 + wide(i) / (wide(i - 1) + wide(i))) / 3;
    return (before * after) / (share * after + (1 - share) * before);
  };
  const next = points.findIndex(([at], i) => i > 0 && x <= at);
  const i = next < 0 ? last - 1 : next - 1;
  const h = wide(i);
  const t = (x - points[i][0]) / h;
  return (
    (1 + 2 * t) * (1 - t) ** 2 * points[i][1] +
    t * (1 - t) ** 2 * h * slope(i) +
    t ** 2 * (3 - 2 * t) * points[i + 1][1] +
    t ** 2 * (t - 1) * h * slope(i + 1)
  );
}

/** The cross-section `along` metres from the front, clamped to the body. */
export function bodyCutAt(body: BodyLine, along: number): BodyCut {
  const { length, width, height, sections } = body;
  const at = Math.min(1, Math.max(0, along / length));
  if (!sections) {
    const share = Math.sqrt(Math.max(0, 1 - (2 * at - 1) ** 2));
    return {
      width: width * share,
      height: height * share,
      radius: null,
      centre: 0,
    };
  }
  const read = (key: keyof BodySection) =>
    curveAt(
      sections.map((section): [number, number] => [section.at, section[key]]),
      at
    );
  const cut = { width: width * read("width"), height: height * read("height") };
  return {
    ...cut,
    radius: (read("corner") * Math.min(cut.width, cut.height)) / 2,
    centre: height * read("rise"),
  };
}

/** Height of the middle of the body at `x`. */
export const bodyCentreAt = (body: BodyLine, x: number): number =>
  bodyCutAt(body, x - body.noseX).centre;

/** Width of the body at `x`, or zero ahead of or behind it. */
export function bodyWidthAt(body: BodyLine, x: number): number {
  const along = x - body.noseX;
  return along <= 0 || along >= body.length ? 0 : bodyCutAt(body, along).width;
}

/** Height of that body's upper surface above the wing root at `x`. */
export function bodyTopAt(body: BodyLine, x: number): number {
  const along = x - body.noseX;
  const { height, centre } = bodyCutAt(body, along);
  return along <= 0 || along >= body.length ? centre : centre + height / 2;
}

/**
 * Points around a cross-section from its middle, as right and up in metres.
 * Neighbouring cuts match point for point, so some may coincide.
 */
export function cutRing(
  { width, height, radius }: BodyCut,
  count: number
): [number, number][] {
  if (radius === null)
    return Array.from({ length: count }, (_, at) => {
      const angle = (at / count) * 2 * Math.PI;
      return [(width / 2) * Math.cos(angle), (height / 2) * Math.sin(angle)];
    });
  const each = Math.round(count / 4);
  return [0, 1, 2, 3].flatMap((quarter) => {
    const right = quarter === 0 || quarter === 3 ? 1 : -1;
    const up = quarter < 2 ? 1 : -1;
    return Array.from({ length: each }, (_, step): [number, number] => {
      const angle = ((quarter + step / (each - 1)) * Math.PI) / 2;
      return [
        right * (width / 2 - radius) + radius * Math.cos(angle),
        up * (height / 2 - radius) + radius * Math.sin(angle),
      ];
    });
  });
}

/** Whether a box this far off the wing root line fits inside a cut. */
export function cutHolds(
  { width, height, radius, centre }: BodyCut,
  [y, z]: [number, number],
  [across, tall]: [number, number]
): boolean {
  const out = Math.abs(y) + across / 2;
  const up = Math.abs(z - centre) + tall / 2;
  if (out > width / 2 || up > height / 2) return false;
  if (radius === null)
    return ((2 * out) / width) ** 2 + ((2 * up) / height) ** 2 <= 1;
  const [past, over] = [out - width / 2 + radius, up - height / 2 + radius];
  return past <= 0 || over <= 0 || Math.hypot(past, over) <= radius;
}

const FIT_CUTS = 200;
const HALVINGS = 30;

/**
 * Every stretch along a body that takes a box of this width and height so far
 * off the wing root line, in metres from the front.
 */
export function stretchesHolding(
  body: BodyLine,
  off: [number, number],
  size: [number, number]
): [number, number][] {
  const fits = (along: number) => cutHolds(bodyCutAt(body, along), off, size);
  const grid = Array.from(
    { length: FIT_CUTS + 1 },
    (_, index) => (index / FIT_CUTS) * body.length
  );
  const points = [
    ...new Set([
      ...grid,
      ...(body.sections?.map(({ at }) => at * body.length) ?? []),
    ]),
  ].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (let index = 0; index < points.length; index++) {
    if (!fits(points[index])) continue;
    const run = runs[runs.length - 1];
    if (run?.[1] === index - 1) run[1] = index;
    else runs.push([index, index]);
  }
  const edge = (inside: number, outside: number) => {
    let [good, bad] = [inside, outside];
    for (let step = 0; step < HALVINGS; step++) {
      const middle = (good + bad) / 2;
      if (fits(middle)) good = middle;
      else bad = middle;
    }
    return good;
  };
  return runs.map(([first, last]) => [
    first === 0 ? 0 : edge(points[first], points[first - 1]),
    last === points.length - 1
      ? body.length
      : edge(points[last], points[last + 1]),
  ]);
}

/**
 * The longest stretch along a body that takes a box of this width and height
 * so far off the wing root line, in metres from the front.
 */
export function stretchHolding(
  body: BodyLine,
  off: [number, number],
  size: [number, number]
): [number, number] | null {
  const runs = stretchesHolding(body, off, size);
  if (!runs.length) return null;
  return runs.reduce((best, run) =>
    run[1] - run[0] > best[1] - best[0] ? run : best
  );
}

/** The cut with the largest area. */
export function largestCut(body: BodyLine): BodyCut {
  const cuts = bodyCuts(body, FIT_CUTS).map((along) => bodyCutAt(body, along));
  return cuts.reduce((best, cut) =>
    cut.width * cut.height > best.width * best.height ? cut : best
  );
}

/** Distances from the front at which to cut the body, closer where it curves. */
export function bodyCuts({ length, sections }: BodyLine, steps: number) {
  if (!sections)
    return Array.from(
      { length: steps + 1 },
      (_, step) => (length / 2) * (1 - Math.cos((step / steps) * Math.PI))
    );
  return sections.slice(1).reduce<number[]>(
    (cuts, { at }, index) => {
      const from = sections[index].at;
      const parts = Math.max(2, Math.ceil(steps * (at - from)));
      return [
        ...cuts,
        ...Array.from(
          { length: parts },
          (_, part) => length * (from + ((part + 1) / parts) * (at - from))
        ),
      ];
    },
    [0]
  );
}

/** Rise of the middle that makes a tail count as raised, over body height. */
const RAISED = 0.05;

/** Where the body starts to rise towards its tail, or null when it does not. */
export function raisedTailX(body: BodyLine): number | null {
  const cuts = bodyCuts(body, FIT_CUTS);
  const raised = cuts.map(
    (along) => bodyCutAt(body, along).centre > RAISED * body.height
  );
  const last = raised.lastIndexOf(false);
  return last === cuts.length - 1 ? null : body.noseX + cuts[last + 1];
}

/** Seen from above, the edge of the body as distances aft and right. */
export function bodyLoop(body: BodyLine, steps = 48): [number, number][] {
  const right = bodyCuts(body, steps).map((along): [number, number] => [
    body.noseX + along,
    bodyCutAt(body, along).width / 2,
  ]);
  const left = right.map(([x, y]): [number, number] => [x, -y]).reverse();
  return [...right, ...left];
}

/** Perimeter and area of a rounded rectangle. */
const cutSize = ({ width, height, radius }: BodyCut) => ({
  perimeter: 2 * (width + height) - (8 - 2 * Math.PI) * radius!,
  area: width * height - (4 - Math.PI) * radius! ** 2,
});

const MEASURED_CUTS = 120;

/** Adds up `part` over the lengths between neighbouring cuts. */
function overCuts(
  body: BodyLine,
  part: (cut: ReturnType<typeof cutSize>) => number
) {
  const cuts = bodyCuts(body, MEASURED_CUTS);
  const values = cuts.map((along) => part(cutSize(bodyCutAt(body, along))));
  return cuts
    .slice(1)
    .reduce(
      (sum, along, index) =>
        sum + ((values[index] + values[index + 1]) / 2) * (along - cuts[index]),
      0
    );
}

/**
 * Wetted area. One ellipsoid follows Raymer, 6th ed., Eq. 7.13: 3.4 times the
 * mean of its top and side outlines. A body in sections follows Gundlach,
 * Designing Unmanned Aircraft Systems, Eq. 4.48: the mean perimeter of each
 * pair of cuts times the distance between them, with the flat ends added.
 */
export function bodyWettedArea(body: BodyLine): number {
  const { length, width, height, sections } = body;
  if (!sections) return (3.4 * (Math.PI / 4) * length * (width + height)) / 2;
  const ends = [0, length].map((along) => cutSize(bodyCutAt(body, along)).area);
  return overCuts(body, ({ perimeter }) => perimeter) + ends[0] + ends[1];
}

/** Space inside the outer surface, in cubic metres. */
export const bodyVolume = (body: BodyLine): number =>
  body.sections
    ? overCuts(body, ({ area }) => area)
    : (Math.PI / 6) * body.length * body.width * body.height;

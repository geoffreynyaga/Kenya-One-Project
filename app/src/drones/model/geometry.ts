/**
 * Geometry of straight-edged lifting surfaces and an elliptical body.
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

/** Width of an elliptical body at `x`, or zero ahead of or behind it. */
export function bodyWidthAt(
  body: { noseX: number; length: number; width: number },
  x: number
): number {
  const share = (x - body.noseX - body.length / 2) / (body.length / 2);
  return Math.abs(share) >= 1 ? 0 : body.width * Math.sqrt(1 - share ** 2);
}

/** Height of that body's upper surface above its centreline at `x`. */
export const bodyTopAt = (
  body: { noseX: number; length: number; width: number; height: number },
  x: number
): number => (bodyWidthAt(body, x) / body.width) * (body.height / 2);

/**
 * Wetted area of a streamlined body. Raymer, 6th ed., Eq. 7.13: 3.4 times the
 * mean of its top and side outlines, which here are ellipses.
 */
export const bodyWettedArea = (
  length: number,
  width: number,
  height: number
): number => (3.4 * (Math.PI / 4) * length * (width + height)) / 2;

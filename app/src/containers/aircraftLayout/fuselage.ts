export type Point = [number, number, number];
export interface Body {
  length: number;
  width: number;
  depth: number;
}
export interface Person {
  at: Point;
  height: number;
  pilot: boolean;
  name: string;
  row: number;
}
export interface CabinGeometry {
  body?: Body;
  cabin?: { width: number; height: number; floor: number };
  people?: Person[];
}

// Gudmundsson, General Aviation Aircraft Design (2013), ch. 12,
// p. 533, Fig. 12-15. Recommendations only, in inches.
export const uprightSeating = { perSeat: 20, height: 44 } as const;

// Display loft. Stations are fractions of the outside envelope, not a
// prediction of cabin volume or aerodynamic shape. Smooth between stations.
const stations = [
  [0, 0, 0, -0.055],
  [0.015, 0.41, 0.32, -0.045],
  [0.06, 0.76, 0.57, -0.04],
  [0.15, 0.92, 0.72, -0.05],
  [0.2, 0.97, 0.81, -0.034],
  [0.27, 1, 1, 0],
  [0.42, 1, 1, 0],
  [0.5, 0.96, 0.97, 0.012],
  [0.6, 0.81, 0.83, 0.052],
  [0.75, 0.52, 0.56, 0.124],
  [0.92, 0.24, 0.31, 0.18],
  [0.988, 0.1, 0.17, 0.204],
  [1, 0, 0, 0.22],
];
export function frame(b: Body, t: number) {
  const i = Math.max(
    1,
    stations.findIndex((s) => s[0] >= t)
  );
  const left = stations[i - 1],
    right = stations[i];
  const h = right[0] - left[0],
    v = (t - left[0]) / h;
  function at(k: number) {
    const prev = stations[Math.max(0, i - 2)],
      next = stations[Math.min(stations.length - 1, i + 1)];
    const slope = (a: number[], b: number[], c: number[]) =>
      (b[k] - a[k]) * (c[k] - b[k]) <= 0 ? 0 : (c[k] - a[k]) / (c[0] - a[0]);
    return (
      left[k] +
      (right[k] - left[k]) * v * v * (3 - 2 * v) +
      h *
        v *
        (1 - v) *
        ((1 - v) * slope(prev, left, right) - v * slope(left, right, next))
    );
  }
  return {
    x: t * b.length,
    y: at(3) * b.depth,
    ry: (at(2) * b.depth) / 2,
    rz: (at(1) * b.width) / 2,
  };
}
export function loftPoint(b: Body, t: number, a: number): Point {
  const f = frame(b, t);
  return [f.x, f.y + f.ry * Math.sin(a), f.rz * Math.cos(a)];
}

export type Point = [number, number, number];
export type FuselageProfile =
  | "ga"
  | "transport_bomber"
  | "agricultural"
  | "sailplane"
  | "flying_boat";

export interface Body {
  length: number;
  width: number;
  depth: number;
  profile?: FuselageProfile;
}

export function fuselageProfileFor(aircraftType: string): FuselageProfile {
  if (
    aircraftType === "Military_cargo_or_bomber" ||
    aircraftType === "Jet_Transport" ||
    aircraftType === "Twin_Turboprop"
  ) {
    return "transport_bomber";
  }
  if (aircraftType === "Agricultural") return "agricultural";
  if (aircraftType.startsWith("SailPlane")) return "sailplane";
  if (aircraftType === "Flying_Boat") return "flying_boat";
  return "ga";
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

// Display lofts by aircraft category. Stations are [t, widthFrac, depthFrac, yOffsetFrac].
// Smooth monotone cubic interpolation between stations.
const PROFILE_STATIONS: Record<FuselageProfile, readonly number[][]> = {
  ga: [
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
  ],
  transport_bomber: [
    [0, 0, 0, -0.08],
    [0.025, 0.42, 0.38, -0.07],
    [0.07, 0.76, 0.72, -0.04],
    [0.13, 0.96, 0.95, -0.005],
    [0.18, 1, 1, 0],
    [0.68, 1, 1, 0],
    [0.76, 0.92, 0.9, 0.04],
    [0.86, 0.64, 0.64, 0.13],
    [0.94, 0.34, 0.36, 0.21],
    [0.988, 0.12, 0.16, 0.25],
    [1, 0, 0, 0.265],
  ],
  agricultural: [
    [0, 0, 0, -0.08],
    [0.03, 0.45, 0.4, -0.07],
    [0.12, 0.76, 0.66, -0.05],
    [0.28, 0.92, 0.78, -0.03],
    [0.4, 0.98, 0.96, 0.03],
    [0.48, 1, 1, 0.05],
    [0.56, 0.92, 0.86, 0.02],
    [0.68, 0.66, 0.58, 0.03],
    [0.84, 0.38, 0.38, 0.06],
    [0.985, 0.12, 0.18, 0.09],
    [1, 0, 0, 0.1],
  ],
  sailplane: [
    [0, 0, 0, -0.04],
    [0.04, 0.48, 0.46, -0.02],
    [0.12, 0.88, 0.86, 0.01],
    [0.24, 1, 1, 0.02],
    [0.36, 0.9, 0.88, 0.01],
    [0.48, 0.48, 0.46, 0.03],
    [0.64, 0.28, 0.28, 0.06],
    [0.82, 0.2, 0.22, 0.09],
    [0.985, 0.12, 0.16, 0.12],
    [1, 0, 0, 0.13],
  ],
  flying_boat: [
    [0, 0, 0, -0.06],
    [0.03, 0.46, 0.42, -0.08],
    [0.1, 0.84, 0.78, -0.1],
    [0.2, 0.98, 0.96, -0.06],
    [0.48, 1, 1, -0.04],
    [0.58, 0.92, 0.88, 0.02],
    [0.74, 0.64, 0.62, 0.11],
    [0.9, 0.3, 0.34, 0.2],
    [0.988, 0.12, 0.18, 0.24],
    [1, 0, 0, 0.25],
  ],
};

export function frame(b: Body, t: number) {
  const stations = PROFILE_STATIONS[b.profile ?? "ga"];
  const clamped = Math.max(0, Math.min(1, t));
  const i = Math.max(
    1,
    stations.findIndex((s) => s[0] >= clamped)
  );
  const left = stations[i - 1],
    right = stations[i];
  const h = right[0] - left[0],
    v = h === 0 ? 0 : (clamped - left[0]) / h;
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
    x: clamped * b.length,
    y: at(3) * b.depth,
    ry: (at(2) * b.depth) / 2,
    rz: (at(1) * b.width) / 2,
  };
}
export function loftPoint(b: Body, t: number, a: number): Point {
  const f = frame(b, t);
  return [f.x, f.y + f.ry * Math.sin(a), f.rz * Math.cos(a)];
}

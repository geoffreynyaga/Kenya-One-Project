import { nacaSection } from "../../domain/naca";
import { bodyTopAt } from "./geometry";
import type { Body, Geometry, Surface } from "./designFields";

/** Aft, right and up, in metres. */
export type Point = [number, number, number];
/** Corners in order around a flat face, anticlockwise seen from outside. */
export type Face = Point[];

const SECTION_STEPS = 8;
const SPAN_STEPS = 10;
const RING = 20;
const LENGTHWISE = 18;

// Retain the thickest point when sampling the symmetric NACA section so
// CAD, the front view and equipment checks all have the specified depth.
const { upperX, upperY } = nacaSection("0010").coordinates;
const peak = Math.max(...upperY);
const samples = Array.from({ length: SECTION_STEPS + 1 }, (_, i) =>
  Math.round((i * (upperX.length - 1)) / SECTION_STEPS)
);
const indices = [...new Set([...samples, upperY.indexOf(peak)])].sort(
  (a, b) => a - b
);
const profile = indices.map((i) => [
  upperX[i],
  Math.max(0, upperY[i]) / (2 * peak),
]);

export function sectionDepth(fraction: number) {
  if (fraction <= 0 || fraction >= 1) return 0;
  const index = profile.findIndex(([x]) => x >= fraction);
  const [a, za] = profile[index - 1];
  const [b, zb] = profile[index];
  return 2 * (za + ((fraction - a) / (b - a)) * (zb - za));
}

/** A symmetric section, as x and z shares of the chord. */
function sectionLoop(thickness: number): [number, number][] {
  const upper = profile.map(([x, z]): [number, number] => [x, z * thickness]);
  const lower = upper.slice(1, -1).map(([x, z]) => [x, -z] as [number, number]);
  return [...upper, ...lower.reverse()];
}

const subtract = (a: Point, b: Point): Point => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];

export const dot = (a: Point, b: Point): number =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const average = (points: Point[]): Point =>
  [0, 1, 2].map(
    (axis) =>
      points.reduce((sum, point) => sum + point[axis], 0) / points.length
  ) as Point;

/** Newell's sum: along the normal, with a length of twice the face's area. */
export const normalOf = (face: Face): Point =>
  face.reduce<Point>(
    ([x, y, z], a, index) => {
      const b = face[(index + 1) % face.length];
      return [
        x + (a[1] - b[1]) * (a[2] + b[2]),
        y + (a[2] - b[2]) * (a[0] + b[0]),
        z + (a[0] - b[0]) * (a[1] + b[1]),
      ];
    },
    [0, 0, 0]
  );

/** Turns `face` so that it looks away from `inside`. */
const outward = (face: Face, inside: Point): Face =>
  dot(normalOf(face), subtract(average(face), inside)) < 0
    ? [...face].reverse()
    : face;

/** Faces between neighbouring rings of points. */
const skin = (rings: Point[][]): Face[] =>
  rings.slice(1).flatMap((ring, index) => {
    const before = rings[index];
    const inside = average([...before, ...ring]);
    return ring.map((point, at) => {
      const next = (at + 1) % ring.length;
      return outward([before[at], before[next], ring[next], point], inside);
    });
  });

function surfaceFaces(
  { stations, vertical, dihedralDeg }: Surface,
  thickness: number,
  body: Body | null
): Face[] {
  const loop = sectionLoop(thickness);
  const tip = stations[stations.length - 1];
  const [root] = stations;
  const slope = Math.tan((dihedralDeg * Math.PI) / 180);
  const top = body ? bodyTopAt(body, root.x + root.chord / 2) : 0;

  const cuts = stations.slice(1).flatMap((outer, index) => {
    const inner = stations[index];
    const steps = Math.max(
      1,
      Math.round(((outer.y - inner.y) / tip.y) * SPAN_STEPS)
    );
    return Array.from({ length: steps }, (_, step) => {
      const share = (step + 1) / steps;
      return {
        y: inner.y + share * (outer.y - inner.y),
        x: inner.x + share * (outer.x - inner.x),
        chord: inner.chord + share * (outer.chord - inner.chord),
      };
    });
  });
  const sections = [root, ...cuts];

  const half = (side: 1 | -1): Face[] => {
    const rings = sections.map(({ x, y, chord }) =>
      loop.map(
        ([along, out]): Point =>
          vertical
            ? [x + along * chord, out * chord, top + y]
            : [x + along * chord, side * y, y * slope + out * chord]
      )
    );
    const last = rings[rings.length - 1];
    const cap = outward(last, average(rings[0]));
    if (!vertical) return [...skin(rings), cap];
    // The fin carries on down into the body, where the body hides it.
    const foot = rings[0].map(([x, y]): Point => [x, y, 0]);
    return [...skin(top > 0 ? [foot, ...rings] : rings), cap];
  };
  return vertical ? half(1) : [...half(1), ...half(-1)];
}

function bodyFaces({ noseX, length, width, height }: Body): Face[] {
  const rings = Array.from({ length: LENGTHWISE + 1 }, (_, step) => {
    const angle = (step / LENGTHWISE) * Math.PI;
    return Array.from({ length: RING }, (_point, at): Point => {
      const around = (at / RING) * 2 * Math.PI;
      return [
        noseX + (length / 2) * (1 - Math.cos(angle)),
        (width / 2) * Math.sin(angle) * Math.cos(around),
        (height / 2) * Math.sin(angle) * Math.sin(around),
      ];
    });
  });
  return skin(rings);
}

/**
 * The outside of the aircraft as flat faces. Sections are drawn symmetric at
 * the entered thickness, because no airfoil has been chosen.
 */
export function meshOf(
  { wing, surfaces, body }: Geometry,
  thickness: number
): Face[] {
  return [
    ...[wing, ...surfaces]
      .filter((part) => part !== null)
      .flatMap((part) => surfaceFaces(part, thickness, body)),
    ...(body ? bodyFaces(body) : []),
  ];
}

/** Edges of each surface, for drawing a shape without hiding lines. */
export function outlinesOf({ wing, surfaces, body }: Geometry): Point[][] {
  return [wing, ...surfaces]
    .filter((part) => part !== null)
    .map(({ stations, vertical, dihedralDeg }) => {
      const slope = Math.tan((dihedralDeg * Math.PI) / 180);
      const [root] = stations;
      const top = body ? bodyTopAt(body, root.x + root.chord / 2) : 0;
      const at = (x: number, y: number, side: number): Point =>
        vertical ? [x, 0, top + y] : [x, side * y, y * slope];
      const edge = (side: number) => [
        ...stations.map(({ x, y }) => at(x, y, side)),
        ...stations.map(({ x, y, chord }) => at(x + chord, y, side)).reverse(),
      ];
      return vertical ? edge(1) : [...edge(1), ...edge(-1).reverse()];
    });
}

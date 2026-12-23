import { nacaSection } from "../../domain/naca";
import {
  bodyCentreAt,
  bodyCutAt,
  bodyCuts,
  bodyTopAt,
  cutRing,
} from "./geometry";
import type { Body, Geometry, Surface } from "./designFields";

/** Aft, right and up, in metres. */
export type Point = [number, number, number];
/** Corners in order around a flat face, anticlockwise seen from outside. */
export type Face = Point[];

/** How finely to cut the shape into flat faces. */
export interface Detail {
  section: number;
  span: number;
  ring: number;
  lengthwise: number;
}

/** Few enough faces for a CAD file that can still be edited. */
const COARSE: Detail = { section: 8, span: 10, ring: 20, lengthwise: 18 };
/** Enough faces for curves to look smooth on screen. */
export const SMOOTH: Detail = {
  section: 40,
  span: 2,
  ring: 64,
  lengthwise: 64,
};

// Retain the thickest point when sampling the symmetric NACA section so
// CAD, the front view and equipment checks all have the specified depth.
const { upperX, upperY } = nacaSection("0010").coordinates;
const peak = Math.max(...upperY);
function profileOf(steps: number) {
  const samples = Array.from({ length: steps + 1 }, (_, i) =>
    Math.round((i * (upperX.length - 1)) / steps)
  );
  const indices = [...new Set([...samples, upperY.indexOf(peak)])].sort(
    (a, b) => a - b
  );
  return indices.map((i) => [
    upperX[i],
    Math.max(0, upperY[i]) / (2 * peak),
  ]);
}
const profile = profileOf(COARSE.section);

export function sectionDepth(fraction: number) {
  if (fraction <= 0 || fraction >= 1) return 0;
  const index = profile.findIndex(([x]) => x >= fraction);
  const [a, za] = profile[index - 1];
  const [b, zb] = profile[index];
  return 2 * (za + ((fraction - a) / (b - a)) * (zb - za));
}

/** A symmetric section, as x and z shares of the chord. */
export function sectionLoop(thickness: number, steps: number): [number, number][] {
  const upper = profileOf(steps).map(([x, z]): [number, number] => [x, z * thickness]);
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

/** Heights of the body's top and centreline where a surface joins it. */
export function seatOf(
  { id, stations: [root] }: Pick<Surface, "id" | "stations">,
  body: Body | null
) {
  const middle = root.x + root.chord / 2;
  return {
    base: body ? bodyTopAt(body, middle) : 0,
    // The wing sets the datum, so a raised tail lifts every other surface.
    centre: body && id !== "wing" ? bodyCentreAt(body, middle) : 0,
  };
}

function surfaceFaces(
  { id, stations, vertical, dihedralDeg }: Surface,
  thickness: number,
  body: Body | null,
  detail: Detail
): Face[] {
  const loop = sectionLoop(thickness, detail.section);
  const tip = stations[stations.length - 1];
  const [root] = stations;
  const slope = Math.tan((dihedralDeg * Math.PI) / 180);
  const { base, centre } = seatOf({ id, stations }, body);

  const cuts = stations.slice(1).flatMap((outer, index) => {
    const inner = stations[index];
    const steps = Math.max(
      1,
      Math.round(((outer.y - inner.y) / tip.y) * detail.span)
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
            ? [x + along * chord, out * chord, base + y]
            : [x + along * chord, side * y, centre + y * slope + out * chord]
      )
    );
    const last = rings[rings.length - 1];
    const cap = outward(last, average(rings[0]));
    if (!vertical) return [...skin(rings), cap];
    // The fin carries on down into the body, where the body hides it.
    const foot = rings[0].map(([x, y]): Point => [x, y, centre]);
    return [...skin(base > centre ? [foot, ...rings] : rings), cap];
  };
  return vertical ? half(1) : [...half(1), ...half(-1)];
}

/** How far a corner may lie off the plane of a face, in metres. */
const FLAT = 1e-9;

/** Splits a face in two unless it is flat, and drops one without an area. */
function flat(face: Face): Face[] {
  const corners = face.filter(
    (point, index) =>
      point.join() !== face[(index + 1) % face.length].join()
  );
  if (corners.length < 4) return corners.length < 3 ? [] : [corners];
  const [a, b, c, d] = corners;
  const normal = normalOf(corners);
  const off = corners.map((point) => Math.abs(dot(normal, subtract(point, a))));
  if (Math.max(...off) <= FLAT * Math.hypot(...normal)) return [corners];
  return [
    [a, b, c],
    [a, c, d],
  ];
}

function bodyFaces(body: Body, { ring, lengthwise }: Detail): Face[] {
  const rings = bodyCuts(body, lengthwise).map((along) => {
    const cut = bodyCutAt(body, along);
    return cutRing(cut, ring).map(
      ([y, z]): Point => [body.noseX + along, y, cut.centre + z]
    );
  });
  const ends = [rings[0], rings[rings.length - 1]];
  return [
    ...skin(rings).flatMap(flat),
    ...ends.flatMap((end, at) => flat(outward(end, average(ends[1 - at])))),
  ];
}

/** The outside of each part of the aircraft as flat faces. */
export function partFaces(
  { wing, surfaces, body }: Geometry,
  thickness: number,
  detail = COARSE
): { id: string; faces: Face[] }[] {
  return [
    ...[wing, ...surfaces]
      .filter((part) => part !== null)
      .map((part) => ({
        id: part.id,
        faces: surfaceFaces(part, thickness, body, detail),
      })),
    ...(body ? [{ id: "body", faces: bodyFaces(body, detail) }] : []),
  ];
}

/**
 * The outside of the aircraft as flat faces. Sections are drawn symmetric at
 * the entered thickness, because no airfoil has been chosen.
 */
export const meshOf = (geometry: Geometry, thickness: number): Face[] =>
  partFaces(geometry, thickness).flatMap(({ faces }) => faces);

/** Edges of each surface, for drawing a shape without hiding lines. */
export function outlinesOf({ wing, surfaces, body }: Geometry): Point[][] {
  return [wing, ...surfaces]
    .filter((part) => part !== null)
    .map(({ id, stations, vertical, dihedralDeg }) => {
      const slope = Math.tan((dihedralDeg * Math.PI) / 180);
      const { base, centre } = seatOf({ id, stations }, body);
      const at = (x: number, y: number, side: number): Point =>
        vertical ? [x, 0, base + y] : [x, side * y, centre + y * slope];
      const edge = (side: number) => [
        ...stations.map(({ x, y }) => at(x, y, side)),
        ...stations.map(({ x, y, chord }) => at(x + chord, y, side)).reverse(),
      ];
      return vertical ? edge(1) : [...edge(1), ...edge(-1).reverse()];
    });
}

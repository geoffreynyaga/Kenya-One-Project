import type { Body, Geometry, Surface } from "./designFields";
import { bodyCutAt, bodyCuts, type BodyCut } from "./geometry";
import { dot, normalOf, seatOf, sectionLoop, SMOOTH, type Point } from "./mesh";
import { chordParameters } from "./spline";
import { sectionAt } from "./vortexLattice";

/** A four-sided piece of smooth surface through a grid of points, in metres. */
export interface Patch {
  points: Point[][];
  /** Where each row and each column lies, from 0 to 1. */
  rows: number[];
  columns: number[];
}

const turned = <T>(grid: T[][]): T[][] =>
  grid[0].map((_, j) => grid.map((row) => row[j]));

/** Turns a patch so that it looks away from `inside`. */
function facing({ points, rows, columns }: Patch, inside: Point): Patch {
  const i = Math.max(0, Math.floor(points.length / 2) - 1);
  const j = Math.max(0, Math.floor(points[0].length / 2) - 1);
  const corner = points[i][j];
  const normal = normalOf([
    corner,
    points[i + 1][j],
    points[i + 1][j + 1],
    points[i][j + 1],
  ]);
  const out = corner.map((n, axis) => n - inside[axis]) as Point;
  return dot(normal, out) > 0
    ? { points, rows, columns }
    : { points: turned(points), rows: columns, columns: rows };
}

/** One half of a surface, or all of an upright one. */
function halfPatches(
  surface: Surface,
  thickness: number,
  body: Body | null,
  side: 1 | -1
): Patch[] {
  const { stations, vertical, dihedralDeg } = surface;
  const loop = sectionLoop(thickness, SMOOTH.section);
  const tail = loop.findIndex(([along]) => along === 1);
  const sides = [
    loop.slice(0, tail + 1),
    [loop[0], ...loop.slice(tail).reverse()],
  ];
  const slope = Math.tan((dihedralDeg * Math.PI) / 180);
  const { base, centre } = seatOf(surface, body);
  return sides.flatMap((outline) => {
    const cuts = stations.map(({ x, y, chord }) =>
      outline.map(([along, out]): Point =>
        vertical
          ? [x + along * chord, out * chord, base + y]
          : [x + along * chord, side * y, centre + y * slope + out * chord]
      )
    );
    // The fin carries on down into the body, where the body hides it.
    if (vertical && base > centre)
      cuts.unshift(cuts[0].map(([x, y]) => [x, y, centre]));
    return cuts.slice(1).map((cut, i) => {
      const points = [cuts[i], cut];
      const [front, rear] = [cut[0], cut[cut.length - 1]];
      return facing(
        { points, rows: [0, 1], columns: chordParameters(points) },
        front.map((n, axis) => (n + rear[axis]) / 2) as Point
      );
    });
  });
}

const surfacePatches = (
  surface: Surface,
  thickness: number,
  body: Body | null
) =>
  (surface.vertical ? [1 as const] : [1 as const, -1 as const]).flatMap(
    (side) => halfPatches(surface, thickness, body, side)
  );

/** The slice of one half of the wing between two distances out, in metres. */
export const wingSlice = (
  wing: Surface,
  thickness: number,
  [from, to]: [number, number],
  side: 1 | -1
): Patch[] =>
  halfPatches(
    {
      ...wing,
      stations: [from, to].map((y) => ({ y, ...sectionAt(wing, y) })),
    },
    thickness,
    null,
    side
  );

const CUTS = 120;
const AROUND = 16;

/** Points on one of the four sides of a cut, from mid-corner to mid-corner. */
function sideOf({ width, height, radius }: BodyCut, side: number) {
  const turn = (side * Math.PI) / 2;
  const level = side % 2 === 0;
  return Array.from({ length: AROUND + 1 }, (_, step): [number, number] => {
    const share = step / AROUND - 0.5;
    if (radius === null) {
      const angle = turn + (share * Math.PI) / 2;
      return [(width / 2) * Math.cos(angle), (height / 2) * Math.sin(angle)];
    }
    const [out, along] = level
      ? [width / 2, height / 2]
      : [height / 2, width / 2];
    const straight = along - radius;
    const from = share * (2 * straight + (Math.PI / 2) * radius);
    const past = Math.max(0, Math.abs(from) - straight);
    const angle = radius ? past / radius : 0;
    const off = out - radius * (1 - Math.cos(angle));
    const up =
      Math.sign(from) *
      (Math.min(Math.abs(from), straight) + radius * Math.sin(angle));
    return [
      off * Math.cos(turn) - up * Math.sin(turn),
      off * Math.sin(turn) + up * Math.cos(turn),
    ];
  });
}

/** Four sides that meet along the middle of the corners. */
function bodyPatches(body: Body): Patch[] {
  const cuts = bodyCuts(body, CUTS).map((along) => ({
    x: body.noseX + along,
    ...bodyCutAt(body, along),
  }));
  const sides = [0, 1, 2, 3].map((side) =>
    cuts.map((cut) =>
      sideOf(cut, side).map(([y, z]): Point => [cut.x, y, cut.centre + z])
    )
  );
  const rows = chordParameters(sides.flatMap(turned));
  const columns = sides[0][0].map((_, step) => step / AROUND);
  const middle = cuts[Math.floor(cuts.length / 2) - 1];
  return sides.map((points) =>
    facing({ points, rows, columns }, [middle.x, 0, middle.centre])
  );
}

/** The outside of each part of the aircraft as smooth surfaces. */
export const partSkins = (
  { wing, surfaces, body }: Geometry,
  thickness: number
): { name: string; patches: Patch[] }[] => [
  ...(body ? [{ name: "Fuselage", patches: bodyPatches(body) }] : []),
  ...[wing, ...surfaces]
    .filter((part) => part !== null)
    .map((part) => ({
      name: part.label,
      patches: surfacePatches(part, thickness, body),
    })),
];

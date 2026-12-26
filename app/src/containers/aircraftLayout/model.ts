import { thickness, nacaSection, isGeneratable } from "../../domain/naca";
import type { Finish } from "./types";

import {
  frame,
  type Point,
  type CabinGeometry,
  type Body,
  type Person,
} from "./fuselage";
export {
  frame,
  loftPoint,
  type Point,
  type Body,
  type Person,
} from "./fuselage";
export interface Surface {
  x: number;
  y: number;
  reach: number;
  root: number;
  taper: number;
  ratio: number;
  sweep: number;
  incidence: number;
  twist: number;
  dihedral: number;
  ribs?: number;
  section?: string;
  vertical?: boolean;
}
export interface Tank {
  at: Point;
  size: Point;
}
export interface Engine {
  at: Point;
  size: Point;
  cylinders?: number;
  kind?: "piston" | "turboprop" | "turbofan";
}
export interface Gear {
  main: number;
  nose: number;
  track: number;
  axle: number;
  mainLeg: number;
  noseLeg: number;
  diameter: number;
  width: number;
}
export interface SceneData extends CabinGeometry {
  finish: Finish | null;
  wing?: Surface;
  tail?: Surface;
  fin?: Surface;
  tanks?: Tank[];
  engines?: Engine[];
  prop?: { diameter: number; hub: number; blades: number };
  gear?: Gear;
}

export const rad = (a: number) => (a * Math.PI) / 180;

// 14 CFR / FAR Part 23, § 23.771(c); Sadraey, Aircraft Design: A Systems
// Engineering Approach (Wiley, 2012), ch. 8, p. 451, Fig. 8.18.
export const PROP_EXCLUSION_DEG = 5;
export const PROP_EXCLUSION_TAN = Math.tan(rad(PROP_EXCLUSION_DEG));

function boxInPropZone(
  [hx, hy, hz]: Point,
  [x0, x1]: [number, number],
  [y0, y1]: [number, number],
  [z0, z1]: [number, number]
) {
  const dx = Math.max(0, x0 - hx, hx - x1);
  const dy = Math.max(Math.abs(y0 - hy), Math.abs(y1 - hy));
  const dz = Math.max(Math.abs(z0 - hz), Math.abs(z1 - hz));
  return dx <= PROP_EXCLUSION_TAN * Math.hypot(dy, dz);
}

/** Whether any part of a seated occupant envelope falls within ±5° of a propeller hub plane. */
export function personInPropExclusion(person: Person, engines: Engine[]) {
  const [x, y, z] = person.at;
  const h = person.height;
  // Two-box envelope matching occupant() in meshes.ts:
  // lower body (feet, legs, seat cushion) and upper body (torso, arms, head, backrest).
  const boxes: [[number, number], [number, number], [number, number]][] = [
    [
      [x - 0.71 * h, x + 0.11 * h],
      [y - 0.416 * h, y + 0.18 * h],
      [z - 0.25 * h, z + 0.25 * h],
    ],
    [
      [x - 0.4 * h, x + 0.24 * h],
      [y, y + h],
      [z - 0.26 * h, z + 0.26 * h],
    ],
  ];
  return engines.some((engine) =>
    boxes.some(([xs, ys, zs]) => boxInPropZone(engine.at, xs, ys, zs))
  );
}

/** Guide geometry for the ±5° propeller plane exclusion zone in plan, 3D, and side views. */
export function propExclusionGuides(
  scene: Pick<SceneData, "body" | "cabin" | "people" | "engines" | "prop">
) {
  const { body, cabin, people, engines, prop } = scene;
  if (!engines?.length) return null;
  const halfWidth = Math.max(
    body ? body.width / 2 : 0,
    cabin ? cabin.width / 2 : 0,
    ...(people?.map((p) => Math.abs(p.at[2]) + 0.26 * p.height) ?? [0]),
    0.6
  );
  const margin = Math.max(0.25, halfWidth * 0.25);
  const planLines: Point[][] = [];
  const planFills: Point[][] = [];
  for (const {
    at: [hx, hy, hz],
  } of engines) {
    if (hz !== 0) {
      const zEnd = -Math.sign(hz) * (halfWidth + margin);
      const dx = Math.abs(zEnd - hz) * PROP_EXCLUSION_TAN;
      planLines.push(
        [
          [hx, hy, hz],
          [hx - dx, hy, zEnd],
        ],
        [
          [hx, hy, hz],
          [hx + dx, hy, zEnd],
        ]
      );
      planFills.push([
        [hx, hy, hz],
        [hx - dx, hy, zEnd],
        [hx + dx, hy, zEnd],
      ]);
    } else {
      const zSpan = Math.max(halfWidth + margin, (prop?.diameter ?? 0) / 2);
      const dx = zSpan * PROP_EXCLUSION_TAN;
      planLines.push(
        [
          [hx - dx, hy, -zSpan],
          [hx, hy, 0],
          [hx - dx, hy, zSpan],
        ],
        [
          [hx + dx, hy, -zSpan],
          [hx, hy, 0],
          [hx + dx, hy, zSpan],
        ]
      );
      planFills.push(
        [
          [hx, hy, 0],
          [hx - dx, hy, -zSpan],
          [hx + dx, hy, -zSpan],
        ],
        [
          [hx, hy, 0],
          [hx - dx, hy, zSpan],
          [hx + dx, hy, zSpan],
        ]
      );
    }
  }
  const [hx, hy, hz] = engines[0].at;
  const yTop =
    Math.max(
      body ? body.depth / 2 : 0,
      cabin ? cabin.floor + cabin.height : 0,
      ...(people?.map((p) => p.at[1] + p.height) ?? [0]),
      hy + 0.6
    ) + 0.2;
  const yBot =
    Math.min(
      body ? -body.depth / 2 : 0,
      cabin ? cabin.floor : 0,
      ...(people?.map((p) => p.at[1] - 0.42 * p.height) ?? [0]),
      hy - 0.6
    ) - 0.2;
  const dzMax = Math.abs(hz) + halfWidth;
  const steps = 24;
  const sideLines: Point[][] = ([-1, 1] as const).map((sign) =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const y = yBot + ((yTop - yBot) * i) / steps;
      return [
        hx + sign * PROP_EXCLUSION_TAN * Math.hypot(y - hy, dzMax),
        y,
        0,
      ] as Point;
    })
  );
  const sideFill: Point[] = [...sideLines[0], ...[...sideLines[1]].reverse()];
  const planAnchor: Point =
    hz !== 0
      ? [hx - 0.55, hy, (halfWidth + Math.abs(hz)) / 2]
      : [hx - 0.35, hy, Math.max(halfWidth + margin, (prop?.diameter ?? 0) / 2)];
  const sideAnchor: Point = [hx, yTop + 0.1, 0];
  return {
    planLines,
    planFills,
    sideLines,
    sideFill,
    planAnchor,
    sideAnchor,
  };
}
export function sectionPoints(s: Surface) {
  if (s.section && isGeneratable(s.section)) {
    const { coordinates: c } = nacaSection(s.section);
    return [
      ...c.upperX.map((x, i) => [x, c.upperY[i]]),
      ...c.lowerX
        .map((x, i) => [x, c.lowerY[i]])
        .reverse()
        .slice(1, -1),
    ];
  }
  return Array.from({ length: 96 }, (_, i) => {
    const x = (1 - Math.cos((i * Math.PI) / 48)) / 2;
    return [x, thickness(x, s.ratio) * (i < 48 ? 1 : -1)];
  });
}
// Each section pivots about its own quarter chord. Span and sweep are
// projected onto the plan, so adding dihedral does not shorten the wing.
export function surfacePoint(
  s: Surface,
  u: number,
  v: number,
  f: number,
  side: number
): Point {
  const c = s.root * (1 + f * (s.taper - 1)),
    r = f * s.reach;
  const a = rad(s.incidence + s.twist * f);
  const x =
    s.x +
    s.root / 4 +
    r * Math.tan(rad(s.sweep)) +
    c * ((u - 0.25) * Math.cos(a) + v * Math.sin(a));
  const y = c * (v * Math.cos(a) - (u - 0.25) * Math.sin(a));
  return s.vertical
    ? [x, s.y + r, y]
    : [x, s.y + r * Math.tan(rad(s.dihedral)) + y, side * r];
}

export function tankSlopes(z: number, wing?: Surface): [number, number] {
  if (!wing || z === 0) return [0, 0];
  const side = Math.sign(z);
  return [
    side * Math.tan(rad(wing.sweep)),
    side * Math.tan(rad(wing.dihedral)),
  ];
}
export function tankCorner(
  tank: Tank,
  wing: Surface | undefined,
  i: number,
  j: number,
  k: number
): Point {
  const [x, y, z] = tank.at;
  const [l, h, w] = tank.size;
  const [kx, ky] = tankSlopes(z, wing);
  const dz = (k * w) / 2;
  return [x + (i * l) / 2 + kx * dz, y + (j * h) / 2 + ky * dz, z + dz];
}

function outside(b: Body, [x, y, z]: Point) {
  if (x <= 0 || x >= b.length) return true;
  const f = frame(b, x / b.length);
  return ((y - f.y) / f.ry) ** 2 + (z / f.rz) ** 2 > 1;
}
export function checks(scene: SceneData) {
  const { body, people, gear, engines, prop, tanks, wing, tail, fin, cabin } =
    scene;
  const warnings: string[] = [];
  if (wing && (tail || fin)) {
    const wingArea = wing.reach * wing.root * (1 + wing.taper);
    const tailArea =
      (tail ? tail.reach * tail.root * (1 + tail.taper) : 0) +
      (fin ? 0.5 * fin.reach * fin.root * (1 + fin.taper) : 0);
    if (wingArea > 0 && tailArea / wingArea > 0.6) {
      warnings.push(
        "Combined tail area exceeds 60% of wing area. Review takeoff weight, wing loading, and tail arm sizing."
      );
    }
  }
  people?.forEach((person, i) => {
    const {
      at: [x, y, z],
      height: h,
      name,
    } = person;
    if (
      cabin &&
      (y + h > cabin.floor + cabin.height ||
        y - 0.416 * h < cabin.floor ||
        Math.abs(z) + 0.26 * h > cabin.width / 2)
    )
      warnings.push(
        name +
          " exceeds the cabin width, floor or ceiling. Adjust the seat position."
      );
    if (
      body &&
      [
        [0, 1, 0],
        [0, 0.62, 0.26],
        [0, 0.62, -0.26],
        [-0.59, -0.416, 0],
      ].some(([a, b, c]) => outside(body, [x + a * h, y + b * h, z + c * h]))
    )
      warnings.push(
        name + " extends outside the fuselage at the head, shoulders or feet."
      );
    if (
      people
        .slice(0, i)
        .some(
          (p) =>
            Math.abs(p.at[0] - x) < 0.65 * h &&
            Math.abs(p.at[2] - z) < 0.5 * h &&
            Math.abs(p.at[1] - y) < h
        )
    )
      warnings.push(name + " overlaps another seating envelope.");
    const propEngines = engines?.filter((e) => e.kind !== "turbofan") ?? [];
    if (propEngines.length && personInPropExclusion(person, propEngines))
      warnings.push(
        person.pilot
          ? name +
              " lies within the ±5° propeller plane exclusion zone (FAR 23.771). Move the pilot or propeller station clear of it."
          : name +
              " lies within the ±5° propeller plane zone. Avoid placing passenger seats in this region."
      );
  });
  if (gear && gear.main <= gear.nose)
    warnings.push("Move the nose wheel ahead of the main wheels.");
  if (
    gear &&
    prop &&
    engines &&
    engines[0].at[1] - prop.diameter / 2 <= gear.axle - gear.diameter / 2
  )
    warnings.push(
      "The propeller disc reaches the ground. Check the shaft height and landing gear."
    );
  if (
    engines &&
    engines.length >= 2 &&
    prop &&
    engines.some((eng, i) =>
      engines
        .slice(0, i)
        .some((other) => Math.abs(eng.at[2] - other.at[2]) <= prop.diameter)
    )
  )
    warnings.push("The propeller discs overlap. Increase the engine spacing.");
  if (
    engines &&
    engines.length >= 2 &&
    prop &&
    body &&
    engines.some(
      (eng) =>
        eng.at[2] !== 0 &&
        eng.at[0] >= 0 &&
        eng.at[0] <= body.length &&
        Math.abs(eng.at[2]) - prop.diameter / 2 <
          frame(body, eng.at[0] / body.length).rz
    )
  )
    warnings.push(
      "The propeller disc may intersect the fuselage. Check its lateral clearance."
    );
  tanks?.forEach((tank, idx) => {
    const {
      at: [x, y, z],
      size: [l, h, w],
    } = tank;
    if (
      tanks
        .slice(0, idx)
        .some((t) => Math.abs(t.at[2] - z) < (t.size[2] + w) / 2)
    )
      warnings.push("Tank " + (idx + 1) + " overlaps another tank.");
    if (
      z === 0 &&
      body &&
      [-1, 1].some((a) =>
        [-1, 1].some((b) =>
          outside(body, [x + (a * l) / 2, y + (b * h) / 2, w / 2])
        )
      )
    )
      warnings.push("The centre tank extends beyond the fuselage.");
    if (
      z !== 0 &&
      wing &&
      [-1, 1].some((k) => {
        const side = Math.sign(z);
        const f = ((z + (k * w) / 2) * side) / wing.reach;
        if (f > 1 || f < 0) return true;
        const edge = surfacePoint(wing, 0, 0, f, 1);
        const a = rad(wing.incidence + wing.twist * f),
          chord = wing.root * (1 + f * (wing.taper - 1));
        return [-1, 1].some((i) =>
          [-1, 1].some((j) => {
            const [px, py] = tankCorner(tank, wing, i, j, k);
            const dx = px - edge[0],
              dy = py - edge[1];
            const u = (dx * Math.cos(a) - dy * Math.sin(a)) / chord;
            return (
              u < 0 ||
              u > 1 ||
              Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) >
                chord * thickness(u, wing.ratio)
            );
          })
        );
      })
    )
      warnings.push(
        "Tank " + (idx + 1) + " exceeds the symmetric wing thickness envelope."
      );
  });
  return warnings;
}

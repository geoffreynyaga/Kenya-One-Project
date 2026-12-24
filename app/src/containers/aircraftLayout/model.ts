import { thickness, nacaSection, isGeneratable } from "../../domain/naca";
import type { Finish } from "./types";
import {
  FIREWALL_MIN_CLEARANCE_M,
  PROP_CLEARANCE,
  type EngineMount,
  type EngineType,
} from "./enginePlacement";

import { frame, type Point, type CabinGeometry, type Body } from "./fuselage";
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
  kind?: EngineType;
  mount?: EngineMount;
  firewallX?: number;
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
export function checks(scene: SceneData, aircraftType?: string) {
  const { body, people, gear, engines, prop, tanks, wing, cabin } = scene;
  const warnings: string[] = [];
  const isJet = engines?.[0]?.kind === "turbofan";
  const mount =
    engines?.[0]?.mount ??
    (engines?.length === 2
      ? "wing-pod"
      : engines?.length === 1
        ? "nose-buried"
        : undefined);
  people?.forEach(({ at: [x, y, z], height: h, name }, i) => {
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
  });
  if (gear && gear.main <= gear.nose)
    warnings.push("Move the nose wheel ahead of the main wheels.");
  if (gear && prop && engines && !isJet) {
    const clearance =
      engines[0].at[1] - prop.diameter / 2 - (gear.axle - gear.diameter / 2);
    if (clearance <= 0)
      warnings.push(
        "The propeller disc reaches the ground. Check the shaft height and landing gear."
      );
    else if (
      aircraftType === "Flying_Boat" &&
      clearance < PROP_CLEARANCE.waterM
    )
      warnings.push(
        "Propeller clearance is below the 18 in (0.46 m) minimum water clearance (FAR 23.925)."
      );
    else if (clearance < PROP_CLEARANCE.groundTricycleM)
      warnings.push(
        "Propeller ground clearance is below the 7 in (0.18 m) tricycle minimum (FAR 23.925)."
      );
  }
  if (
    engines?.length === 2 &&
    prop &&
    !isJet &&
    Math.abs(engines[0].at[2]) * 2 <= prop.diameter
  )
    warnings.push("The propeller discs overlap. Increase the engine spacing.");
  if (
    engines?.length === 2 &&
    prop &&
    !isJet &&
    body &&
    engines[0].at[0] >= 0 &&
    engines[0].at[0] <= body.length
  ) {
    const radialGap =
      Math.abs(engines[0].at[2]) -
      prop.diameter / 2 -
      frame(body, engines[0].at[0] / body.length).rz;
    if (radialGap < 0)
      warnings.push(
        "The propeller disc may intersect the fuselage. Check its lateral clearance."
      );
    else if (radialGap < PROP_CLEARANCE.radialStructuralM)
      warnings.push(
        "Propeller blade-tip clearance to the fuselage is below the 1 in (0.025 m) FAR 23.925 minimum."
      );
  }
  if (engines?.length && mount) {
    const [ex, ey, ez] = engines[0].at;
    const [el, eh, ew] = engines[0].size;
    if (mount === "nose-buried") {
      if (body && (ew > body.width || eh > body.depth))
        warnings.push(
          "The nose-mounted engine envelope exceeds the fuselage width or depth. Widen the fuselage or verify the engine dimensions."
        );
      if (body && (ex > body.length * 0.25 || ex + el < 0))
        warnings.push(
          "A nose-buried tractor engine normally starts near the fuselage nose station."
        );
      const firewall =
        engines[0].firewallX ?? ex + el + FIREWALL_MIN_CLEARANCE_M;
      if (
        people?.length &&
        people.some((p) => p.at[0] - 0.59 * p.height < firewall)
      )
        warnings.push(
          "The engine bay or firewall overlaps the front seating envelope. Move the engine forward or the seats aft."
        );
      if (gear && gear.nose < ex)
        warnings.push(
          "The nose wheel sits ahead of the propeller plane. Single-engine tractors typically attach the nose gear at or aft of the firewall."
        );
    } else if (
      mount === "wing-pod" ||
      mount === "under-wing-pod" ||
      mount === "over-wing-pod"
    ) {
      const spanOffset = Math.abs(ez);
      if (wing && spanOffset > wing.reach)
        warnings.push(
          "The wing-mounted engine lies beyond the wingtip. Reduce the shaft offset."
        );
      if (body && spanOffset - ew / 2 < body.width / 2)
        warnings.push(
          "The wing-mounted nacelle intersects the fuselage. Increase the shaft offset."
        );
      if (mount === "under-wing-pod" && wing && ey > wing.y)
        warnings.push(
          "An under-wing podded engine sits below the wing plane. Lower the shaft height or switch mount."
        );
      if (mount === "over-wing-pod" && wing && ey < wing.y)
        warnings.push(
          "An over-wing podded engine sits above the wing plane. Raise the shaft height or switch mount."
        );
    } else if (mount === "rear-fuselage-pod") {
      if (body && ex < body.length * 0.45)
        warnings.push(
          "Rear-fuselage podded engines normally sit aft of the cabin and wing."
        );
      if (body && Math.abs(ez) - ew / 2 <= body.width / 2)
        warnings.push(
          "The rear-fuselage nacelle intersects the fuselage side. Increase the shaft offset for pylon clearance."
        );
    } else if (mount === "over-fuselage-pod") {
      if (body && ex >= 0 && ex <= body.length) {
        const f = frame(body, ex / body.length);
        if (ey - eh / 2 < f.y + f.ry * 0.85)
          warnings.push(
            "An over-fuselage podded engine should sit above the upper fuselage contour."
          );
      }
    } else if (mount === "rear-buried") {
      if (body && ex < body.length * 0.45)
        warnings.push(
          "A rear-buried engine normally sits in the aft half of the fuselage behind the cabin."
        );
    }
  }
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

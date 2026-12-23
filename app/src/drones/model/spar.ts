import { z } from "zod";

import type { Surface } from "./designFields";
import {
  readChoice,
  readNumber,
  type ChoiceField,
  type FieldSpec,
  type NumberField,
} from "./fields";
import { sectionDepth, type Point } from "./mesh";
import type { Draft } from "./study";
import {
  bendingMpa,
  stiffnessNm2,
  tubeKg,
  tubeOf,
  tubeOptions,
  type Tube,
  type TubeReading,
} from "./tube";
import { sectionAt, type Strip } from "./vortexLattice";

const positive = z.number().positive("Enter a value above zero.");
const KEANE = "Keane et al., Small Unmanned Fixed-wing Aircraft Design";
const NONE = "none";

export const SPAR_MATERIAL: ChoiceField = {
  id: "sparMaterial",
  kind: "choice",
  step: "equipment",
  label: "Spar material",
  hint: "The spar is the tube inside the wing that holds it straight. It sets how far the wing bends and when it breaks.",
  options: [
    ...tubeOptions,
    {
      value: NONE,
      label: "No tube spar",
      note: "The wing is held by its skin or by another kind of spar, which is not checked here",
    },
  ],
};
export const SPAR_OUTER: NumberField = {
  id: "sparOuter",
  kind: "number",
  step: "equipment",
  label: "Spar outside diameter",
  unit: "mm",
  schema: positive,
  hint: "One straight tube in each half of the wing, from the centreline to the tip at a quarter of the chord. It has to fit inside the wing all the way.",
  cite: `${KEANE}, sections 14.1 and 14.2`,
};
export const SPAR_WALL: NumberField = {
  id: "sparWall",
  kind: "number",
  step: "equipment",
  label: "Spar wall thickness",
  unit: "mm",
  schema: positive,
  hint: "Thickness of the tube wall. Pick a size that is sold, since tubes are rarely made to order.",
  typical: "0.75 to 2 mm for carbon tubes on aircraft up to 30 kg",
  cite: `${KEANE}, section 14.1`,
};
export const LOAD_FACTOR: NumberField = {
  id: "loadFactor",
  kind: "number",
  step: "equipment",
  label: "Design load factor",
  unit: "g",
  schema: z.number().min(1, "Level flight already needs 1."),
  hint: "How many times its own weight the wing must carry in a turn, a pull-up or a gust. Level flight is 1.",
  typical:
    "About 4 for a small drone, and 3.8 at most for manoeuvres under FAR 25",
  cite: `${KEANE}, section 11.3`,
};

/** What the spar needs entered, given the material chosen. */
export const sparFields = (draft: Draft): FieldSpec[] =>
  draft.choices[SPAR_MATERIAL.id] === NONE
    ? [SPAR_MATERIAL]
    : [SPAR_MATERIAL, SPAR_OUTER, SPAR_WALL, LOAD_FACTOR];

export const readSpar = (draft: Draft): TubeReading | { status: "none" } => {
  const material = readChoice(draft, SPAR_MATERIAL);
  if (material === NONE) return { status: "none" };
  return tubeOf(
    material,
    readNumber(draft, SPAR_OUTER),
    readNumber(draft, SPAR_WALL)
  );
};

const QUARTER = 0.25;

/** The right half of the spar, from the centreline to the tip, in metres. */
export function sparLine({ stations, dihedralDeg }: Surface): [Point, Point] {
  const root = stations[0];
  const tip = stations[stations.length - 1];
  return [
    [root.x + QUARTER * root.chord, 0, 0],
    [
      tip.x + QUARTER * tip.chord,
      tip.y,
      tip.y * Math.tan((dihedralDeg * Math.PI) / 180),
    ],
  ];
}

/** Something with a place in metres and a size in mm. */
interface Solid {
  point: Point;
  sizeMm: Point | null;
}

/** A box around the stretch of the spar that lies abreast of `part`. */
export function sparBox(
  wing: Surface,
  outerMm: number,
  { point: [, y], sizeMm }: Solid
): Solid | null {
  if (!sizeMm) return null;
  const [from, to] = sparLine(wing);
  const reach = sizeMm[1] / 2000;
  const near = Math.max(0, Math.abs(y) - reach);
  const far = Math.min(to[1], Math.abs(y) + reach);
  if (near >= far) return null;
  const [a, b] = [near, far].map((out) =>
    from.map((n, axis) => n + ((to[axis] - n) * out) / to[1])
  );
  return {
    point: [(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2],
    sizeMm: [
      Math.abs(b[0] - a[0]) * 1000 + outerMm,
      sizeMm[1],
      Math.abs(b[2] - a[2]) * 1000 + outerMm,
    ],
  };
}

const STEPS = 60;
const ELLIPSE_SAMPLES = 72;
const FIT_HALVINGS = 28;

/**
 * Unit-radius cross-section of the right half of the spar in a vertical plane
 * `y = const`, as two orthogonal axes in (x, z) and their semi-lengths.
 */
export function sparPlaneAxes(wing: Surface) {
  const [from, to] = sparLine(wing);
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  const len = Math.hypot(dx, dy, dz);
  const ax = dx / len;
  const ay = dy / len;
  const az = dz / len;
  const tilt = Math.hypot(ax, az);
  const major: [number, number] = tilt > 1e-12 ? [ax / tilt, az / tilt] : [1, 0];
  const minor: [number, number] = [-major[1], major[0]];
  return { from, to, axis: [ax, ay, az] as Point, major, minor, stretch: 1 / ay };
}

/** Whether a round spar of `outerMm` fits inside the wing section at `y`. */
export function sparFitsAt(
  wing: Surface,
  thickness: number,
  y: number,
  outerMm: number,
  plane = sparPlaneAxes(wing)
): boolean {
  const radius = outerMm / 2000;
  const { from, to, major, minor, stretch } = plane;
  const xCenter = from[0] + ((to[0] - from[0]) * y) / to[1];
  const { x: front, chord } = sectionAt(wing, y);
  const peakAngle = Math.atan2(minor[1], major[1] * stretch);
  const angles = [
    ...Array.from(
      { length: ELLIPSE_SAMPLES },
      (_, i) => (i / ELLIPSE_SAMPLES) * 2 * Math.PI
    ),
    peakAngle,
    peakAngle + Math.PI,
  ];
  for (const angle of angles) {
    const c = Math.cos(angle) * stretch;
    const s = Math.sin(angle);
    const ox = radius * (c * major[0] + s * minor[0]);
    const oz = radius * (c * major[1] + s * minor[1]);
    const frac = (xCenter + ox - front) / chord;
    if (frac <= 0 || frac >= 1) return false;
    if (Math.abs(oz) > 0.5 * sectionDepth(frac) * thickness * chord)
      return false;
  }
  return true;
}

/**
 * Largest round spar diameter that fits inside the wing along the spar axis,
 * in mm, and where the tightest point is. Accounts for inclination, sweep,
 * section curvature and every panel break.
 */
export function sparRoom(wing: Surface, thickness: number) {
  const plane = sparPlaneAxes(wing);
  const { from, to } = plane;
  const stations = [
    ...new Set([
      ...Array.from({ length: STEPS + 1 }, (_, step) => (to[1] * step) / STEPS),
      ...wing.stations.map(({ y }) => y),
    ]),
  ].sort((a, b) => a - b);
  return stations
    .map((y) => {
      const xCenter = from[0] + ((to[0] - from[0]) * y) / to[1];
      const { x: front, chord } = sectionAt(wing, y);
      const localMm =
        sectionDepth((xCenter - front) / chord) * thickness * chord * 1000;
      if (localMm <= 0) return { y, depthMm: 0 };
      let low = 0;
      let high = localMm;
      for (let step = 0; step < FIT_HALVINGS; step++) {
        const mid = (low + high) / 2;
        if (sparFitsAt(wing, thickness, y, mid, plane)) low = mid;
        else high = mid;
      }
      return { y, depthMm: low };
    })
    .reduce((least, next) => (next.depthMm < least.depthMm ? next : least));
}

/**
 * Bending of a uniform spar held at the centreline. Each strip of lift is a
 * point force, and what the forces do adds up. Keane et al., Table 14.1.
 */
export function sparLoad(
  tube: Tube,
  wing: Surface,
  strips: Strip[],
  newtonsPerMetre: number[],
  loadFactor: number
) {
  const [from, to] = sparLine(wing);
  const lengthM = Math.hypot(...to.map((n, i) => n - from[i]));
  const longer = lengthM / to[1];
  const stiffness = stiffnessNm2(tube);
  let momentNm = 0;
  let tipM = 0;
  strips.forEach(({ surface, y, width }, i) => {
    if (surface !== wing.id) return;
    const force = loadFactor * newtonsPerMetre[i] * width;
    const out = y * longer;
    momentNm += force * out;
    tipM += (force * out ** 2 * (3 * lengthM - out)) / (6 * stiffness);
  });
  const stressMpa = bendingMpa(tube, momentNm);
  return {
    momentNm,
    stressMpa,
    share: stressMpa / tube.material.strengthMpa,
    tipMm: tipM * 1000,
    kg: 2 * tubeKg(tube, lengthM),
  };
}

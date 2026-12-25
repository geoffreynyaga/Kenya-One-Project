import { z } from "zod";

import type { Body, Surface } from "./designFields";
import type { Part } from "./equipment";
import { liftsInHover } from "./hover";
import {
  readChoice,
  readNumber,
  type ChoiceField,
  type FieldSpec,
  type NumberField,
} from "./fields";
import { bodyWidthAt, type Station } from "./geometry";
import { sectionLoop, SMOOTH, type Face, type Point } from "./mesh";
import { readSpar, sparFitsAt, sparPlaneAxes } from "./spar";
import type { Draft } from "./study";
import { MM_PER_M, TUBE_MATERIALS } from "./tube";
import { sectionAt } from "./vortexLattice";

const KEANE = "Keane et al., Small Unmanned Fixed-wing Aircraft Design";
const NONE = "none";

export interface RibMaterial {
  id: string;
  label: string;
  /** Kilograms in a cubic metre. */
  density: number;
  cite: string;
}

export const RIB_MATERIALS: RibMaterial[] = [
  {
    id: "birch",
    label: "Birch plywood",
    density: 720,
    cite: "Raymer, Aircraft Design: A Conceptual Approach, Table 14.4",
  },
  {
    id: "nylon",
    label: "Printed nylon",
    density: 930,
    cite: "EOS, PA 2200 material data sheet",
  },
  ...TUBE_MATERIALS.map(({ id, label, density, cite }) => ({
    id,
    label,
    density,
    cite,
  })),
];

export const RIB_MATERIAL: ChoiceField = {
  id: "ribMaterial",
  kind: "choice",
  step: "equipment",
  label: "Rib material",
  hint: "Ribs are the flat plates across the wing that hold its shape and join the skin to the spar. A foam wing needs only a few, where it is joined or where a servo or hinge pulls on it.",
  options: [
    ...RIB_MATERIALS.map(({ id, label, density }) => ({
      value: id,
      label,
      note: `${density} kg/m³`,
    })),
    {
      value: NONE,
      label: "No ribs",
      note: "The wing is solid foam or a moulded shell that holds its own shape",
    },
  ],
};
const positive = z.number().positive("Enter a value above zero.");
const GAP_CITE =
  "Gudmundsson, General Aviation Aircraft Design, section 6.5, and " +
  `${KEANE}, section 3.4`;

export const RIB_GAP_BODY: NumberField = {
  id: "ribGapBody",
  kind: "number",
  step: "equipment",
  label: "Rib gap at the body",
  unit: "mm",
  schema: positive,
  hint: "The widest gap allowed between ribs beside the body, where the wing bends and twists hardest. The gap grows evenly from here to the tip.",
  typical:
    "About half the mean chord for a built-up wing. A foam wing needs only four or five ribs in each half",
  cite: GAP_CITE,
};
export const RIB_GAP_TIP: NumberField = {
  id: "ribGapTip",
  kind: "number",
  step: "equipment",
  label: "Rib gap at the tip",
  unit: "mm",
  schema: positive,
  hint: "The widest gap allowed between ribs at the wing tip, where the loads are small.",
  typical:
    "About one mean chord for a built-up wing. A foam wing needs only four or five ribs in each half",
  cite: GAP_CITE,
};
export const RIB_THICKNESS: NumberField = {
  id: "ribThickness",
  kind: "number",
  step: "equipment",
  label: "Rib thickness",
  unit: "mm",
  schema: positive,
  hint: "Thickness of the plate each rib is cut or printed from.",
  typical:
    "3 to 10 mm for laser-cut plywood and 1.5 to 8 mm for printed parts, on aircraft up to 30 kg",
  cite: `${KEANE}, section 14.1`,
};

/** What the ribs need entered, given the material chosen. */
export const ribFields = (draft: Draft): FieldSpec[] =>
  draft.choices[RIB_MATERIAL.id] === NONE
    ? [RIB_MATERIAL]
    : [RIB_MATERIAL, RIB_GAP_BODY, RIB_GAP_TIP, RIB_THICKNESS];

export interface Ribs {
  material: RibMaterial;
  /** Widest gap allowed at the body and at the tip. */
  gapsMm: [number, number];
  thicknessMm: number;
}

/** Upper bound on ribs per half-wing to prevent runaway geometry allocation. */
export const MAX_RIBS_PER_HALF = 200;

export type RibReading =
  | { status: "ok"; ribs: Ribs }
  | { status: "invalid"; message: string }
  | { status: "open" | "none" };

export function readRibs(draft: Draft): RibReading {
  const choice = readChoice(draft, RIB_MATERIAL);
  if (choice === NONE) return { status: "none" };
  const material = RIB_MATERIALS.find(({ id }) => id === choice);
  const [body, tip, thickness] = [RIB_GAP_BODY, RIB_GAP_TIP, RIB_THICKNESS].map(
    (field) => readNumber(draft, field)
  );
  if (
    !material ||
    body.status !== "ok" ||
    tip.status !== "ok" ||
    thickness.status !== "ok"
  )
    return { status: "open" };
  if (body.value <= thickness.value || tip.value <= thickness.value)
    return {
      status: "invalid",
      message: "Rib gaps must be wider than the rib thickness.",
    };
  return {
    status: "ok",
    ribs: {
      material,
      gapsMm: [body.value, tip.value],
      thicknessMm: thickness.value,
    },
  };
}

/** Half the width of the body where it is widest along the root of the wing. */
export function bodySide(body: Body, { chord }: Station): number {
  const places = Array.from({ length: 21 }, (_, i) => (i / 20) * chord);
  return Math.max(...places.map((x) => bodyWidthAt(body, x))) / 2;
}

/** A rib at a break is left out this close to another, in metres. */
const SAME_PLACE_M = 0.05;
const EPS = 1e-9;

/**
 * Inner and outer spanwise edges of parts fixed to either half of the wing,
 * reflected onto the positive half-span so both sides stay clear and symmetric.
 */
const edgesOf = (parts: Part[], kinds: Part["kind"][]): [number, number][] =>
  parts.flatMap(({ kind, point: [, y], sizeMm, estimate, boomMm, tilts }) => {
    const width = liftsInHover({ kind, tilts })
      ? boomMm
      : (sizeMm ?? estimate?.sizeMm)?.[1];
    if (!kinds.includes(kind) || !width) return [];
    const halfWidth = width / 2 / MM_PER_M;
    const low = y - halfWidth;
    const high = y + halfWidth;
    const reflected: [number, number][] = [];
    if (high > 0) reflected.push([Math.max(0, low), high]);
    if (low < 0) reflected.push([Math.max(0, -high), -low]);
    return reflected;
  });

/** Merge overlapping or touching intervals sorted ascending. */
function mergeIntervals(intervals: [number, number][]): [number, number][] {
  if (!intervals.length) return [];
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [[...sorted[0]]];
  for (const [start, end] of sorted.slice(1)) {
    const prev = merged[merged.length - 1];
    if (start <= prev[1] + EPS) prev[1] = Math.max(prev[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

const blockedBy = (y: number, blocked: [number, number][]) =>
  blocked.find(([a, b]) => y > a + EPS && y < b - EPS);

export type RibPlan =
  | { status: "ok"; places: number[] }
  | { status: "invalid"; message: string };

/**
 * Compute and validate rib centre stations for one half-wing before allocating
 * geometry. Rejects impossible thickness/spacing combinations or counts above
 * `MAX_RIBS_PER_HALF`, excludes occupied boom/motor/servo/ESC intervals from
 * both halves, and verifies every final rib clears all obstacles and neighbours.
 */
export function ribPlan(
  { stations }: Surface,
  body: Body | null,
  parts: Part[],
  { gapsMm, thicknessMm }: Ribs
): RibPlan {
  if (
    !(thicknessMm > 0) ||
    !(gapsMm[0] > thicknessMm) ||
    !(gapsMm[1] > thicknessMm)
  )
    return {
      status: "invalid",
      message: "Rib gaps must be wider than the rib thickness.",
    };
  const half = thicknessMm / 2 / MM_PER_M;
  const tip = stations[stations.length - 1].y - half;
  const side = (body ? bodySide(body, stations[0]) : 0) + half;
  if (tip <= side + EPS)
    return {
      status: "invalid",
      message: "Wing span outboard of the body is too narrow for these ribs.",
    };

  const armIntervals = edgesOf(parts, ["lift", "motor"]);
  const boxIntervals = edgesOf(parts, ["servo", "esc"]);
  const blocked = mergeIntervals(
    [...armIntervals, ...boxIntervals].map(
      ([a, b]): [number, number] => [a - half, b + half]
    )
  );
  const inside = (y: number) => y > side + 2 * half && y < tip - 2 * half;
  const arms = armIntervals
    .flatMap(([inner, outer]) => [inner - half, outer + half])
    .filter((y) => inside(y) && !blockedBy(y, blocked));
  const fixed = [side, tip];
  // Front and rear motors share an arm, so their ribs coincide.
  for (const y of arms)
    if (fixed.every((at) => Math.abs(at - y) >= 2 * half - EPS)) fixed.push(y);
  for (const { y } of stations.slice(1, -1))
    if (
      inside(y) &&
      !blockedBy(y, blocked) &&
      fixed.every((at) => Math.abs(at - y) >= SAME_PLACE_M)
    )
      fixed.push(y);
  fixed.sort((a, b) => a - b);

  const [near, far] = gapsMm.map((gap) => gap / MM_PER_M);
  const growth = (far - near) / (tip - side);
  const gapAt = (y: number) => near + growth * (y - side);

  // Check total rib budget before allocating any gap arrays.
  const segmentCounts: number[] = [];
  let total = 1;
  for (let i = 1; i < fixed.length; i++) {
    const from = fixed[i - 1];
    const to = fixed[i];
    const covered = blocked.some(([a, b]) => a <= from + EPS && b >= to - EPS);
    if (covered) {
      segmentCounts.push(1);
      total += 1;
      continue;
    }
    const ratio = gapAt(to) / gapAt(from);
    const even = Math.abs(ratio - 1) < EPS;
    const gaps = even ? (to - from) / gapAt(from) : Math.log(ratio) / growth;
    const count = Math.max(1, Math.ceil(gaps - EPS));
    if (!Number.isFinite(count) || total + count > MAX_RIBS_PER_HALF)
      return {
        status: "invalid",
        message: `Too many ribs (more than ${MAX_RIBS_PER_HALF} per side). Increase the rib gap.`,
      };
    segmentCounts.push(count);
    total += count;
  }

  const placed: number[] = [fixed[0]];
  const canPlace = (y: number, low: number, high: number) =>
    y >= low + 2 * half - EPS &&
    y <= high - 2 * half + EPS &&
    !blockedBy(y, blocked) &&
    placed.every((at) => Math.abs(at - y) >= 2 * half - EPS);

  for (let i = 1; i < fixed.length; i++) {
    const from = fixed[i - 1];
    const to = fixed[i];
    const count = segmentCounts[i - 1];
    if (count > 1) {
      const ratio = gapAt(to) / gapAt(from);
      const even = Math.abs(ratio - 1) < EPS;
      for (let step = 0; step < count - 1; step++) {
        const share = (step + 1) / count;
        const raw = even
          ? from + share * (to - from)
          : side + (gapAt(from) * ratio ** share - near) / growth;
        const hit = blockedBy(raw, blocked);
        if (!hit) {
          if (canPlace(raw, from, to)) placed.push(raw);
          continue;
        }
        const [a, b] = hit;
        const candidates = raw - a < b - raw ? [a, b] : [b, a];
        const clear = candidates.find((at) => canPlace(at, from, to));
        if (clear !== undefined) placed.push(clear);
      }
    }
    placed.push(to);
  }
  placed.sort((a, b) => a - b);
  return { status: "ok", places: placed };
}

/**
 * How far out the middle of each rib of one half stands, in metres. Each
 * motor arm is held between two ribs, and one stands at the body, the tip and
 * each break. Occupied equipment intervals on either wing are excluded.
 */
export function ribPlaces(
  wing: Surface,
  body: Body | null,
  parts: Part[],
  ribs: Ribs
): number[] {
  const plan = ribPlan(wing, body, parts, ribs);
  return plan.status === "ok" ? plan.places : [];
}

/** The outline of a rib at `y`, as the wing surface itself. */
function outlineAt(
  wing: Surface,
  thickness: number,
  y: number,
  side: 1 | -1
): Face {
  const { x, chord } = sectionAt(wing, y);
  const z = y * Math.tan((wing.dihedralDeg * Math.PI) / 180);
  return sectionLoop(thickness, SMOOTH.section).map(([along, up]): Point => [
    x + along * chord,
    side * y,
    z + up * chord,
  ]);
}

/** Every rib of both halves as flat faces, for drawing. */
export function ribFaces(
  wing: Surface,
  thickness: number,
  places: number[],
  { thicknessMm }: Ribs
): Face[] {
  const half = thicknessMm / 2 / MM_PER_M;
  return ([1, -1] as const).flatMap((side) =>
    places.flatMap((y) => {
      const [inner, outer] = [y - half, y + half].map((at) =>
        outlineAt(wing, thickness, at, side)
      );
      const rim = inner.map((a, i): Face => {
        const next = (i + 1) % inner.length;
        return [a, inner[next], outer[next], outer[i]];
      });
      return [inner, [...outer].reverse(), ...rim];
    })
  );
}

const areaOf = (loop: [number, number][]) =>
  Math.abs(
    loop.reduce((sum, [x, y], i) => {
      const [nextX, nextY] = loop[(i + 1) % loop.length];
      return sum + x * nextY - nextX * y;
    }, 0)
  ) / 2;

/** Whether a spar tube of `outerMm` passes cleanly through both faces of a rib. */
export function ribHasSparHole(
  wing: Surface,
  thickness: number,
  y: number,
  thicknessMm: number,
  outerMm: number,
  plane = sparPlaneAxes(wing)
): boolean {
  const half = thicknessMm / 2 / MM_PER_M;
  return (
    sparFitsAt(wing, thickness, y - half, outerMm, plane) &&
    sparFitsAt(wing, thickness, y + half, outerMm, plane)
  );
}

/**
 * Mass of the ribs of both halves, each solid less the oblique cylindrical
 * volume removed for the spar opening where the spar fits inside the rib.
 */
export function ribsKg(
  draft: Draft,
  wing: Surface,
  thickness: number,
  places: number[],
  { material, thicknessMm }: Ribs
): number {
  const spar = readSpar(draft);
  const plane = spar.status === "ok" ? sparPlaneAxes(wing) : null;
  const hole =
    spar.status === "ok" && plane
      ? (Math.PI / 4) * (spar.tube.outerMm / MM_PER_M) ** 2 * plane.stretch
      : 0;
  const shape = areaOf(sectionLoop(thickness, SMOOTH.section));
  const area = places.reduce((sum, y) => {
    const cutout =
      spar.status === "ok" &&
      plane &&
      ribHasSparHole(wing, thickness, y, thicknessMm, spar.tube.outerMm, plane)
        ? hole
        : 0;
    return sum + Math.max(0, shape * sectionAt(wing, y).chord ** 2 - cutout);
  }, 0);
  return (2 * area * material.density * thicknessMm) / MM_PER_M;
}

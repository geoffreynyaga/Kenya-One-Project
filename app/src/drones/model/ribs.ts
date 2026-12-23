import { z } from "zod";

import type { Body, Surface } from "./designFields";
import type { Part } from "./equipment";
import {
  readChoice,
  readNumber,
  type ChoiceField,
  type FieldSpec,
  type NumberField,
} from "./fields";
import { bodyWidthAt, type Station } from "./geometry";
import { sectionLoop, SMOOTH, type Face, type Point } from "./mesh";
import { readSpar } from "./spar";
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

export function readRibs(
  draft: Draft
): { status: "ok"; ribs: Ribs } | { status: "open" | "none" } {
  const choice = readChoice(draft, RIB_MATERIAL);
  if (choice === NONE) return { status: "none" };
  const material = RIB_MATERIALS.find(({ id }) => id === choice);
  const [body, tip, thickness] = [RIB_GAP_BODY, RIB_GAP_TIP, RIB_THICKNESS].map(
    (field) => readNumber(draft, field)
  );
  return material &&
    body.status === "ok" &&
    tip.status === "ok" &&
    thickness.status === "ok"
    ? {
        status: "ok",
        ribs: {
          material,
          gapsMm: [body.value, tip.value],
          thicknessMm: thickness.value,
        },
      }
    : { status: "open" };
}

/** Half the width of the body where it is widest along the root of the wing. */
export function bodySide(body: Body, { chord }: Station): number {
  const places = Array.from({ length: 21 }, (_, i) => (i / 20) * chord);
  return Math.max(...places.map((x) => bodyWidthAt(body, x))) / 2;
}

/** A rib at a break is left out this close to another, in metres. */
const SAME_PLACE_M = 0.05;

/** Inner and outer edge of what is fixed to the right half of the wing. */
const edgesOf = (parts: Part[], kinds: Part["kind"][]) =>
  parts.flatMap(({ kind, point: [, y], sizeMm, estimate, boomMm }) => {
    const width = kind === "lift" ? boomMm : (sizeMm ?? estimate?.sizeMm)?.[1];
    if (!kinds.includes(kind) || !width) return [];
    return [[y - width / 2 / MM_PER_M, y + width / 2 / MM_PER_M]];
  });

/**
 * How far out the middle of each rib of the right half stands, in metres. Each
 * motor arm is held between two ribs, and one stands at the body, the tip and
 * each break. Ribs in the gaps left move aside for a servo or a controller.
 */
export function ribPlaces(
  { stations }: Surface,
  body: Body | null,
  parts: Part[],
  { gapsMm, thicknessMm }: Ribs
): number[] {
  const half = thicknessMm / 2 / MM_PER_M;
  const tip = stations[stations.length - 1].y - half;
  const side = (body ? bodySide(body, stations[0]) : 0) + half;
  const inside = (y: number) => y > side + 2 * half && y < tip - 2 * half;
  const arms = edgesOf(parts, ["lift", "motor"])
    .flatMap(([inner, outer]) => [inner - half, outer + half])
    .filter(inside);
  const fixed = [side, tip];
  // Front and rear motors share an arm, so their ribs coincide.
  for (const y of arms)
    if (fixed.every((at) => Math.abs(at - y) >= 2 * half)) fixed.push(y);
  for (const { y } of stations.slice(1, -1))
    if (inside(y) && fixed.every((at) => Math.abs(at - y) >= SAME_PLACE_M))
      fixed.push(y);
  fixed.sort((a, b) => a - b);

  const [near, far] = gapsMm.map((gap) => gap / MM_PER_M);
  const growth = (far - near) / (tip - side);
  const gapAt = (y: number) => near + growth * (y - side);
  const boxes = edgesOf(parts, ["servo", "esc"]);
  const beside = (y: number) => {
    const box = boxes.find(([a, b]) => y > a - half && y < b + half);
    if (!box) return y;
    return y - box[0] < box[1] - y ? box[0] - half : box[1] + half;
  };
  return fixed.flatMap((to, i) => {
    if (i === 0) return [to];
    const from = fixed[i - 1];
    // Gaps that each fit where they stand, counted as the integral of dy ÷ gap.
    const ratio = gapAt(to) / gapAt(from);
    const even = Math.abs(ratio - 1) < 1e-9;
    const gaps = even ? (to - from) / gapAt(from) : Math.log(ratio) / growth;
    const count = Math.max(1, Math.ceil(gaps - 1e-9));
    return Array.from({ length: count }, (_, step) => {
      if (step + 1 === count) return to;
      const share = (step + 1) / count;
      return beside(
        even
          ? from + share * (to - from)
          : side + (gapAt(from) * ratio ** share - near) / growth
      );
    });
  });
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

/** Mass of the ribs of both halves, each solid but for the hole for the spar. */
export function ribsKg(
  draft: Draft,
  wing: Surface,
  thickness: number,
  places: number[],
  { material, thicknessMm }: Ribs
): number {
  const spar = readSpar(draft);
  const hole =
    spar.status === "ok"
      ? (Math.PI / 4) * (spar.tube.outerMm / MM_PER_M) ** 2
      : 0;
  const shape = areaOf(sectionLoop(thickness, SMOOTH.section));
  const area = places.reduce(
    (sum, y) => sum + shape * sectionAt(wing, y).chord ** 2 - hole,
    0
  );
  return (2 * area * material.density * thicknessMm) / MM_PER_M;
}

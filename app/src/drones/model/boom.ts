import { z } from "zod";

import { GRAVITY_MPS2 } from "../../domain/constants";
import type { Part } from "./equipment";
import {
  readChoice,
  readNumber,
  type ChoiceField,
  type NumberField,
} from "./fields";
import type { RotorArm } from "./hover";
import type { LiftSystem } from "./liftSystem";
import type { Draft } from "./study";
import {
  bendingMpa,
  endLoad,
  TUBE_MATERIALS,
  tubeKg,
  tubeSize,
  type Tube,
} from "./tube";

const positive = z.number().positive("Enter a value above zero.");
const KEANE = "Keane et al., Small Unmanned Fixed-wing Aircraft Design";

export const BOOM_MATERIAL: ChoiceField = {
  id: "boomMaterial",
  kind: "choice",
  step: "equipment",
  label: "Boom material",
  hint: "What the two tubes that carry the lift motors are made of. It sets their stiffness, strength and mass.",
  options: TUBE_MATERIALS.map(
    ({ id, label, density, modulusGpa, strengthMpa }) => ({
      value: id,
      label,
      note: `${modulusGpa} GPa stiffness, ${strengthMpa} MPa strength, ${density} kg/m³`,
    })
  ),
};
export const BOOM_OUTER: NumberField = {
  id: "boomOuter",
  kind: "number",
  step: "equipment",
  label: "Boom outside diameter",
  unit: "mm",
  schema: positive,
  hint: "Each tube runs from the front lift motor to the rear one on its side. A wider tube bends far less for the same mass.",
  cite: `${KEANE}, Table 15.1`,
};
export const BOOM_WALL: NumberField = {
  id: "boomWall",
  kind: "number",
  step: "equipment",
  label: "Boom wall thickness",
  unit: "mm",
  schema: positive,
  hint: "Thickness of the tube wall. Pick a size that is sold, since tubes are rarely made to order.",
  typical: "0.75 to 2 mm for carbon tubes on aircraft up to 30 kg",
  cite: `${KEANE}, section 14.1`,
};
export const BOOM_FIELDS = [BOOM_MATERIAL, BOOM_OUTER, BOOM_WALL];

export type BoomReading =
  | { status: "ok"; tube: Tube }
  | { status: "open" }
  | { status: "invalid"; message: string };

/** The tube under each pair of lift motors, once every entry is settled. */
export function readBoom(draft: Draft): BoomReading {
  const choice = readChoice(draft, BOOM_MATERIAL);
  const material = TUBE_MATERIALS.find(({ id }) => id === choice);
  const outer = readNumber(draft, BOOM_OUTER);
  const wall = readNumber(draft, BOOM_WALL);
  if (!material || outer.status !== "ok" || wall.status !== "ok")
    return { status: "open" };
  const size = tubeSize.safeParse({
    outerMm: outer.value,
    wallMm: wall.value,
  });
  return size.success
    ? { status: "ok", tube: { ...size.data, material } }
    : { status: "invalid", message: size.error.issues[0].message };
}

/** Front and rear lift motor of each boom, left then right. */
export function boomPairs(parts: Part[]): [Part, Part][] {
  const lifts = parts.filter(({ kind }) => kind === "lift");
  return [-1, 1].flatMap((side) => {
    const pair = lifts
      .filter(({ point }) => Math.sign(point[1]) === side)
      .sort((a, b) => a.point[0] - b.point[0]);
    return pair.length === 2 ? [[pair[0], pair[1]] as [Part, Part]] : [];
  });
}

/** The longest arm with its motor at full bench thrust, and both tubes' mass. */
export function boomLoad(
  tube: Tube,
  { test }: LiftSystem,
  arms: RotorArm[],
  parts: Part[]
) {
  const armM = Math.max(...arms.map((arm) => arm.armM));
  const forceN = test.thrustKg * GRAVITY_MPS2;
  const momentNm = forceN * armM;
  const stressMpa = bendingMpa(tube, momentNm);
  const lengthM = boomPairs(parts).reduce(
    (sum, [front, rear]) =>
      sum + Math.hypot(...front.point.map((at, i) => rear.point[i] - at)),
    0
  );
  return {
    armM,
    momentNm,
    stressMpa,
    share: stressMpa / tube.material.strengthMpa,
    ...endLoad(tube, forceN, armM),
    kg: tubeKg(tube, lengthM),
  };
}

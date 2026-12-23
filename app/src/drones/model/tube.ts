import { z } from "zod";

import type { ChoiceOption, Reading } from "./fields";

export const MM_PER_M = 1000;

export interface TubeMaterial {
  id: string;
  label: string;
  /** Kilograms in a cubic metre. */
  density: number;
  /** Stiffness along the tube, in GPa. */
  modulusGpa: number;
  /** Stress at which the tube fails or stays bent, in MPa. */
  strengthMpa: number;
  cite: string;
}

export const TUBE_MATERIALS: TubeMaterial[] = [
  {
    id: "carbon",
    label: "Woven carbon fibre",
    density: 1600,
    modulusGpa: 70,
    strengthMpa: 570,
    cite: "Keane et al., Small Unmanned Fixed-wing Aircraft Design, Table 18.1",
  },
  {
    id: "aluminium",
    label: "Aluminium 6061-T6",
    density: 2713,
    modulusGpa: 68.3,
    strengthMpa: 248,
    cite: "Gudmundsson, General Aviation Aircraft Design, Table 5-4",
  },
];

export const tubeOptions: ChoiceOption[] = TUBE_MATERIALS.map(
  ({ id, label, density, modulusGpa, strengthMpa }) => ({
    value: id,
    label,
    note: `${modulusGpa} GPa stiffness, ${strengthMpa} MPa strength, ${density} kg/m³`,
  })
);

/** A round tube with one wall thickness along its length. */
export interface Tube {
  outerMm: number;
  wallMm: number;
  material: TubeMaterial;
}

const tubeSize = z
  .object({ outerMm: z.number().positive(), wallMm: z.number().positive() })
  .refine(
    ({ outerMm, wallMm }) => 2 * wallMm <= outerMm,
    "The wall is thicker than half the diameter."
  );

export type TubeReading =
  | { status: "ok"; tube: Tube }
  | { status: "open" }
  | { status: "invalid"; message: string };

/** A tube from its entries, once every one of them is settled. */
export function tubeOf(
  materialId: string | null,
  outer: Reading,
  wall: Reading
): TubeReading {
  const material = TUBE_MATERIALS.find(({ id }) => id === materialId);
  if (!material || outer.status !== "ok" || wall.status !== "ok")
    return { status: "open" };
  const size = tubeSize.safeParse({ outerMm: outer.value, wallMm: wall.value });
  return size.success
    ? { status: "ok", tube: { ...size.data, material } }
    : { status: "invalid", message: size.error.issues[0].message };
}

const insideMm = ({ outerMm, wallMm }: Tube) => outerMm - 2 * wallMm;

/** Second moment of area about a diameter, in mm⁴. */
const secondMoment = (tube: Tube) =>
  (Math.PI / 64) * (tube.outerMm ** 4 - insideMm(tube) ** 4);

export const tubeKg = (tube: Tube, lengthM: number) =>
  ((Math.PI / 4) *
    (tube.outerMm ** 2 - insideMm(tube) ** 2) *
    lengthM *
    tube.material.density) /
  MM_PER_M ** 2;

/** Highest stress across the tube where it is bent by `momentNm`, in MPa. */
export const bendingMpa = (tube: Tube, momentNm: number) =>
  (momentNm * MM_PER_M * tube.outerMm) / 2 / secondMoment(tube);

/** Moment needed to bend the tube to a radius of one metre, in N·m². */
export const stiffnessNm2 = (tube: Tube) =>
  (tube.material.modulusGpa * secondMoment(tube)) / MM_PER_M;

/** How far the free end of a tube held at the other end moves and tilts. */
export function endLoad(tube: Tube, forceN: number, armM: number) {
  const stiffness = stiffnessNm2(tube);
  return {
    movesMm: ((forceN * armM ** 3) / (3 * stiffness)) * MM_PER_M,
    tiltsDeg: ((forceN * armM ** 2) / (2 * stiffness)) * (180 / Math.PI),
  };
}

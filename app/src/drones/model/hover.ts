import { GRAVITY_MPS2 } from "../../domain/constants";
import type { Part } from "./equipment";
import type { Surface } from "./designFields";
import type { Point } from "./mesh";
import { sectionAt } from "./vortexLattice";

export interface HoverRotor {
  id: string;
  /** What this rotor carries in a still hover, in kilograms of force. */
  thrustKg: number;
  /** Speed of the air through the disc, in metres a second. */
  discMps: number;
}

/**
 * Thrust each lift rotor gives in a level hover without wind. The weight hangs
 * from the centre of gravity, so a rotor closer to it carries more. Of the
 * splits that balance, this is the one with the least spread.
 */
export function hoverRotors(
  parts: Part[],
  cg: Point,
  massKg: number,
  density: number
): HoverRotor[] | null {
  const rotors = parts.filter(
    ({ kind, propDiameterMm }) => kind === "lift" && propDiameterMm
  );
  if (rotors.length < 3) return null;
  const spread = [0, 1].map((axis) => {
    const middle =
      rotors.reduce((sum, { point }) => sum + point[axis], 0) / rotors.length;
    const square = rotors.reduce(
      (sum, { point }) => sum + (point[axis] - middle) ** 2,
      0
    );
    return { middle, square };
  });
  if (spread.some(({ square }) => square === 0)) return null;
  return rotors.map(({ id, point, propDiameterMm }) => {
    const share = spread.reduce(
      (sum, { middle, square }, axis) =>
        sum + ((cg[axis] - middle) * (point[axis] - middle)) / square,
      1 / rotors.length
    );
    const thrustKg = share * massKg;
    const area = Math.PI * (propDiameterMm! / 2000) ** 2;
    return {
      id,
      thrustKg,
      discMps: Math.sqrt(
        (Math.max(0, thrustKg) * GRAVITY_MPS2) / (2 * density * area)
      ),
    };
  });
}

export interface RotorArm {
  id: string;
  /** Rotor axis to the nearest edge of the wing, along the boom. */
  armM: number;
  /** Blade tip to that edge. Negative when the disc covers the wing. */
  wingGapM: number;
  /** Blade tip to blade tip of the nearest other lift rotor. */
  rotorGapM: number;
}

/** Distances that set the boom length, seen from above. */
export function rotorArms(parts: Part[], wing: Surface): RotorArm[] {
  const rotors = parts.filter(
    ({ kind, propDiameterMm }) => kind === "lift" && propDiameterMm
  );
  return rotors.map(({ id, point: [x, y], propDiameterMm }) => {
    const { x: front, chord } = sectionAt(wing, Math.abs(y));
    const armM = Math.max(front - x, x - front - chord, 0);
    const radius = propDiameterMm! / 2000;
    const gaps = rotors
      .filter((other) => other.id !== id)
      .map(
        ({ point, propDiameterMm: across }) =>
          Math.hypot(point[0] - x, point[1] - y) - radius - across! / 2000
      );
    return { id, armM, wingGapM: armM - radius, rotorGapM: Math.min(...gaps) };
  });
}

/**
 * Speed of the air below a hovering rotor over its speed through the disc, at
 * `down` radii below. It doubles far below, as momentum theory requires, and
 * between follows the flow on the axis of a cylinder of vortices.
 */
export const washSpeed = (down: number) => 1 + down / Math.hypot(down, 1);

/** Radius of that column of air over the rotor radius, as it speeds up. */
export const washRadius = (down: number) => 1 / Math.sqrt(washSpeed(down));

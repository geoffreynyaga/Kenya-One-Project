import { z } from "zod";

import { GRAVITY_MPS2 } from "../../domain/constants";
import { altitudeProfile } from "./altitudeFields";
import { geometryOf } from "./designFields";
import { densityKgM3 } from "./energy";
import { isPetrol, selectedEngine } from "./engine";
import { CLIMB_RATE } from "./energyFields";
import { evaluate, LAUNCH_MARGIN } from "./evaluate";
import { LAUNCH_SPEED, MAX_LIFT } from "./evidenceFields";
import { readChoice, readNumber, type NumberField } from "./fields";
import { LAUNCH } from "./launchFields";
import { installedPower } from "./powerSystem";
import { inducedFactor, zeroLiftDrag } from "./sizing";
import {
  CONTROLLER_EFFICIENCY,
  CRUISE_SPEED,
  FRICTION,
  MOTOR_EFFICIENCY,
  PROPELLER_EFFICIENCY,
  SPAN_EFFICIENCY,
} from "./sizingFields";
import type { Draft } from "./study";

export const CONSTRAINT_TURN_G: NumberField = {
  id: "constraintTurnG",
  kind: "number",
  step: "constraints",
  label: "Sustained turn load",
  unit: "g",
  optional: true,
  schema: z.number().min(1, "Level flight is 1 g."),
  hint: "Sustained bank load factor at cruise speed (1 / cos φ). Leave blank for 1.4 g (~45° bank).",
  typical: "1.15 (30° bank) to 1.41 (45° bank)",
  cite: "Gudmundsson, General Aviation Aircraft Design, Eq. 3-1",
};

export const CONSTRAINT_CEILING_ROC: NumberField = {
  id: "constraintCeilingRoc",
  kind: "number",
  step: "constraints",
  label: "Ceiling climb rate",
  unit: "m/s",
  optional: true,
  schema: z.number().positive("Enter a value above zero."),
  hint: "Minimum rate of climb still available at the mission ceiling altitude. Leave blank for 0.5 m/s (~100 fpm).",
  typical: "0.5 m/s (100 fpm)",
  cite: "Gudmundsson, General Aviation Aircraft Design, Eq. 3-6",
};

export const CONSTRAINT_FIELDS = [CONSTRAINT_TURN_G, CONSTRAINT_CEILING_ROC];

export interface ConstraintPoint {
  wingLoadingKgM2: number;
  cruiseWPerKg: number;
  climbWPerKg: number;
  turnWPerKg: number;
  ceilingWPerKg: number;
  envelopeWPerKg: number;
}

export interface ConstraintAnalysis {
  status: "ok";
  currentWingLoadingKgM2: number;
  stallLimitKgM2: number;
  /** Shaft power of an engine, or electrical power from the battery. */
  source: "shaft" | "electrical";
  availableWPerKg: number | null;
  requiredAtDesign: {
    cruiseWPerKg: number;
    climbWPerKg: number;
    turnWPerKg: number;
    ceilingWPerKg: number;
    bindingLabel: string;
    bindingWPerKg: number;
  };
  stallSatisfied: boolean;
  points: ConstraintPoint[];
}

export interface ConstraintBlocked {
  status: "blocked";
  message: string;
}

const numOr = (draft: Draft, field: NumberField, fallback: number) => {
  const r = readNumber(draft, field);
  return r.status === "ok" ? r.value : fallback;
};

/**
 * SI power-to-mass (W/kg), shaft or electrical, vs. wing-loading (kg/m²)
 * constraint plot (Gudmundsson Ch. 3 & Gundlach Ch. 4). Sweep bounds are derived from the
 * study's own wing loading and stall limit — never hardcoded to GA ranges.
 */
export function constraintAnalysis(
  draft: Draft
): ConstraintAnalysis | ConstraintBlocked {
  const geometry = geometryOf(draft);
  if (
    !geometry.wing ||
    geometry.areaM2 === null ||
    geometry.wettedM2 === null ||
    geometry.aspectRatio === null
  ) {
    return {
      status: "blocked",
      message: "Complete the wing geometry on Design to plot constraints.",
    };
  }
  const ev = evaluate(draft);
  if (ev.status !== "ok") {
    return {
      status: "blocked",
      message:
        "Complete Sizing, Energy, and Evidence so mass, drag, and CL max are known.",
    };
  }

  const cd0 = zeroLiftDrag(
    numOr(draft, FRICTION, 0.0055),
    geometry.wettedM2,
    geometry.areaM2
  );
  const k = inducedFactor(
    geometry.aspectRatio,
    numOr(draft, SPAN_EFFICIENCY, 0.8)
  );
  const petrol = isPetrol(draft);
  const toThrust =
    (numOr(draft, PROPELLER_EFFICIENCY, 80) / 100) *
    (petrol
      ? 1
      : (numOr(draft, MOTOR_EFFICIENCY, 95) / 100) *
        (numOr(draft, CONTROLLER_EFFICIENCY, 98) / 100));

  const { elevationM, ceilingM, phases } = altitudeProfile(draft);
  const launchAlt = Math.max(0, elevationM ?? 0);
  const cruiseAlt = Math.min(
    11000,
    launchAlt + Math.max(0, ...phases.map((p) => p.heightM ?? 0))
  );
  const ceilAlt = Math.min(11000, Math.max(cruiseAlt, ceilingM ?? cruiseAlt));

  const rhoLaunch = densityKgM3(launchAlt);
  const rhoCruise = densityKgM3(cruiseAlt);
  const rhoCeil = densityKgM3(ceilAlt);

  const vCruise = numOr(draft, CRUISE_SPEED, 72) / 3.6;
  const climbRate = numOr(draft, CLIMB_RATE, 2);
  const turnN = numOr(draft, CONSTRAINT_TURN_G, 1.4);
  const ceilRoc = numOr(draft, CONSTRAINT_CEILING_ROC, 0.5);
  const clMax = numOr(draft, MAX_LIFT, 1.2);
  const isVtol = readChoice(draft, LAUNCH) === "vtol";
  const targetStallMps = isVtol
    ? ev.stallKmh / 3.6
    : numOr(draft, LAUNCH_SPEED, ev.stallKmh * LAUNCH_MARGIN) /
      3.6 /
      LAUNCH_MARGIN;

  const stallLimitKgM2 =
    (0.5 * rhoLaunch * targetStallMps * targetStallMps * clMax) / GRAVITY_MPS2;
  const currentWS = ev.takeoffKg / geometry.areaM2;

  const evalAt = (ws: number): ConstraintPoint => {
    const cruiseWPerKg =
      ((0.5 * rhoCruise * vCruise ** 3 * cd0) / ws +
        (2 * k * GRAVITY_MPS2 ** 2 * ws) / (rhoCruise * vCruise)) /
      toThrust;

    const turnWPerKg =
      ((0.5 * rhoCruise * vCruise ** 3 * cd0) / ws +
        (2 * k * (turnN * GRAVITY_MPS2) ** 2 * ws) / (rhoCruise * vCruise)) /
      toThrust;

    const vBestClimb = Math.sqrt(
      ((2 * ws * GRAVITY_MPS2) / rhoLaunch) * Math.sqrt(k / (3 * cd0))
    );
    const climbWPerKg =
      (GRAVITY_MPS2 * climbRate +
        (0.5 * rhoLaunch * vBestClimb ** 3 * cd0) / ws +
        (2 * k * GRAVITY_MPS2 ** 2 * ws) / (rhoLaunch * vBestClimb)) /
      toThrust;

    const vCeil = Math.sqrt(
      ((2 * ws * GRAVITY_MPS2) / rhoCeil) * Math.sqrt(k / (3 * cd0))
    );
    const ceilingWPerKg =
      (GRAVITY_MPS2 * ceilRoc +
        (0.5 * rhoCeil * vCeil ** 3 * cd0) / ws +
        (2 * k * GRAVITY_MPS2 ** 2 * ws) / (rhoCeil * vCeil)) /
      toThrust;

    return {
      wingLoadingKgM2: ws,
      cruiseWPerKg,
      climbWPerKg,
      turnWPerKg,
      ceilingWPerKg,
      envelopeWPerKg: Math.max(
        cruiseWPerKg,
        climbWPerKg,
        turnWPerKg,
        ceilingWPerKg
      ),
    };
  };

  const minWS = Math.max(1, Math.min(currentWS, stallLimitKgM2) * 0.35);
  const maxWS = Math.max(currentWS * 1.8, stallLimitKgM2 * 1.4, minWS + 5);
  const count = 41;
  const points = Array.from({ length: count }, (_, i) =>
    evalAt(minWS + ((maxWS - minWS) * i) / (count - 1))
  );

  const atDesign = evalAt(currentWS);
  const pairs: [string, number][] = [
    ["Cruise speed", atDesign.cruiseWPerKg],
    ["Climb rate", atDesign.climbWPerKg],
    ["Sustained turn", atDesign.turnWPerKg],
    ["Service ceiling", atDesign.ceilingWPerKg],
  ];
  const [bindingLabel, bindingWPerKg] = pairs.reduce((best, next) =>
    next[1] > best[1] ? next : best
  );

  const installed = installedPower(draft);
  const availableW = installed
    ? installed.kit.battery.volts * installed.kit.battery.maxA
    : selectedEngine(draft)?.ratedW;
  const availableWPerKg = availableW ? availableW / ev.takeoffKg : null;

  return {
    status: "ok",
    currentWingLoadingKgM2: currentWS,
    stallLimitKgM2,
    source: petrol ? "shaft" : "electrical",
    availableWPerKg,
    requiredAtDesign: {
      cruiseWPerKg: atDesign.cruiseWPerKg,
      climbWPerKg: atDesign.climbWPerKg,
      turnWPerKg: atDesign.turnWPerKg,
      ceilingWPerKg: atDesign.ceilingWPerKg,
      bindingLabel,
      bindingWPerKg,
    },
    stallSatisfied: currentWS <= stallLimitKgM2 * 1.001,
    points,
  };
}

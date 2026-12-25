import { GRAVITY_MPS2 } from "../../domain/constants";
import { readChoice } from "./fields";
import { packVolts, type Hardware } from "./hardware";
import { LAUNCH } from "./launchFields";
import { LIFT, LIFT_LAYOUT } from "./layoutFields";
import type { Point } from "./mesh";
import type { Draft } from "./study";

/** One motor, propeller and controller that only lift the aircraft. */
export interface LiftSystem {
  id: string;
  name: string;
  volts: number;
  /** Motor, propeller and controller together. */
  kg: number;
  /** Motor length, width and height with its shaft upright. */
  sizeMm: Point;
  propDiameterMm: number;
  propPitchMm: number;
  /** Highest static bench test row for this voltage and propeller. */
  test: { volts: number; amps: number; thrustKg: number };
  sources: { name: string; url: string }[];
}

/** Two on each side, ahead of the wing and behind it. */
export const LIFT_ROTORS = 4;
export const LIFT_ID = "liftSystemId";

const MM_PER_INCH = 25.4;
const SHOP = "https://www.ligpower.com/product/";

const air40 = {
  name: "T-MOTOR AIR 40A",
  grams: 26,
  url: "https://www.robotshop.com/products/t-motor-40a-air-multirotor-esc",
};
const alpha60 = {
  name: "T-MOTOR ALPHA 60A 12S",
  grams: 73,
  url: `${SHOP}alpha-60a-12s-esc.html`,
};
const mn3508 = {
  grams: 103,
  sizeMm: [41.8, 41.8, 26.5] as Point,
  url: `${SHOP}mn3508-kv580-motor-navigator-type.html`,
};

interface Row {
  id: string;
  cells: number;
  motor: { name: string; grams: number; sizeMm: Point; url: string };
  prop: { diameter: number; pitch: number; grams: number; url: string };
  esc: { name: string; grams: number; url: string };
  test: LiftSystem["test"];
}

// Least thrust first. A saved study stores the ID, so never change one.
const ROWS: Row[] = [
  {
    id: "mn3508-580-14-4s",
    cells: 4,
    motor: { ...mn3508, name: "MN3508 580 KV" },
    prop: {
      diameter: 14,
      pitch: 4.8,
      grams: 15,
      url: `${SHOP}14x4-8-polish-carbon-fiber-propeller.html`,
    },
    esc: air40,
    test: { volts: 14.8, amps: 15.2, thrustKg: 1.52 },
  },
  {
    id: "mn3508-380-15-6s",
    cells: 6,
    motor: { ...mn3508, name: "MN3508 380 KV" },
    prop: {
      diameter: 15,
      pitch: 5,
      grams: 21,
      url: `${SHOP}15x5-polish-carbon-fiber-propelller.html`,
    },
    esc: air40,
    test: { volts: 22.2, amps: 13.3, thrustKg: 1.88 },
  },
  {
    id: "mn5008-340-18-6s",
    cells: 6,
    motor: {
      name: "MN5008 340 KV",
      grams: 135,
      sizeMm: [55.6, 55.6, 32],
      url: `${SHOP}mn5008-kv340-motor-antigravity-type.html`,
    },
    prop: {
      diameter: 18,
      pitch: 6.1,
      grams: 31.5,
      url: `${SHOP}18x6-1-polish-carbon-fiber-propeller.html`,
    },
    esc: air40,
    test: { volts: 22.51, amps: 33.5, thrustKg: 4.215 },
  },
  {
    id: "mn601-170-21-12s",
    cells: 12,
    motor: {
      name: "MN601-S 170 KV",
      grams: 250,
      sizeMm: [68.8, 68.8, 34.9],
      url: `${SHOP}mn601-s-kv170-motor-navigator-type.html`,
    },
    prop: {
      diameter: 21,
      pitch: 6.3,
      grams: 58,
      url: `${SHOP}21x6-3-polish-carbon-fiber-propeller.html`,
    },
    esc: alpha60,
    test: { volts: 47.21, amps: 24.7, thrustKg: 6.605 },
  },
];

export const LIFT_SYSTEMS: LiftSystem[] = ROWS.map(
  ({ id, cells, motor, prop, esc, test }) => {
    const propName = `P${prop.diameter}×${prop.pitch}`;
    return {
      id,
      name: `${motor.name}, ${propName}, ${cells}S`,
      volts: packVolts(cells),
      kg: (motor.grams + prop.grams + esc.grams) / 1000,
      sizeMm: motor.sizeMm,
      propDiameterMm: prop.diameter * MM_PER_INCH,
      propPitchMm: prop.pitch * MM_PER_INCH,
      test,
      sources: [
        { name: `T-MOTOR ${motor.name}`, url: motor.url },
        { name: `T-MOTOR ${propName}`, url: prop.url },
        { name: esc.name, url: esc.url },
      ],
    };
  }
);

/** Whether the aircraft has rotors that only lift it. */
export const hasLiftRotors = (draft: Draft) =>
  readChoice(draft, LAUNCH) === "vtol" &&
  ["separate", "tilt"].includes(readChoice(draft, LIFT) ?? "");

/** Whether the cruise motors are the front lift pair, tilted forward. */
export const tiltsFront = (draft: Draft) =>
  hasLiftRotors(draft) && readChoice(draft, LIFT) === "tilt";

/** Whether the four lift motors keep to the corners of a square. */
export const squaresLift = (draft: Draft) =>
  hasLiftRotors(draft) && readChoice(draft, LIFT_LAYOUT) === "x";

/** Motors that only lift. A tilting front pair leaves the rear two. */
export const liftMotors = (draft: Draft) =>
  tiltsFront(draft) ? LIFT_ROTORS / 2 : LIFT_ROTORS;

export function selectedLift(draft: Draft): LiftSystem | null {
  if (!hasLiftRotors(draft) || draft.provisional.includes(LIFT_ID)) return null;
  return LIFT_SYSTEMS.find(({ id }) => id === draft.choices[LIFT_ID]) ?? null;
}

/**
 * Static thrust of the four rotors that hover over the weight of the aircraft.
 * `front` is the power system of a tilting front pair.
 */
export const thrustToWeight = (
  { test }: LiftSystem,
  massKg: number,
  front?: Hardware
) =>
  (LIFT_ROTORS / 2) *
  ((test.thrustKg + (front ? front.motor.testThrustG / 1000 : test.thrustKg)) /
    massKg);

const SEA_LEVEL_KG_M3 = 1.225;
/** Motor and controller efficiency, as Sizing starts from. */
const DRIVE_EFFICIENCY = 0.95 * 0.98;

/**
 * Ideal hover power over shaft power at the bench test point. Gundlach,
 * Designing Unmanned Aircraft Systems, Eq. 8.10.
 */
export function benchFigureOfMerit({ test, propDiameterMm }: LiftSystem) {
  const thrustN = test.thrustKg * GRAVITY_MPS2;
  const discM2 = Math.PI * (propDiameterMm / 2000) ** 2;
  const idealW =
    thrustN * Math.sqrt(thrustN / (2 * SEA_LEVEL_KG_M3 * discM2));
  return idealW / (test.volts * test.amps * DRIVE_EFFICIENCY);
}

/** The smallest one that can hold the aircraft up, for drawing only. */
export function drawnLift(kit: Hardware | null, massKg: number | null) {
  const options = LIFT_SYSTEMS.filter(
    ({ volts }) => !kit || volts === kit.battery.volts
  );
  return (
    options.find((system) => thrustToWeight(system, massKg ?? 0) > 1) ??
    options[options.length - 1]
  );
}

/** What the bench figures and ratings can settle about the lift rotors. */
export function liftChecks(
  system: LiftSystem,
  kit: Hardware | null,
  massKg: number,
  tilts = false
) {
  if (tilts && !kit) return [];
  const front = tilts && kit ? kit : undefined;
  const ratio = thrustToWeight(system, massKg, front);
  const amps =
    (LIFT_ROTORS / 2) *
    (system.test.amps + (front?.motor.testA ?? system.test.amps));
  return [
    {
      id: "lift-thrust",
      label: "Lift thrust above weight",
      passed: ratio > 1,
      detail: `${LIFT_ROTORS} rotors give ${ratio.toFixed(2)} times the takeoff weight on the bench at full throttle. Control and wind need a margin above 1, which is not judged here.`,
    },
    ...(kit
      ? [
          {
            id: "lift-supply",
            label: "Battery suits the lift motors",
            passed:
              kit.battery.volts === system.volts && amps <= kit.battery.maxA,
            detail: `${system.volts} V and up to ${amps.toFixed(0)} A needed. The battery gives ${kit.battery.volts} V and up to ${kit.battery.maxA} A.`,
          },
        ]
      : []),
  ];
}

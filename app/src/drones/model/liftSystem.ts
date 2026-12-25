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
  /** What the maker says it suits. Absent when the page gives none. */
  about?: string;
  volts: number;
  /** Motor, propeller and controller together. */
  kg: number;
  /** Motor length, width and height with its shaft upright. */
  sizeMm: Point;
  propDiameterMm: number;
  propPitchMm: number;
  /** Highest static bench test row for this voltage and propeller. */
  test: { volts: number; amps: number; thrustKg: number };
  /** Propellers the maker recommends for this motor. */
  props?: string;
  /** Motor, propeller and controller, with the mass of each. */
  sources: { name: string; grams: number; url: string }[];
}

/** Two on each side, ahead of the wing and behind it. */
export const LIFT_ROTORS = 4;
export const LIFT_ID = "liftSystemId";

const MM_PER_INCH = 25.4;
const SHOP = "https://www.ligpower.com/product/";
const STORE = "https://store.tmotor.com/product/";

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

const g28 = {
  diameter: 28,
  pitch: 9.2,
  grams: 85,
  url: SHOP + "g28x9-2-glossy-carbon-fiber-propeller.html",
};
const u10 = {
  name: "U10 II 100 KV",
  grams: 415,
  sizeMm: [98.6, 98.6, 33.1] as Point,
  url: STORE + "u10-2-u-efficiency.html",
};

const u10About =
  "T-MOTOR gives up to 10.6 kg of thrust and a life of 1,500 flights of about 40 minutes.";

interface Row {
  id: string;
  cells: number;
  about?: string;
  props?: string;
  motor: { name: string; grams: number; sizeMm: Point; url: string };
  prop: {
    /** Absent for the G and P ranges, which are named by their finish. */
    name?: string;
    diameter: number;
    pitch: number;
    grams: number;
    url: string;
  };
  esc: { name: string; grams: number; url: string };
  test: LiftSystem["test"];
}

type Unlinked<T> = Omit<T, "url">;

/** A motor, propeller and controller that one product page tests together. */
function matched(
  slug: string,
  kit: {
    motor: Unlinked<Row["motor"]>;
    prop: Unlinked<Row["prop"]>;
    esc: Unlinked<Row["esc"]>;
  }
): Pick<Row, "props" | "motor" | "prop" | "esc"> {
  const url = `${STORE}${slug}.html`;
  return {
    props: `${kit.prop.name}, the one in the maker's test`,
    motor: { ...kit.motor, url },
    prop: { ...kit.prop, url },
    esc: { ...kit.esc, url },
  };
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
    props: "17 to 18 inch",
    about:
      "T-MOTOR sells it for multirotor and VTOL aircraft, with up to 4.2 kg of thrust.",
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
    props: "20 to 21 inch",
    about:
      "T-MOTOR sells it for multirotors, VTOL and fixed wings that carry cargo, map or inspect. Up to 6.6 kg of thrust.",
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
  {
    id: "vl5009-275-17-12s",
    cells: 12,
    about:
      "T-MOTOR recommends 4 of these for a takeoff mass of 12 to 15 kg, with up to 8.5 kg of thrust each.",
    ...matched("vl5009-brushless-motor-for-uavs", {
      motor: { name: "VL5009 275 KV", grams: 280, sizeMm: [55.6, 55.6, 38.85] },
      prop: { name: "DZ17×6.2", diameter: 17, pitch: 6.2, grams: 28 },
      esc: { name: "T-MOTOR V60A", grams: 85 },
    }),
    test: { volts: 45.6, amps: 51.7, thrustKg: 8.624 },
  },
  {
    id: "u10ii-100-28-12s",
    cells: 12,
    about: u10About,
    props: "28 to 30 inch",
    motor: u10,
    prop: g28,
    esc: alpha60,
    test: { volts: 48, amps: 24.2, thrustKg: 8.629 },
  },
  {
    id: "vl6011-180-22-12s",
    cells: 12,
    about:
      "T-MOTOR recommends 4 of these for a takeoff mass of 15 to 18 kg, with up to 10.5 kg of thrust each.",
    ...matched("vl6011-powerful-drone-motor-for-uavs", {
      motor: { name: "VL6011 180 KV", grams: 300, sizeMm: [67.2, 67.2, 38.4] },
      prop: { name: "VZ22×7.4", diameter: 22, pitch: 7.4, grams: 45 },
      esc: { name: "T-MOTOR V60A", grams: 85 },
    }),
    test: { volts: 44.43, amps: 49.3, thrustKg: 10.292 },
  },
  {
    id: "u10ii-100-30-12s",
    cells: 12,
    about: u10About,
    props: "28 to 30 inch",
    motor: u10,
    esc: alpha60,
    prop: {
      diameter: 30,
      pitch: 10.5,
      grams: 97,
      url: SHOP + "g30x10-5-glossy-carbon-fiber-propeller.html",
    },
    test: { volts: 48, amps: 32.4, thrustKg: 10.6 },
  },
  {
    id: "vl6013-210-22-12s",
    cells: 12,
    about:
      "T-MOTOR recommends 4 of these for a takeoff mass of 20 to 22 kg, with up to 13 kg of thrust each.",
    ...matched("vl6013-heavy-drone-motor-for-uavs", {
      motor: { name: "VL6013 210 KV", grams: 388, sizeMm: [68.8, 68.8, 39.4] },
      prop: { name: "VZ22×7.4", diameter: 22, pitch: 7.4, grams: 45 },
      esc: { name: "T-MOTOR V80A", grams: 110 },
    }),
    test: { volts: 44.32, amps: 71.58, thrustKg: 12.889 },
  },
  {
    id: "vl1028-190-29-12s",
    cells: 12,
    about:
      "T-MOTOR recommends 4 of these for a takeoff mass of 45 to 50 kg, with up to 28 kg of thrust each.",
    ...matched("vl1028-drone-motors-for-heavy-lifting", {
      motor: {
        name: "VL1028 190 KV",
        grams: 940,
        sizeMm: [109.6, 109.6, 52.5],
      },
      prop: { name: "VZ29×11", diameter: 29, pitch: 11, grams: 95 },
      esc: { name: "T-MOTOR V200A", grams: 495 },
    }),
    test: { volts: 43.44, amps: 172.47, thrustKg: 25.483 },
  },
  {
    id: "vl1032-180-30-12s",
    cells: 12,
    about:
      "T-MOTOR recommends 4 of these for a takeoff mass of 50 to 55 kg, with up to 32 kg of thrust each.",
    ...matched("vl1032-big-drone-motor-for-heavy-lift-uavs", {
      motor: { name: "VL1032 180 KV", grams: 1090, sizeMm: [109.6, 109.6, 56] },
      prop: { name: "G30×10.5", diameter: 30, pitch: 10.5, grams: 97 },
      esc: { name: "T-MOTOR V200A", grams: 495 },
    }),
    test: { volts: 43.32, amps: 192.07, thrustKg: 29.275 },
  },
  {
    id: "vl1035-150-32-14s",
    cells: 14,
    about:
      "T-MOTOR recommends 4 of these for a takeoff mass of 55 to 60 kg, with up to 35 kg of thrust each.",
    ...matched("vl1035-large-drone-motors-for-heavy-lift-uavs", {
      motor: { name: "VL1035 150 KV", grams: 1205, sizeMm: [109.6, 109.6, 61] },
      prop: { name: "PL32×11", diameter: 32, pitch: 11, grams: 107 },
      esc: { name: "T-MOTOR V200A", grams: 495 },
    }),
    test: { volts: 48.83, amps: 181.74, thrustKg: 33.017 },
  },
  {
    id: "vl1040-150-32-14s",
    cells: 14,
    about:
      "T-MOTOR recommends 4 of these for a VTOL fixed wing of 65 to 70 kg takeoff mass, with up to 45.7 kg of thrust each.",
    ...matched("vl1040-kv150-vtol-uav-motor", {
      motor: {
        name: "VL1040 150 KV",
        grams: 1100,
        sizeMm: [107.2, 107.2, 64.8],
      },
      prop: { name: "VZ32×12", diameter: 32, pitch: 12, grams: 133 },
      esc: { name: "T-MOTOR VL248A", grams: 455 },
    }),
    test: { volts: 50, amps: 227.43, thrustKg: 39.3 },
  },
];

export const LIFT_SYSTEMS: LiftSystem[] = ROWS.map(
  ({ id, cells, about, props, motor, prop, esc, test }) => {
    const propName =
      prop.name ??
      `${prop.url.includes("glossy") ? "G" : "P"}${prop.diameter}×${prop.pitch}`;
    return {
      id,
      name: `${motor.name}, ${propName}, ${cells}S`,
      about,
      props,
      volts: packVolts(cells),
      kg: (motor.grams + prop.grams + esc.grams) / 1000,
      sizeMm: motor.sizeMm,
      propDiameterMm: prop.diameter * MM_PER_INCH,
      propPitchMm: prop.pitch * MM_PER_INCH,
      test,
      sources: [
        { ...motor, name: `T-MOTOR ${motor.name}` },
        { ...prop, name: `T-MOTOR ${propName}` },
        esc,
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
  tilts = false,
  battery = kit?.battery
) {
  if (tilts && !kit) return [];
  const front = tilts && kit ? kit : undefined;
  const ratio = thrustToWeight(system, massKg, front);
  const amps =
    (LIFT_ROTORS / 2) *
    (system.test.amps + (front?.motor.testA ?? system.test.amps));
  const peakA = battery ? (battery.pulseA ?? battery.maxA) : 0;
  return [
    {
      id: "lift-thrust",
      label: "Lift thrust above weight",
      passed: ratio > 1,
      detail: `${LIFT_ROTORS} rotors give ${ratio.toFixed(2)} times the takeoff weight on the bench at full throttle. Control and wind need a margin above 1, which is not judged here.`,
    },
    ...(battery
      ? [
          {
            id: "lift-supply",
            label: "Battery suits the lift motors",
            passed: battery.volts === system.volts && amps <= peakA,
            detail: `${system.volts} V and up to ${amps.toFixed(0)} A at full throttle. The battery gives ${battery.volts} V and up to ${peakA} A${battery.pulseA ? " in a short pulse" : ""}.`,
          },
        ]
      : []),
  ];
}

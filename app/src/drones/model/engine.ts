import { z } from "zod";

import { KG_PER_LB } from "../../domain/constants";
import { pistonPowerFactor } from "../../domain/missionUtils";
import type { Check } from "./energy";
import {
  readChoice,
  readNumber,
  type ChoiceField,
  type NumberField,
} from "./fields";
import { BATTERIES } from "./hardware";
import { LIFT } from "./layoutFields";
import { hasLiftRotors, tiltsFront } from "./liftSystem";
import type { Point } from "./mesh";
import {
  CONTROLLER_EFFICIENCY,
  MOTOR_EFFICIENCY,
  PACK_EFFICIENCY,
  PROPULSION_TYPE,
  propulsionTypeOf,
  SPECIFIC_ENERGY,
  USABLE_SHARE,
} from "./sizingFields";
import type { Draft } from "./study";

export interface Engine {
  id: string;
  name: string;
  about: string;
  /** Engine, exhaust and ignition. The propeller and tank are not in it. */
  kg: number;
  /** The same mass, part by part. */
  masses: string;
  ratedW: number;
  rpm: number;
  /** Every propeller the maker lists, in inches. */
  props: string;
  /** The largest of them, which clearance is checked for. */
  propDiameterMm: number;
  propPitchMm: number;
  /** Maker's dimensions in words. */
  dimensions: string;
  /** A box around them. The maker gives no overall width or height. */
  boxMm: Point;
  source: string;
}

const MM_PER_INCH = 25.4;

interface Row {
  model: string;
  cc: number;
  watts: number;
  rpm: number;
  /** Static, at 100 m and at 1,800 m. */
  thrustKg: [number, number];
  /** Diameter and pitch in inches, smallest first. */
  props: [number, number][];
  /** Engine, exhaust and ignition. */
  grams: [number, number, number];
  /** Propeller face to mounting face. */
  lengthMm: number;
  /** Across both cylinders. Absent for a single. */
  widthMm?: number;
  /** Shaft centre to the highest point. */
  aboveMm: number;
  /** Mounting holes, across and up. The DLE20RA has a beam mount. */
  mountMm: [number, number | null];
}

// From the tables and drawings on each DLE product page. DLE's HP is metric,
// 735.5 W.
const ROWS: Row[] = [
  {
    model: "20ra",
    cc: 20,
    watts: 1838.75,
    rpm: 9000,
    thrustKg: [6.3, 5.6],
    props: [[14, 10], [15, 8], [16, 6], [17, 6]],
    grams: [660, 80, 140],
    lengthMm: 138,
    aboveMm: 93,
    mountMm: [60, null],
  },
  {
    model: "30",
    cc: 30.5,
    watts: 2721.35,
    rpm: 8500,
    thrustKg: [8.5, 7.5],
    props: [[18, 8], [18, 10], [19, 8], [20, 8]],
    grams: [920, 60, 130],
    lengthMm: 160,
    aboveMm: 110,
    mountMm: [70, 54],
  },
  {
    model: "35ra",
    cc: 34.9,
    watts: 3015.55,
    rpm: 8500,
    thrustKg: [9, 7.8],
    props: [[18, 10], [19, 8], [20, 8], [20, 10]],
    grams: [930, 120, 140],
    lengthMm: 162,
    aboveMm: 110,
    mountMm: [80, 54],
  },
  {
    model: "40",
    cc: 40,
    watts: 3530.4,
    rpm: 8500,
    thrustKg: [9.5, 8.5],
    props: [[19, 8], [19, 10], [20, 8], [20, 10]],
    grams: [1170, 110, 170],
    lengthMm: 161,
    widthMm: 180,
    aboveMm: 90,
    mountMm: [70, 54],
  },
  {
    model: "55ra",
    cc: 55.6,
    watts: 4045.25,
    rpm: 8500,
    thrustKg: [14.5, 12.8],
    props: [[22, 8], [22, 10], [23, 8], [23, 10]],
    grams: [1330, 150, 140],
    lengthMm: 171,
    aboveMm: 125,
    mountMm: [90, 66],
  },
  {
    model: "61",
    cc: 60,
    watts: 4413,
    rpm: 7500,
    thrustKg: [15, 13],
    props: [[22, 10], [23, 8], [23, 10], [24, 8]],
    grams: [1370, 150, 140],
    lengthMm: 172,
    aboveMm: 126,
    mountMm: [90, 67],
  },
  {
    model: "60",
    cc: 61,
    watts: 5148.5,
    rpm: 8500,
    thrustKg: [15.2, 13.5],
    props: [[22, 10], [23, 8], [23, 10], [24, 8]],
    grams: [1560, 200, 190],
    lengthMm: 170,
    widthMm: 276,
    aboveMm: 92,
    mountMm: [68, 68],
  },
  {
    model: "65",
    cc: 65,
    watts: 4780.75,
    rpm: 7500,
    thrustKg: [16, 13.7],
    props: [[23, 10], [24, 8], [24, 9], [24, 10]],
    grams: [1450, 170, 130],
    lengthMm: 174,
    aboveMm: 126,
    mountMm: [90, 67],
  },
  {
    model: "85",
    cc: 85,
    watts: 6251.75,
    rpm: 9000,
    thrustKg: [21, 18],
    props: [[25, 10], [26, 9], [27, 8]],
    grams: [1940, 250, 140],
    lengthMm: 200,
    aboveMm: 140,
    mountMm: [100, 75],
  },
  {
    model: "111",
    cc: 111.2,
    watts: 8237.6,
    rpm: 7500,
    thrustKg: [25.5, 22.3],
    props: [[26, 12], [27, 10], [28, 10], [28, 12]],
    grams: [2370, 280, 190],
    lengthMm: 186,
    widthMm: 255,
    aboveMm: 114,
    mountMm: [70, 80],
  },
  {
    model: "120",
    cc: 120,
    watts: 8826,
    rpm: 7500,
    thrustKg: [26.5, 23.5],
    props: [[26, 10], [26, 12], [27, 10], [28, 10]],
    grams: [2400, 300, 190],
    lengthMm: 186,
    widthMm: 250,
    aboveMm: 116,
    mountMm: [70, 80],
  },
  {
    model: "130",
    cc: 130,
    watts: 9561.5,
    rpm: 8500,
    thrustKg: [28.5, 24.5],
    props: [[27, 12], [28, 10], [28, 11], [29, 9]],
    grams: [2500, 350, 190],
    lengthMm: 181,
    widthMm: 296.2,
    aboveMm: 114.3,
    mountMm: [70, 80],
  },
  {
    model: "170",
    cc: 170,
    watts: 10770,
    rpm: 7500,
    thrustKg: [35, 31.5],
    props: [[30, 12], [32, 10]],
    grams: [3620, 470, 190],
    lengthMm: 212,
    widthMm: 288,
    aboveMm: 124,
    mountMm: [80, 90],
  },
  {
    model: "222",
    cc: 222.5,
    watts: 11760,
    rpm: 7523,
    thrustKg: [51, 44.6],
    props: [[32, 10], [32, 12], [34, 10]],
    grams: [4860, 470, 380],
    lengthMm: 286,
    widthMm: 257,
    aboveMm: 116,
    mountMm: [80, 90],
  },
];

export const ENGINES: Engine[] = ROWS.map((row) => {
  const { model, cc, watts, rpm, thrustKg, props, grams, mountMm } = row;
  const { lengthMm, widthMm, aboveMm } = row;
  const [across, up] = mountMm;
  const [diameter, pitch] = props[props.length - 1];
  const [engineG, exhaustG, ignitionG] = grams;
  const cylinders = widthMm ? `${widthMm} mm across the cylinders, ` : "";
  const holes = up ? `${across} × ${up} mm` : `${across} mm`;
  return {
    id: `dle${model}`,
    name: `DLE${model.toUpperCase()}`,
    about: `${cc} cm³ two-stroke. DLE gives ${thrustKg[0]} kg of static thrust at 100 m and ${thrustKg[1]} kg at 1,800 m. It runs on petrol with oil mixed 30 to 1.`,
    kg: (engineG + exhaustG + ignitionG) / 1000,
    masses: `Engine ${engineG} g, exhaust ${exhaustG} g, ignition ${ignitionG} g`,
    ratedW: watts,
    rpm,
    props: props.map((size) => size.join("×")).join(", "),
    propDiameterMm: diameter * MM_PER_INCH,
    propPitchMm: pitch * MM_PER_INCH,
    dimensions: `${lengthMm} mm long, ${cylinders}${aboveMm} mm above the shaft. Mounting holes ${holes} apart`,
    boxMm: [lengthMm, widthMm ?? across, aboveMm + (up ?? across) / 2],
    source: `https://dlengine.com/en/rcengine/dle${model}`,
  };
});

/** Lightest petrol that EN 228 allows, so a tank is never drawn too small. */
export const FUEL_KG_PER_LITRE = 0.72;

export const ENGINE: ChoiceField = {
  id: "engineId",
  kind: "choice",
  step: "equipment",
  label: "Petrol engine",
  hint: "The engine that turns the cruise propeller. Its mass covers the engine, exhaust and ignition as the maker lists them.",
  options: ENGINES.map(({ id, name, ratedW, rpm, kg }) => ({
    value: id,
    label: name,
    note: `${(ratedW / 1000).toFixed(1)} kW at ${rpm} rpm, ${kg} kg`,
  })),
};

export const ENGINE_INSTALL_KG: NumberField = {
  id: "engineInstallKg",
  kind: "number",
  step: "equipment",
  label: "Engine installation",
  unit: "kg",
  schema: z.number().positive("Enter a value above zero."),
  hint: "Mass of the propeller, engine mount, empty fuel tank, fuel lines, throttle servo and ignition battery together. The engine maker does not publish it. Weigh the parts or add up their makers' figures.",
  cite: "Gundlach, Eq. 6.54, and Keane et al., Table 15.1",
};

export const ENGINE_MOUNT: ChoiceField = {
  id: "engineMount",
  kind: "choice",
  step: "equipment",
  label: "Engine position",
  fallback: "tractor",
  hint: "Where the engine starts on the drawing. You can still move it.",
  options: [
    { value: "tractor", label: "Nose (tractor)", note: "The propeller pulls" },
    { value: "pusher", label: "Tail (pusher)", note: "The propeller pushes" },
  ],
};

export const LIFT_BATTERY: ChoiceField = {
  id: "liftBatteryId",
  kind: "choice",
  step: "equipment",
  label: "Lift and electronics battery",
  fallback: "estimate",
  hint: "With a petrol engine the battery feeds only the lift rotors and the electronics.",
  options: [
    {
      value: "estimate",
      label: "Estimate from specific energy",
      note: "Sized to the hover and electronics energy",
    },
    ...BATTERIES.map(({ id, name, kg, wh }) => ({
      value: id,
      label: name,
      note: `${kg} kg, ${Math.round(wh)} Wh`,
    })),
  ],
};

/** Whether a petrol engine turns the cruise propeller. */
export const isPetrol = (draft: Draft) =>
  propulsionTypeOf(draft) === "reciprocating";

/**
 * Why an option cannot be chosen beside the rest of the study, or null. A
 * petrol engine is fixed to the airframe, so it never turns tilting rotors.
 */
export function ruledOut(
  draft: Draft,
  id: string,
  value: string
): string | null {
  if (
    id === PROPULSION_TYPE.id &&
    value === "reciprocating" &&
    tiltsFront(draft)
  )
    return "A petrol engine cannot turn tilting motors. Choose separate lift rotors on Layout to use one.";
  if (id === LIFT.id && value === "tilt" && isPetrol(draft))
    return "Tilting motors need electric cruise power. Change it on Equipment to use them.";
  return null;
}

export const pushes = (draft: Draft) =>
  readChoice(draft, ENGINE_MOUNT) === "pusher";

export const selectedEngine = (draft: Draft): Engine | null =>
  (isPetrol(draft) &&
    ENGINES.find(({ id }) => id === readChoice(draft, ENGINE))) ||
  null;

/** The chosen battery of a petrol aircraft, or null to size one. */
export const selectedLiftBattery = (draft: Draft) =>
  (isPetrol(draft) &&
    BATTERIES.find(({ id }) => id === readChoice(draft, LIFT_BATTERY))) ||
  null;

/** The chosen engine with everything bolted to it, once both are known. */
export function installedEngine(draft: Draft) {
  const engine = selectedEngine(draft);
  const install = readNumber(draft, ENGINE_INSTALL_KG);
  return engine && install.status === "ok"
    ? { engine, kg: engine.kg + install.value }
    : null;
}

const WATTS_PER_HP = 745.7;
const FEET_PER_MM = 1 / 304.8;

/** Gundlach, Eq. 6.54, for a two-blade plastic or composite propeller. */
const propellerKg = ({ propDiameterMm, ratedW }: Engine) =>
  15 *
  2 ** 0.391 *
  ((propDiameterMm * FEET_PER_MM * (ratedW / WATTS_PER_HP)) / 1000) ** 0.782 *
  KG_PER_LB;

/**
 * Tank, mount, throttle servo and small battery over the engine with its
 * exhaust, ignition and propeller. Keane et al., Table 15.1, in grams.
 */
const FITTINGS_SHARE = (110 + 130 + 58 + 108) / 1517;

/** What the propeller and fittings of an engine weigh, as a first estimate. */
export function installationKg(engine: Engine) {
  const propeller = propellerKg(engine);
  return propeller + FITTINGS_SHARE * (engine.kg + propeller);
}

/** What a petrol aircraft still needs to know about its battery. */
export const petrolBatteryFields = (draft: Draft): NumberField[] => [
  SPECIFIC_ENERGY,
  USABLE_SHARE,
  PACK_EFFICIENCY,
  ...(hasLiftRotors(draft) ? [CONTROLLER_EFFICIENCY, MOTOR_EFFICIENCY] : []),
];

/** Entries that only a petrol cruise engine asks for. */
export const petrolFields = (draft: Draft) =>
  isPetrol(draft)
    ? [
        ENGINE,
        ENGINE_INSTALL_KG,
        ENGINE_MOUNT,
        LIFT_BATTERY,
        ...petrolBatteryFields(draft),
      ]
    : [];

/**
 * Compares the shaft power each phase needs with what is left of the rated
 * power in thinner air. `sigma` is the air density over that at sea level.
 */
export function engineCheck(
  { ratedW }: Engine,
  needs: { shaftW: number; sigma: number }[]
): Check {
  const [worst] = needs
    .map(({ shaftW, sigma }) => ({
      shaftW,
      availableW: ratedW * pistonPowerFactor(sigma),
    }))
    .sort((a, b) => b.shaftW / b.availableW - a.shaftW / a.availableW);
  const { shaftW, availableW } = worst;
  return {
    id: "engine-power",
    label: "Engine power at altitude",
    passed: shaftW <= availableW,
    detail: `${Math.round(shaftW)} W needed at the shaft, ${Math.round(availableW)} W of the rated ${Math.round(ratedW)} W left at that height. The power your propeller lets the engine reach in flight is not checked.`,
  };
}

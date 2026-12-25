import { KG_PER_LB, M_PER_FT } from "../../domain/constants";
import type { Check } from "./energy";
import type { Point } from "./mesh";
import type { Draft } from "./study";

interface Component {
  name: string;
  kg: number;
  /** Nominal length, width and height. Excludes connectors and wiring runs. */
  sizeMm: Point;
  source: string;
}

export interface Hardware {
  id: string;
  name: string;
  motor: Component & {
    /** Final static test row for this specific voltage and prop size. */
    testV: number;
    testA: number;
    testW: number;
    testThrustG: number;
  };
  prop: { name: string; source: string };
  propDiameterMm: number;
  propPitchMm: number;
  esc: Component & { maxA: number };
  battery: Component & { volts: number; wh: number; maxA: number };
}

interface Pack {
  mAh: number;
  c: number;
  grams: number;
  sizeMm: Point;
  source: string;
}

interface Drive {
  kv: number;
  prop: { diameter: number; pitch: number; oz: number; source: string };
  /** Bus voltage at the highest test point. Nominal when only that is given. */
  testV: number;
  testA: number;
  testThrustG: number;
}

/** Packs, drives and a controller of one cell count that work together. */
interface Family {
  cells: number;
  /** Starts every ID, which a saved study stores. Never change one. */
  id: string;
  motor: Omit<Component, "name"> & { brand: string; model: string };
  esc: Hardware["esc"];
  packs: Pack[];
  drives: Drive[];
}

/** Nominal cell voltage in millivolts, so that a pack voltage is exact. */
const CELL_MV = 3700;
export const packVolts = (cells: number) => (cells * CELL_MV) / 1000;
export const packCells = (volts: number) => Math.round((volts * 1000) / CELL_MV);

// Matched reference options for the offline drone workspace. Store one ID
// per design so a saved study cannot combine unrelated test points and props.
// Keep IDs versioned if a manufacturer's specifications change.
const smallPacks: Pack[] = [
  {
    mAh: 3700,
    c: 45,
    grams: 361,
    sizeMm: [136, 44, 29],
    source:
      "https://www.genstattu.com/tattu-3700mah-45c-4s1p-lipo-battery-pack-with-xt60-plug.html",
  },
  {
    mAh: 5200,
    c: 35,
    grams: 436.5,
    sizeMm: [133, 45, 33.5],
    source:
      "https://genstattu.com/tattu-5200mah-14-8v-35c-4s1p-lipo-battery-pack-with-xt60-plug.html",
  },
  {
    mAh: 16000,
    c: 30,
    grams: 1590,
    sizeMm: [193, 76, 44.5],
    source:
      "https://genstattu.com/tattu-16000mah-30c-14-8v-4s-lipo-battery-pack-with-xt90s-f-plug/",
  },
];

const skywalker60: Hardware["esc"] = {
  name: "Hobbywing Skywalker 60A V2",
  kg: 0.068,
  sizeMm: [73, 30, 12],
  maxA: 60,
  source:
    "https://www.hobbywing.com/en/uploads/file/20250930/64b726be7a56c9f415385f77683cdc46.pdf",
};

// The motor test identifies APC diameter and pitch. Thin Electric is the
// chosen mass/geometry reference. The test does not specify the exact SKU.
const small = {
  diameter: 11,
  pitch: 5.5,
  oz: 0.81,
  source: "https://www.apcprop.com/product/11x5-5e/",
};
const large = {
  diameter: 12,
  pitch: 6,
  oz: 0.95,
  source: "https://www.apcprop.com/product/12x6e/",
};
const eighteen = {
  diameter: 18,
  pitch: 8,
  oz: 2.57,
  source: "https://www.apcprop.com/product/18x8e/",
};
/** Length includes the long shaft. */
const at5220 = {
  brand: "T-MOTOR",
  model: "AT5220-A",
  sizeMm: [107.3, 60, 60] as Point,
  source: "https://store.tmotor.com/product/at5220-a-fixed-wing-motor.html",
};

const FAMILIES: Family[] = [
  {
    cells: 4,
    id: "x2820",
    motor: {
      brand: "SunnySky",
      model: "X2820",
      kg: 0.138,
      // The per-KV drawing table gives 61 mm including shaft (42 mm body).
      // The family summary lists 59 mm. Use the longer published envelope.
      sizeMm: [61, 35, 35],
      source: "https://en.rcsunnysky.com/x-fixedwingseries/1104.html",
    },
    esc: skywalker60,
    packs: smallPacks,
    drives: [
      { kv: 920, prop: small, testV: 14.8, testA: 37.3, testThrustG: 2360 },
      { kv: 800, prop: large, testV: 14.8, testA: 32.7, testThrustG: 2240 },
      { kv: 920, prop: large, testV: 14.8, testA: 48.4, testThrustG: 2860 },
    ],
  },
  {
    cells: 6,
    id: "at5220-6s",
    motor: { ...at5220, kg: 0.465 },
    esc: {
      name: "Hobbywing Skywalker 100A V2",
      kg: 0.092,
      sizeMm: [85, 36, 9],
      maxA: 100,
      source: "https://www.hobbywing.com/en/products/skywalker-v2-series",
    },
    packs: [
      {
        mAh: 16000,
        c: 30,
        grams: 1988,
        sizeMm: [192, 76, 65],
        source: "https://genstattu.com/ta-30c-16000-6s1p-xt90.html",
      },
    ],
    drives: [
      { kv: 380, prop: eighteen, testV: 20.43, testA: 82.27, testThrustG: 6733 },
    ],
  },
  {
    cells: 12,
    id: "at5220-12s",
    motor: { ...at5220, kg: 0.45 },
    esc: {
      name: "Hobbywing Skywalker HV 130A OPTO V2",
      kg: 0.2532,
      sizeMm: [104, 48, 29],
      maxA: 130,
      source: "https://www.hobbywing.com/en/products/hobbywing-skywalkerv2",
    },
    packs: [
      {
        mAh: 16000,
        c: 15,
        grams: 4141,
        sizeMm: [217, 150, 80],
        source:
          "https://www.batteryspace.com/Tattu-Plus-1.0-44.4V-16000mAh-15C-Smart-Battery-Pack.aspx",
      },
      {
        mAh: 22000,
        c: 25,
        grams: 5800,
        sizeMm: [235, 172, 116],
        source:
          "https://genstattu.com/tattu-plus-22000mah-44-4v-25c-12s1p-lipo-smart-battery-pack-with-as150-plug/",
      },
    ],
    drives: [
      { kv: 220, prop: eighteen, testV: 43.33, testA: 48.86, testThrustG: 8185 },
    ],
  },
];
const mmPerInch = (M_PER_FT * 1000) / 12;

export const HARDWARE: Hardware[] = FAMILIES.flatMap(
  ({ cells, id, motor, esc, packs, drives }) =>
    packs.flatMap(({ mAh, c, grams, sizeMm, source }) =>
      drives.map(({ kv, prop, testV, testA, testThrustG }): Hardware => {
        const volts = packVolts(cells);
        return {
          id: `${id}-${kv}-${prop.diameter}-${mAh}`,
          name: `${motor.model} ${kv} KV, APC ${prop.diameter}×${prop.pitch}E, ${cells}S ${mAh} mAh`,
          motor: {
            name: `${motor.brand} ${motor.model} ${kv} KV`,
            kg: motor.kg + (prop.oz * KG_PER_LB) / 16,
            sizeMm: motor.sizeMm,
            testV,
            testA,
            testW: testV * testA,
            testThrustG,
            source: motor.source,
          },
          prop: {
            name: `APC ${prop.diameter}×${prop.pitch}E`,
            source: prop.source,
          },
          propDiameterMm: prop.diameter * mmPerInch,
          propPitchMm: prop.pitch * mmPerInch,
          esc,
          battery: {
            name: `Tattu ${cells}S ${mAh} mAh ${c}C`,
            kg: grams / 1000,
            volts,
            wh: (volts * mAh) / 1000,
            maxA: (c * mAh) / 1000,
            sizeMm,
            source,
          },
        };
      })
    )
);

export function selectedHardware(draft: Draft): Hardware | null {
  if (draft.provisional.includes("hardwareId")) return null;
  return HARDWARE.find(({ id }) => id === draft.choices.hardwareId) ?? null;
}

/** Electrical screen only. Phase peakW is bus demand including avionics.
 * Compare the equal-share drive load to a measured static input, never
 * interpret static gf as thrust at the design airspeed. */
export function hardwareChecks(
  hardware: Hardware,
  count: number,
  peakW: number,
  auxiliaryW: number
): Check[] {
  const perMotorW = (peakW - auxiliaryW) / count;
  const perEscA = perMotorW / hardware.battery.volts;
  return [
    {
      id: "drive-power",
      label: "Input power within static test range",
      passed: perMotorW <= hardware.motor.testW,
      detail: `${perMotorW.toFixed(1)} W per drive, ${hardware.motor.testW.toFixed(1)} W at the highest static test point. In-flight thrust and sustained power remain unchecked.`,
    },
    {
      id: "esc-current",
      label: "Controller current at nominal voltage",
      passed: perEscA <= hardware.esc.maxA,
      detail: `${perEscA.toFixed(1)} A per controller at ${hardware.battery.volts} V, rated for ${hardware.esc.maxA} A`,
    },
  ];
}

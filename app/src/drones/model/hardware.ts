import { KG_PER_LB, M_PER_FT } from "../../domain/constants";
import { propulsionTypeOf } from "./sizingFields";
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
  /** What the motor maker says it suits. Absent when the page gives none. */
  about?: string;
  motor: Component & {
    /** Final static test row for this specific voltage and prop size. */
    testV: number;
    testA: number;
    testW: number;
    testThrustG: number;
  };
  /** `motor.kg` includes this mass. */
  prop: { name: string; kg: number; source: string };
  /** Propellers the maker tested this motor with at this voltage. */
  props?: string;
  propDiameterMm: number;
  propPitchMm: number;
  esc: Component & { maxA: number };
  battery: Component & {
    /** Cells, capacity and arrangement. A saved study stores it. */
    id: string;
    volts: number;
    wh: number;
    maxA: number;
    /** Published short-pulse current. Absent when the maker gives none. */
    pulseA?: number;
    modules: number;
    moduleSizeMm: Point;
  };
}

interface Pack {
  mAh: number;
  c: number;
  /** Published continuous current, where it is lower than the C rating. */
  continuousA?: number;
  pulseA?: number;
  series?: number;
  parallel?: number;
  grams: number;
  sizeMm: Point;
  source: string;
}

interface Drive {
  kv: number;
  prop: { diameter: number; pitch: number; source: string } & (
    { oz: number } | { grams: number; name: string }
  );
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
  motor: Omit<Component, "name"> & {
    brand: string;
    model: string;
    about?: string;
  };
  esc: Hardware["esc"];
  props?: string;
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
  about:
    "T-MOTOR rates the AT5220 for 90E to 140E size aircraft, about a 20 to 25 cc petrol engine, on 6S to 12S. Maximum power about 2,700 W.",
  sizeMm: [107.3, 60, 60] as Point,
  source: "https://store.tmotor.com/product/at5220-a-fixed-wing-motor.html",
};

// Current ratings come from each pack's specification table. Series and
// parallel counts do not say that a smart pack permits that wiring.
const sixEight: Pack = {
  mAh: 8000,
  c: 25,
  continuousA: 40,
  pulseA: 80,
  grams: 1160,
  sizeMm: [168, 65, 51],
  source:
    "https://genstattu.com/tattu-8000mah-22-2v-25c-6s1p-lipo-battery-pack-with-xt60-plug.html",
};
const sixThirty: Pack = {
  mAh: 30000,
  c: 25,
  continuousA: 90,
  pulseA: 130,
  grams: 3505,
  sizeMm: [217, 120, 65],
  source:
    "https://genstattu.com/tattu-30000mah-22-2v-25c-6s1p-lipo-battery-pack.html",
};
const twelvePro: Pack = {
  mAh: 22000,
  c: 25,
  continuousA: 100,
  pulseA: 150,
  grams: 6000,
  sizeMm: [235, 172, 116],
  source:
    "https://genstattu.com/tattu-plus-22000mah-44-4v-25c-12s1p-lipo-smart-battery-pack-with-as150-plug/",
};
const fourteenPro: Pack = {
  mAh: 22000,
  c: 25,
  continuousA: 100,
  pulseA: 150,
  grams: 7000,
  sizeMm: [226, 166, 110],
  source:
    "https://genstattu.com/tattu-pro-22000mah-51-8v-25c-14s-1p-lipo-smart-battery-pack-with-as150u-f-plug/",
};
const sixPacks = [sixThirty, { ...sixThirty, parallel: 2 }];
const twelvePacks = [
  { ...sixThirty, series: 2 },
  { ...twelvePro, parallel: 2 },
];
const skywalker100: Hardware["esc"] = {
  name: "Hobbywing Skywalker 100A V2",
  kg: 0.092,
  sizeMm: [85, 36, 9],
  maxA: 100,
  source: "https://www.hobbywing.com/en/products/skywalker-v2-series",
};
const skywalker130: Hardware["esc"] = {
  name: "Hobbywing Skywalker HV 130A OPTO V2",
  kg: 0.2532,
  sizeMm: [104, 48, 29],
  maxA: 130,
  source: "https://www.hobbywing.com/en/products/hobbywing-skywalkerv2",
};
const platinum200: Hardware["esc"] = {
  name: "Hobbywing Platinum 200A HV OPTO V4.1",
  kg: 0.325,
  sizeMm: [105, 50, 36],
  maxA: 200,
  source: "https://www.hobbywing.com/en/products/platinum-hv-200a-v4167",
};
const shop = "https://www.ligpower.com/product/";
const store = "https://store.tmotor.com/product/";
const at4130 = {
  brand: "T-MOTOR",
  model: "AT4130 long shaft",
  kg: 0.408,
  about:
    "T-MOTOR recommends it for VTOL fixed wings of 12 to 15 kg, on 6S to 12S. Maximum power about 3,200 W.",
  sizeMm: [79, 50, 50] as Point,
  source: store + "at4130-long-shaft-fixed-wing-motor.html",
};
const at8025 = {
  brand: "T-MOTOR",
  model: "AT8025",
  kg: 0.985,
  about:
    "T-MOTOR recommends it for VTOL fixed wings of 3.3 to 3.6 m wingspan and about 45 kg takeoff mass. It stands in for a 70 cc petrol engine, or an 85 cc one at high speed and load.",
  sizeMm: [75.8, 90, 90] as Point,
  source: store + "at8025-fixed-wing-motor.html",
};
const amz24 = {
  diameter: 24,
  pitch: 10,
  name: "T-MOTOR AMZ 24×10",
  grams: 84,
  source: shop + "amz-24x10-carbon-fibre-propeller.html",
};

const FAMILIES: Family[] = [
  {
    cells: 4,
    id: "x2820",
    props:
      "800 KV with APC 12×6, 12×8, 13×6.5 or 13×8. 920 KV with APC 11×5.5 to 13×6.5",
    motor: {
      brand: "SunnySky",
      model: "X2820",
      about:
        "SunnySky recommends the 800 KV version for aerobatic aircraft of 1.4 to 1.8 kg on 4S.",
      kg: 0.138,
      // The per-KV drawing table gives 61 mm including shaft (42 mm body).
      // The family summary lists 59 mm. Use the longer published envelope.
      sizeMm: [61, 35, 35],
      source: "https://en.rcsunnysky.com/x-fixedwingseries/1104.html",
    },
    esc: skywalker60,
    packs: [
      ...smallPacks,
      {
        ...smallPacks[2],
        grams: 1351,
        sizeMm: [194, 76, 44],
        continuousA: 60,
        pulseA: 90,
        parallel: 2,
      },
    ],
    drives: [
      { kv: 920, prop: small, testV: 14.8, testA: 37.3, testThrustG: 2360 },
      { kv: 800, prop: large, testV: 14.8, testA: 32.7, testThrustG: 2240 },
      { kv: 920, prop: large, testV: 14.8, testA: 48.4, testThrustG: 2860 },
    ],
  },
  {
    cells: 6,
    props: "APC 18×8, Falcon 18×10, Falcon 19×10",
    id: "at5220-6s",
    motor: { ...at5220, kg: 0.465 },
    esc: skywalker100,
    packs: [
      {
        mAh: 16000,
        c: 30,
        grams: 1988,
        sizeMm: [192, 76, 65],
        source: "https://genstattu.com/ta-30c-16000-6s1p-xt90.html",
      },
      ...sixPacks,
    ],
    drives: [
      { kv: 380, prop: eighteen, testV: 20.43, testA: 82.27, testThrustG: 6733 },
    ],
  },
  {
    cells: 12,
    props: "APC 18×8, Falcon 18×10, Falcon 19×10",
    id: "at5220-12s",
    motor: { ...at5220, kg: 0.45 },
    esc: skywalker130,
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
      ...twelvePacks,
    ],
    drives: [
      { kv: 220, prop: eighteen, testV: 43.33, testA: 48.86, testThrustG: 8185 },
    ],
  },
  {
    props: "APC 13×6.5, APC 14×7",
    id: "at3520-6s",
    cells: 6,
    esc: skywalker100,
    motor: {
      brand: "T-MOTOR",
      model: "AT3520 long shaft",
      kg: 0.218,
      about:
        "T-MOTOR recommends it for fixed wings of 1.8 to 2 kg, on 4S to 6S. Up to 4.3 kg of thrust.",
      sizeMm: [65, 43, 43],
      source: store + "at3520-long-shaft-fixed-wing-motor.html",
    },
    packs: [sixEight, { ...sixEight, parallel: 2 }],
    drives: [
      {
        kv: 550,
        testV: 21.83,
        testA: 44.28,
        testThrustG: 4116,
        prop: {
          diameter: 14,
          pitch: 7,
          oz: 1.2,
          source: "https://www.apcprop.com/product/14x7e/",
        },
      },
    ],
  },
  {
    props: "APC 17×10, APC 18×8",
    id: "at4130-6s",
    cells: 6,
    motor: at4130,
    esc: skywalker100,
    packs: [{ ...sixEight, parallel: 2 }, ...sixPacks],
    drives: [
      { kv: 450, prop: eighteen, testV: 21.18, testA: 72.7, testThrustG: 7017 },
    ],
  },
  {
    props: "APC 16×8, APC 17×10",
    id: "at4130-12s",
    cells: 12,
    motor: at4130,
    esc: skywalker130,
    packs: [{ ...sixEight, series: 2 }, ...twelvePacks],
    drives: [
      {
        kv: 230,
        testV: 43.78,
        testA: 38.25,
        testThrustG: 6395,
        prop: {
          diameter: 16,
          pitch: 8,
          oz: 1.83,
          source: "https://www.apcprop.com/product/16x8e/",
        },
      },
    ],
  },
  {
    props: "19×10, 20×10",
    id: "at7215-12s",
    cells: 12,
    esc: skywalker130,
    motor: {
      brand: "T-MOTOR",
      model: "AT7215 long shaft",
      kg: 0.55,
      about:
        "T-MOTOR rates it for 120E to 170E size aircraft, about a 30 to 40 cc petrol engine, including VTOL fixed wings.",
      sizeMm: [57.9, 81.4, 81.4],
      source: store + "at7215-fixed-wing-motor.html",
    },
    packs: [twelvePro, ...twelvePacks],
    drives: [
      {
        kv: 200,
        testV: 42.84,
        testA: 71.55,
        testThrustG: 10555,
        prop: {
          diameter: 19,
          pitch: 10,
          oz: 2.93,
          source: "https://www.apcprop.com/product/19x10e/",
        },
      },
    ],
  },
  {
    props: "23×10, 24×10, 25×10",
    id: "at8020-12s",
    cells: 12,
    esc: platinum200,
    motor: {
      brand: "T-MOTOR",
      model: "AT8020",
      kg: 0.865,
      about:
        "T-MOTOR recommends it for VTOL fixed wings of 2.2 to 3.3 m wingspan and about 40 kg takeoff mass. It stands in for a 55 cc petrol engine, or a 70 cc one at high speed and load.",
      sizeMm: [70.8, 90, 90],
      source: store + "at8020-fixed-wing-motor.html",
    },
    packs: [twelvePro, { ...twelvePro, parallel: 2 }],
    drives: [
      { kv: 180, prop: amz24, testV: 41.97, testA: 102.08, testThrustG: 16889 },
    ],
  },
  {
    props: "24×10, 25×10, 26×12",
    id: "at8025-12s",
    cells: 12,
    motor: at8025,
    esc: platinum200,
    packs: [twelvePro, ...twelvePacks, { ...twelvePro, parallel: 5 }],
    drives: [
      { kv: 160, prop: amz24, testV: 44.02, testA: 78.92, testThrustG: 15420 },
    ],
  },
  {
    props: "23×10, 24×10, 25×10",
    id: "at8025-14s",
    cells: 14,
    motor: at8025,
    esc: platinum200,
    packs: [
      fourteenPro,
      { ...fourteenPro, parallel: 2 },
      { ...fourteenPro, parallel: 5 },
    ],
    drives: [
      {
        kv: 160,
        testV: 51.51,
        testA: 91.3,
        testThrustG: 17768,
        prop: {
          diameter: 23,
          pitch: 10,
          name: "T-MOTOR AMZ 23×10",
          grams: 76,
          source: shop + "amz-23x10-carbon-fibre-propeller.html",
        },
      },
    ],
  },
];
const mmPerInch = (M_PER_FT * 1000) / 12;

export const HARDWARE: Hardware[] = FAMILIES.flatMap(
  ({ cells, id, motor, esc, props, packs, drives }) =>
    packs.flatMap(
      ({
        mAh,
        c,
        grams,
        sizeMm,
        source,
        continuousA,
        pulseA,
        series = 1,
        parallel = 1,
      }) =>
        drives.map(({ kv, prop, testV, testA, testThrustG }): Hardware => {
          const propKg =
            "oz" in prop ? (prop.oz * KG_PER_LB) / 16 : prop.grams / 1000;
          const volts = packVolts(cells);
          const modules = series * parallel;
          const suffix = modules === 1 ? "" : `-${series}s${parallel}p`;
          const arrangement =
            modules === 1
              ? ""
              : ` (${modules} × ${cells / series}S ${mAh} mAh in ${series > 1 ? "series" : "parallel"})`;
          const packName = `${cells}S ${mAh * parallel} mAh${arrangement}`;
          const propName =
            "name" in prop ? prop.name : `APC ${prop.diameter}×${prop.pitch}E`;
          return {
            id: `${id}-${kv}-${prop.diameter}-${mAh}${suffix}`,
            name: `${motor.model} ${kv} KV, ${propName}, ${packName}`,
            about: motor.about,
            motor: {
              name: `${motor.brand} ${motor.model} ${kv} KV`,
              kg: motor.kg + propKg,
              sizeMm: motor.sizeMm,
              testV,
              testA,
              testW: testV * testA,
              testThrustG,
              source: motor.source,
            },
            prop: {
              name: propName,
              kg: propKg,
              source: prop.source,
            },
            props,
            propDiameterMm: prop.diameter * mmPerInch,
            propPitchMm: prop.pitch * mmPerInch,
            esc,
            battery: {
              id: `${cells}s-${mAh}${suffix}`,
              name: `Tattu ${packName} ${c}C`,
              kg: (grams * modules) / 1000,
              volts,
              wh: (volts * mAh * parallel) / 1000,
              maxA: (continuousA ?? (c * mAh) / 1000) * parallel,
              ...(pulseA && { pulseA: pulseA * parallel }),
              modules,
              moduleSizeMm: sizeMm,
              // Close-packed stack for the layout. Wiring and spacers excluded.
              sizeMm: [sizeMm[0], sizeMm[1], sizeMm[2] * modules],
              source,
            },
          };
        })
    )
);

/** Every battery in the catalogue once, by voltage and then by energy. */
export const BATTERIES = [
  ...new Map(HARDWARE.map(({ battery }) => [battery.id, battery])).values(),
].sort((a, b) => a.volts - b.volts || a.wh - b.wh);

/** Null for a petrol cruise engine, which replaces the electric drive. */
export function selectedHardware(draft: Draft): Hardware | null {
  if (
    propulsionTypeOf(draft) === "reciprocating" ||
    draft.provisional.includes("hardwareId")
  )
    return null;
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

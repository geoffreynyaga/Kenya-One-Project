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

// Matched 4S reference options for the offline drone workspace. Store one ID
// per design so a saved study cannot combine unrelated test points and props.
// Keep IDs versioned if a manufacturer's specifications change.
const volts = 14.8;
const packs = [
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
] satisfies {
  mAh: number;
  c: number;
  grams: number;
  sizeMm: Point;
  source: string;
}[];

const esc: Hardware["esc"] = {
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
const drives = [
  { kv: 920, prop: small, testA: 37.3, testThrustG: 2360 },
  { kv: 800, prop: large, testA: 32.7, testThrustG: 2240 },
  { kv: 920, prop: large, testA: 48.4, testThrustG: 2860 },
];
const mmPerInch = (M_PER_FT * 1000) / 12;

export const HARDWARE: Hardware[] = packs.flatMap(
  ({ mAh, c, grams, sizeMm, source }) =>
    drives.map(
      ({ kv, prop, testA, testThrustG }): Hardware => ({
        id: `x2820-${kv}-${prop.diameter}-${mAh}`,
        name: `X2820 ${kv} KV · APC ${prop.diameter}×${prop.pitch}E · ${mAh} mAh`,
        motor: {
          name: `SunnySky X2820 ${kv} KV`,
          kg: 0.138 + (prop.oz * KG_PER_LB) / 16,
          // The per-KV drawing table gives 61 mm including shaft (42 mm body).
          // The family summary lists 59 mm. Use the longer published envelope.
          sizeMm: [61, 35, 35],
          testA,
          testW: volts * testA,
          testThrustG,
          source: "https://en.rcsunnysky.com/x-fixedwingseries/1104.html",
        },
        prop: {
          name: `APC ${prop.diameter}×${prop.pitch}E`,
          source: prop.source,
        },
        propDiameterMm: prop.diameter * mmPerInch,
        propPitchMm: prop.pitch * mmPerInch,
        esc,
        battery: {
          name: `Tattu 4S ${mAh} mAh ${c}C`,
          kg: grams / 1000,
          volts,
          wh: (volts * mAh) / 1000,
          maxA: (c * mAh) / 1000,
          sizeMm,
          source,
        },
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

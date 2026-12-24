import { flightModel, powerPolar, type EnergyResult } from "../model/energy";
import { FLYING_WING } from "./fixtures";
import { testStudy } from "./renderDrones";

const fly = (changes: Record<string, string> = {}, battery = 4) => {
  const model = flightModel(testStudy({ ...FLYING_WING, ...changes }).draft);
  return typeof model === "function" ? model(10, battery) : model;
};
const flown = (
  changes: Record<string, string> = {},
  battery = 4
): EnergyResult => {
  const result = fly(changes, battery);
  if (result.status !== "ok") throw new Error(result.message);
  return result;
};
const check = (result: EnergyResult, id: string) =>
  result.checks.find((item) => item.id === id)?.passed;

/** A 4 m by 0.5 m wing at 20 m/s, worked from the drag and power equations. */
function byHand(massKg: number, densityKgM3: number) {
  const q = 0.5 * densityKgM3 * 400;
  const weight = massKg * 9.80665;
  const cl = weight / (q * 2);
  const cd =
    0.005 * (1.977 + 0.52 * 0.12) + cl ** 2 / (Math.PI * 8 * 0.8);
  return { weight, levelW: (q * 2 * cd * 20) / 0.8 };
}
const DENSITY_100_M = 1.225 * (1 - (0.0065 * 100) / 288.15) ** 4.2559;

test("each phase is climb, level flight and electronics, counted once", () => {
  const [pack] = flown().packs;
  const [out, back] = pack.phases;
  const heavy = byHand(15, DENSITY_100_M);
  const light = byHand(10, DENSITY_100_M);
  const climbHours = 100 / 2 / 3600;
  const levelHours = 60 / 72;

  expect(out.levelWh / (heavy.levelW * levelHours)).toBeCloseTo(1, 4);
  expect(
    out.climbWh / ((heavy.levelW + (heavy.weight * 2) / 0.8) * climbHours)
  ).toBeCloseTo(1, 4);
  expect(out.auxiliaryWh).toBeCloseTo(20 * (climbHours + levelHours), 8);
  expect(back.massKg).toBe(10);
  expect(back.climbWh).toBe(0);
  expect(back.levelWh / (light.levelW * levelHours)).toBeCloseTo(1, 4);
  expect(pack.drawnWh).toBeCloseTo(out.totalWh + back.totalWh, 10);
});

test("the reserve check turns at the battery that just covers it", () => {
  const [{ drawnWh }] = flown().packs;
  const justEnough = drawnWh / 0.8 / (200 * 0.8);
  expect(check(flown({}, justEnough * 1.001), "reserve")).toBe(true);
  expect(check(flown({}, justEnough * 0.999), "reserve")).toBe(false);
});

test("discharge loss raises every use in proportion", () => {
  const [whole] = flown().packs;
  const [lossy] = flown({ packEfficiency: "80" }).packs;
  expect(lossy.drawnWh).toBeCloseTo(whole.drawnWh / 0.8, 8);
});

test("a swapped battery splits the flight and climbs again", () => {
  const { packs } = flown({ pack: "replenished" });
  expect(packs).toHaveLength(2);
  expect(packs[1].phases[0].climbWh).toBeGreaterThan(0);
});

test("a headwind lengthens both legs, and one too strong fails", () => {
  expect(flown({ headwind: "36" }).packs[0].phases[0].levelWh).toBeCloseTo(
    2 * flown().packs[0].phases[0].levelWh,
    8
  );
  expect(fly({ headwind: "72" }).status).toBe("failed");
});

test("a minimum airborne time is met by flying on", () => {
  const result = flown({ timeMeasure: "endurance", requiredTime: "240" });
  expect(result.minutes).toBeCloseTo(240, 8);
});

test("the power limit and deadline are checked", () => {
  expect(check(flown({ packPower: "10" }), "pack-power")).toBe(false);
  expect(check(flown({ requiredTime: "90" }), "deadline")).toBe(false);
  expect(check(flown(), "deadline")).toBe(true);
});

test("vertical flight is reported as missing rather than free", () => {
  expect(flown().gaps).toEqual([]);
  expect(
    flown({ launch: "vtol", lift: "separate", landing: "vertical" }).gaps
  ).toHaveLength(2);
});

test("vtol hover energy is added when hover time, figure of merit, and lift rotors are set", () => {
  const withoutHover = flown({
    launch: "vtol",
    lift: "separate",
    landing: "vertical",
    liftSystemId: "mn601-170-21-12s",
  });
  const withHover = flown({
    launch: "vtol",
    lift: "separate",
    landing: "vertical",
    liftSystemId: "mn601-170-21-12s",
    hoverTimeS: "120",
    hoverFm: "65",
  });
  expect(withHover.hoverWh).toBeGreaterThan(0);
  expect(withHover.hoverW).toBeGreaterThan(0);
  expect(withHover.packs[0].drawnWh).toBeCloseTo(
    withoutHover.packs[0].drawnWh + withHover.hoverWh,
    6
  );
  expect(withHover.gaps).toEqual([
    "Transition between hover and wing-borne cruise",
  ]);
});

test("power polar identifies best endurance and minimum drag speeds", () => {
  const { draft } = testStudy(FLYING_WING);
  const polar = powerPolar(draft, 15, 45);
  expect(polar).not.toBeNull();
  expect(polar!.minPowerKmh).toBeLessThan(polar!.minDragKmh);
  expect(polar!.bestRangeKmh).toBeGreaterThanOrEqual(polar!.minDragKmh * 0.9);
  expect(polar!.points.length).toBe(41);
});

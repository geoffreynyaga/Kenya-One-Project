import { evaluate, settle, stallSpeed, type Evaluation } from "../model/evaluate";
import { FLYING_WING } from "./fixtures";
import { testStudy } from "./renderDrones";

const run = (changes: Record<string, string> = {}) =>
  evaluate(testStudy({ ...FLYING_WING, mount: "belly", ...changes }).draft);
const solved = (changes: Record<string, string> = {}): Evaluation => {
  const result = run(changes);
  if (result.status !== "ok") throw new Error(result.status);
  return result;
};
const finding = (result: Evaluation, id: string) =>
  result.evidence.find((item) => item.id === id)?.finding;

test("repeated substitution agrees with a solution known exactly", () => {
  const line = settle(1, 1e6, (x) => 3 + 0.5 * x);
  expect(line).toMatchObject({ value: expect.closeTo(6, 7) });
  expect(settle(1, 1e6, (x) => 1 + 2 * x)).toBeNull();
  expect(settle(1, 1e6, (x) => (x === 1 ? 2 : 1))).toBe("unsettled");
});

test("the solved battery covers the flight and its reserve exactly", () => {
  const { energy, batteryKg, loadedKg, items } = solved();
  const [{ drawnWh }] = energy.packs;
  expect(drawnWh / (batteryKg * 200 * 0.8)).toBeCloseTo(0.8, 7);
  expect(items.reduce((sum, { kg }) => sum + kg, 0)).toBeCloseTo(loadedKg, 7);
});

test("the mass matches a separate bisection of the same balance", () => {
  // Closed form for power: level drag is a + b·m², so energy is quadratic in m.
  const rho = 1.225 * (1 - (0.0065 * 100) / 288.15) ** 4.2559;
  const qs = 0.5 * rho * 400 * 2;
  const cd0 = 0.005 * (1.977 + 0.52 * 0.12);
  const k = 1 / (Math.PI * 8 * 0.8);
  const level = (m: number) =>
    ((qs * cd0 + (k * (m * 9.80665) ** 2) / qs) * 20) / 0.8;
  const hours = 60 / 72;
  const climb = 100 / 2 / 3600;
  const need = (m: number) =>
    level(m) * (hours + climb) +
    ((m * 9.80665 * 2) / 0.8) * climb +
    level(m - 5) * hours +
    20 * (2 * hours + climb);
  const gap = (m: number) => m * 0.6 - 6 - need(m) / (200 * 0.8 * 0.8);
  let low = 10;
  let high = 30;
  for (let step = 0; step < 60; step += 1) {
    const middle = (low + high) / 2;
    if (gap(middle) < 0) low = middle;
    else high = middle;
  }
  expect(solved().loadedKg / low).toBeCloseTo(1, 4);
});

test("a low power limit sizes the battery instead of energy", () => {
  const { energy, batteryKg } = solved({ packPower: "100" });
  const peak = Math.max(
    ...energy.packs[0].phases.map((phase) => phase.peakW)
  );
  expect(batteryKg).toBeCloseTo(peak / 100, 6);
});

test("stalling speed follows from lift equal to weight", () => {
  const speed = stallSpeed(10, 2, 1.2, 1.225);
  expect(0.5 * 1.225 * speed ** 2 * 2 * 1.2).toBeCloseTo(10 * 9.80665, 3);
});

test("failed, unknown and unsolvable stay apart", () => {
  expect(solved().comparable).toBe(true);
  expect(finding(solved(), "balance")).toBe("not-checked");

  const slow = solved({ launchSpeed: "20" });
  expect(finding(slow, "launch-speed")).toBe("not-met");
  expect(slow.comparable).toBe(false);

  expect(run({ outboundKm: "900", returnKm: "900" }).status).toBe("failed");
  expect(run({ maxLift: "" }).status).toBe("blocked");
});

test("an unchecked transition blocks comparison without failing", () => {
  const vtol = solved({ launch: "vtol", lift: "tilt", landing: "vertical" });
  expect(finding(vtol, "vertical-flight")).toBe("not-checked");
  expect(vtol.evidence.some((item) => item.finding === "not-met")).toBe(false);
  expect(vtol.comparable).toBe(false);
});

test("a box deeper than the wing does not fit inside it", () => {
  expect(finding(solved({ mount: "internal" }), "payload-fit")).toBe("not-met");
  expect(
    finding(solved({ mount: "internal", payloadHeight: "40" }), "payload-fit")
  ).toBe("met");
});

test("a load picked up on the way sets the loaded mass, not take-off", () => {
  const result = solved({
    payloadMass: "1",
    payloadEvent: "collect",
    collectedMass: "4",
  });
  expect(result.loadedKg - result.takeoffKg).toBeCloseTo(4, 10);
});

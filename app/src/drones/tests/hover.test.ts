import type { Part } from "../model/equipment";
import { geometryOf } from "../model/designFields";
import {
  hoverBalance,
  hoverRotors,
  rotorArms,
  washRadius,
  washSpeed,
} from "../model/hover";
import type { Point } from "../model/mesh";
import { testStudy } from "./renderDrones";

const rotor = (id: string, x: number, y: number) =>
  ({ id, kind: "lift", point: [x, y, 0], propDiameterMm: 400 }) as Part;
const QUAD = [
  rotor("a", -0.25, -0.5),
  rotor("b", 0.55, -0.5),
  rotor("c", -0.25, 0.5),
  rotor("d", 0.55, 0.5),
];

test("the rotors hold the weight up without tipping about the balance point", () => {
  const cg: Point = [0.07, 0.02, 0];
  const rotors = hoverRotors(QUAD, cg, 8, 1.225)!;
  const sum = (weigh: (index: number) => number) =>
    rotors.reduce((total, { thrustKg }, i) => total + thrustKg * weigh(i), 0);
  expect(sum(() => 1)).toBeCloseTo(8, 10);
  expect(sum((i) => QUAD[i].point[0] - cg[0])).toBeCloseTo(0, 10);
  expect(sum((i) => QUAD[i].point[1] - cg[1])).toBeCloseTo(0, 10);
  expect(rotors[0].thrustKg).toBeGreaterThan(rotors[1].thrustKg);
});

test("an asymmetric layout still balances both pitch and roll, and respects thrust bounds", () => {
  const skewed = [
    rotor("fl", 0, -1),
    rotor("rl", 2, -1),
    rotor("fr", 0, 1),
    rotor("rr", 3, 1),
  ];
  const cg: Point = [1, 0, 0];
  const balanced = hoverRotors(skewed, cg, 4, 1.225)!;
  const sum = (
    rotors: typeof balanced,
    weigh: (index: number) => number
  ) => rotors.reduce((total, { thrustKg }, i) => total + thrustKg * weigh(i), 0);
  expect(sum(balanced, () => 1)).toBeCloseTo(4, 9);
  expect(sum(balanced, (i) => skewed[i].point[0] - cg[0])).toBeCloseTo(0, 9);
  expect(sum(balanced, (i) => skewed[i].point[1] - cg[1])).toBeCloseTo(0, 9);
  expect(balanced.every(({ thrustKg }) => thrustKg >= 0)).toBe(true);

  // Redistributes thrust when a motor reaches its bench limit if a feasible split exists.
  const capped = hoverRotors(skewed, cg, 4, 1.225, 1.2)!;
  expect(capped.every(({ thrustKg }) => thrustKg <= 1.2 + 1e-6)).toBe(true);
  expect(sum(capped, () => 1)).toBeCloseTo(4, 7);
  expect(sum(capped, (i) => skewed[i].point[0] - cg[0])).toBeCloseTo(0, 7);
  expect(sum(capped, (i) => skewed[i].point[1] - cg[1])).toBeCloseTo(0, 7);

  // Reports infeasibility when the motor limit is too low to hold equilibrium.
  const overloaded = hoverBalance(skewed, cg, 4, 1.225, 1.15);
  expect(overloaded.status).toBe("infeasible");
  if (overloaded.status === "infeasible") {
    expect(overloaded.reason).toBe("thrust");
    expect(overloaded.rotors).not.toBeNull();
  }

  // Reports infeasibility instead of negative thrust when CG is outside the rotor hull.
  const unreachable = hoverBalance(skewed, [4, 0, 0], 4, 1.225);
  expect(unreachable).toEqual({
    status: "infeasible",
    reason: "outside",
    rotors: null,
  });
  expect(hoverRotors(skewed, [4, 0, 0], 4, 1.225)).toBeNull();
});

// Gudmundsson, General Aviation Aircraft Design, Example 14-15: 1633 lbf on a
// 76 inch propeller at sea level draws air through the disc at 104.4 ft/s.
test("the speed through the disc matches the published example", () => {
  const pounds = 1633 * 4;
  const parts = QUAD.map((part) => ({ ...part, propDiameterMm: 76 * 25.4 }));
  const [{ discMps }] = hoverRotors(
    parts,
    [0.15, 0, 0],
    pounds * 0.45359237,
    1.2256
  )!;
  expect(discMps / 0.3048).toBeCloseTo(104.4, 0);
});

test("far below the rotor the air moves twice as fast in half the area", () => {
  expect(washSpeed(0)).toBe(1);
  expect(washRadius(0)).toBe(1);
  expect(washSpeed(1000)).toBeCloseTo(2, 5);
  expect(washRadius(1000) ** 2).toBeCloseTo(0.5, 5);
});

test("the boom arm stays along the boom while blade clearance measures to the swept wing outline", () => {
  const { wing } = geometryOf(
    testStudy({
      layout: "flying-wing",
      outline: "straight",
      span: "2",
      rootChord: "0.3",
      tipChord: "0.3",
      sweep: "45",
      dihedral: "0",
    }).draft
  );
  // Half a metre out, the wing covers 0.5 to 0.8 m aft.
  // 250 mm ahead of the 45° swept leading edge is 176.8 mm perpendicular, so a 200 mm radius overlaps by 23.2 mm.
  const [front, rear] = rotorArms(
    [rotor("front", 0.25, 0.5), rotor("rear", 1.1, 0.5)],
    wing!
  );
  expect(front.armM).toBeCloseTo(0.25, 10);
  expect(front.wingGapM).toBeCloseTo(0.25 * Math.SQRT1_2 - 0.2, 6);
  expect(front.wingGapM).toBeLessThan(0);
  expect(rear.armM).toBeCloseTo(0.3, 10);
  expect(rear.wingGapM).toBeCloseTo(0.3 * Math.SQRT1_2 - 0.2, 6);
  expect(rear.rotorGapM).toBeCloseTo(0.45, 10);
});

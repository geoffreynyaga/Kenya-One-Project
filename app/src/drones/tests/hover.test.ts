import type { Part } from "../model/equipment";
import { geometryOf } from "../model/designFields";
import { hoverRotors, rotorArms, washRadius, washSpeed } from "../model/hover";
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

test("the arm runs from the rotor to the nearer edge of a swept wing", () => {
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
  const [front, rear] = rotorArms(
    [rotor("front", 0.2, 0.5), rotor("rear", 1.1, 0.5)],
    wing!
  );
  expect(front.armM).toBeCloseTo(0.3, 10);
  expect(front.wingGapM).toBeCloseTo(0.1, 10);
  expect(rear.armM).toBeCloseTo(0.3, 10);
  expect(rear.rotorGapM).toBeCloseTo(0.5, 10);
});

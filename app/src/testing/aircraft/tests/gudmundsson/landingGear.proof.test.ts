import { landingGear } from "../../../../domain/landingGear";

const geometry = {
  weightLb: 1320,
  mainOffsetFt: 1.3,
  trackFt: 6,
  brakingG: 0.2,
  requiredPitchDeg: 15,
  maxTurnoverDeg: 60,
};
it("Example 13-1 loads the tricycle nose wheel and transfers weight forward under braking", () => {
  const gear = landingGear({
    ...geometry,
    layout: "tricycle",
    auxiliaryOffsetFt: 3.5,
    cgHeightFt: 2.7,
  });
  expect(gear.static.auxiliaryLb).toBeCloseTo(357.5, 1);
  expect(gear.static.mainLb).toBeCloseTo(962.5, 1);
  expect(gear.braking.auxiliaryLb).toBeCloseTo(506, 1);
  expect(gear.tipBackDeg).toBeCloseTo(25.71, 2);
  expect(gear.turnoverOk).toBe(true);
});
it("Example 13-2 puts 11.5% on the tail wheel and detects wheel lift", () => {
  const x = {
    ...geometry,
    layout: "taildragger" as const,
    auxiliaryOffsetFt: 10,
    cgHeightFt: 3.5,
  };
  const gear = landingGear(x);
  expect(gear.static.auxiliaryLb).toBeCloseTo(151.9, 1);
  expect(gear.auxiliaryFraction).toBeCloseTo(0.115, 3);
  expect(gear.braking.auxiliaryLb).toBeCloseTo(70.09, 2);
  expect(landingGear({ ...x, brakingG: 0.4 }).braking.inContact).toBe(false);
  expect(landingGear({ ...x, trackFt: 1 }).turnoverOk).toBe(false);
});

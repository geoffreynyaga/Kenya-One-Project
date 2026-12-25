import { calculateUasSizing, NM_LB_PER_HP_H } from "../uasSizing";
import { FOUR_STROKE, LOITER, TWO_STROKE } from "./uasExamples";

describe("Gundlach Example 3.1 engine selection", () => {
  it("reproduces the two-stroke book solution", () => {
    const result = calculateUasSizing(TWO_STROKE);
    expect(result.propulsion_mass_fraction).toBeCloseTo(0.05, 7);
    expect(result.energy_mass_fraction).toBeCloseTo(0.52, 2);
    expect(Math.abs(result.weights.takeoff_lb - 769)).toBeLessThan(10);
    expect(Math.abs((result.required_power_hp ?? 0) - 38.5)).toBeLessThan(0.5);
  });

  it("produces a lighter aircraft with the four-stroke despite heavier engine", () => {
    const result = calculateUasSizing(FOUR_STROKE);
    expect(result.propulsion_mass_fraction).toBeCloseTo(0.1, 7);
    expect(result.energy_mass_fraction).toBeCloseTo(0.31, 2);
    expect(Math.abs(result.weights.takeoff_lb - 345)).toBeLessThan(5);
    expect(Math.abs((result.required_power_hp ?? 0) - 17.3)).toBeLessThan(0.3);
  });

  it("uses the 1852 m nautical mile for BSFC conversion", () => {
    expect(NM_LB_PER_HP_H).toBeCloseTo(325.866, 3);
  });

  it("matches the stated-input fuel fraction when propeller efficiency is 0.7", () => {
    const result = calculateUasSizing({
      ...TWO_STROKE,
      energy: {
        mission: LOITER,
        fuel: { bsfc_lb_per_hp_h: 1.0, propeller_efficiency: 0.7 },
      },
    });
    expect(result.energy_mass_fraction).toBeCloseTo(0.468, 3);
  });
});

describe("Gundlach Example 3.2 MAV payload", () => {
  it("reproduces the 0.5 lb take-off weight and WEF of 2.0", () => {
    const result = calculateUasSizing({
      fixed_weights: { payload_lb: 0, avionics_lb: 0.05, other_lb: 0.2 },
      fractions: { structure: 0.2, subsystems: 0.0 },
      propulsion: { type: "battery", mass_fraction: 0.1 },
      energy: { mass_fraction: 0.2 },
    });
    expect(result.weights.takeoff_lb).toBeCloseTo(0.5, 7);
    expect(result.weight_escalation_factor).toBeCloseTo(2.0, 7);
  });
});

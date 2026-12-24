import { describe, expect, it } from "vitest";

import {
  UasSizingError,
  type UasBatteryPerformance,
  type UasMission,
  type UasSizingRequest,
} from "../../api/uasSizing";
import {
  NM_LB_PER_HP_H,
  batteryMassFraction,
  calculateUasSizing,
  propulsionMassFraction,
} from "../uasSizing";

const LOITER: UasMission = {
  objective: "endurance",
  endurance_h: 24,
  airspeed_kt: 90,
  lift_to_drag: 15,
};

const TWO_STROKE: UasSizingRequest = {
  fixed_weights: { payload_lb: 100, avionics_lb: 0, other_lb: 0 },
  fractions: { structure: 0.25, subsystems: 0.05 },
  propulsion: {
    type: "reciprocating",
    aircraft_power_to_weight: 0.05,
    powerplant_power_to_weight: 1.0,
  },
  energy: {
    mission: LOITER,
    fuel: { bsfc_lb_per_hp_h: 1.0, propeller_efficiency: 0.6 },
  },
};

const FOUR_STROKE: UasSizingRequest = {
  ...TWO_STROKE,
  propulsion: {
    ...TWO_STROKE.propulsion,
    powerplant_power_to_weight: 0.5,
  },
  energy: {
    mission: LOITER,
    fuel: { bsfc_lb_per_hp_h: 0.5, propeller_efficiency: 0.6 },
  },
};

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

describe("propulsionMassFraction", () => {
  it("sums component weights by summing reciprocals of specific power", () => {
    expect(
      propulsionMassFraction({
        type: "reciprocating",
        aircraft_power_to_weight: 0.1,
        powerplant_power_to_weight: 1.0,
        propeller_power_to_weight: 10.0,
      })
    ).toBeCloseTo(0.1 * (1 + 0.1), 12);
  });

  it("sums electric motor, controller, and propeller components", () => {
    const expected = 1.1 * 0.08 * (1 / 2.0 + 1 / 8.0 + 1 / 20.0);
    expect(
      propulsionMassFraction({
        type: "battery",
        aircraft_power_to_weight: 0.08,
        install_factor: 1.1,
        motor_power_to_weight: 2.0,
        controller_power_to_weight: 8.0,
        propeller_power_to_weight: 20.0,
      })
    ).toBeCloseTo(expected, 12);
  });

  it("sizes jet propulsion from thrust-to-weight", () => {
    expect(
      propulsionMassFraction({
        type: "jet",
        aircraft_thrust_to_weight: 0.33,
        powerplant_thrust_to_weight: 6.0,
      })
    ).toBeCloseTo(0.055, 12);
  });

  it("rejects missing propulsion components", () => {
    expect(() =>
      propulsionMassFraction({
        type: "reciprocating",
        aircraft_power_to_weight: 0.05,
      })
    ).toThrow(UasSizingError);
  });
});

describe("jet and battery energy fractions", () => {
  const PACK: UasBatteryPerformance = {
    specific_energy_wh_per_kg: 200,
    battery_efficiency: 0.95,
    usable_fraction: 0.8,
    propeller_efficiency: 0.75,
    motor_efficiency: 0.9,
    controller_efficiency: 0.95,
  };

  it("computes Breguet jet fuel fraction for range and endurance", () => {
    const expected = 1 - Math.exp((-2 * 0.8) / 12);
    const byRange = calculateUasSizing({
      fixed_weights: { payload_lb: 500, avionics_lb: 0, other_lb: 0 },
      fractions: { structure: 0.35, subsystems: 0.1 },
      propulsion: { type: "jet", mass_fraction: 0.055 },
      energy: {
        mission: {
          objective: "range",
          range_nm: 400,
          airspeed_kt: 200,
          lift_to_drag: 12,
        },
        jet: { tsfc_per_h: 0.8 },
      },
    });
    const byTime = calculateUasSizing({
      fixed_weights: { payload_lb: 500, avionics_lb: 0, other_lb: 0 },
      fractions: { structure: 0.35, subsystems: 0.1 },
      propulsion: { type: "jet", mass_fraction: 0.055 },
      energy: {
        mission: { objective: "endurance", endurance_h: 2, lift_to_drag: 12 },
        jet: { tsfc_per_h: 0.8 },
      },
    });
    expect(byRange.energy_mass_fraction).toBeCloseTo(expected, 12);
    expect(byTime.energy_mass_fraction).toBeCloseTo(expected, 12);
  });

  it("matches Gundlach Eq. 3.54 and reports battery mass and usable energy", () => {
    const mission: UasMission = {
      objective: "range",
      range_nm: 54,
      lift_to_drag: 12,
    };
    const expected =
      (54 * 1852 * 9.80665) /
      (720_000 * 0.75 * 0.9 * 0.95 * 0.95 * 0.8 * 12);
    expect(batteryMassFraction(mission, PACK)).toBeCloseTo(expected, 9);

    const byTime: UasMission = {
      objective: "endurance",
      endurance_h: 2,
      airspeed_kt: 30,
      lift_to_drag: 12,
    };
    const byRange: UasMission = {
      objective: "range",
      range_nm: 60,
      lift_to_drag: 12,
    };
    expect(batteryMassFraction(byTime, PACK)).toBeCloseTo(
      batteryMassFraction(byRange, PACK),
      12
    );

    const result = calculateUasSizing({
      fixed_weights: { payload_lb: 2.0, avionics_lb: 1.0, other_lb: 0 },
      fractions: { structure: 0.3, subsystems: 0.05 },
      propulsion: {
        type: "battery",
        aircraft_power_to_weight: 0.08,
        motor_power_to_weight: 2.5,
        controller_power_to_weight: 8.0,
        propeller_power_to_weight: 20.0,
      },
      energy: { mission, battery: PACK },
    });
    expect(result.required_thrust_lbf).toBeNull();
    expect(result.battery_mass_kg).toBeCloseTo(
      result.weights.energy_lb * 0.45359237,
      10
    );
    expect(result.usable_energy_wh).toBeCloseTo(
      200 * (result.battery_mass_kg ?? 0) * 0.95 * 0.8,
      10
    );
  });
});

describe("closure, fixed engines, warnings, and Raymer check", () => {
  it("rejects scaling fractions summing to one or more", () => {
    expect(() =>
      calculateUasSizing({
        fixed_weights: { payload_lb: 100, avionics_lb: 0, other_lb: 0 },
        fractions: { structure: 0.5, subsystems: 0.2 },
        propulsion: { type: "battery", mass_fraction: 0.1 },
        energy: { mass_fraction: 0.2 },
      })
    ).toThrow(UasSizingError);
  });

  it("handles fixed engines and flags underpowered installations", () => {
    const sufficient = calculateUasSizing({
      ...TWO_STROKE,
      propulsion: {
        type: "reciprocating",
        aircraft_power_to_weight: 0.05,
        fixed_weight_lb: 40,
        fixed_power_hp: 50,
      },
    });
    expect(sufficient.propulsion_mass_fraction).toBe(0);
    expect(sufficient.fixed_weight_lb).toBeCloseTo(140, 10);
    expect(sufficient.weights.propulsion_lb).toBeCloseTo(40, 10);
    expect(sufficient.installed_power_to_weight).toBeCloseTo(
      50 / sufficient.weights.takeoff_lb,
      10
    );
    expect(sufficient.warnings.some((w) => w.includes("chosen engine"))).toBe(
      false
    );

    const underpowered = calculateUasSizing({
      ...TWO_STROKE,
      propulsion: {
        type: "reciprocating",
        aircraft_power_to_weight: 0.05,
        fixed_weight_lb: 40,
        fixed_power_hp: 5,
      },
    });
    expect(underpowered.warnings.some((w) => w.includes("chosen engine"))).toBe(
      true
    );
  });

  it("generates a 101-point monotonic energy sweep bracketing the design point", () => {
    const result = calculateUasSizing(TWO_STROKE);
    expect(result.sweep).toHaveLength(101);
    expect(result.sweep[0].energy_mass_fraction).toBe(0);
    expect(result.sweep[0].energy_mass_fraction).toBeLessThan(
      result.energy_mass_fraction
    );
    expect(result.sweep[100].energy_mass_fraction).toBeGreaterThan(
      result.energy_mass_fraction
    );
    expect(result.sweep[0].takeoff_lb).toBeCloseTo(100 / (1 - 0.35), 10);
    const weights = result.sweep.map((p) => p.takeoff_lb);
    expect(weights).toEqual([...weights].sort((a, b) => a - b));
  });

  it("warns on high weight escalation and out-of-band empty weight fraction", () => {
    const heavy = calculateUasSizing({
      ...TWO_STROKE,
      fractions: { structure: 0.35, subsystems: 0.05 },
    });
    expect(heavy.weight_escalation_factor).toBeGreaterThan(8);
    expect(heavy.warnings.some((w) => w.includes("escalation"))).toBe(true);

    const light = calculateUasSizing({
      ...TWO_STROKE,
      fractions: { structure: 0.1, subsystems: 0.02 },
    });
    expect(light.empty_weight_fraction).toBeLessThan(0.3);
    expect(light.warnings.some((w) => w.includes("outside"))).toBe(true);

    const nominal = calculateUasSizing(TWO_STROKE);
    expect(nominal.warnings.some((w) => w.includes("outside"))).toBe(false);
  });

  it("evaluates Raymer empty-weight check at the solved weight and skips unknown categories", () => {
    const result = calculateUasSizing({
      ...TWO_STROKE,
      raymer_category: "UAV_Tac_Recce_or_UCAV",
    });
    expect(result.empty_weight_check).not.toBeNull();
    expect(result.empty_weight_check?.a).toBe(1.67);
    expect(result.empty_weight_check?.c).toBe(-0.16);
    expect(result.empty_weight_check?.statistical_fraction).toBeCloseTo(
      1.67 * result.weights.takeoff_lb ** -0.16,
      10
    );
    expect(result.empty_weight_check?.design_fraction).toBeCloseTo(
      result.empty_weight_fraction,
      10
    );

    const unknown = calculateUasSizing({
      ...TWO_STROKE,
      raymer_category: "Not_A_Category",
    });
    expect(unknown.empty_weight_check).toBeNull();
  });
});

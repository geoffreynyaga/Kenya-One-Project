import { describe, expect, it } from "vitest";

import { SrefCalculationError, calculateSref } from "../srefSizing";
import { WORKBOOK_SREF_INPUTS } from "./srefSizingFixture";

function expectClose(actual: number, expected: number) {
  const tolerance = Math.max(1e-8, Math.abs(expected) * 1e-12);
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
}

describe("calculateSref workbook parity", () => {
  it("matches atmosphere, stall limit, induced drag factor, and cruise weights", () => {
    const result = calculateSref(WORKBOOK_SREF_INPUTS);

    expectClose(result.atmosphere.rho_altitude_slug_per_ft3, 0.001756074594414648);
    expectClose(result.atmosphere.sigma, 0.7384670287698267);
    expectClose(result.atmosphere.rho_ceiling_slug_per_ft3, 0.0013552150962194316);
    expectClose(result.atmosphere.sigma_ceiling, 0.5698970127079191);

    expectClose(result.stall_limit_wing_loading, 22.691275793164802);
    expectClose(result.induced_drag_factor, 0.054006965223581664);

    expectClose(result.weight_start_cruise_lb, 5561.01);
    expectClose(result.weight_end_cruise_lb, 5142.31867529277);
    expectClose(result.weight_average_cruise_lb, 5351.664337646385);
  });

  it("reproduces the 19-point constraint curve table from 10 to 46 psf", () => {
    const result = calculateSref(WORKBOOK_SREF_INPUTS);
    expect(result.curves).toHaveLength(19);
    expect(result.curves[0].wing_loading).toBe(10.0);
    expect(result.curves[18].wing_loading).toBe(46.0);

    const first = result.curves[0];
    expectClose(first.wp_vmax, 5.965230373322869);
    expectClose(first.wp_takeoff, 16.54121527970375);
    expectClose(first.wp_climb, 11.372662139759335);
    expectClose(first.wp_ceiling, 19.61436792878416);

    const last = result.curves[18];
    expectClose(last.wp_vmax, 15.301246640950101);
    expectClose(last.wp_takeoff, 5.439596384090968);
    expectClose(last.wp_climb, 9.149266983344651);
    expectClose(last.wp_ceiling, 9.93535179982165);
  });

  it("sizes wing area, power, and cruise CL from the design point", () => {
    const result = calculateSref(WORKBOOK_SREF_INPUTS);

    expectClose(result.sizing.wing_area_ft2, 5850.0 / 22.691275793164802);
    expectClose(result.sizing.wing_area_m2, 23.951178858082848);
    expectClose(result.sizing.power_required_hp, 508.69565217391306);
    expectClose(result.sizing.power_per_engine_hp, 254.34782608695653);
    expectClose(result.sizing.total_horsepower_hp, 508.69565217391306);
    expectClose(result.sizing.cruise_cl, 0.4233293675295599);
  });

  it("computes k from pi * AR * e when no override is supplied", () => {
    const result = calculateSref({
      ...WORKBOOK_SREF_INPUTS,
      aerodynamics: {
        ...WORKBOOK_SREF_INPUTS.aerodynamics,
        induced_drag_factor_override: null,
      },
    });
    expectClose(
      result.induced_drag_factor,
      1 / (Math.PI * 7.8 * 0.7555260492234778)
    );
  });

  it("rejects non-physical inputs with SrefCalculationError", () => {
    expect(() =>
      calculateSref({
        ...WORKBOOK_SREF_INPUTS,
        design_point: {
          ...WORKBOOK_SREF_INPUTS.design_point,
          wing_loading_lb_per_ft2: 0,
        },
      })
    ).toThrow(SrefCalculationError);

    expect(() =>
      calculateSref({
        ...WORKBOOK_SREF_INPUTS,
        design_point: {
          ...WORKBOOK_SREF_INPUTS.design_point,
          power_loading_lb_per_hp: 0,
        },
      })
    ).toThrow(SrefCalculationError);

    expect(() =>
      calculateSref({
        ...WORKBOOK_SREF_INPUTS,
        aerodynamics: {
          ...WORKBOOK_SREF_INPUTS.aerodynamics,
          prop_efficiency_climb: 1.2,
        },
      })
    ).toThrow(SrefCalculationError);

    expect(() =>
      calculateSref({
        ...WORKBOOK_SREF_INPUTS,
        atmosphere: {
          ...WORKBOOK_SREF_INPUTS.atmosphere,
          service_ceiling_ft: 70000,
        },
      })
    ).toThrow("65,617 ft");

    expect(() =>
      calculateSref({
        ...WORKBOOK_SREF_INPUTS,
        design_point: {
          ...WORKBOOK_SREF_INPUTS.design_point,
          engine_count: 1.5,
        },
      })
    ).toThrow(SrefCalculationError);
  });

  it("supports high-altitude stratospheric ceilings and high-wing-loading bombers", () => {
    const bomber = calculateSref({
      ...WORKBOOK_SREF_INPUTS,
      atmosphere: {
        altitude_ft: 35000,
        service_ceiling_ft: 45000,
      },
      requirements: {
        ...WORKBOOK_SREF_INPUTS.requirements,
        cl_max: 2.6,
        stall_speed_kcas: 115,
        vmax_knots: 520,
        takeoff_run_ft: 6500,
      },
      aerodynamics: {
        ...WORKBOOK_SREF_INPUTS.aerodynamics,
        cd0: 0.018,
        aspect_ratio: 8.5,
        oswald_efficiency: 0.8,
        induced_drag_factor_override: null,
        ld_max: 17,
      },
      weights: {
        ...WORKBOOK_SREF_INPUTS.weights,
        design_weight_lb: 130000,
        cruise_speed_knots: 450,
      },
      design_point: {
        wing_loading_lb_per_ft2: 110,
        power_loading_lb_per_hp: 4.0,
        engine_count: 4,
      },
    });

    // Raymer Table B.1 (p. 964): rho(45,000 ft) ≈ 4.62e-4 slug/ft³.
    expect(bomber.atmosphere.rho_ceiling_slug_per_ft3).toBeCloseTo(4.60e-4, 5);
    expect(bomber.curves).toHaveLength(19);
    expect(bomber.curves[18].wing_loading).toBeGreaterThanOrEqual(
      bomber.stall_limit_wing_loading
    );
    expect(bomber.sizing.wing_area_ft2).toBeCloseTo(130000 / 110, 6);
  });
});

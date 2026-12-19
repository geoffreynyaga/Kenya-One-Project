import type { SrefSizingRequest } from "../../api/srefDesign";

/**
 * Workbook baseline inputs for the Sref constraint-analysis parity suite.
 * Test fixture only — never imported by production code.
 */
export const WORKBOOK_SREF_INPUTS: SrefSizingRequest = {
  atmosphere: {
    altitude_ft: 10000.0,
    service_ceiling_ft: 18000.0,
  },
  requirements: {
    cl_max: 1.8,
    stall_speed_kcas: 61.0,
    vmax_knots: 170.0,
    takeoff_run_ft: 1500.0,
    rate_of_climb_fpm: 1600.0,
    ceiling_rate_of_climb_fpm: 100.0,
  },
  aerodynamics: {
    cd0: 0.02521994401080592,
    aspect_ratio: 7.8,
    oswald_efficiency: 0.7555260492234778,
    induced_drag_factor_override: 0.054006965223581664,
    ld_max: 13.547933564579795,
    prop_efficiency_cruise: 0.8,
    prop_efficiency_climb: 0.7,
    prop_efficiency_takeoff: 0.583014076612842,
    cl_takeoff: 1.4869053204776603,
    takeoff_speed_knots: 67.11577841941003,
    takeoff_gear_drag: 0.005,
    rolling_friction: 0.04,
  },
  weights: {
    design_weight_lb: 5850.0,
    taxi_fraction: 0.98,
    climb_fraction: 0.97,
    cruise_fraction: 0.9247094817834837,
    cruise_speed_knots: 140.0,
  },
  design_point: {
    wing_loading_lb_per_ft2: 22.691275793164802,
    power_loading_lb_per_hp: 11.5,
    engine_count: 2,
  },
};

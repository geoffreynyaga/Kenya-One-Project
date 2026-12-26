/**
 * Pure constraint-analysis calculations from the Sref and Power Sizing model.
 */

import { z } from "zod";

import type {
  SrefAerodynamics,
  SrefCurvePoint,
  SrefRequirements,
  SrefSizingRequest,
  SrefSizingResult,
} from "../api/srefDesign";
import {
  FT2_PER_M2,
  FT2_PER_M2_CRUISE_CL,
  GRAVITY_FPS2,
  HP_TO_FT_LB_PER_S,
  KNOT_TO_FPS,
  MAX_ISA_ALTITUDE_FT,
  SEA_LEVEL_DENSITY_SLUG_FT3,
  densityAt,
} from "../domain/constants";

export class SrefCalculationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SrefCalculationError";
  }
}

const SWEEP_START_WING_LOADING = 10.0;
const SWEEP_STEP = 2.0;
const SWEEP_POINTS = 19;
const SWEEP_END_WING_LOADING =
  SWEEP_START_WING_LOADING + (SWEEP_POINTS - 1) * SWEEP_STEP;

/**
 * Wing-loading grid for the constraint curves.
 * Keeps the exact workbook range [10, 46] lb/ft² (step 2) when the stall limit
 * and design point fall within it; widens smoothly for high-wing-loading jets
 * or low-wing-loading sailplanes.
 */
function wingLoadingSweep(stallLimit: number, designWingLoading: number): number[] {
  const minTarget = Math.min(stallLimit, designWingLoading);
  const maxTarget = Math.max(stallLimit, designWingLoading);
  if (
    minTarget >= SWEEP_START_WING_LOADING &&
    maxTarget <= SWEEP_END_WING_LOADING
  ) {
    return Array.from(
      { length: SWEEP_POINTS },
      (_, index) => SWEEP_START_WING_LOADING + index * SWEEP_STEP
    );
  }
  const start = Math.max(
    2,
    Math.floor(Math.min(SWEEP_START_WING_LOADING, minTarget * 0.5) / 2) * 2
  );
  const end =
    Math.ceil(Math.max(SWEEP_END_WING_LOADING, maxTarget * 1.4) / 2) * 2;
  const step = (end - start) / (SWEEP_POINTS - 1);
  return Array.from({ length: SWEEP_POINTS }, (_, index) =>
    index === SWEEP_POINTS - 1 ? end : start + index * step
  );
}

const finiteNumber = (name: string) =>
  z.number().refine(Number.isFinite, {
    message: `${name} must be a finite number.`,
  });

const positiveNumber = (name: string) =>
  finiteNumber(name).refine((v) => v > 0, {
    message: `${name} must be greater than zero.`,
  });

const nonNegativeNumber = (name: string) =>
  finiteNumber(name).refine((v) => v >= 0, {
    message: `${name} cannot be negative.`,
  });

const fractionNumber = (name: string) =>
  positiveNumber(name).refine((v) => v <= 1, {
    message: `${name} must be a fraction of at most one.`,
  });

export const srefSizingRequestSchema = z.object({
  atmosphere: z.object({
    altitude_ft: nonNegativeNumber("altitude_ft").refine(
      (v) => v <= MAX_ISA_ALTITUDE_FT,
      {
        message:
          "altitude_ft exceeds the ISA lower-stratosphere model range (65,617 ft).",
      }
    ),
    service_ceiling_ft: positiveNumber("service_ceiling_ft").refine(
      (v) => v <= MAX_ISA_ALTITUDE_FT,
      {
        message:
          "service_ceiling_ft exceeds the ISA lower-stratosphere model range (65,617 ft).",
      }
    ),
  }),
  requirements: z.object({
    cl_max: positiveNumber("cl_max"),
    stall_speed_kcas: positiveNumber("stall_speed_kcas"),
    vmax_knots: positiveNumber("vmax_knots"),
    takeoff_run_ft: positiveNumber("takeoff_run_ft"),
    rate_of_climb_fpm: positiveNumber("rate_of_climb_fpm"),
    ceiling_rate_of_climb_fpm: positiveNumber("ceiling_rate_of_climb_fpm"),
  }),
  aerodynamics: z.object({
    cd0: positiveNumber("cd0"),
    aspect_ratio: positiveNumber("aspect_ratio"),
    oswald_efficiency: fractionNumber("oswald_efficiency"),
    induced_drag_factor_override: positiveNumber(
      "induced_drag_factor_override"
    ).nullable(),
    ld_max: positiveNumber("ld_max"),
    prop_efficiency_cruise: fractionNumber("prop_efficiency_cruise"),
    prop_efficiency_climb: fractionNumber("prop_efficiency_climb"),
    prop_efficiency_takeoff: fractionNumber("prop_efficiency_takeoff"),
    cl_takeoff: positiveNumber("cl_takeoff"),
    takeoff_speed_knots: positiveNumber("takeoff_speed_knots"),
    takeoff_gear_drag: nonNegativeNumber("takeoff_gear_drag"),
    rolling_friction: positiveNumber("rolling_friction"),
  }),
  weights: z.object({
    design_weight_lb: positiveNumber("design_weight_lb"),
    taxi_fraction: fractionNumber("taxi_fraction"),
    climb_fraction: fractionNumber("climb_fraction"),
    cruise_fraction: fractionNumber("cruise_fraction"),
    cruise_speed_knots: positiveNumber("cruise_speed_knots"),
  }),
  design_point: z.object({
    wing_loading_lb_per_ft2: positiveNumber("wing_loading_lb_per_ft2"),
    power_loading_lb_per_hp: positiveNumber("power_loading_lb_per_hp"),
    engine_count: finiteNumber("engine_count").refine(
      (v) => Number.isInteger(v) && v >= 0,
      { message: "engine_count must be a whole number of zero or more." }
    ),
  }),
});

function wpVmax(
  wingLoading: number,
  req: SrefRequirements,
  aero: SrefAerodynamics,
  k: number,
  atm: SrefSizingResult["atmosphere"]
): number {
  const vmaxFps = req.vmax_knots * KNOT_TO_FPS;
  const denominator =
    (0.5 * SEA_LEVEL_DENSITY_SLUG_FT3 * vmaxFps ** 3 * aero.cd0) / wingLoading +
    (2 * k * wingLoading) /
      (atm.rho_altitude_slug_per_ft3 * atm.sigma * vmaxFps);
  return (aero.prop_efficiency_cruise * HP_TO_FT_LB_PER_S) / denominator;
}

function takeoffDragCoefficient(aero: SrefAerodynamics, k: number): number {
  const cdClean = aero.cd0 + aero.takeoff_gear_drag;
  const cdTotal = cdClean + k * aero.cl_takeoff ** 2;
  return cdTotal - aero.rolling_friction * aero.cl_takeoff;
}

function wpTakeoff(
  wingLoading: number,
  req: SrefRequirements,
  aero: SrefAerodynamics,
  k: number
): number {
  const cdg = takeoffDragCoefficient(aero, k);
  const exponent =
    (0.6 * SEA_LEVEL_DENSITY_SLUG_FT3 * GRAVITY_FPS2 * cdg * req.takeoff_run_ft) /
    wingLoading;
  const exponential = Math.exp(exponent);
  const factor =
    (1 - exponential) /
    (aero.rolling_friction -
      (aero.rolling_friction + cdg / aero.cl_takeoff) * exponential);
  return (
    factor *
    ((HP_TO_FT_LB_PER_S * aero.prop_efficiency_takeoff) /
      (aero.takeoff_speed_knots * KNOT_TO_FPS))
  );
}

function wpClimb(
  wingLoading: number,
  req: SrefRequirements,
  aero: SrefAerodynamics,
  k: number
): number {
  const term =
    req.rate_of_climb_fpm /
      (60.0 * aero.prop_efficiency_climb * HP_TO_FT_LB_PER_S) +
    Math.sqrt(
      (2 * wingLoading) /
        (SEA_LEVEL_DENSITY_SLUG_FT3 * Math.sqrt((3 * aero.cd0) / k))
    ) *
      (1.155 / (aero.ld_max * aero.prop_efficiency_climb * HP_TO_FT_LB_PER_S));
  return 1.0 / term;
}

function wpCeiling(
  wingLoading: number,
  req: SrefRequirements,
  aero: SrefAerodynamics,
  k: number,
  atm: SrefSizingResult["atmosphere"]
): number {
  const term =
    req.ceiling_rate_of_climb_fpm /
      (60.0 * aero.prop_efficiency_climb * HP_TO_FT_LB_PER_S) +
    Math.sqrt(
      (2 * wingLoading) /
        (atm.rho_ceiling_slug_per_ft3 * Math.sqrt((3 * aero.cd0) / k))
    ) *
      (1.155 / (aero.ld_max * aero.prop_efficiency_climb * HP_TO_FT_LB_PER_S));
  return atm.sigma_ceiling / term;
}

export function calculateSref(request: SrefSizingRequest): SrefSizingResult {
  const parsed = srefSizingRequestSchema.safeParse(request);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new SrefCalculationError(
      issue?.message ?? "The constraint analysis could not be completed."
    );
  }

  const { atmosphere, requirements: req, aerodynamics: aero, weights, design_point: point } =
    parsed.data;

  const rhoAltitude = densityAt(atmosphere.altitude_ft);
  const rhoCeiling = densityAt(atmosphere.service_ceiling_ft);
  const atm: SrefSizingResult["atmosphere"] = {
    rho_altitude_slug_per_ft3: rhoAltitude,
    sigma: rhoAltitude / SEA_LEVEL_DENSITY_SLUG_FT3,
    rho_ceiling_slug_per_ft3: rhoCeiling,
    sigma_ceiling: rhoCeiling / SEA_LEVEL_DENSITY_SLUG_FT3,
  };

  const stallLimit =
    0.5 *
    SEA_LEVEL_DENSITY_SLUG_FT3 *
    req.cl_max *
    (req.stall_speed_kcas * KNOT_TO_FPS) ** 2;

  const k =
    aero.induced_drag_factor_override !== null
      ? aero.induced_drag_factor_override
      : 1.0 / (Math.PI * aero.oswald_efficiency * aero.aspect_ratio);

  const weightStart =
    weights.taxi_fraction * weights.climb_fraction * weights.design_weight_lb;
  const weightEnd = weightStart * weights.cruise_fraction;
  const weightAverage = (weightStart + weightEnd) / 2.0;

  const curves: SrefCurvePoint[] = wingLoadingSweep(
    stallLimit,
    point.wing_loading_lb_per_ft2
  ).map((wingLoading) => ({
    wing_loading: wingLoading,
    wp_vmax: wpVmax(wingLoading, req, aero, k, atm),
    wp_takeoff: wpTakeoff(wingLoading, req, aero, k),
    wp_climb: wpClimb(wingLoading, req, aero, k),
    wp_ceiling: wpCeiling(wingLoading, req, aero, k, atm),
  }));

  const wingAreaFt2 = weights.design_weight_lb / point.wing_loading_lb_per_ft2;
  const wingAreaM2 = wingAreaFt2 / FT2_PER_M2;
  const powerRequiredHp =
    point.engine_count === 0
      ? 0
      : weights.design_weight_lb / point.power_loading_lb_per_hp;
  const powerPerEngineHp =
    point.engine_count > 0 ? powerRequiredHp / point.engine_count : 0;
  const cruiseCl =
    (2.0 * weightAverage) /
    (wingAreaM2 *
      FT2_PER_M2_CRUISE_CL *
      atm.rho_altitude_slug_per_ft3 *
      (weights.cruise_speed_knots * KNOT_TO_FPS) ** 2);

  return {
    atmosphere: atm,
    stall_limit_wing_loading: stallLimit,
    weight_start_cruise_lb: weightStart,
    weight_end_cruise_lb: weightEnd,
    weight_average_cruise_lb: weightAverage,
    induced_drag_factor: k,
    curves,
    sizing: {
      wing_area_ft2: wingAreaFt2,
      wing_area_m2: wingAreaM2,
      power_required_hp: powerRequiredHp,
      power_per_engine_hp: powerPerEngineHp,
      total_horsepower_hp: powerPerEngineHp * point.engine_count,
      cruise_cl: cruiseCl,
    },
  };
}

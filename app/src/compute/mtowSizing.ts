/**
 * Crewed aircraft iterative MTOW sizing across four textbook methods
 * (Raymer, Gudmundsson, Roskam, and Sadraey).
 */

import { z } from "zod";

import {
  MtowSizingError,
  type MtowField,
  type MtowFieldErrors,
  type MtowSizingRequest,
} from "../api/mtowSizing";
import type {
  ServerData,
  SizingWarning,
} from "../containers/InitialSizing/types";
import {
  getAircraftCategoryMeta,
  getEmptyWeightConstants,
} from "../data/aircraftTypes";
import {
  BAGGAGE_PER_PASSENGER_LB,
  CREW_WEIGHT_LB,
  HP_TO_FT_LB_PER_S,
  PASSENGER_WEIGHT_LB,
  SECONDS_PER_HOUR,
} from "../domain/constants";

const PLOT_SAMPLE_COUNT = 401;
const MAX_MTOW_LBF = 10_000_000;

/**
 * Baseline cruise/fuel parameters for the MTOW sizing solver
 * (Raymer 6th ed., Chapter 3, Tables 3.2–3.4, Eqs. 3.6, 3.10, 3.13, pp. 34–41).
 * `ldMax` defaults to 13 only when a caller omits it.
 */
const DEFAULT_LD_MAX = 13;
const DEFAULT_FUEL_ALLOWANCE_PERCENT = 5;
/** Raymer 6th ed., Eq. (3.13), p. 41 specifies 6% reserve and trapped fuel. */
const RAYMER_FUEL_ALLOWANCE_PERCENT = 6;
/** Raymer 6th ed., p. 41 & Sadraey Eq. (4.14), p. 105: jet cruise L/D = 0.866 * (L/D)_max. */
const JET_CRUISE_LD_RATIO = 0.866;
/** Exact conversion factor retained for cruise-fraction parity. */
const FT_PER_KM_SIZING = 3280.8399;
const KM_PER_NM = 1.852;

const MTOW_FIELD_SET = new Set<string>([
  "pax",
  "crew",
  "payloadLb",
  "range",
  "propellerEfficiency",
  "cruiseSpeedKnots",
  "sfc",
  "altitude",
  "aspectRatio",
]);

const NO_SOLUTION_MESSAGE =
  "No physical MTOW solution was found for these inputs. " +
  "Reduce the design range or review the propeller efficiency and payload.";

const formatWhole = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const finiteNum = z.number().refine(Number.isFinite, "Enter a finite number.");

export const mtowSizingRequestSchema = z.object({
  aircraft_type: z
    .string()
    .refine((value) => getEmptyWeightConstants(value) !== null, {
      message: "Select a supported aircraft category.",
    }),
  altitude: finiteNum.refine((v) => v >= 0, {
    message: "Altitude cannot be negative.",
  }),
  pax: finiteNum.refine((v) => Number.isInteger(v) && v >= 0, {
    message: "Passenger count cannot be negative.",
  }),
  crew: finiteNum.refine((v) => Number.isInteger(v) && v >= 1, {
    message: "At least one crew member is required.",
  }),
  payloadLb: finiteNum
    .refine((v) => v >= 0, {
      message: "Payload cannot be negative.",
    })
    .optional(),
  range: finiteNum.refine((v) => v > 0, {
    message: "Design range must be greater than 0 km.",
  }),
  propellerEfficiency: finiteNum.refine((v) => v > 0 && v <= 1, {
    message: "Propeller efficiency must be greater than 0 and no more than 1.",
  }),
  cruiseSpeedKnots: finiteNum
    .refine((v) => v > 0, {
      message: "Cruise speed must be greater than 0 kt.",
    })
    .optional(),
  sfc: finiteNum
    .refine((v) => v > 0, {
      message: "Specific fuel consumption must be greater than 0.",
    })
    .optional(),
  ldMax: finiteNum
    .refine((v) => v >= 0.000001, {
      message: "L/D max must be greater than zero.",
    })
    .optional(),
  aspectRatio: finiteNum.refine((v) => v > 0, {
    message: "Aspect ratio must be greater than 0.",
  }),
  xAxisLimits: z
    .array(finiteNum)
    .length(2, "Provide minimum and maximum sweep weights.")
    .refine(([min, max]) => min < max, {
      message: "Minimum sweep weight must be less than maximum.",
    }),
  yAxisLimits: z.array(finiteNum).length(2).optional(),
});

function estimatedMtow(
  weight: number,
  usefulLoad: number,
  emptyWeightA: number,
  emptyWeightExponent: number,
  fuelFraction: number
): number {
  const denominator =
    1 - fuelFraction - emptyWeightA * weight ** emptyWeightExponent;
  if (denominator <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  return usefulLoad / denominator;
}

/** Solve W = estimatedMtow(W) using an adaptive bracket and 80-step bisection. */
function solveMtow(
  usefulLoad: number,
  emptyWeightA: number,
  emptyWeightExponent: number,
  fuelFraction: number
): number {
  if (!(fuelFraction >= 0 && fuelFraction < 1)) {
    throw new MtowSizingError(NO_SOLUTION_MESSAGE, {});
  }

  const singularity =
    ((1 - fuelFraction) / emptyWeightA) ** (1 / emptyWeightExponent);
  let lower = Math.max(usefulLoad, singularity) * (1 + 1e-9);

  const residual = (weight: number): number =>
    estimatedMtow(
      weight,
      usefulLoad,
      emptyWeightA,
      emptyWeightExponent,
      fuelFraction
    ) - weight;

  let upper = Math.max(1000.0, lower * 2);
  while (residual(upper) > 0 && upper < MAX_MTOW_LBF) {
    upper *= 2;
  }

  if (upper >= MAX_MTOW_LBF && residual(upper) > 0) {
    throw new MtowSizingError(NO_SOLUTION_MESSAGE, {});
  }

  for (let i = 0; i < 80; i += 1) {
    const midpoint = (lower + upper) / 2;
    if (residual(midpoint) > 0) {
      lower = midpoint;
    } else {
      upper = midpoint;
    }
  }

  return (lower + upper) / 2;
}

function nicePlotLimits(mtowValues: number[]): [number, number] {
  const rawMinimum = Math.min(...mtowValues) * 0.75;
  const rawMaximum = Math.max(...mtowValues) * 1.25;
  const roughStep = (rawMaximum - rawMinimum) / 6;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalizedStep = roughStep / magnitude;

  let multiplier: number;
  if (normalizedStep <= 1) {
    multiplier = 1;
  } else if (normalizedStep <= 2) {
    multiplier = 2;
  } else if (normalizedStep <= 5) {
    multiplier = 5;
  } else {
    multiplier = 10;
  }

  const step = Math.trunc(multiplier * magnitude);
  const minimum = Math.max(step, Math.floor(rawMinimum / step) * step);
  const maximum = Math.ceil(rawMaximum / step) * step;
  return [minimum, maximum];
}

function rangeWarning(
  requestedLimits: number[],
  suggestedLimits: [number, number],
  mtowValues: number[]
): SizingWarning[] {
  if (requestedLimits.length !== 2) {
    return [];
  }

  const [requestedMinimum, requestedMaximum] = requestedLimits;
  const calculatedMinimum = Math.min(...mtowValues);
  const calculatedMaximum = Math.max(...mtowValues);

  let position: "below" | "above";
  let boundary: number;
  let boundaryName: "minimum" | "maximum";

  if (calculatedMinimum < requestedMinimum) {
    position = "below";
    boundary = requestedMinimum;
    boundaryName = "minimum";
  } else if (calculatedMaximum > requestedMaximum) {
    position = "above";
    boundary = requestedMaximum;
    boundaryName = "maximum";
  } else {
    return [];
  }

  return [
    {
      code: "MTOW_OUTSIDE_REQUESTED_RANGE",
      field: "xAxisLimits",
      message:
        `Calculated MTOW is ${position} the requested ` +
        `${formatWhole.format(boundary)} lbf ${boundaryName}. The suggested sweep is ` +
        `${formatWhole.format(suggestedLimits[0])}–${formatWhole.format(suggestedLimits[1])} lbf.`,
      requestedAxisLimits: requestedLimits,
      suggestedAxisLimits: suggestedLimits,
    },
  ];
}

function linspace(start: number, end: number, count: number): number[] {
  if (count <= 1) return [start];
  const step = (end - start) / (count - 1);
  return Array.from({ length: count }, (_, i) =>
    i === count - 1 ? end : start + i * step
  );
}

export function calculateMtowSizing(
  request: Omit<MtowSizingRequest, "ldMax" | "yAxisLimits"> & {
    ldMax?: number;
    yAxisLimits?: number[];
  }
): ServerData {
  const parsed = mtowSizingRequestSchema.safeParse(request);
  if (!parsed.success) {
    const fieldErrors: MtowFieldErrors = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0] ?? "");
      if (MTOW_FIELD_SET.has(key) && !(key in fieldErrors)) {
        fieldErrors[key as MtowField] = issue.message;
      }
    }
    throw new MtowSizingError(
      "Check the highlighted sizing inputs and try again.",
      fieldErrors
    );
  }

  const {
    aircraft_type: aircraftType,
    pax,
    crew,
    payloadLb = 0,
    range,
    propellerEfficiency,
    cruiseSpeedKnots,
    sfc,
    xAxisLimits,
  } = parsed.data;
  const ldMax = parsed.data.ldMax ?? DEFAULT_LD_MAX;
  const meta = getAircraftCategoryMeta(aircraftType);

  const paxTotal = pax * PASSENGER_WEIGHT_LB;
  const payload = BAGGAGE_PER_PASSENGER_LB * pax + paxTotal + payloadLb;
  const crewTotal = crew * CREW_WEIGHT_LB;
  const usefulLoad = payload + crewTotal;

  let w4w3: number;
  let wfWtoRoskam: number;
  let wfWtoRaymer: number;
  let wfWtoGud: number;
  let wfWtoSadraey: number;

  if (meta.propulsion === "unpowered") {
    // Unpowered sailplanes carry no fuel (Raymer 6th ed., Table 3.1, p. 30).
    w4w3 = 1;
    wfWtoRoskam = 0;
    wfWtoRaymer = 0;
    wfWtoGud = 0;
    wfWtoSadraey = 0;
  } else {
    if (meta.propulsion === "jet") {
      // Jet Breguet range equation (Raymer 6th ed., Eq. 3.6, p. 34; Table 3.3, p. 36;
      // cruise L/D = 0.866*(L/D)_max, p. 41; Sadraey Eq. 4.16, p. 105).
      const jetSfc = sfc ?? meta.defaultCruiseSfc;
      const cruiseKt = cruiseSpeedKnots ?? meta.defaultCruiseSpeedKnots;
      const rangeNm = range / KM_PER_NM;
      const cruiseLd = JET_CRUISE_LD_RATIO * ldMax;
      w4w3 = Math.exp((-rangeNm * jetSfc) / (cruiseKt * cruiseLd));
    } else {
      // Propeller Breguet range equation (Raymer 6th ed., Eq. 3.6 & 3.10, pp. 34–36;
      // Table 3.4, p. 37; Sadraey Eq. 4.18, p. 106).
      const cbhp = sfc ?? meta.defaultCruiseSfc;
      w4w3 = Math.exp(
        ((-range * FT_PER_KM_SIZING * cbhp) / SECONDS_PER_HOUR) /
          (propellerEfficiency * ldMax * HP_TO_FT_LB_PER_S)
      );
    }

    const w2w1 = 0.98;
    const w3w2 = 0.97;
    const w5w4 = 0.99;
    const w6w5 = 0.997;
    const allowance = 1 + DEFAULT_FUEL_ALLOWANCE_PERCENT / 100;
    const raymerAllowance =
      meta.propulsion === "jet"
        ? 1 + RAYMER_FUEL_ALLOWANCE_PERCENT / 100
        : allowance;

    wfWtoRoskam =
      allowance * (1 - w4w3 * 0.992 * 0.992 * 0.996 * 0.99 * 0.992 * 0.992);
    wfWtoRaymer = raymerAllowance * (1 - w4w3 * 0.97 * 0.985 * 0.995);
    wfWtoGud = allowance * (1 - w4w3 * 0.994 * 0.985 * 0.996 * 0.995);
    wfWtoSadraey = allowance * (1 - w2w1 * w3w2 * w4w3 * w5w4 * w6w5);
  }

  const constants = getEmptyWeightConstants(aircraftType)!;
  const { a, c } = constants;

  const raymerMtow = solveMtow(usefulLoad, a, c, wfWtoRaymer);
  const gudmundssonMtow = solveMtow(usefulLoad, a, c, wfWtoGud);
  const roskamMtow = solveMtow(usefulLoad, a, c, wfWtoRoskam);
  const sadraeyMtow = solveMtow(usefulLoad, a, c, wfWtoSadraey);
  const mtowValues = [raymerMtow, gudmundssonMtow, roskamMtow, sadraeyMtow];

  const suggestedAxisLimits = nicePlotLimits(mtowValues);
  const wtoGuess = linspace(
    suggestedAxisLimits[0],
    suggestedAxisLimits[1],
    PLOT_SAMPLE_COUNT
  );

  const wtoYaxisRaymer = wtoGuess.map(
    (w) => usefulLoad / (1 - wfWtoRaymer - a * w ** c)
  );
  const wtoYaxisGud = wtoGuess.map(
    (w) => usefulLoad / (1 - wfWtoGud - a * w ** c)
  );
  const wtoYaxisRoskam = wtoGuess.map(
    (w) => usefulLoad / (1 - wfWtoRoskam - a * w ** c)
  );
  const wtoYaxisSadraey = wtoGuess.map(
    (w) => usefulLoad / (1 - wfWtoSadraey - a * w ** c)
  );

  const finalMTOW =
    mtowValues.reduce((sum, value) => sum + value, 0) / mtowValues.length;

  return {
    Status: "Success",
    finalMTOW,
    cruiseFraction: w4w3,
    emptyWeightFraction: {
      raymer: a * raymerMtow ** c,
      gudmundsson: a * gudmundssonMtow ** c,
      roskam: a * roskamMtow ** c,
      sadraey: a * sadraeyMtow ** c,
    },
    fuelFraction: {
      raymer: wfWtoRaymer,
      gudmundsson: wfWtoGud,
      roskam: wfWtoRoskam,
      sadraey: wfWtoSadraey,
    },
    suggestedAxisLimits,
    warnings: rangeWarning(xAxisLimits, suggestedAxisLimits, mtowValues),
    wtoGuess,
    wtoYaxisRaymer,
    wtoYaxisGud,
    wtoYaxisRoskam,
    wtoYaxisSadraey,
    raymerIntersect: [raymerMtow],
    raymer_idx: [raymerMtow],
    gudmundssonIntersect: [gudmundssonMtow],
    gudmundsson_idx: [gudmundssonMtow],
    roskamIntersect: [roskamMtow],
    roskam_idx: [roskamMtow],
    sadraeyIntersect: [sadraeyMtow],
    sadraey_idx: [sadraeyMtow],
  };
}

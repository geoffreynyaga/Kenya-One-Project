/**
 * Initial unmanned-aircraft sizing by linear mass fractions.
 *
 * Ported from `aircraft_design/uas_sizing/calculate.py` (Gundlach,
 * *Designing Unmanned Aircraft Systems*, AIAA 2012, chapter 3).
 *
 * Equation provenance:
 * - Eq. 3.6, 3.7, 3.9 -> `propulsionMassFraction`
 * - Eq. 3.21          -> fixed-engine branch of `calculateUasSizing`
 * - Eq. 3.25, 3.27    -> `fuelMassFractionPropeller`
 * - Eq. 3.33, 3.35    -> `fuelMassFractionJet`
 * - Eq. 3.43          -> `electricEfficiencyProduct`
 * - Eq. 3.52, 3.54    -> `batteryMassFraction`
 * - Eq. 3.18, 3.19    -> `takeoffWeight`, `weightEscalationFactor`
 * - Fig. 3.6          -> `energyFractionSweep`
 * - Raymer Table 3.1  -> `emptyWeightCheck`
 */

import { z } from "zod";

import {
  UasSizingError,
  type UasBatteryPerformance,
  type UasEmptyWeightCheck,
  type UasEnergy,
  type UasFuelPerformance,
  type UasJetPerformance,
  type UasMission,
  type UasPropulsion,
  type UasPropulsionType,
  type UasSizingRequest,
  type UasSizingResult,
  type UasSweepPoint,
  type UasWeightBreakdown,
} from "../api/uasSizing";
import { getEmptyWeightConstants } from "../data/aircraftTypes";
import {
  FT_PER_NM,
  HP_TO_FT_LB_PER_S,
  KG_PER_LB,
  KNOT_TO_MPS,
  SECONDS_PER_HOUR,
} from "../domain/constants";

/**
 * One horsepower-hour of shaft work in pound-nautical-miles: converts BSFC
 * in lb/(hp·h) into lb of fuel per lb of thrust per nautical mile.
 */
export const NM_LB_PER_HP_H =
  (HP_TO_FT_LB_PER_S * SECONDS_PER_HOUR) / FT_PER_NM;

const M_PER_NM = 1852.0;
const J_PER_WH = 3600.0;
/** Standard SI gravity used in Gundlach Eq. 3.52 / 3.54. */
const STANDARD_GRAVITY_MPS2 = 9.80665;

const SWEEP_POINTS = 101;
const SWEEP_ASYMPTOTE_FRACTION = 0.97;
const WEF_LIMIT = 8.0;

/** Gundlach Fig. 3.2 observed empty mass fraction band for fixed-wing UAS. */
const OBSERVED_EMPTY_FRACTION_MIN = 0.3;
const OBSERVED_EMPTY_FRACTION_MAX = 0.85;

const finiteNum = z.number().refine(Number.isFinite, "Must be a finite number.");

const uasSizingRequestShape = z.object({
  fixed_weights: z.object({
    payload_lb: finiteNum,
    avionics_lb: finiteNum,
    other_lb: finiteNum.optional(),
  }),
  fractions: z.object({
    structure: finiteNum,
    subsystems: finiteNum,
  }),
  propulsion: z.object({
    type: z.enum(["reciprocating", "jet", "battery"]),
    mass_fraction: finiteNum.nullable().optional(),
    aircraft_power_to_weight: finiteNum.nullable().optional(),
    aircraft_thrust_to_weight: finiteNum.nullable().optional(),
    install_factor: finiteNum.optional(),
    powerplant_power_to_weight: finiteNum.nullable().optional(),
    powerplant_thrust_to_weight: finiteNum.nullable().optional(),
    propeller_power_to_weight: finiteNum.nullable().optional(),
    motor_power_to_weight: finiteNum.nullable().optional(),
    controller_power_to_weight: finiteNum.nullable().optional(),
    fixed_weight_lb: finiteNum.nullable().optional(),
    fixed_power_hp: finiteNum.nullable().optional(),
    fixed_thrust_lbf: finiteNum.nullable().optional(),
  }),
  energy: z.object({
    mass_fraction: finiteNum.nullable().optional(),
    mission: z
      .object({
        objective: z.enum(["range", "endurance"]),
        range_nm: finiteNum.nullable().optional(),
        endurance_h: finiteNum.nullable().optional(),
        airspeed_kt: finiteNum.nullable().optional(),
        lift_to_drag: finiteNum.nullable().optional(),
        load_factor: finiteNum.optional(),
      })
      .nullable()
      .optional(),
    fuel: z
      .object({
        bsfc_lb_per_hp_h: finiteNum,
        propeller_efficiency: finiteNum,
      })
      .nullable()
      .optional(),
    jet: z
      .object({
        tsfc_per_h: finiteNum,
      })
      .nullable()
      .optional(),
    battery: z
      .object({
        specific_energy_wh_per_kg: finiteNum,
        battery_efficiency: finiteNum,
        usable_fraction: finiteNum,
        propeller_efficiency: finiteNum,
        motor_efficiency: finiteNum,
        controller_efficiency: finiteNum,
        gearbox_efficiency: finiteNum.optional(),
        distribution_efficiency: finiteNum.optional(),
      })
      .nullable()
      .optional(),
  }),
  raymer_category: z.string().nullable().optional(),
});

function fail(message: string): never {
  throw new UasSizingError(message, "INVALID_UAS_INPUTS");
}

function requireValue(value: number | null | undefined, name: string): number {
  if (value === null || value === undefined) {
    fail(`${name} is required for this propulsion type.`);
  }
  return value;
}

function requirePositive(value: number | null | undefined, name: string): number {
  const num = requireValue(value, name);
  if (!Number.isFinite(num) || num <= 0) {
    fail(`${name} must be greater than zero.`);
  }
  return num;
}

function specificPowerTerms(
  propulsion: UasPropulsion
): Array<[string, number]> {
  const named: Array<[string, number | null | undefined]> =
    propulsion.type === "reciprocating"
      ? [
          ["Powerplant power-to-weight", propulsion.powerplant_power_to_weight],
          ["Propeller power-to-weight", propulsion.propeller_power_to_weight],
        ]
      : [
          ["Motor power-to-weight", propulsion.motor_power_to_weight],
          ["Controller power-to-weight", propulsion.controller_power_to_weight],
          ["Propeller power-to-weight", propulsion.propeller_power_to_weight],
        ];

  const terms: Array<[string, number]> = [];
  for (const [name, value] of named) {
    if (value !== null && value !== undefined) {
      terms.push([name, value]);
    }
  }
  if (terms.length === 0) {
    fail(
      "Enter a power-to-weight ratio for at least one propulsion component."
    );
  }
  for (const [name, value] of terms) {
    if (!Number.isFinite(value) || value <= 0) {
      fail(`${name} must be greater than zero.`);
    }
  }
  return terms;
}

/**
 * Eq. 3.6, 3.7, and 3.9 with component weights summed:
 * `MF_prop = f_install * (P/W)_aircraft * sum(1 / (P/W)_i)`.
 */
export function propulsionMassFraction(propulsion: UasPropulsion): number {
  const installFactor = propulsion.install_factor ?? 1.0;
  if (!Number.isFinite(installFactor) || installFactor < 1) {
    fail("Installation factor cannot be below one.");
  }

  if (propulsion.type === "jet") {
    const aircraft = requirePositive(
      propulsion.aircraft_thrust_to_weight,
      "Aircraft thrust-to-weight"
    );
    const powerplant = requirePositive(
      propulsion.powerplant_thrust_to_weight,
      "Powerplant thrust-to-weight"
    );
    return (installFactor * aircraft) / powerplant;
  }

  const aircraft = requirePositive(
    propulsion.aircraft_power_to_weight,
    "Aircraft power-to-weight"
  );
  const weightPerPower = specificPowerTerms(propulsion).reduce(
    (sum, [, value]) => sum + 1 / value,
    0
  );
  return installFactor * aircraft * weightPerPower;
}

function segmentDistanceNm(mission: UasMission): number {
  if (mission.objective === "range") {
    return requirePositive(mission.range_nm, "Range");
  }
  return (
    requirePositive(mission.endurance_h, "Endurance") *
    requirePositive(mission.airspeed_kt, "Airspeed")
  );
}

/** Eq. 3.25 (range) and Eq. 3.27 (endurance) for a propeller aircraft. */
export function fuelMassFractionPropeller(
  mission: UasMission,
  fuel: UasFuelPerformance
): number {
  const liftToDrag = requirePositive(mission.lift_to_drag, "Lift-to-drag ratio");
  if (!(fuel.propeller_efficiency > 0 && fuel.propeller_efficiency <= 1)) {
    fail("Propeller efficiency must lie in (0, 1].");
  }
  const loadFactor = mission.load_factor ?? 1.0;
  const bsfcPerNm =
    (requirePositive(fuel.bsfc_lb_per_hp_h, "Brake specific fuel consumption") *
      loadFactor) /
    NM_LB_PER_HP_H;
  const distanceNm = segmentDistanceNm(mission);
  return (
    1 -
    Math.exp((-distanceNm * bsfcPerNm) / (liftToDrag * fuel.propeller_efficiency))
  );
}

/** Eq. 3.33 (range) and Eq. 3.35 (endurance) for a jet aircraft. */
export function fuelMassFractionJet(
  mission: UasMission,
  jet: UasJetPerformance
): number {
  const liftToDrag = requirePositive(mission.lift_to_drag, "Lift-to-drag ratio");
  const loadFactor = mission.load_factor ?? 1.0;
  const tsfc =
    requirePositive(jet.tsfc_per_h, "Thrust specific fuel consumption") *
    loadFactor;
  const hours =
    mission.objective === "range"
      ? requirePositive(mission.range_nm, "Range") /
        requirePositive(mission.airspeed_kt, "Airspeed")
      : requirePositive(mission.endurance_h, "Endurance");
  return 1 - Math.exp((-hours * tsfc) / liftToDrag);
}

/** Eq. 3.43: efficiency product between battery terminals and thrust. */
export function electricEfficiencyProduct(
  battery: UasBatteryPerformance
): number {
  const stages: Array<[string, number]> = [
    ["Propeller efficiency", battery.propeller_efficiency],
    ["Gearbox efficiency", battery.gearbox_efficiency ?? 1.0],
    ["Motor efficiency", battery.motor_efficiency],
    ["Controller efficiency", battery.controller_efficiency],
    ["Distribution efficiency", battery.distribution_efficiency ?? 1.0],
  ];
  let product = 1.0;
  for (const [name, value] of stages) {
    if (!(value > 0 && value <= 1)) {
      fail(`${name} must lie in (0, 1].`);
    }
    product *= value;
  }
  return product;
}

/** Eq. 3.54 (range) and Eq. 3.52 solved for MF_batt (endurance). */
export function batteryMassFraction(
  mission: UasMission,
  battery: UasBatteryPerformance
): number {
  const liftToDrag = requirePositive(mission.lift_to_drag, "Lift-to-drag ratio");
  if (!(battery.battery_efficiency > 0 && battery.battery_efficiency <= 1)) {
    fail("Battery efficiency must lie in (0, 1].");
  }
  if (!(battery.usable_fraction > 0 && battery.usable_fraction <= 1)) {
    fail("Usable battery fraction must lie in (0, 1].");
  }
  const specificEnergy =
    requirePositive(
      battery.specific_energy_wh_per_kg,
      "Battery specific energy"
    ) * J_PER_WH;
  const delivered =
    specificEnergy *
    electricEfficiencyProduct(battery) *
    battery.battery_efficiency *
    battery.usable_fraction *
    liftToDrag;

  const distanceM =
    mission.objective === "range"
      ? requirePositive(mission.range_nm, "Range") * M_PER_NM
      : requirePositive(mission.endurance_h, "Endurance") *
        SECONDS_PER_HOUR *
        requirePositive(mission.airspeed_kt, "Airspeed") *
        KNOT_TO_MPS;

  return (distanceM * STANDARD_GRAVITY_MPS2) / delivered;
}

export function energyMassFraction(
  propulsionType: UasPropulsionType,
  energy: UasEnergy
): number {
  if (energy.mass_fraction !== null && energy.mass_fraction !== undefined) {
    if (!(energy.mass_fraction >= 0 && energy.mass_fraction < 1)) {
      fail("Energy mass fraction must lie in [0, 1).");
    }
    return energy.mass_fraction;
  }

  const { mission } = energy;
  if (!mission) {
    fail("Enter a mission segment or an energy mass fraction.");
  }
  const loadFactor = mission.load_factor ?? 1.0;
  if (loadFactor < 1) {
    fail("Load factor cannot be below one.");
  }

  if (propulsionType === "reciprocating") {
    if (!energy.fuel) {
      fail("Fuel performance is required for a reciprocating engine.");
    }
    return fuelMassFractionPropeller(mission, energy.fuel);
  }
  if (propulsionType === "jet") {
    if (!energy.jet) {
      fail("Jet performance is required for a jet engine.");
    }
    return fuelMassFractionJet(mission, energy.jet);
  }
  if (!energy.battery) {
    fail("Battery performance is required for electric propulsion.");
  }
  return batteryMassFraction(mission, energy.battery);
}

/** Eq. 3.18: hyperbola with asymptote at scaling fraction sum = 1. */
export function takeoffWeight(
  fixedWeightLb: number,
  scalingFractionSum: number
): number {
  if (scalingFractionSum >= 1) {
    fail(
      "The scaling mass fractions sum to one or more, so no takeoff weight " +
        "closes. Reduce the energy, structure, subsystem or propulsion fraction."
    );
  }
  return fixedWeightLb / (1 - scalingFractionSum);
}

/** Eq. 3.19: pounds of takeoff weight per pound of fixed weight added. */
export function weightEscalationFactor(scalingFractionSum: number): number {
  return 1 / (1 - scalingFractionSum);
}

/** Fig. 3.6: takeoff weight as energy fraction grows toward the asymptote. */
export function energyFractionSweep(
  fixedWeightLb: number,
  otherFractionSum: number
): UasSweepPoint[] {
  const asymptote = 1 - otherFractionSum;
  if (asymptote <= 0) {
    return [];
  }
  const limit = asymptote * SWEEP_ASYMPTOTE_FRACTION;
  const step = limit / (SWEEP_POINTS - 1);
  return Array.from({ length: SWEEP_POINTS }, (_, i) => {
    const energy_mass_fraction = i * step;
    return {
      energy_mass_fraction,
      takeoff_lb: takeoffWeight(
        fixedWeightLb,
        otherFractionSum + energy_mass_fraction
      ),
    };
  });
}

/** Raymer We/W0 = A * W0^C evaluated at the solved weight beside this design. */
export function emptyWeightCheck(
  category: string,
  takeoffLb: number,
  designFraction: number
): UasEmptyWeightCheck | null {
  const constants = getEmptyWeightConstants(category);
  if (!constants || takeoffLb <= 0) {
    return null;
  }
  const { a, c } = constants;
  return {
    category,
    a,
    c,
    statistical_fraction: a * takeoffLb ** c,
    design_fraction: designFraction,
  };
}

export function calculateUasSizing(request: UasSizingRequest): UasSizingResult {
  const parsed = uasSizingRequestShape.safeParse(request);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(" ");
    fail(
      `Check the highlighted sizing inputs and try again.${detail ? ` ${detail}` : ""}`
    );
  }

  const fixed = request.fixed_weights;
  const otherLb = fixed.other_lb ?? 0.0;
  for (const [name, value] of [
    ["Payload weight", fixed.payload_lb],
    ["Avionics weight", fixed.avionics_lb],
    ["Other fixed weight", otherLb],
  ] as const) {
    if (value < 0) {
      fail(`${name} cannot be negative.`);
    }
  }

  for (const [name, value] of [
    ["Structure mass fraction", request.fractions.structure],
    ["Subsystems mass fraction", request.fractions.subsystems],
  ] as const) {
    if (!(value >= 0 && value < 1)) {
      fail(`${name} must lie in [0, 1).`);
    }
  }

  const { propulsion } = request;
  let fixedPropulsionLb = 0.0;
  let mfProp: number;
  if (
    propulsion.fixed_weight_lb !== null &&
    propulsion.fixed_weight_lb !== undefined
  ) {
    fixedPropulsionLb = requirePositive(
      propulsion.fixed_weight_lb,
      "Fixed propulsion weight"
    );
    mfProp = 0.0;
  } else if (
    propulsion.mass_fraction !== null &&
    propulsion.mass_fraction !== undefined
  ) {
    if (!(propulsion.mass_fraction >= 0 && propulsion.mass_fraction < 1)) {
      fail("Propulsion mass fraction must lie in [0, 1).");
    }
    mfProp = propulsion.mass_fraction;
  } else {
    mfProp = propulsionMassFraction(propulsion);
  }

  const mfEnergy = energyMassFraction(propulsion.type, request.energy);

  const fixedWeightLb =
    fixed.payload_lb + fixed.avionics_lb + otherLb + fixedPropulsionLb;
  if (fixedWeightLb <= 0) {
    fail("At least one fixed weight must be greater than zero.");
  }

  const fractionSum =
    request.fractions.structure +
    request.fractions.subsystems +
    mfProp +
    mfEnergy;
  const takeoffLb = takeoffWeight(fixedWeightLb, fractionSum);
  const wef = weightEscalationFactor(fractionSum);

  const propulsionLb = fixedPropulsionLb + mfProp * takeoffLb;
  const energyLb = mfEnergy * takeoffLb;
  const weights: UasWeightBreakdown = {
    takeoff_lb: takeoffLb,
    payload_lb: fixed.payload_lb,
    avionics_lb: fixed.avionics_lb,
    other_lb: otherLb,
    structure_lb: request.fractions.structure * takeoffLb,
    subsystems_lb: request.fractions.subsystems * takeoffLb,
    propulsion_lb: propulsionLb,
    energy_lb: energyLb,
    empty_lb: takeoffLb - fixed.payload_lb - energyLb,
  };

  const warnings: string[] = [];
  if (wef > WEF_LIMIT) {
    warnings.push(
      `Weight escalation factor is ${wef.toFixed(1)}: every pound of fixed weight ` +
        `adds ${wef.toFixed(1)} lb of takeoff weight. Above 8 to 10 a program ` +
        "rarely copes with the sensitivity."
    );
  }

  let requiredPowerHp: number | null = null;
  let requiredThrustLbf: number | null = null;
  let installedPowerToWeight: number | null = null;
  let installedThrustToWeight: number | null = null;

  if (propulsion.type === "jet") {
    if (
      propulsion.aircraft_thrust_to_weight !== null &&
      propulsion.aircraft_thrust_to_weight !== undefined
    ) {
      requiredThrustLbf = takeoffLb * propulsion.aircraft_thrust_to_weight;
    }
    if (
      propulsion.fixed_thrust_lbf !== null &&
      propulsion.fixed_thrust_lbf !== undefined
    ) {
      installedThrustToWeight = propulsion.fixed_thrust_lbf / takeoffLb;
      if (
        propulsion.aircraft_thrust_to_weight !== null &&
        propulsion.aircraft_thrust_to_weight !== undefined &&
        installedThrustToWeight < propulsion.aircraft_thrust_to_weight
      ) {
        warnings.push(
          `The chosen engine gives a thrust to weight of ${installedThrustToWeight.toFixed(3)} ` +
            `against the ${propulsion.aircraft_thrust_to_weight.toFixed(3)} required. ` +
            "A larger engine or engine count is needed."
        );
      }
    }
  } else {
    if (
      propulsion.aircraft_power_to_weight !== null &&
      propulsion.aircraft_power_to_weight !== undefined
    ) {
      requiredPowerHp = takeoffLb * propulsion.aircraft_power_to_weight;
    }
    if (
      propulsion.fixed_power_hp !== null &&
      propulsion.fixed_power_hp !== undefined
    ) {
      installedPowerToWeight = propulsion.fixed_power_hp / takeoffLb;
      if (
        propulsion.aircraft_power_to_weight !== null &&
        propulsion.aircraft_power_to_weight !== undefined &&
        installedPowerToWeight < propulsion.aircraft_power_to_weight
      ) {
        warnings.push(
          `The chosen engine gives ${installedPowerToWeight.toFixed(3)} hp/lb ` +
            `against the ${propulsion.aircraft_power_to_weight.toFixed(3)} hp/lb ` +
            "required. A larger engine or engine count is needed."
        );
      }
    }
  }

  let batteryMassKg: number | null = null;
  let usableEnergyWh: number | null = null;
  const { battery } = request.energy;
  if (propulsion.type === "battery" && battery) {
    batteryMassKg = energyLb * KG_PER_LB;
    usableEnergyWh =
      battery.specific_energy_wh_per_kg *
      batteryMassKg *
      battery.battery_efficiency *
      battery.usable_fraction;
  }

  const emptyFraction = weights.empty_lb / takeoffLb;
  if (
    emptyFraction < OBSERVED_EMPTY_FRACTION_MIN ||
    emptyFraction > OBSERVED_EMPTY_FRACTION_MAX
  ) {
    warnings.push(
      `Empty weight is ${Math.round(emptyFraction * 100)}% of takeoff weight, outside ` +
        `the ${Math.round(OBSERVED_EMPTY_FRACTION_MIN * 100)}%-` +
        `${Math.round(OBSERVED_EMPTY_FRACTION_MAX * 100)}% band observed across fixed-wing ` +
        "unmanned aircraft. Check the structure, subsystem and propulsion " +
        "fractions."
    );
  }

  const check =
    request.raymer_category !== null && request.raymer_category !== undefined
      ? emptyWeightCheck(request.raymer_category, takeoffLb, emptyFraction)
      : null;

  return {
    propulsion_mass_fraction: mfProp,
    energy_mass_fraction: mfEnergy,
    structure_mass_fraction: request.fractions.structure,
    subsystems_mass_fraction: request.fractions.subsystems,
    scaling_fraction_sum: fractionSum,
    weight_escalation_factor: wef,
    fixed_weight_lb: fixedWeightLb,
    weights,
    empty_weight_fraction: emptyFraction,
    required_power_hp: requiredPowerHp,
    required_thrust_lbf: requiredThrustLbf,
    installed_power_to_weight: installedPowerToWeight,
    installed_thrust_to_weight: installedThrustToWeight,
    battery_mass_kg: batteryMassKg,
    usable_energy_wh: usableEnergyWh,
    sweep: energyFractionSweep(fixedWeightLb, fractionSum - mfEnergy),
    empty_weight_check: check,
    warnings,
  };
}

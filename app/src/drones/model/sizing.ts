import {
  ENGINE_INSTALL_KG,
  installedEngine,
  selectedEngine,
  selectedLiftBattery,
} from "./engine";
import { installedPower } from "./powerSystem";
import { liftMotors, selectedLift } from "./liftSystem";
import { calculateUasSizing } from "../../compute/uasSizing";
import {
  UasSizingError,
  type UasEmptyWeightCheck,
  type UasPropulsion,
  type UasSizingResult,
} from "../../api/uasSizing";
import { GRAVITY_MPS2, KG_PER_LB } from "../../domain/constants";
import { readNumber } from "./fields";
import {
  batteryDistanceKm,
  blockedBy,
  heaviestPayload,
  need,
  needGeometry,
  needShare,
  type Blocked,
  type Failed,
} from "./inputs";
import {
  AIRCRAFT_POWER_TO_WEIGHT,
  AIRCRAFT_THRUST_TO_WEIGHT,
  AVIONICS_MASS,
  BSFC_G_KWH,
  CONTROLLER_EFFICIENCY,
  CONTROLLER_SPECIFIC_POWER,
  CRUISE_SPEED,
  FRICTION,
  INSTALL_FACTOR,
  MISSION_LOAD_FACTOR,
  MOTOR_EFFICIENCY,
  PACK_EFFICIENCY,
  POWERPLANT_SPECIFIC_POWER,
  POWERPLANT_THRUST_TO_WEIGHT,
  PROPELLER_EFFICIENCY,
  PROPELLER_SPECIFIC_POWER,
  PROPULSION_SHARE,
  propulsionSizingOf,
  propulsionTypeOf,
  raymerClassOf,
  sizingFieldsFor,
  SPAN_EFFICIENCY,
  SPECIFIC_ENERGY,
  STRUCTURE_SHARE,
  SUBSYSTEMS_SHARE,
  TSFC_PER_H,
  USABLE_SHARE,
  type SizingPropulsionType,
} from "./sizingFields";
import type { Draft } from "./study";

const KM_PER_NM = 1.852;
const WATTS_PER_HP = 745.6998715822702;
const G_PER_KWH_TO_LB_PER_HPH = (WATTS_PER_HP / 1000) / (KG_PER_LB * 1000);
const W_PER_KG_TO_HP_PER_LB = KG_PER_LB / WATTS_PER_HP;
const N_PER_LBF = KG_PER_LB * GRAVITY_MPS2;

/**
 * Drag coefficient at zero lift. Raymer, 6th ed., Eq. 12.23: friction over the
 * wetted area, referred to the wing area.
 */
export const zeroLiftDrag = (
  friction: number,
  wettedM2: number,
  wingAreaM2: number
): number => (friction * wettedM2) / wingAreaM2;

/** Drag due to lift. Raymer, 6th ed., Eq. 12.47: K = 1 / (pi A e). */
export const inducedFactor = (
  aspectRatio: number,
  spanEfficiency: number
): number => 1 / (Math.PI * aspectRatio * spanEfficiency);

/**
 * The best lift-to-drag ratio of a drag curve CD0 + K CL², reached where the
 * two parts are equal.
 */
export const bestLiftToDrag = (cd0: number, k: number): number =>
  1 / (2 * Math.sqrt(cd0 * k));

export interface MassItem {
  label: string;
  kg: number;
}

export interface SizingSweepPoint {
  energyFraction: number;
  takeoffKg: number;
}

export interface FirstEstimate {
  status: "ok";
  /** With the heaviest payload of the flight aboard. */
  loadedKg: number;
  batteryKg: number;
  /** Energy mass label ("Battery" or "Fuel"). */
  energyLabel: "Battery" | "Fuel";
  propulsionType: SizingPropulsionType;
  /** Loaded mass added by each extra kilogram of payload or avionics. */
  growth: number;
  liftToDrag: number;
  distanceKm: number;
  energyFraction: number;
  propulsionFraction: number;
  emptyWeightFraction: number;
  requiredPowerW: number | null;
  requiredThrustN: number | null;
  usableEnergyWh: number | null;
  sweep: SizingSweepPoint[];
  emptyWeightCheck: UasEmptyWeightCheck | null;
  warnings: string[];
  items: MassItem[];
}

const inKg = (pounds: number) => pounds * KG_PER_LB;

const optionalNumber = (draft: Draft, field: Parameters<typeof readNumber>[1]) => {
  const reading = readNumber(draft, field);
  return reading.status === "ok" ? reading.value : null;
};

/**
 * Loaded mass from Gundlach chapter 3, for the aircraft as drawn. It assumes
 * the whole distance is flown at the best lift-to-drag ratio, so it is the
 * lightest this method can give.
 */
export function firstEstimate(draft: Draft): FirstEstimate | Blocked | Failed {
  const installed = installedPower(draft);
  const hasEngine = selectedEngine(draft) !== null;
  const blocked = blockedBy(
    draft,
    hasEngine ? [ENGINE_INSTALL_KG] : [],
    sizingFieldsFor(draft, Boolean(installed), hasEngine)
  );
  if (blocked) return blocked;
  const { wingAreaM2, wettedM2, aspectRatio } = needGeometry(draft);
  const liftToDrag = bestLiftToDrag(
    zeroLiftDrag(need(draft, FRICTION), wettedM2, wingAreaM2),
    inducedFactor(aspectRatio, need(draft, SPAN_EFFICIENCY))
  );
  const speedKmh = need(draft, CRUISE_SPEED);
  const distanceKm = batteryDistanceKm(draft, speedKmh);

  const lift = selectedLift(draft);
  const liftKg = lift ? liftMotors(draft) * lift.kg : 0;
  const lifted = lift ? [{ label: "Lift rotors", kg: liftKg }] : [];
  if (installed) {
    const payload = heaviestPayload(draft);
    const avionics = need(draft, AVIONICS_MASS);
    const structure = needShare(draft, STRUCTURE_SHARE);
    const systems = needShare(draft, SUBSYSTEMS_SHARE);
    const fraction = 1 - structure - systems;
    if (fraction <= 0)
      return {
        status: "failed",
        message: "Structure and subsystems consume the entire mass budget.",
      };
    const batteryKg = installed.kit.battery.kg;
    const loadedKg =
      (payload + avionics + installed.driveKg + liftKg + batteryKg) / fraction;
    const emptyFraction = (loadedKg - payload - batteryKg) / loadedKg;
    return {
      status: "ok",
      loadedKg,
      batteryKg,
      energyLabel: "Battery",
      propulsionType: "battery",
      growth: 1 / fraction,
      liftToDrag,
      distanceKm,
      energyFraction: batteryKg / loadedKg,
      propulsionFraction: installed.driveKg / loadedKg,
      emptyWeightFraction: emptyFraction,
      requiredPowerW: null,
      requiredThrustN: null,
      usableEnergyWh:
        installed.kit.battery.wh *
        needShare(draft, USABLE_SHARE) *
        needShare(draft, PACK_EFFICIENCY),
      sweep: [],
      emptyWeightCheck: null,
      warnings: [],
      items: [
        { label: "Payload", kg: payload },
        { label: "Battery", kg: batteryKg },
        { label: "Structure", kg: structure * loadedKg },
        { label: "Propulsion", kg: installed.driveKg },
        ...lifted,
        { label: "Subsystems", kg: systems * loadedKg },
        { label: "Avionics", kg: avionics },
      ],
    };
  }

  const propulsionType = propulsionTypeOf(draft);
  const propulsionMode = propulsionSizingOf(draft);
  const engineKg = installedEngine(draft)?.kg ?? 0;
  const liftBatteryKg = selectedLiftBattery(draft)?.kg ?? 0;
  const installFactor = optionalNumber(draft, INSTALL_FACTOR) ?? 1.0;

  let propulsion: UasPropulsion;
  if (hasEngine) {
    propulsion = { type: propulsionType, mass_fraction: 0 };
  } else if (propulsionMode === "share") {
    propulsion = {
      type: propulsionType,
      mass_fraction: needShare(draft, PROPULSION_SHARE),
    };
  } else if (propulsionType === "jet") {
    propulsion = {
      type: "jet",
      install_factor: installFactor,
      aircraft_thrust_to_weight: need(draft, AIRCRAFT_THRUST_TO_WEIGHT),
      powerplant_thrust_to_weight: need(draft, POWERPLANT_THRUST_TO_WEIGHT),
    };
  } else if (propulsionType === "reciprocating") {
    const propSpec = optionalNumber(draft, PROPELLER_SPECIFIC_POWER);
    propulsion = {
      type: "reciprocating",
      install_factor: installFactor,
      aircraft_power_to_weight:
        need(draft, AIRCRAFT_POWER_TO_WEIGHT) * W_PER_KG_TO_HP_PER_LB,
      powerplant_power_to_weight:
        need(draft, POWERPLANT_SPECIFIC_POWER) * W_PER_KG_TO_HP_PER_LB,
      propeller_power_to_weight:
        propSpec !== null ? propSpec * W_PER_KG_TO_HP_PER_LB : null,
    };
  } else {
    const escSpec = optionalNumber(draft, CONTROLLER_SPECIFIC_POWER);
    const propSpec = optionalNumber(draft, PROPELLER_SPECIFIC_POWER);
    propulsion = {
      type: "battery",
      install_factor: installFactor,
      aircraft_power_to_weight:
        need(draft, AIRCRAFT_POWER_TO_WEIGHT) * W_PER_KG_TO_HP_PER_LB,
      motor_power_to_weight:
        need(draft, POWERPLANT_SPECIFIC_POWER) * W_PER_KG_TO_HP_PER_LB,
      controller_power_to_weight:
        escSpec !== null ? escSpec * W_PER_KG_TO_HP_PER_LB : null,
      propeller_power_to_weight:
        propSpec !== null ? propSpec * W_PER_KG_TO_HP_PER_LB : null,
    };
  }

  const loadFactor = optionalNumber(draft, MISSION_LOAD_FACTOR) ?? 1.0;
  let energy: Parameters<typeof calculateUasSizing>[0]["energy"];
  if (propulsionType === "reciprocating") {
    energy = {
      mission: {
        objective: "range",
        range_nm: distanceKm / KM_PER_NM,
        lift_to_drag: liftToDrag,
        load_factor: loadFactor,
      },
      fuel: {
        bsfc_lb_per_hp_h: need(draft, BSFC_G_KWH) * G_PER_KWH_TO_LB_PER_HPH,
        propeller_efficiency: needShare(draft, PROPELLER_EFFICIENCY),
      },
    };
  } else if (propulsionType === "jet") {
    energy = {
      mission: {
        objective: "range",
        range_nm: distanceKm / KM_PER_NM,
        airspeed_kt: speedKmh / KM_PER_NM,
        lift_to_drag: liftToDrag,
        load_factor: loadFactor,
      },
      jet: {
        tsfc_per_h: need(draft, TSFC_PER_H),
      },
    };
  } else {
    energy = {
      mission: {
        objective: "range",
        range_nm: distanceKm / KM_PER_NM,
        lift_to_drag: liftToDrag,
      },
      battery: {
        specific_energy_wh_per_kg: need(draft, SPECIFIC_ENERGY),
        battery_efficiency: needShare(draft, PACK_EFFICIENCY),
        usable_fraction: needShare(draft, USABLE_SHARE),
        propeller_efficiency: needShare(draft, PROPELLER_EFFICIENCY),
        motor_efficiency: needShare(draft, MOTOR_EFFICIENCY),
        controller_efficiency: needShare(draft, CONTROLLER_EFFICIENCY),
      },
    };
  }

  let result: UasSizingResult;
  try {
    result = calculateUasSizing({
      fixed_weights: {
        payload_lb: heaviestPayload(draft) / KG_PER_LB,
        avionics_lb: need(draft, AVIONICS_MASS) / KG_PER_LB,
        other_lb: (liftKg + engineKg + liftBatteryKg) / KG_PER_LB,
      },
      fractions: {
        structure: needShare(draft, STRUCTURE_SHARE),
        subsystems: needShare(draft, SUBSYSTEMS_SHARE),
      },
      propulsion,
      energy,
      raymer_category: raymerClassOf(draft),
    });
  } catch (error) {
    if (!(error instanceof UasSizingError)) throw error;
    return {
      status: "failed",
      message: error.message.includes("scaling mass fractions")
        ? "No takeoff mass closes. The energy, structure, subsystems and propulsion shares add up to the whole aircraft, with nothing left for payload and avionics. Shorten the mission, improve the energy system or reduce a share."
        : error.message,
    };
  }

  const { weights } = result;
  const energyLabel = propulsionType === "battery" ? "Battery" : "Fuel";
  return {
    status: "ok",
    loadedKg: inKg(weights.takeoff_lb),
    batteryKg: inKg(weights.energy_lb),
    energyLabel,
    propulsionType,
    growth: result.weight_escalation_factor,
    liftToDrag,
    distanceKm,
    energyFraction: result.energy_mass_fraction,
    propulsionFraction: result.propulsion_mass_fraction,
    emptyWeightFraction: result.empty_weight_fraction,
    requiredPowerW:
      result.required_power_hp !== null
        ? result.required_power_hp * WATTS_PER_HP
        : null,
    requiredThrustN:
      result.required_thrust_lbf !== null
        ? result.required_thrust_lbf * N_PER_LBF
        : null,
    usableEnergyWh: result.usable_energy_wh,
    sweep: result.sweep.map((point) => ({
      energyFraction: point.energy_mass_fraction,
      takeoffKg: inKg(point.takeoff_lb),
    })),
    emptyWeightCheck: result.empty_weight_check,
    warnings: result.warnings,
    items: [
      { label: "Payload", kg: inKg(weights.payload_lb) },
      { label: energyLabel, kg: inKg(weights.energy_lb) },
      ...(liftBatteryKg ? [{ label: "Lift battery", kg: liftBatteryKg }] : []),
      { label: "Structure", kg: inKg(weights.structure_lb) },
      { label: "Propulsion", kg: engineKg || inKg(weights.propulsion_lb) },
      ...lifted,
      { label: "Subsystems", kg: inKg(weights.subsystems_lb) },
      { label: "Avionics", kg: inKg(weights.avionics_lb) },
    ],
  };
}

import { calculateUasSizing } from "../../compute/uasSizing";
import { UasSizingError, type UasSizingResult } from "../../api/uasSizing";
import { KG_PER_LB } from "../../domain/constants";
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
  AVIONICS_MASS,
  CONTROLLER_EFFICIENCY,
  CRUISE_SPEED,
  FRICTION,
  MOTOR_EFFICIENCY,
  PACK_EFFICIENCY,
  PROPELLER_EFFICIENCY,
  PROPULSION_SHARE,
  SPAN_EFFICIENCY,
  SPECIFIC_ENERGY,
  STRUCTURE_SHARE,
  SUBSYSTEMS_SHARE,
  USABLE_SHARE,
} from "./sizingFields";
import type { Draft } from "./study";

const KM_PER_NM = 1.852;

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

export interface FirstEstimate {
  status: "ok";
  takeoffKg: number;
  batteryKg: number;
  emptyKg: number;
  /** Take-off mass added by each extra kilogram of payload or avionics. */
  growth: number;
  liftToDrag: number;
  distanceKm: number;
  items: MassItem[];
}

const inKg = (pounds: number) => pounds * KG_PER_LB;

/**
 * Take-off mass from Gundlach chapter 3, for the aircraft as drawn. It assumes
 * the whole distance is flown at the best lift-to-drag ratio, so it is the
 * lightest this method can give.
 */
export function firstEstimate(draft: Draft): FirstEstimate | Blocked | Failed {
  const blocked = blockedBy(draft);
  if (blocked) return blocked;
  const { wingAreaM2, wettedM2, aspectRatio } = needGeometry(draft);
  const liftToDrag = bestLiftToDrag(
    zeroLiftDrag(need(draft, FRICTION), wettedM2, wingAreaM2),
    inducedFactor(aspectRatio, need(draft, SPAN_EFFICIENCY))
  );
  const distanceKm = batteryDistanceKm(draft, need(draft, CRUISE_SPEED));

  let result: UasSizingResult;
  try {
    result = calculateUasSizing({
      fixed_weights: {
        payload_lb: heaviestPayload(draft) / KG_PER_LB,
        avionics_lb: need(draft, AVIONICS_MASS) / KG_PER_LB,
        other_lb: 0,
      },
      fractions: {
        structure: needShare(draft, STRUCTURE_SHARE),
        subsystems: needShare(draft, SUBSYSTEMS_SHARE),
      },
      propulsion: {
        type: "battery",
        mass_fraction: needShare(draft, PROPULSION_SHARE),
      },
      energy: {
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
      },
    });
  } catch (error) {
    if (!(error instanceof UasSizingError)) throw error;
    return {
      status: "failed",
      message:
        "No take-off mass closes. The battery, structure, subsystems and propulsion shares add up to the whole aircraft, with nothing left for payload and avionics. Shorten the mission, improve the battery or reduce a share.",
    };
  }

  const { weights } = result;
  return {
    status: "ok",
    takeoffKg: inKg(weights.takeoff_lb),
    batteryKg: inKg(weights.energy_lb),
    emptyKg: inKg(weights.empty_lb),
    growth: result.weight_escalation_factor,
    liftToDrag,
    distanceKm,
    items: [
      { label: "Payload", kg: inKg(weights.payload_lb) },
      { label: "Battery", kg: inKg(weights.energy_lb) },
      { label: "Structure", kg: inKg(weights.structure_lb) },
      { label: "Propulsion", kg: inKg(weights.propulsion_lb) },
      { label: "Subsystems", kg: inKg(weights.subsystems_lb) },
      { label: "Avionics", kg: inKg(weights.avionics_lb) },
    ],
  };
}

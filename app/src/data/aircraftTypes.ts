import type { AircraftType } from "../api/aircraftTypes";
import { AVGAS_LB_PER_GAL, JET_A_LB_PER_GAL } from "../domain/constants";

export interface EmptyWeightConstants {
  readonly a: number;
  readonly c: number;
}

export type PropulsionKind = "piston" | "turboprop" | "jet" | "unpowered";
export type WeightEquationFamily = "ga" | "transport_bomber" | "fighter";
export type FuelKind = "avgas" | "jet_a" | "none";

export interface AircraftCategoryMeta {
  readonly propulsion: PropulsionKind;
  readonly fuel: FuelKind;
  /**
   * Default cruise SFC from Raymer 6th ed., Table 3.3 (p. 36, 1/hr for jets)
   * or Table 3.4 (p. 37, lb/hr/bhp for props). Zero for unpowered sailplanes.
   */
  readonly defaultCruiseSfc: number;
  /**
   * Default cruise true airspeed in knots used for jet Breguet sizing when no
   * explicit cruise speed is supplied.
   */
  readonly defaultCruiseSpeedKnots: number;
  /** Typical sea-level static thrust-to-weight ratio (Raymer 6th ed., Table 5.1, p. 117). */
  readonly typicalThrustToWeight: number | null;
  /**
   * Typical takeoff wing loading in lb/ft² (Raymer 6th ed., Table 5.5, p. 124).
   * Null where that table has no row for the category.
   */
  readonly typicalWingLoadingLbFt2: number | null;
  /**
   * Fuselage length over equivalent diameter. Raymer 6th ed., §6.5.1, p. 157:
   * 6 to 8 at subsonic speed, 10 to 15 for a supersonic aircraft.
   */
  readonly typicalFinenessRatio: number;
  /** Engines fitted before anyone chooses. */
  readonly defaultEngineCount: number;
  /** Raymer Ch. 15 component-weight equation family (6th ed., §15.3, pp. 571–576). */
  readonly weightFamily: WeightEquationFamily;
  /** Default retractable landing gear assumption for drag/weight estimates. */
  readonly retractableGearDefault: boolean;
}

/**
 * Raymer, *Aircraft Design: A Conceptual Approach*, Table 3.1.
 * Imperial A values and dimensionless C exponents for We/W0 = A * W0^C.
 */
export const EMPTY_WEIGHT_CONSTANTS: Readonly<
  Record<string, EmptyWeightConstants>
> = {
  SailPlane_Unpowered: { a: 0.86, c: -0.05 },
  SailPlane_Powered: { a: 0.91, c: -0.05 },
  Homebuilt_Metal_or_Wood: { a: 1.19, c: -0.09 },
  Homebuilt_Composite: { a: 1.15, c: -0.09 },
  GA_Single: { a: 2.36, c: -0.18 },
  GA_Twin: { a: 1.51, c: -0.1 },
  Agricultural: { a: 0.74, c: -0.03 },
  Twin_Turboprop: { a: 0.96, c: -0.05 },
  Flying_Boat: { a: 1.09, c: -0.05 },
  Jet_Trainer: { a: 1.59, c: -0.1 },
  Jet_Fighter: { a: 2.34, c: -0.13 },
  Military_cargo_or_bomber: { a: 0.93, c: -0.07 },
  Jet_Transport: { a: 1.02, c: -0.06 },
  UAV_Tac_Recce_or_UCAV: { a: 1.67, c: -0.16 },
  UAV_High_Altitude: { a: 2.75, c: -0.18 },
  UAV_Small: { a: 0.97, c: -0.06 },
};

export const AIRCRAFT_TYPE_VALUES = Object.keys(
  EMPTY_WEIGHT_CONSTANTS
) as ReadonlyArray<string>;

/** Aircraft categories supported by the Raymer empty-weight model. */
export const AIRCRAFT_TYPE_CATALOG: readonly AircraftType[] = [
  { value: "SailPlane_Unpowered", group: "Sailplane", label: "Unpowered" },
  { value: "SailPlane_Powered", group: "Sailplane", label: "Powered" },
  {
    value: "Homebuilt_Metal_or_Wood",
    group: "Homebuilt",
    label: "Metal or wood",
  },
  { value: "Homebuilt_Composite", group: "Homebuilt", label: "Composite" },
  {
    value: "GA_Single",
    group: "General aviation",
    label: "Single engine",
  },
  {
    value: "GA_Twin",
    group: "General aviation",
    label: "Twin engine",
  },
  {
    value: "Agricultural",
    group: "Special purpose",
    label: "Agricultural",
  },
  {
    value: "Twin_Turboprop",
    group: "Turboprop",
    label: "Twin turboprop",
  },
  { value: "Flying_Boat", group: "Marine", label: "Flying boat" },
  { value: "Jet_Trainer", group: "Jet · military", label: "Jet trainer" },
  { value: "Jet_Fighter", group: "Jet · military", label: "Jet fighter" },
  {
    value: "Military_cargo_or_bomber",
    group: "Jet · military",
    label: "Cargo or bomber",
  },
  { value: "Jet_Transport", group: "Jet · civil", label: "Jet transport" },
  {
    value: "UAV_Tac_Recce_or_UCAV",
    group: "Unmanned",
    label: "Tactical recce or UCAV",
  },
  {
    value: "UAV_High_Altitude",
    group: "Unmanned",
    label: "High altitude",
  },
  { value: "UAV_Small", group: "Unmanned", label: "Small UAV" },
];

export const AIRCRAFT_CATEGORY_META: Readonly<
  Record<string, AircraftCategoryMeta>
> = {
  SailPlane_Unpowered: {
    propulsion: "unpowered",
    fuel: "none",
    defaultCruiseSfc: 0,
    defaultCruiseSpeedKnots: 60,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 6,
    typicalFinenessRatio: 8,
    defaultEngineCount: 0,
    weightFamily: "ga",
    retractableGearDefault: true,
  },
  SailPlane_Powered: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 85,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 6,
    typicalFinenessRatio: 8,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: true,
  },
  Homebuilt_Metal_or_Wood: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 120,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 11,
    typicalFinenessRatio: 6.5,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: false,
  },
  Homebuilt_Composite: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 140,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 11,
    typicalFinenessRatio: 7,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: true,
  },
  GA_Single: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 125,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 17,
    typicalFinenessRatio: 6.5,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: false,
  },
  GA_Twin: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 160,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 26,
    typicalFinenessRatio: 7,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: true,
  },
  Agricultural: {
    propulsion: "turboprop",
    fuel: "jet_a",
    defaultCruiseSfc: 0.5,
    defaultCruiseSpeedKnots: 140,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: null,
    typicalFinenessRatio: 7.5,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: false,
  },
  Twin_Turboprop: {
    propulsion: "turboprop",
    fuel: "jet_a",
    defaultCruiseSfc: 0.5,
    defaultCruiseSpeedKnots: 260,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: 40,
    typicalFinenessRatio: 7.5,
    defaultEngineCount: 2,
    weightFamily: "transport_bomber",
    retractableGearDefault: true,
  },
  Flying_Boat: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 140,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: null,
    typicalFinenessRatio: 7.5,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: true,
  },
  Jet_Trainer: {
    propulsion: "jet",
    fuel: "jet_a",
    defaultCruiseSfc: 0.8,
    defaultCruiseSpeedKnots: 400,
    typicalThrustToWeight: 0.4,
    typicalWingLoadingLbFt2: 50,
    typicalFinenessRatio: 8,
    defaultEngineCount: 1,
    weightFamily: "fighter",
    retractableGearDefault: true,
  },
  Jet_Fighter: {
    propulsion: "jet",
    fuel: "jet_a",
    defaultCruiseSfc: 0.8,
    defaultCruiseSpeedKnots: 480,
    typicalThrustToWeight: 0.6,
    typicalWingLoadingLbFt2: 70,
    typicalFinenessRatio: 10,
    defaultEngineCount: 1,
    weightFamily: "fighter",
    retractableGearDefault: true,
  },
  Military_cargo_or_bomber: {
    propulsion: "jet",
    fuel: "jet_a",
    defaultCruiseSfc: 0.5,
    defaultCruiseSpeedKnots: 450,
    typicalThrustToWeight: 0.25,
    typicalWingLoadingLbFt2: 120,
    typicalFinenessRatio: 8,
    defaultEngineCount: 2,
    weightFamily: "transport_bomber",
    retractableGearDefault: true,
  },
  Jet_Transport: {
    propulsion: "jet",
    fuel: "jet_a",
    defaultCruiseSfc: 0.5,
    defaultCruiseSpeedKnots: 450,
    typicalThrustToWeight: 0.3,
    typicalWingLoadingLbFt2: 120,
    typicalFinenessRatio: 8,
    defaultEngineCount: 2,
    weightFamily: "transport_bomber",
    retractableGearDefault: true,
  },
  UAV_Tac_Recce_or_UCAV: {
    propulsion: "jet",
    fuel: "jet_a",
    defaultCruiseSfc: 0.8,
    defaultCruiseSpeedKnots: 380,
    typicalThrustToWeight: 0.4,
    typicalWingLoadingLbFt2: null,
    typicalFinenessRatio: 8,
    defaultEngineCount: 1,
    weightFamily: "fighter",
    retractableGearDefault: true,
  },
  UAV_High_Altitude: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 120,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: null,
    typicalFinenessRatio: 8,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: true,
  },
  UAV_Small: {
    propulsion: "piston",
    fuel: "avgas",
    defaultCruiseSfc: 0.4,
    defaultCruiseSpeedKnots: 70,
    typicalThrustToWeight: null,
    typicalWingLoadingLbFt2: null,
    typicalFinenessRatio: 7.5,
    defaultEngineCount: 1,
    weightFamily: "ga",
    retractableGearDefault: false,
  },
};

export function getEmptyWeightConstants(
  aircraftType: string
): EmptyWeightConstants | null {
  return EMPTY_WEIGHT_CONSTANTS[aircraftType] ?? null;
}

export function getAircraftCategoryMeta(
  aircraftType: string
): AircraftCategoryMeta {
  return AIRCRAFT_CATEGORY_META[aircraftType] ?? AIRCRAFT_CATEGORY_META.GA_Twin;
}

export function isJetCategory(aircraftType: string): boolean {
  return getAircraftCategoryMeta(aircraftType).propulsion === "jet";
}

export function isUnpoweredCategory(aircraftType: string): boolean {
  return getAircraftCategoryMeta(aircraftType).propulsion === "unpowered";
}

export function fuelDensityLbPerGal(aircraftType: string): number {
  return getAircraftCategoryMeta(aircraftType).fuel === "jet_a"
    ? JET_A_LB_PER_GAL
    : AVGAS_LB_PER_GAL;
}

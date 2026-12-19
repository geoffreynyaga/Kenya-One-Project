import type { AircraftType } from "../api/aircraftTypes";

export interface EmptyWeightConstants {
  readonly a: number;
  readonly c: number;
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

export function getEmptyWeightConstants(
  aircraftType: string
): EmptyWeightConstants | null {
  return EMPTY_WEIGHT_CONSTANTS[aircraftType] ?? null;
}

import type {
  QuantityStatus,
  SelectedEngine,
} from "../../domain/atoms";
import type { Stage } from "../../domain/stages";
import { SHEETS } from "../../navigation/sheets";

/** One thing a result needs, under the sheet where it is settled. */
export interface Waiting {
  /** Path of the sheet, or null for the one being read. */
  path: string | null;
  need: string;
}

/**
 * Where each shared quantity is entered. A quantity missing here is settled on
 * the sheet that asks for it. `cd0` and `oswaldEfficiency` name Wing area,
 * because that is where a person changes them.
 */
const QUANTITY_PATHS: Record<string, string> = {
  mtowLb: "mtow",
  designRangeKm: "mtow",
  passengerCount: "mtow",
  fuelFraction: "mtow",
  cruiseFraction: "mtow",
  aspectRatio: "sref",
  cd0: "sref",
  clMax: "sref",
  cruiseAltitudeFt: "sref",
  cruiseSpeedKnots: "sref",
  engineCount: "sref",
  oswaldEfficiency: "sref",
  propEfficiencyClimb: "sref",
  propEfficiencyCruise: "sref",
  propEfficiencyTakeoff: "sref",
  rollingFriction: "sref",
  stallSpeedKcas: "sref",
  takeoffGearDrag: "sref",
  taxiFraction: "sref",
  climbFraction: "sref",
  vmaxKnots: "sref",
  taperRatio: "wing-and-airfoil",
  sectionMomentCoefficient: "wing-and-airfoil",
  propellerDiameterFt: "performance/take-off",
  hubDiameterRatio: "performance/take-off",
  cruisePowerFraction: "performance/cruise",
};

/** Everything other sheets still owe a calculation. */
export function upstreamWaiting({
  committed,
  engine,
  quantities,
  stages,
  statuses,
}: {
  committed: Record<Stage, boolean>;
  engine: SelectedEngine | null;
  quantities: readonly (readonly [key: string, label: string])[];
  stages: readonly Stage[];
  statuses: Record<string, QuantityStatus>;
}): Waiting[] {
  const open = quantities
    .filter(([key]) => statuses[key] !== "confirmed")
    .map(([key, need]) => ({ path: QUANTITY_PATHS[key] ?? null, need }));
  if (engine === null) open.push({ path: "sref", need: "engine" });
  const unsigned = SHEETS.filter(
    ({ confirms, path }) =>
      confirms &&
      stages.includes(confirms) &&
      !committed[confirms] &&
      !open.some((item) => item.path === path)
  ).map(({ path }) => ({ path, need: "your confirmation" }));
  return [...unsigned, ...open];
}

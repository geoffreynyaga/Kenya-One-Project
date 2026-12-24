import { powerConflict, powerFields } from "./powerSystem";
import { geometryOf, type Geometry } from "./designFields";
import { readNumber, type FieldSpec, type NumberField } from "./fields";
import { payloadPlan } from "./payloadFields";
import { rangeSummary } from "./rangeFields";
import { missionConflicts, problemWith, requiredFields } from "./requirements";
import { designFields } from "./designFields";
import { SIZING_FIELDS } from "./sizingFields";
import type { Draft } from "./study";
import { timeRequirement } from "./timeFields";

/** Why a calculation cannot start, in terms a person can act on. */
export interface Blocked {
  status: "blocked";
  missing: FieldSpec[];
  conflicts: { step: string; message: string }[];
}

export interface Failed {
  status: "failed";
  message: string;
}

/** Everything that stops `draft` from being calculated, or null. */
export function blockedBy(
  draft: Draft,
  extra: FieldSpec[] = [],
  sizingFields: FieldSpec[] = SIZING_FIELDS
): Blocked | null {
  const missing = powerFields(draft, [
    ...requiredFields(draft),
    ...designFields(draft),
    ...sizingFields,
    ...extra,
  ]).filter((field) => problemWith(draft, field));
  const conflicts = missionConflicts(draft);
  const conflict = powerConflict(draft);
  if (conflict) conflicts.push({ step: "equipment", message: conflict });
  return missing.length || conflicts.length
    ? { status: "blocked", missing, conflicts }
    : null;
}

/** A value already known to be resolved. Percentages stay as entered. */
export function need(draft: Draft, field: NumberField): number {
  const reading = readNumber(draft, field);
  if (reading.status !== "ok") throw new Error(`${field.label} is not set.`);
  return reading.value;
}

export const needShare = (draft: Draft, field: NumberField): number =>
  need(draft, field) / 100;

export interface DragInputs {
  geometry: Geometry;
  /** Everything that shares the weight, so a foreplane counts too. */
  wingAreaM2: number;
  aspectRatio: number;
  wettedM2: number;
}

/** The geometry, with the figures drag needs known to be there. */
export function needGeometry(draft: Draft): DragInputs {
  const geometry = geometryOf(draft);
  const { liftingM2, aspectRatio, wettedM2 } = geometry;
  if (liftingM2 === null || aspectRatio === null || wettedM2 === null)
    throw new Error("The aircraft outline is not complete.");
  return { geometry, wingAreaM2: liftingM2, aspectRatio, wettedM2 };
}

export const heaviestPayload = (draft: Draft): number => {
  const { heaviestKg } = payloadPlan(draft);
  if (heaviestKg === null) throw new Error("The payload is not set.");
  return heaviestKg;
};

/**
 * The still-air distance one battery has to cover, with time on station flown
 * at the cruise speed and a minimum airborne time met by flying on. A pack
 * swapped at the site covers only the longer half of the flight.
 */
export function batteryDistanceKm(draft: Draft, speedKmh: number): number {
  const range = rangeSummary(draft);
  const time = timeRequirement(draft);
  const station = ((time.stationMin ?? 0) / 60) * speedKmh;
  const out = (range.outboundKm ?? 0) + station;
  const back = range.returnKm ?? 0;
  const flown =
    time.measure === "endurance" && time.requiredMin !== null
      ? Math.max(out + back, (time.requiredMin / 60) * speedKmh)
      : out + back;
  return back > 0 && range.samePack === false
    ? Math.max(flown - back, back)
    : flown;
}
